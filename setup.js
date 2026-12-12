// Astra — فحص إعداد صاحب المشروع (Supabase + جوجل) بلا عرض أي سر.
// يتحقق من شكل القيم العامة في config.js فقط، ويرفض صراحة لو اتحط
// مفتاح سري (service_role / Client Secret) بالغلط في ملف عام.
(function (global) {
  "use strict";

  function jwtRole(token) {
    var parts = String(token || "").split(".");
    if (parts.length !== 3) return null;
    try {
      var b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4) b64 += "=";
      var json = typeof atob === "function"
        ? decodeURIComponent(escape(atob(b64)))
        : Buffer.from(b64, "base64").toString("utf8");
      return JSON.parse(json).role || null;
    } catch (e) { return null; }
  }

  // كل فحص: { id, ok, label, hint } — ok=null يعني لسه مش معدّ.
  function checkConfig(cfg) {
    cfg = cfg || {};
    var out = [];

    var gid = String(cfg.googleClientId || "").trim();
    out.push({
      id: "googleClientId",
      ok: !gid ? null : /\.apps\.googleusercontent\.com$/.test(gid),
      label: "Google Client ID",
      hint: !gid ? "لسه فاضي — حطه في config.js (قيمة عامة)."
        : (/\.apps\.googleusercontent\.com$/.test(gid)
          ? "شكله صح."
          : "شكله غلط: لازم ينتهي بـ .apps.googleusercontent.com — ومتحطش Client Secret هنا أبداً.")
    });

    var url = String(cfg.supabaseUrl || "").trim().replace(/\/$/, "");
    var urlOk = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url);
    out.push({
      id: "supabaseUrl",
      ok: !url ? null : urlOk,
      label: "Supabase Project URL",
      hint: !url ? "لسه فاضي — حطه في config.js."
        : (urlOk ? "شكله صح." : "شكله غلط: المطلوب https://xxxx.supabase.co من غير مسار بعده.")
    });

    var anon = String(cfg.supabaseAnonKey || "").trim();
    var role = jwtRole(anon);
    var anonOk = Boolean(anon) && role !== "service_role" &&
      (role === "anon" || /^sb_publishable_/.test(anon));
    out.push({
      id: "supabaseAnonKey",
      ok: !anon ? null : anonOk,
      label: "Supabase anon / publishable key",
      hint: !anon ? "لسه فاضي — حطه في config.js (قيمة عامة، الحماية بـRLS)."
        : (role === "service_role"
          ? "خطر: ده مفتاح service_role السري! شيله من config.js فوراً وحطه في متغيرات Vercel بس، ولو اتنشر غيّره من Supabase."
          : (anonOk ? "شكله صح ومش مفتاح سري."
            : "شكله مش مفتاح anon/publishable معروف — راجع النسخ من Project Settings ← API."))
    });

    return out;
  }

  // فحص حي اختياري: صحة Supabase Auth ووجود المخطط، بالمفتاح العام بس.
  // لا يرسل ولا يعرض أي سر، ولا يقرأ بيانات أي مستخدم.
  function probeSupabase(cfg, fetchFn) {
    var f = fetchFn || (typeof fetch === "function" ? fetch : null);
    var url = String((cfg || {}).supabaseUrl || "").trim().replace(/\/$/, "");
    var anon = String((cfg || {}).supabaseAnonKey || "").trim();
    if (!f || !url || !anon) return Promise.resolve({ ok: null, hint: "الإعداد ناقص، مفيش فحص حي." });
    var headers = { apikey: anon, Authorization: "Bearer " + anon };
    return f(url + "/auth/v1/health", { headers: headers }).then(function (r) {
      if (!r.ok) return { ok: false, hint: "Supabase Auth رد بـ" + r.status + " — راجع الرابط والمفتاح العام." };
      // دالة المخطط للمستخدمين المسجلين بس: 401/403 = المخطط موجود،
      // 404 = schema.sql لسه ما اتشغلش.
      return f(url + "/rest/v1/rpc/my_invite_stats", {
        method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, headers),
        body: "{}"
      }).then(function (r2) {
        if (r2.status === 404) return { ok: false, hint: "المشروع شغال بس المخطط ناقص: شغّل supabase/schema.sql في SQL Editor مرة واحدة." };
        if (r2.status === 401 || r2.status === 403 || r2.ok) {
          return { ok: true, hint: "Supabase شغال والمخطط موجود." };
        }
        return { ok: false, hint: "رد غير متوقع من Supabase (" + r2.status + ") — راجع تشغيل schema.sql." };
      });
    }).catch(function () {
      return { ok: false, hint: "تعذر الوصول لـSupabase — راجع الرابط والنت." };
    });
  }

  var api = { checkConfig: checkConfig, probeSupabase: probeSupabase, _jwtRole: jwtRole };
  global.AstraSetup = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
