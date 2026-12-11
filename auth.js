// Astra — حسابات خادمية عبر Supabase Auth (REST مباشرة، بلا مكتبات).
// - الإعداد العام في config.js: supabaseUrl + supabaseAnonKey (قيم عامة،
//   الحماية بـRLS على الخادم). مفتاح service_role لا يصل هنا أبداً.
// - الجلسة تُحفظ في متصفح المستخدم (نفس سلوك مكتبة Supabase الرسمية)
//   وتُجدَّد تلقائياً؛ تسجيل الخروج يمسحها.
// - من غير إعداد Supabase: كل الدوال ترجع «غير معدّ» والواجهة تكمل
//   بالوضع المحلي الحالي من غير ما تتكسر.
(function (global) {
  "use strict";

  var SESSION_KEY = "astra_supabase_session";

  function config() {
    var c = global.ASTRA_CONFIG || {};
    return {
      url: String(c.supabaseUrl || "").replace(/\/$/, ""),
      anonKey: String(c.supabaseAnonKey || "")
    };
  }
  function configured() {
    var c = config();
    return Boolean(c.url && c.anonKey);
  }

  function store() {
    try { return global.localStorage || null; } catch (e) { return null; }
  }
  function loadSession() {
    var s = store();
    if (!s) return null;
    try { return JSON.parse(s.getItem(SESSION_KEY) || "null"); } catch (e) { return null; }
  }
  function saveSession(session) {
    var s = store();
    if (!s) return;
    if (session) s.setItem(SESSION_KEY, JSON.stringify(session));
    else s.removeItem(SESSION_KEY);
  }

  function request(path, init) {
    var c = config();
    init = init || {};
    init.headers = Object.assign({
      "Content-Type": "application/json",
      apikey: c.anonKey
    }, init.headers || {});
    return fetch(c.url + path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) {
          var err = new Error(data.msg || data.message || data.error_description ||
            data.error || ("Supabase " + r.status));
          err.status = r.status;
          err.data = data;
          throw err;
        }
        return data;
      });
    });
  }

  function normalizeSession(data) {
    if (!data || !data.access_token) return null;
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token || null,
      expires_at: data.expires_at ||
        Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      user: data.user ? { id: data.user.id, email: data.user.email || null } : null
    };
  }

  function signUp(email, password) {
    return request("/auth/v1/signup", {
      method: "POST",
      body: JSON.stringify({ email: email, password: password })
    }).then(function (data) {
      var session = normalizeSession(data);
      if (session) saveSession(session);
      // لو تأكيد الإيميل مفعّل في Supabase، مفيش جلسة لحد ما يؤكد من إيميله.
      return { session: session, needsEmailConfirm: !session };
    });
  }

  function signIn(email, password) {
    return request("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: JSON.stringify({ email: email, password: password })
    }).then(function (data) {
      var session = normalizeSession(data);
      if (!session) throw new Error("تعذر تسجيل الدخول");
      saveSession(session);
      return session;
    });
  }

  function signOut() {
    var session = loadSession();
    saveSession(null);
    if (!session || !configured()) return Promise.resolve();
    return request("/auth/v1/logout", {
      method: "POST",
      headers: { Authorization: "Bearer " + session.access_token }
    }).catch(function () {});
  }

  function refresh(session) {
    if (!session || !session.refresh_token) return Promise.resolve(null);
    return request("/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      body: JSON.stringify({ refresh_token: session.refresh_token })
    }).then(function (data) {
      var next = normalizeSession(data);
      if (next) saveSession(next);
      return next;
    }).catch(function () {
      saveSession(null);
      return null;
    });
  }

  // جلسة صالحة أو null؛ تجدد تلقائياً قبل الانتهاء بدقيقة.
  function getSession() {
    if (!configured()) return Promise.resolve(null);
    var session = loadSession();
    if (!session) return Promise.resolve(null);
    if (session.expires_at && session.expires_at * 1000 > Date.now() + 60000) {
      return Promise.resolve(session);
    }
    return refresh(session);
  }

  function authedRequest(path, init) {
    return getSession().then(function (session) {
      if (!session) throw new Error("سجّل دخولك الأول");
      init = init || {};
      init.headers = Object.assign({}, init.headers || {},
        { Authorization: "Bearer " + session.access_token });
      return request(path, init);
    });
  }

  // استبدال دعوة خادمياً: الحد والعدّ عند الداعي على الخادم.
  function redeemInvite(code, displayName) {
    return authedRequest("/rest/v1/rpc/redeem_invite", {
      method: "POST",
      body: JSON.stringify({ p_code: code, p_display_name: displayName || null })
    });
  }

  function inviteStats() {
    return authedRequest("/rest/v1/rpc/my_invite_stats", {
      method: "POST", body: "{}"
    });
  }

  function loadMemory() {
    return authedRequest("/rest/v1/memory?select=enabled,name,job,preferences", {})
      .then(function (rows) { return rows && rows[0] ? rows[0] : null; });
  }

  function saveMemory(memory) {
    return getSession().then(function (session) {
      if (!session || !session.user) throw new Error("سجّل دخولك الأول");
      return authedRequest("/rest/v1/memory", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          user_id: session.user.id,
          enabled: Boolean(memory.enabled),
          name: memory.name || null,
          job: memory.job || null,
          preferences: memory.preferences || null,
          updated_at: new Date().toISOString()
        })
      });
    });
  }

  function clearMemory() {
    return getSession().then(function (session) {
      if (!session || !session.user) return null;
      return authedRequest("/rest/v1/memory?user_id=eq." + encodeURIComponent(session.user.id), {
        method: "DELETE", headers: { Prefer: "return=minimal" }
      });
    });
  }

  // مزامنة موافقة/قرار/نشاط لخادم Astra (التنفيذ نفسه مش هنا).
  function syncToolEvent(payload) {
    return getSession().then(function (session) {
      if (!session) return null;
      return fetch("/api/tools", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + session.access_token
        },
        body: JSON.stringify(payload)
      }).catch(function () { return null; });
    });
  }

  var api = {
    configured: configured, signUp: signUp, signIn: signIn, signOut: signOut,
    getSession: getSession, redeemInvite: redeemInvite, inviteStats: inviteStats,
    loadMemory: loadMemory, saveMemory: saveMemory, clearMemory: clearMemory,
    syncToolEvent: syncToolEvent,
    // للاختبار
    _normalizeSession: normalizeSession, _loadSession: loadSession, _saveSession: saveSession
  };
  global.AstraAuth = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
