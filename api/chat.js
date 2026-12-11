// Astra (أسترا) — طبقة مزودين مجانيين بترتيب احتياطي، مؤمّنة خادمياً.
// - برومبت النظام يُبنى على الخادم فقط؛ العميل يرسل skillId/task/memory
//   وأي system مرسل من العميل يُتجاهل تماماً.
// - تحقق جلسة Supabase عند إعدادها (وإلزامي مع ASTRA_REQUIRE_AUTH=1،
//   ومعه استبدال دعوة خادمي قبل أي استخدام).
// - حد معدل لكل مستخدم/عنوان: دائم عبر Supabase إن أُعدّت، وإلا ذاكرة نسخة.
// - رفض طلبات المتصفح من أصول غريبة، وسجل استخدام بلا محتوى.
// المفاتيح من متغيرات البيئة فقط، ولا تصل للواجهة أبداً.
"use strict";
const core = require("./_lib/core");
const web = require("./_lib/web");

async function callGemini(key, system, messages) {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }))
    })
  });
  if (!r.ok) throw new Error("gemini " + r.status);
  const d = await r.json();
  const text = d.candidates?.[0]?.content?.parts?.map(p => p.text).join("") || "";
  if (!text) throw new Error("gemini empty");
  return text;
}

async function callOpenAICompatible(url, key, model, system, messages, extraHeaders) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + key, ...(extraHeaders || {}) },
    body: JSON.stringify({ model, messages: [{ role: "system", content: system }, ...messages] })
  });
  if (!r.ok) throw new Error(url + " " + r.status);
  const d = await r.json();
  const text = d.choices?.[0]?.message?.content || "";
  if (!text) throw new Error("empty reply");
  return text;
}

const PROVIDERS = [
  { name: "gemini", env: "GEMINI_API_KEY", call: (k, s, m) => callGemini(k, s, m) },
  { name: "groq", env: "GROQ_API_KEY", call: (k, s, m) => callOpenAICompatible("https://api.groq.com/openai/v1/chat/completions", k, process.env.GROQ_MODEL || "openai/gpt-oss-120b", s, m) },
  { name: "openrouter", env: "OPENROUTER_API_KEY", call: (k, s, m) => callOpenAICompatible("https://openrouter.ai/api/v1/chat/completions", k, process.env.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct:free", s, m) },
  { name: "nvidia", env: "NVIDIA_API_KEY", call: (k, s, m) => callOpenAICompatible("https://integrate.api.nvidia.com/v1/chat/completions", k, process.env.NVIDIA_MODEL || "meta/llama-3.3-70b-instruct", s, m) }
];

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!core.originAllowed(req)) return res.status(403).json({ error: "origin" });

  const session = await core.verifySession(req);
  if (!session.ok) return res.status(session.status).json({ error: session.error });

  const rateKey = session.user ? "user:" + session.user.id : "ip:" + core.clientIp(req);
  if (await core.rateLimited(rateKey)) return res.status(429).json({ error: "rate_limit" });

  const body = core.parseBody(req);
  if (!body) return res.status(400).json({ error: "bad_json" });
  const clean = core.cleanMessages(body);
  if (!clean.length) return res.status(400).json({ error: "no_messages" });

  // برومبت النظام خادمي فقط — body.system لا يُقرأ أصلاً.
  const { system, skillId, taskId } = core.buildSystem(body);

  const available = PROVIDERS.filter(p => process.env[p.env]);
  if (!available.length) return res.status(503).json({ error: "setup" });

  // تصفح الروابط: الخادم يجلب رابطاً عاماً آمناً من أحدث رسالة ويمرر نصه
  // للنموذج كبيانات غير موثوقة. بلا رابط لا تكلفة ولا تأخير.
  const browsed = await web.browseLatest(clean);
  const lastUserIdx = clean.map(m => m.role).lastIndexOf("user");
  const enriched = browsed.block && lastUserIdx >= 0
    ? clean.map((m, i) => i === lastUserIdx ? { ...m, content: m.content + browsed.block } : m)
    : clean;

  let lastError = null;
  for (const p of available) {
    try {
      const reply = await p.call(process.env[p.env], system, enriched);
      core.logUsage({ userId: session.user && session.user.id, provider: p.name, skillId, taskId, ok: true });
      return res.status(200).json({ reply, provider: p.name, sources: browsed.sources });
    } catch (e) { lastError = e; /* جرّب المزود اللي بعده */ }
  }
  core.logUsage({ userId: session.user && session.user.id, provider: null, skillId, taskId, ok: false });
  return res.status(502).json({ error: "providers_failed", detail: String(lastError && lastError.message || "") });
};
