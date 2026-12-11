// Astra (أسترا) — طبقة مزودين مجانيين بترتيب احتياطي، مؤمّنة خادمياً.
// - برومبت النظام يُبنى على الخادم فقط؛ العميل يرسل skillId/task/memory
//   وأي system مرسل من العميل يُتجاهل تماماً.
// - تصفح روابط وبحث ويب مجاني ومرفقات صور/PDF، وبث رد (streaming)
//   عشان أول كلمة توصل بسرعة زي الكبار، مع احتياطي مزودين قبل أول كلمة.
// - تحقق جلسة Supabase عند إعدادها، حد معدل، رفض أصول غريبة،
//   وسجل استخدام بلا محتوى. المفاتيح من متغيرات البيئة فقط.
"use strict";
const core = require("./_lib/core");
const web = require("./_lib/web");
const search = require("./_lib/search");
const media = require("./_lib/media");

// قراءة بث SSE من المزود وتحويله لنصوص جزئية.
async function readSse(response, extract, onDelta) {
  if (!response.body || typeof response.body.getReader !== "function") {
    throw new Error("stream unsupported");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "", full = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      let parsed;
      try { parsed = JSON.parse(payload); } catch (e) { continue; }
      const text = extract(parsed);
      if (text) { full += text; if (onDelta) onDelta(text); }
    }
  }
  return full;
}

async function callGemini(key, system, messages, attachments, onDelta) {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const lastUserIdx = messages.map(m => m.role).lastIndexOf("user");
  const contents = messages.map((m, i) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: i === lastUserIdx && attachments.length
      ? media.geminiParts(m.content, attachments)
      : [{ text: m.content }]
  }));
  const streaming = typeof onDelta === "function";
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" + model +
    (streaming ? ":streamGenerateContent?alt=sse" : ":generateContent");
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents })
  });
  if (!r.ok) throw new Error("gemini " + r.status);
  const extract = d => (d.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
  const text = streaming ? await readSse(r, extract, onDelta) : extract(await r.json());
  if (!text) throw new Error("gemini empty");
  return text;
}

async function callOpenAICompatible(url, key, model, system, messages, attachments, onDelta) {
  const lastUserIdx = messages.map(m => m.role).lastIndexOf("user");
  const msgs = messages.map((m, i) => ({
    role: m.role,
    content: i === lastUserIdx && attachments.length
      ? media.openAiContent(m.content, attachments)
      : m.content
  }));
  const streaming = typeof onDelta === "function";
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
    body: JSON.stringify({ model, messages: [{ role: "system", content: system }, ...msgs], stream: streaming })
  });
  if (!r.ok) throw new Error(url + " " + r.status);
  const extract = d => d.choices?.[0]?.delta?.content || d.choices?.[0]?.message?.content || "";
  const text = streaming ? await readSse(r, extract, onDelta) : extract(await r.json());
  if (!text) throw new Error("empty reply");
  return text;
}

