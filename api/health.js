// Astra — حالة الإعداد خادمياً: نعم/لا فقط، بلا أي قيمة سرية أو جزئية.
// صاحب المشروع يفتح /api/health بعد الإعداد ويتأكد إن كل حاجة معدّة.
"use strict";

function setupStatus(env) {
  env = env || {};
  var providers = {
    gemini: Boolean(env.GEMINI_API_KEY),
    groq: Boolean(env.GROQ_API_KEY),
    openrouter: Boolean(env.OPENROUTER_API_KEY),
    nvidia: Boolean(env.NVIDIA_API_KEY)
  };
  var supabase = {
    url: Boolean(env.SUPABASE_URL),
    anonKey: Boolean(env.SUPABASE_ANON_KEY),
    serviceRoleKey: Boolean(env.SUPABASE_SERVICE_ROLE_KEY)
  };
  return {
    ok: true,
    providers: providers,
    anyProvider: Object.keys(providers).some(function (k) { return providers[k]; }),
    supabase: supabase,
    supabaseReady: supabase.url && supabase.anonKey && supabase.serviceRoleKey,
    requireAuth: env.ASTRA_REQUIRE_AUTH === "1"
  };
}

module.exports = async (req, res) => {
  if (req.method !== "GET") return res.status(405).json({ error: "method" });
  return res.status(200).json(setupStatus(process.env));
};
module.exports.setupStatus = setupStatus;
