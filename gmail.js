// Astra — ربط الإيميل بجوجل (Gmail) من جهة العميل عبر OAuth.
// القواعد الحاكمة:
// - الربط بإذن المستخدم من نافذة جوجل الرسمية، وبأقل صلاحيات لازمة:
//   قراءة الرسائل (gmail.readonly) وإرسال رد (gmail.send).
// - رمز الوصول (access token) يعيش في ذاكرة الصفحة فقط: لا يُحفظ في
//   localStorage ولا يُرسل لخادم Astra، والفصل يلغيه عند جوجل.
// - لا إرسال أبداً إلا بموافقة صريحة على كل رد بعينه: المسودة تُعرض
//   كاملة (لمن/العنوان/النص) والمستخدم يضغط «أوافق وأرسل»،
//   والموافقة مربوطة ببصمة نص المسودة، فأي تعديل بعدها يلغيها.
// - محتوى الإيميل لا يغادر المتصفح إلا إذا ضغط المستخدم «جهّز رد»،
//   وساعتها يروح لمزود الذكاء الاصطناعي لصياغة المسودة فقط.
(function (global) {
  "use strict";

  var GMAIL_SCOPES = [
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/gmail.send"
  ].join(" ");
  var API_BASE = "https://gmail.googleapis.com/gmail/v1/users/me";

  // ---------- أدوات نقية (قابلة للاختبار) ----------
  function stripHeaderInjection(value) {
    return String(value == null ? "" : value).replace(/[\r\n]+/g, " ").trim();
  }

  function decodeBase64Url(data) {
    if (!data) return "";
    var b64 = String(data).replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    if (typeof Buffer !== "undefined") return Buffer.from(b64, "base64").toString("utf8");
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  }

  function encodeBase64Url(text) {
    var str = String(text == null ? "" : text);
    if (typeof Buffer !== "undefined") {
      return Buffer.from(str, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }
    var bytes = new TextEncoder().encode(str);
    var bin = "";
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function encodeHeaderWord(value) {
    var v = stripHeaderInjection(value);
    if (/^[\x20-\x7E]*$/.test(v)) return v;
    return "=?UTF-8?B?" + encodeBase64Url(v).replace(/-/g, "+").replace(/_/g, "/") + "?=";
  }

  function headerMap(payload) {
    var map = {};
    var headers = (payload && payload.headers) || [];
    headers.forEach(function (h) {
      if (h && h.name) map[String(h.name).toLowerCase()] = h.value || "";
    });
    return map;
  }

  function stripHtml(html) {
    return String(html || "")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;/g, "'")
      .replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  }

  function extractBody(payload) {
    if (!payload) return "";
    var plain = "", html = "";
    (function walk(part) {
      if (!part) return;
      var mime = String(part.mimeType || "").toLowerCase();
      var data = part.body && part.body.data;
      if (data && mime === "text/plain" && !plain) plain = decodeBase64Url(data);
      else if (data && mime === "text/html" && !html) html = decodeBase64Url(data);
      (part.parts || []).forEach(walk);
    })(payload);
    return (plain || stripHtml(html)).trim();
  }

  function parseMessage(msg) {
    var h = headerMap(msg && msg.payload);
    return {
      id: (msg && msg.id) || "",
      threadId: (msg && msg.threadId) || "",
      from: h.from || "",
      to: h.to || "",
      subject: h.subject || "(بدون عنوان)",
      date: h.date || "",
      snippet: (msg && msg.snippet) || "",
      body: extractBody(msg && msg.payload),
      messageId: h["message-id"] || "",
      references: h.references || ""
    };
  }

  function extractEmailAddress(from) {
    var v = stripHeaderInjection(from);
    var m = v.match(/<([^<>@\s]+@[^<>@\s]+)>/);
    if (m) return m[1];
    m = v.match(/[^\s<>]+@[^\s<>]+/);
    return m ? m[0] : "";
  }

  function replySubject(subject) {
    var s = stripHeaderInjection(subject) || "(بدون عنوان)";
    return /^re\s*:/i.test(s) ? s : "Re: " + s;
  }

  function buildRawReply(draft) {
    var to = stripHeaderInjection(draft.to);
    if (!/^[^\s<>]+@[^\s<>]+$/.test(to)) throw new Error("عنوان المستلم غير صالح");
    var body = String(draft.body || "").trim();
    if (!body) throw new Error("نص الرد فاضي");
    var lines = [
      "To: " + to,
      "Subject: " + encodeHeaderWord(draft.subject),
      "MIME-Version: 1.0",
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: base64"
    ];
    var inReplyTo = stripHeaderInjection(draft.inReplyTo);
    if (inReplyTo) lines.push("In-Reply-To: " + inReplyTo);
    var references = stripHeaderInjection(draft.references || inReplyTo);
    if (references) lines.push("References: " + references);
    var bodyB64 = encodeBase64Url(body).replace(/-/g, "+").replace(/_/g, "/");
    var wrapped = bodyB64.replace(/(.{76})/g, "$1\r\n");
    return encodeBase64Url(lines.join("\r\n") + "\r\n\r\n" + wrapped);
  }

  // بصمة بسيطة تربط الموافقة بنص المسودة نفسه (ليست أداة أمان تشفيرية؛
  // الغرض منع الإرسال بعد تعديل لم يراجعه المستخدم).
  function draftFingerprint(draft) {
    var s = [draft.to, draft.subject, draft.body, draft.threadId || ""].join("\n");
    var hash = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      hash ^= s.charCodeAt(i);
      hash = (hash * 0x01000193) >>> 0;
    }
    return "fp-" + hash.toString(16) + "-" + s.length;
  }

  function createApproval(draft) {
    return { approved: true, fingerprint: draftFingerprint(draft), at: new Date().toISOString() };
  }

  function assertApproval(draft, approval) {
    if (!approval || approval.approved !== true) {
      throw new Error("لا إرسال من غير موافقة صريحة على هذا الرد");
    }
    if (approval.fingerprint !== draftFingerprint(draft)) {
      throw new Error("المسودة اتعدلت بعد الموافقة؛ راجعها ووافق من جديد");
    }
  }

  // ---------- عميل Gmail API ----------
  function GmailClient(options) {
    options = options || {};
    this.getToken = options.getToken;
    this.fetchFn = options.fetchFn || (typeof fetch !== "undefined" ? fetch.bind(global) : null);
  }
  GmailClient.prototype.request = function (path, init) {
    var token = this.getToken && this.getToken();
    if (!token) return Promise.reject(new Error("الإيميل غير مربوط"));
    init = init || {};
    init.headers = Object.assign({}, init.headers || {}, { Authorization: "Bearer " + token });
    return this.fetchFn(API_BASE + path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) {
          var err = new Error((data.error && data.error.message) || ("Gmail " + r.status));
          err.status = r.status;
          throw err;
        }
        return data;
      });
    });
  };
  GmailClient.prototype.profile = function () { return this.request("/profile"); };
  GmailClient.prototype.listLatest = function (limit) {
    var self = this;
    var max = Math.min(20, Math.max(1, limit || 10));
    return this.request("/messages?maxResults=" + max + "&q=" + encodeURIComponent("in:inbox"))
      .then(function (data) {
        var ids = (data.messages || []).map(function (m) { return m.id; });
        return Promise.all(ids.map(function (id) {
          return self.request("/messages/" + encodeURIComponent(id) + "?format=full").then(parseMessage);
        }));
      });
  };
  // الإرسال الوحيد في الملف كله، ومحروس بالموافقة الصريحة على المسودة نفسها.
  GmailClient.prototype.sendReply = function (draft, approval) {
    assertApproval(draft, approval);
    return this.request("/messages/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raw: buildRawReply(draft), threadId: draft.threadId || undefined })
    });
  };

  var api = {
    GMAIL_SCOPES: GMAIL_SCOPES,
    decodeBase64Url: decodeBase64Url,
    encodeBase64Url: encodeBase64Url,
    extractBody: extractBody,
    parseMessage: parseMessage,
    extractEmailAddress: extractEmailAddress,
    replySubject: replySubject,
    buildRawReply: buildRawReply,
    draftFingerprint: draftFingerprint,
    createApproval: createApproval,
    assertApproval: assertApproval,
    GmailClient: GmailClient
  };
  global.AstraGmail = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  // ---------- واجهة المتصفح ----------
  if (typeof document === "undefined") return;

  var accessToken = null; // ذاكرة الصفحة فقط — لا يُحفظ أبداً
  var accessTokenExpiresAt = 0;
  var renewTimer = null;
  var needsReconnect = false;
  var tokenClient = null;
  var connectedEmail = "";
  var messages = [];
  var selected = null;
  var reviewedDraft = null;

  function $(id) { return document.getElementById(id); }
  function clientId() {
    var configured = (global.ASTRA_CONFIG && global.ASTRA_CONFIG.googleClientId) || "";
    return configured.trim() || (localStorage.getItem("astra_google_client_id") || "").trim();
  }
  var client = new GmailClient({ getToken: function () { return accessToken; } });

  function setStatus(text) { var el = $("gmailStatus"); if (el) el.textContent = text; }
  function setNote(text) { var el = $("gmailNote"); if (el) el.textContent = text || ""; }

  function renderState() {
    var status = $("gmailConnStatus");
    var connectBtn = $("gmailConnectBtn"), disconnectBtn = $("gmailDisconnectBtn");
    var refreshBtn = $("gmailRefreshBtn"), setupBox = $("gmailSetup");
    var hasId = !!clientId();
    if (setupBox) setupBox.hidden = hasId;
    if (status) status.textContent = accessToken ? "مربوط"
      : needsReconnect ? "يحتاج إعادة ربط" : "غير مربوط";
    if (connectBtn) {
      connectBtn.hidden = !!accessToken;
      connectBtn.disabled = !hasId;
      connectBtn.textContent = hasId
        ? (needsReconnect ? "أعد ربط Gmail بجوجل" : "اربط بجوجل")
        : "الربط لسه في الإعداد";
    }
    if (disconnectBtn) disconnectBtn.hidden = !accessToken;
    if (refreshBtn) refreshBtn.hidden = !accessToken;
    if (!accessToken) setStatus(hasId
      ? "اربط إيميلك. أجهّز الرد، والإرسال بموافقتك."
      : "الربط لسه في الإعداد.");
  }

  function waitForGoogle(tries) {
    return new Promise(function (resolve, reject) {
      (function check(n) {
        if (global.google && global.google.accounts && global.google.accounts.oauth2) return resolve();
        if (n <= 0) return reject(new Error("مكتبة جوجل ما اتحملتش؛ اتأكد من النت وجرّب تاني"));
        setTimeout(function () { check(n - 1); }, 300);
      })(tries || 20);
    });
  }

  function scheduleRenewal() {
    if (renewTimer) clearTimeout(renewTimer);
    if (!accessToken || !accessTokenExpiresAt) return;
    var delay = Math.max(1000, accessTokenExpiresAt - Date.now() - 90000);
    renewTimer = setTimeout(function () { connect(true); },
      Math.min(delay, 2147483647));
  }
  function expire() {
    accessToken = null;
    accessTokenExpiresAt = 0;
    needsReconnect = true;
    messages = []; selected = null; reviewedDraft = null;
    renderList(); renderDetail(); renderState();
    setNote("انتهى ربط Gmail؛ أعد الربط.");
  }
  function connect(silent) {
    var id = clientId();
    if (!id) { renderState(); return; }
    if (!silent) setNote("بنفتح جوجل…");
    waitForGoogle().then(function () {
      tokenClient = global.google.accounts.oauth2.initTokenClient({
        client_id: id,
        scope: GMAIL_SCOPES,
        callback: function (resp) {
          if (!resp || resp.error || !resp.access_token) {
            if (silent) expire();
            else setNote("الربط ما كملش. جرّب تاني.");
            return;
          }
          var scopes = String(resp.scope || "").split(/\s+/);
          var required = GMAIL_SCOPES.split(/\s+/);
          if (required.some(function (scope) { return scopes.indexOf(scope) < 0; })) {
            if (silent) expire();
            else setNote("صلاحيات Gmail المطلوبة غير ممنوحة.");
            return;
          }
          accessToken = resp.access_token;
          accessTokenExpiresAt = Date.now() +
            Math.max(0, Number(resp.expires_in) || 3600) * 1000;
          needsReconnect = false;
          scheduleRenewal();
          renderState();
          client.profile().then(function (p) {
            connectedEmail = p.emailAddress || "";
            setStatus("مربوط: " + connectedEmail);
          }).catch(function () { setStatus("مربوط ✓"); })
            .then(function () { if (!silent) loadLatest(); });
        },
        error_callback: function () {
          if (silent) expire();
          else setNote("الربط ما كملش.");
        }
      });
      tokenClient.requestAccessToken({ prompt: silent ? "" : "consent" });
    }).catch(function (e) {
      if (silent) expire();
      else setNote(e.message);
    });
  }

  function disconnect() {
    var token = accessToken;
    if (renewTimer) clearTimeout(renewTimer);
    accessToken = null; accessTokenExpiresAt = 0; needsReconnect = false;
    connectedEmail = ""; messages = []; selected = null; reviewedDraft = null;
    renderList(); renderDetail(); renderState();
    setNote("اتفصل ✓ فصل جوجل قد يفصل باقي خدمات جوجل.");
    if (token && global.google && global.google.accounts && global.google.accounts.oauth2) {
      global.google.accounts.oauth2.revoke(token, function () {});
    }
    if (typeof global.dispatchEvent === "function" &&
        typeof CustomEvent !== "undefined") {
      global.dispatchEvent(new CustomEvent("astra-google-revoked"));
    }
  }
  if (typeof global.addEventListener === "function") {
    global.addEventListener("astra-google-revoked", function () {
      if (!accessToken) return;
      if (renewTimer) clearTimeout(renewTimer);
      accessToken = null; accessTokenExpiresAt = 0; needsReconnect = true;
      messages = []; selected = null; reviewedDraft = null;
      renderList(); renderDetail(); renderState();
    });
  }

  function handleApiError(e) {
    if (e && (e.status === 401 || e.status === 403)) {
      expire();
      setNote("الجلسة انتهت. اربط من جديد.");
    } else {
      setNote("حصلت مشكلة. جرّب تاني.");
    }
  }

  function loadLatest() {
    if (!accessToken) return;
    setNote("بنجيب الرسائل…");
    client.listLatest(10).then(function (list) {
      messages = list;
      setNote(list.length ? "اختار رسالة." : "مفيش رسائل.");
      renderList();
    }).catch(handleApiError);
  }

  function renderList() {
    var box = $("gmailList");
    if (!box) return;
    box.innerHTML = "";
    messages.forEach(function (m) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "gmail-item";
      var from = document.createElement("strong"); from.textContent = m.from || "(مرسل غير معروف)";
      var subject = document.createElement("span"); subject.textContent = m.subject;
      var snippet = document.createElement("small"); snippet.textContent = m.snippet || "";
      b.append(from, subject, snippet);
      b.onclick = function () { selected = m; reviewedDraft = null; renderDetail(); };
      box.appendChild(b);
    });
  }

  function currentDraft() {
    if (!selected) return null;
    return {
      to: extractEmailAddress(selected.from),
      subject: replySubject(selected.subject),
      body: ($("gmailDraft") ? $("gmailDraft").value : "").trim(),
      threadId: selected.threadId,
      inReplyTo: selected.messageId,
      references: selected.references || selected.messageId
    };
  }

  function renderDetail() {
    var box = $("gmailDetail");
    if (!box) return;
    box.hidden = !selected;
    var review = $("gmailReview");
    if (review) review.hidden = true;
    if (!selected) return;
    $("gmailFrom").textContent = "من: " + (selected.from || "");
    $("gmailSubject").textContent = "العنوان: " + selected.subject;
    $("gmailDate").textContent = selected.date ? "التاريخ: " + selected.date : "";
    $("gmailBody").textContent = selected.body || selected.snippet || "(مفيش نص في الرسالة)";
    $("gmailDraft").value = "";
    $("gmailHint").value = "";
    setNote("");
  }

  function prepareReply() {
    if (!selected) return;
    var btn = $("gmailPrepareBtn");
    btn.disabled = true;
    setNote("بنجهّز الرد…");
    var hint = $("gmailHint").value.trim();
    // برومبت النظام خادمي فقط: نطلب المهمة بالاسم، لا بنص برومبت من العميل.
    var content = "جهّز مسودة رد على الإيميل ده.\nمن: " + selected.from +
      "\nالعنوان: " + selected.subject + "\n\n" + (selected.body || selected.snippet).slice(0, 3200) +
      (hint ? "\n\nالمستخدم عاوز الرد يقول: " + hint.slice(0, 500) : "");
    var sessionPromise = global.AstraAuth ? global.AstraAuth.getSession() : Promise.resolve(null);
    sessionPromise.then(function (session) {
      var headers = { "Content-Type": "application/json" };
      if (session) headers.Authorization = "Bearer " + session.access_token;
      return fetch("/api/chat", {
        method: "POST",
        headers: headers,
        body: JSON.stringify({ task: "gmail-draft", messages: [{ role: "user", content: content }] })
      });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok || !data.reply) throw new Error(data.error || "تعذر تجهيز المسودة");
        $("gmailDraft").value = data.reply.trim();
        reviewedDraft = null;
        $("gmailReview").hidden = true;
        setNote("الرد جاهز. راجع ووافق قبل الإرسال.");
      });
    }).catch(function (e) {
      setNote("تعذر تجهيز الرد. اكتبه بنفسك.");
    }).then(function () { btn.disabled = false; });
  }

  function reviewReply() {
    var draft = currentDraft();
    if (!draft) return;
    if (!draft.to) { setNote("عنوان المرسل مش واضح."); return; }
    if (!draft.body) { setNote("اكتب الرد الأول."); return; }
    reviewedDraft = draft;
    $("gmailReviewTo").textContent = "هيتبعت إلى: " + draft.to;
    $("gmailReviewSubject").textContent = "العنوان: " + draft.subject;
    $("gmailReviewBody").textContent = draft.body;
    $("gmailReview").hidden = false;
    setNote("راجع ووافق عشان يتبعت.");
  }

  function approveAndSend() {
    if (!reviewedDraft) return;
    var now = currentDraft();
    // أي تعديل بعد المراجعة يلغيها: لازم مراجعة وموافقة جديدتين.
    if (!now || draftFingerprint(now) !== draftFingerprint(reviewedDraft)) {
      reviewedDraft = null;
      $("gmailReview").hidden = true;
      setNote("عدّلت الرد. راجع من جديد.");
      return;
    }
    var btn = $("gmailSendBtn");
    btn.disabled = true;
    // الموافقة الصريحة على هذا الرد بعينه، مربوطة ببصمة نصه، وتمر عبر
    // محرك الأدوات ومركز الموافقات وسجل النشاط قبل أي إرسال.
    var approval = createApproval(reviewedDraft);
    var summary = "إرسال رد إيميل إلى " + reviewedDraft.to + " — " + reviewedDraft.subject;
    if (global.AstraTools && global.AstraToolEngine) {
      try {
        var req = global.AstraToolEngine.requestApproval("gmail.send_reply", summary, reviewedDraft);
        global.AstraToolEngine.decide(req.id, true);
        global.AstraToolEngine.assertExecutable("gmail.send_reply", req, reviewedDraft);
        if (global.AstraAuth) {
          global.AstraAuth.syncToolEvent({ action: "request_approval", toolId: "gmail.send_reply", summary: summary, fingerprint: req.fingerprint });
          global.AstraAuth.syncToolEvent({ action: "decide", toolId: "gmail.send_reply", summary: summary, fingerprint: req.fingerprint, approved: true });
        }
      } catch (e) {
        btn.disabled = false;
        setNote(e.message);
        return;
      }
    }
    client.sendReply(reviewedDraft, approval).then(function () {
      if (global.AstraToolEngine) {
        global.AstraToolEngine.logActivity("tool_executed", { toolId: "gmail.send_reply", summary: summary });
        if (global.AstraAuth) global.AstraAuth.syncToolEvent({ action: "log_activity", toolId: "gmail.send_reply", type: "tool_executed", summary: summary });
      }
      reviewedDraft = null;
      $("gmailReview").hidden = true;
      $("gmailDraft").value = "";
      setNote("اتبعت ✓");
    }).catch(handleApiError).then(function () { btn.disabled = false; });
  }

  function init() {
    if (!$("gmailConnectBtn")) return;
    $("gmailConnectBtn").onclick = function () { connect(false); };
    $("gmailDisconnectBtn").onclick = disconnect;
    $("gmailRefreshBtn").onclick = loadLatest;
    $("gmailPrepareBtn").onclick = prepareReply;
    $("gmailReviewBtn").onclick = reviewReply;
    $("gmailSendBtn").onclick = approveAndSend;
    $("gmailCancelReviewBtn").onclick = function () {
      reviewedDraft = null;
      $("gmailReview").hidden = true;
      setNote("اتلغى. ما اتبعتش حاجة.");
    };
    $("gmailDraft").addEventListener("input", function () {
      if (reviewedDraft) { reviewedDraft = null; $("gmailReview").hidden = true; }
    });
    var saveIdBtn = $("gmailSaveClientIdBtn");
    if (saveIdBtn) saveIdBtn.onclick = function () {
      var v = $("gmailClientIdInput").value.trim();
      if (!/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(v)) {
        setNote("Client ID مش صحيح.");
        return;
      }
      localStorage.setItem("astra_google_client_id", v);
      renderState();
      setNote("اتحفظ ✓ اربط بجوجل.");
    };
    renderState();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(typeof window !== "undefined" ? window : globalThis);