// نماذج رؤية مجانية عند وجود صورة؛ PDF عند Gemini بس.
const PROVIDERS = [
  { name: "gemini", env: "GEMINI_API_KEY",
    call: (k, s, m, a, d) => callGemini(k, s, m, a, d) },
  { name: "groq", env: "GROQ_API_KEY",
    call: (k, s, m, a, d) => callOpenAICompatible("https://api.groq.com/openai/v1/chat/completions", k,
      a.length ? (process.env.GROQ_VISION_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct")
               : (process.env.GROQ_MODEL || "openai/gpt-oss-120b"), s, m, a, d) },
  { name: "openrouter", env: "OPENROUTER_API_KEY",
    call: (k, s, m, a, d) => callOpenAICompatible("https://openrouter.ai/api/v1/chat/completions", k,
      a.length ? (process.env.OPENROUTER_VISION_MODEL || "meta-llama/llama-3.2-11b-vision-instruct:free")
               : (process.env.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct:free"), s, m, a, d) },
  { name: "nvidia", env: "NVIDIA_API_KEY",
    call: (k, s, m, a, d) => callOpenAICompatible("https://integrate.api.nvidia.com/v1/chat/completions", k,
      a.length ? (process.env.NVIDIA_VISION_MODEL || "meta/llama-3.2-11b-vision-instruct")
               : (process.env.NVIDIA_MODEL || "meta/llama-3.3-70b-instruct"), s, m, a, d) }
];

async function handler(req, res) {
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

  const mediaCheck = media.cleanAttachments(body);
  if (!mediaCheck.ok) return res.status(400).json({ error: mediaCheck.error });
  const attachments = mediaCheck.attachments;

  // برومبت النظام خادمي فقط — body.system لا يُقرأ أصلاً.
  const { system, skillId, taskId } = core.buildSystem(body);

  const available = PROVIDERS.filter(p => process.env[p.env]);
  if (!available.length) return res.status(503).json({ error: "setup" });

  // تصفح روابط + بحث ويب بالتوازي: رابط في الرسالة يتصفح، وقصد بحث أو
  // معلومة حديثة يبحث. بلا رابط ولا بحث لا تكلفة ولا تأخير.
  const [browsedLinks, searched] = await Promise.all([
    web.browseLatest(clean),
    taskId ? Promise.resolve({ block: "", sources: [] }) : search.searchLatest(clean)
  ]);
  const browsed = {
    block: (browsedLinks.block || "") + (searched.block || ""),
    sources: [...(browsedLinks.sources || []), ...(searched.sources || [])]
  };
  const lastUserIdx = clean.map(m => m.role).lastIndexOf("user");
  const enriched = browsed.block && lastUserIdx >= 0
    ? clean.map((m, i) => i === lastUserIdx ? { ...m, content: m.content + browsed.block } : m)
    : clean;

  // PDF لا يقرأه غير Gemini: لو وصل لمزود تاني نقولها صراحة في النص.
  const forProvider = p => {
    if (p.name === "gemini" || !media.hasPdf(attachments)) return enriched;
    return enriched.map((m, i) => i === lastUserIdx
      ? { ...m, content: m.content + "\n\n[فيه ملف PDF مرفق لا تستطيع قراءته هنا؛ قل باختصار إن قراءة PDF غير متاحة الآن واطلب لقطة أو نصاً، بلا اختراع محتواه.]" }
      : m);
  };

  const wantStream = body.stream === true && typeof res.writeHead === "function" &&
    typeof res.write === "function";
  let lastError = null;

  if (!wantStream) {
    for (const p of available) {
      try {
        const reply = await p.call(process.env[p.env], system, forProvider(p), attachments, null);
        core.logUsage({ userId: session.user && session.user.id, provider: p.name, skillId, taskId, ok: true });
        return res.status(200).json({ reply, provider: p.name, sources: browsed.sources });
      } catch (e) { lastError = e; /* جرّب المزود اللي بعده */ }
    }
    core.logUsage({ userId: session.user && session.user.id, provider: null, skillId, taskId, ok: false });
    return res.status(502).json({ error: "providers_failed", detail: String(lastError && lastError.message || "") });
  }

  // بث: أول كلمة توصل على طول. الاحتياطي يشتغل قبل أول كلمة؛
  // لو الانقطاع بعد بداية الرد نبعت خطأ والعميل يحتفظ باللي وصله.
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no"
  });
  const send = obj => res.write("data: " + JSON.stringify(obj) + "\n\n");
  for (const p of available) {
    let sentAny = false;
    try {
      const reply = await p.call(process.env[p.env], system, forProvider(p), attachments,
        text => { sentAny = true; send({ type: "delta", text }); });
      core.logUsage({ userId: session.user && session.user.id, provider: p.name, skillId, taskId, ok: true });
      send({ type: "done", reply, provider: p.name, sources: browsed.sources });
      return res.end();
    } catch (e) {
      lastError = e;
      if (sentAny) {
        core.logUsage({ userId: session.user && session.user.id, provider: p.name, skillId, taskId, ok: false });
        send({ type: "error", error: "stream_interrupted", sources: browsed.sources });
        return res.end();
      }
      /* لسه ما وصلش حاجة: جرّب المزود اللي بعده */
    }
  }
  core.logUsage({ userId: session.user && session.user.id, provider: null, skillId, taskId, ok: false });
  send({ type: "error", error: "providers_failed" });
  return res.end();
}

module.exports = handler;
module.exports._test = { readSse, PROVIDERS };
