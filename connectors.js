// Astra — الموصلات زي المساعدين الكبار.
// كل موصل بإذن صاحبه وحده: الربط من حساب المستخدم نفسه (نافذة جوجل
// الرسمية أو توكن/رابط يلصقه بنفسه)، والأسرار تعيش في ذاكرة الصفحة فقط
// ولا تُحفظ ولا تصل لخادم Astra. أي كتابة/إرسال لا يتم إلا بعد مراجعة
// الطلب بالظبط وموافقة صريحة مربوطة ببصمته في مركز الموافقات؛ أي تعديل
// بعد المراجعة يلغيها. الموصلات «قريباً» معلنة بصراحة وبلا ادعاء تنفيذ.
(function (global) {
  "use strict";

  // سجل الموصلات: حالة كل موصل وصلاحياته في صورة واحدة نظيفة.
  var CONNECTORS = [
    { id: "gmail", name: "الإيميل (Gmail)", status: "live",
      scopes: ["gmail.readonly", "gmail.send"], writeTool: "gmail.send_reply" },
    { id: "github", name: "GitHub", status: "live",
      scopes: ["repo"], writeTool: "github.push" },
    { id: "calendar", name: "تقويم جوجل", status: "live",
      scopes: ["calendar.events"], writeTool: "calendar.add" },
    { id: "drive", name: "Google Drive", status: "live",
      scopes: ["drive.file"], writeTool: "drive.create" },
    { id: "telegram", name: "تيليجرام (بوتك)", status: "live",
      scopes: ["bot-token"], writeTool: "telegram.send" },
    { id: "webhook", name: "ويب هوك (Discord وغيره)", status: "live",
      scopes: ["webhook-url"], writeTool: "webhook.send" },
    { id: "whatsapp", name: "واتساب", status: "soon",
      scopes: [], writeTool: null, note: "محتاج رقم مخصص ومراجعة ميتا ورسوم محادثات." },
    { id: "meta", name: "فيسبوك وإنستجرام", status: "soon",
      scopes: [], writeTool: null, note: "محتاج تطبيق ميتا ومراجعة صلاحيات النشر." }
  ];
  function connector(id) {
    for (var i = 0; i < CONNECTORS.length; i++)
      if (CONNECTORS[i].id === id) return CONNECTORS[i];
    return null;
  }

  // موافقة مربوطة ببصمة الحمولة نفسها (نفس نمط الإيميل وGitHub).
  function fingerprint(value) {
    var s = typeof value === "string" ? value : JSON.stringify(value || {});
    var hash = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      hash ^= s.charCodeAt(i);
      hash = (hash * 0x01000193) >>> 0;
    }
    return "fp-" + hash.toString(16) + "-" + s.length;
  }
  function createApproval(payload) {
    return { approved: true, fingerprint: fingerprint(payload), at: new Date().toISOString() };
  }
  function assertApproval(payload, approval) {
    if (!approval || approval.approved !== true)
      throw new Error("لا تنفيذ من غير موافقة صريحة على هذا الطلب");
    if (approval.fingerprint !== fingerprint(payload))
      throw new Error("الطلب اتعدل بعد الموافقة؛ راجعه ووافق من جديد");
  }

  function jsonRequest(fetchFn, url, init) {
    return fetchFn(url, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) {
          var msg = (data && data.error && (data.error.message || data.error.description)) ||
            (data && data.description) || ("خطأ " + r.status);
          var err = new Error(msg); err.status = r.status; throw err;
        }
        return data;
      });
    });
  }

  // ---------- تقويم جوجل ----------
  var CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events";
  function CalendarClient(options) {
    options = options || {};
    this.getToken = options.getToken;
    this.fetchFn = options.fetchFn || (typeof fetch !== "undefined" ? fetch.bind(global) : null);
  }
  CalendarClient.prototype.request = function (path, init) {
    var token = this.getToken && this.getToken();
    if (!token) return Promise.reject(new Error("التقويم غير مربوط"));
    init = init || {};
    init.headers = Object.assign({}, init.headers || {}, { Authorization: "Bearer " + token });
    return jsonRequest(this.fetchFn,
      "https://www.googleapis.com/calendar/v3/calendars/primary" + path, init);
  };
  CalendarClient.prototype.listUpcoming = function (limit, nowIso) {
    var q = "?singleEvents=true&orderBy=startTime&maxResults=" +
      Math.min(20, Math.max(1, limit || 10)) +
      "&timeMin=" + encodeURIComponent(nowIso || new Date().toISOString());
    return this.request("/events" + q).then(function (d) {
      return (d.items || []).map(function (e) {
        return { id: e.id, summary: e.summary || "(بدون عنوان)",
          start: (e.start && (e.start.dateTime || e.start.date)) || "",
          htmlLink: e.htmlLink || "" };
      });
    });
  };
  // الكتابة الوحيدة: محروسة بموافقة على الحدث بعينه.
  CalendarClient.prototype.createEvent = function (event, approval) {
    assertApproval(event, approval);
    if (!event || !String(event.summary || "").trim())
      return Promise.reject(new Error("اكتب عنوان الحدث الأول"));
    if (!event.start || !event.end || !(new Date(event.end) > new Date(event.start)))
      return Promise.reject(new Error("ميعاد الحدث مش صالح"));
    return this.request("/events", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        summary: String(event.summary).trim(),
        description: event.description || undefined,
        start: { dateTime: new Date(event.start).toISOString() },
        end: { dateTime: new Date(event.end).toISOString() }
      })
    });
  };

  // ---------- Google Drive (drive.file: ملفات Astra بس) ----------
  var DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
  function DriveClient(options) {
    options = options || {};
    this.getToken = options.getToken;
    this.fetchFn = options.fetchFn || (typeof fetch !== "undefined" ? fetch.bind(global) : null);
  }
  DriveClient.prototype.request = function (url, init) {
    var token = this.getToken && this.getToken();
    if (!token) return Promise.reject(new Error("Drive غير مربوط"));
    init = init || {};
    init.headers = Object.assign({}, init.headers || {}, { Authorization: "Bearer " + token });
    return jsonRequest(this.fetchFn, url, init);
  };
  DriveClient.prototype.listFiles = function (limit) {
    var q = "?pageSize=" + Math.min(20, Math.max(1, limit || 10)) +
      "&fields=" + encodeURIComponent("files(id,name,mimeType,modifiedTime,webViewLink)") +
      "&q=" + encodeURIComponent("trashed=false") + "&orderBy=modifiedTime desc";
    return this.request("https://www.googleapis.com/drive/v3/files" + q)
      .then(function (d) { return d.files || []; });
  };
  DriveClient.prototype.createTextFile = function (file, approval) {
    assertApproval(file, approval);
    var name = String((file && file.name) || "").trim();
    if (!name || /[\/\\]/.test(name)) return Promise.reject(new Error("اسم الملف مش صالح"));
    var boundary = "astra-" + Math.random().toString(36).slice(2);
    var body = "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
      JSON.stringify({ name: name, mimeType: "text/plain" }) +
      "\r\n--" + boundary + "\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n" +
      String(file.content || "") + "\r\n--" + boundary + "--";
    return this.request(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
      { method: "POST",
        headers: { "Content-Type": "multipart/related; boundary=" + boundary },
        body: body });
  };

  // ---------- تيليجرام (بوت المستخدم نفسه) ----------
  function validTelegramToken(t) { return /^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(String(t || "").trim()); }
  function validChatId(id) { return /^-?\d+$/.test(String(id || "").trim()) || /^@[A-Za-z0-9_]{4,}$/.test(String(id || "").trim()); }
  function TelegramClient(options) {
    options = options || {};
    this.getToken = options.getToken;
    this.fetchFn = options.fetchFn || (typeof fetch !== "undefined" ? fetch.bind(global) : null);
  }
  TelegramClient.prototype.request = function (method, payload) {
    var token = this.getToken && this.getToken();
    if (!validTelegramToken(token)) return Promise.reject(new Error("تيليجرام غير مربوط"));
    return jsonRequest(this.fetchFn, "https://api.telegram.org/bot" + token + "/" + method, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {})
    }).then(function (d) {
      if (!d.ok) throw new Error(d.description || "تيليجرام رفض الطلب");
      return d.result;
    });
  };
  TelegramClient.prototype.getMe = function () { return this.request("getMe"); };
  TelegramClient.prototype.sendMessage = function (msg, approval) {
    assertApproval(msg, approval);
    if (!validChatId(msg && msg.chatId)) return Promise.reject(new Error("معرّف المحادثة مش صالح"));
    if (!String((msg && msg.text) || "").trim()) return Promise.reject(new Error("اكتب الرسالة الأول"));
    return this.request("sendMessage", { chat_id: String(msg.chatId).trim(), text: String(msg.text) });
  };

  // ---------- ويب هوك عام (Discord/Slack/خدمة المستخدم) ----------
  function validWebhookUrl(url) {
    var u;
    try { u = new URL(String(url || "").trim()); } catch (e) { return false; }
    if (u.protocol !== "https:" || u.username || u.password) return false;
    var host = u.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return false;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      var p = host.split(".").map(Number);
      if (p[0] === 10 || p[0] === 127 || p[0] === 0 ||
          (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
          (p[0] === 192 && p[1] === 168) || (p[0] === 169 && p[1] === 254)) return false;
    }
    return host.indexOf(".") > 0;
  }
  function webhookPayload(url, text) {
    var host = "";
    try { host = new URL(url).hostname.toLowerCase(); } catch (e) {}
    if (host === "discord.com" || host === "discordapp.com") return { content: String(text) };
    if (host === "hooks.slack.com") return { text: String(text) };
    return { text: String(text), source: "Astra" };
  }
  function WebhookClient(options) {
    options = options || {};
    this.fetchFn = options.fetchFn || (typeof fetch !== "undefined" ? fetch.bind(global) : null);
  }
  WebhookClient.prototype.send = function (msg, approval) {
    assertApproval(msg, approval);
    if (!validWebhookUrl(msg && msg.url))
      return Promise.reject(new Error("رابط الويب هوك لازم يكون https عاماً"));
    if (!String((msg && msg.text) || "").trim()) return Promise.reject(new Error("اكتب الرسالة الأول"));
    var fetchFn = this.fetchFn;
    return fetchFn(String(msg.url).trim(), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(webhookPayload(msg.url, msg.text))
    }).then(function (r) {
      if (!r.ok) { var e = new Error("الويب هوك رد بخطأ " + r.status); e.status = r.status; throw e; }
      return { ok: true, status: r.status };
    });
  };

  var api = {
    CONNECTORS: CONNECTORS, connector: connector,
    fingerprint: fingerprint, createApproval: createApproval, assertApproval: assertApproval,
    CALENDAR_SCOPE: CALENDAR_SCOPE, DRIVE_SCOPE: DRIVE_SCOPE,
    CalendarClient: CalendarClient, DriveClient: DriveClient,
    TelegramClient: TelegramClient, WebhookClient: WebhookClient,
    validTelegramToken: validTelegramToken, validChatId: validChatId,
    validWebhookUrl: validWebhookUrl, webhookPayload: webhookPayload
  };
  global.AstraConnectors = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  // ---------- واجهة المتصفح ----------
  if (typeof document === "undefined") return;
  var engine = global.AstraTools ? global.AstraTools.createEngine() : null;
  function $(id) { return document.getElementById(id); }
  function note(id, text) { var el = $(id); if (el) el.textContent = text || ""; }
  function clientId() {
    var configured = (global.ASTRA_CONFIG && global.ASTRA_CONFIG.googleClientId) || "";
    return configured.trim() || (localStorage.getItem("astra_google_client_id") || "").trim();
  }
  // ملخص الموصلات: كم موصل مربوط فعلاً الآن (من حالة البطاقات نفسها).
  function updateSummary() {
    var ids = ["gmailConnStatus", "githubConnStatus", "calendarConnStatus",
      "driveConnStatus", "telegramConnStatus", "webhookConnStatus"];
    var live = 0;
    ids.forEach(function (id) {
      var el = $(id);
      if (el && el.textContent && el.textContent.indexOf("غير مربوط") < 0) live++;
    });
    var el = $("connectorsSummary");
    if (el) el.textContent = live ? live + " مربوط" : "";
  }

  // بوابة موافقة موحدة لكل كتابة: مراجعة ← موافقة صريحة ← تنفيذ ← تأكيد.
  function approvalFlow(opts) {
    var reviewed = null;
    function cancel() {
      if (engine && reviewed && reviewed.approvalId) {
        try { engine.decide(reviewed.approvalId, false); } catch (e) {}
      }
      reviewed = null;
      if ($(opts.reviewId)) $(opts.reviewId).hidden = true;
    }
    (opts.inputIds || []).forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener("input", function () {
        if (reviewed) { cancel(); note(opts.noteId, "اتعدل الطلب؛ راجعه ووافق من جديد."); }
      });
    });
    if ($(opts.reviewBtnId)) $(opts.reviewBtnId).onclick = function () {
      var payload;
      try { payload = opts.payload(); } catch (e) { note(opts.noteId, e.message); return; }
      var approvalId = null;
      if (engine) approvalId = engine.requestApproval(opts.toolId, opts.summary(payload), payload).id;
      reviewed = { payload: payload, approvalId: approvalId };
      $(opts.reviewTextId).textContent = opts.reviewText(payload);
      $(opts.reviewId).hidden = false;
      note(opts.noteId, "راجع ووافق، ومفيش تنفيذ قبل موافقتك.");
    };
    if ($(opts.cancelBtnId)) $(opts.cancelBtnId).onclick = function () {
      cancel(); note(opts.noteId, "اتلغى، ومفيش حاجة اتنفذت.");
    };
    if ($(opts.approveBtnId)) $(opts.approveBtnId).onclick = function () {
      if (!reviewed) { note(opts.noteId, "راجع الأول."); return; }
      var current;
      try { current = opts.payload(); } catch (e) { note(opts.noteId, e.message); return; }
      var approval = createApproval(reviewed.payload);
      if (engine && reviewed.approvalId) {
        var decided = engine.decide(reviewed.approvalId, true);
        try { engine.assertExecutable(opts.toolId, decided, current); }
        catch (e) { cancel(); note(opts.noteId, "الطلب اتعدل بعد المراجعة؛ راجعه ووافق من جديد."); return; }
      }
      var payload = reviewed.payload;
      reviewed = null;
      $(opts.reviewId).hidden = true;
      note(opts.noteId, "بنفّذ…");
      opts.execute(payload, approval).then(function (res) {
        if (engine) engine.logActivity(opts.toolId + "_done",
          { toolId: opts.toolId, summary: opts.doneSummary ? opts.doneSummary(res, payload) : "" });
        note(opts.noteId, opts.doneText(res, payload));
        updateSummary();
      }).catch(function (e) {
        note(opts.noteId, "التنفيذ ما كملش: " + (e.message || "خطأ غير معروف"));
      });
    };
    return { cancel: cancel };
  }

  // ربط جوجل بصلاحية واحدة لكل موصل (أقل صلاحية لازمة، بإذن صاحبه).
  function googleConnect(scope, onToken, noteId) {
    var id = clientId();
    if (!id) { note(noteId, "الربط لسه في الإعداد من صاحب المشروع."); return; }
    if (!global.google || !global.google.accounts || !global.google.accounts.oauth2) {
      note(noteId, "خدمة جوجل لسه بتحمّل؛ جرّب تاني."); return;
    }
    var tc = global.google.accounts.oauth2.initTokenClient({
      client_id: id, scope: scope,
      callback: function (resp) {
        if (resp && resp.access_token) onToken(resp.access_token);
        else note(noteId, "الربط ما كملش.");
      },
      error_callback: function () { note(noteId, "الربط ما كملش."); }
    });
    tc.requestAccessToken({ prompt: "consent" });
  }
  function googleDisconnect(token, done) {
    if (token && global.google && global.google.accounts && global.google.accounts.oauth2)
      global.google.accounts.oauth2.revoke(token, function () {});
    done();
  }

  function bindCalendar() {
    if (!$("calendarConnectBtn")) return;
    var token = "";
    var client = new CalendarClient({ getToken: function () { return token; } });
    function render() {
      $("calendarConnStatus").textContent = token ? "مربوط" : "غير مربوط";
      $("calendarConnectBtn").hidden = !!token;
      $("calendarBox").hidden = !token;
      $("calendarDisconnectBtn").hidden = !token;
      updateSummary();
    }
    $("calendarConnectBtn").onclick = function () {
      googleConnect(CALENDAR_SCOPE, function (t) {
        token = t; render(); note("calendarNote", "اتربط ✓ تقدر تشوف أحداثك وتضيف بموافقتك.");
      }, "calendarNote");
    };
    $("calendarDisconnectBtn").onclick = function () {
      googleDisconnect(token, function () { token = ""; render(); note("calendarNote", "اتفصل ✓"); });
    };
    $("calendarListBtn").onclick = function () {
      note("calendarNote", "بنقرأ…");
      client.listUpcoming(10).then(function (events) {
        $("calendarList").textContent = events.length
          ? events.map(function (e) { return "• " + e.summary + " — " + e.start; }).join("\n")
          : "مفيش أحداث جاية.";
        note("calendarNote", "");
      }).catch(function (e) { note("calendarNote", "القراءة ما كملتش: " + e.message); });
    };
    approvalFlow({
      toolId: "calendar.add", noteId: "calendarNote",
      reviewBtnId: "calendarReviewBtn", approveBtnId: "calendarApproveBtn",
      cancelBtnId: "calendarCancelBtn", reviewId: "calendarReview",
      reviewTextId: "calendarReviewText",
      inputIds: ["calendarTitle", "calendarWhen", "calendarMinutes"],
      payload: function () {
        var title = ($("calendarTitle").value || "").trim();
        var when = $("calendarWhen").value;
        var minutes = Math.max(5, parseInt($("calendarMinutes").value, 10) || 60);
        if (!title) throw new Error("اكتب عنوان الحدث الأول.");
        if (!when) throw new Error("اختار ميعاد الحدث.");
        var start = new Date(when);
        return { summary: title, start: start.toISOString(),
          end: new Date(start.getTime() + minutes * 60000).toISOString() };
      },
      summary: function (p) { return "حدث تقويم: " + p.summary; },
      reviewText: function (p) {
        return "الحدث: " + p.summary + "\nمن: " + new Date(p.start).toLocaleString() +
          "\nإلى: " + new Date(p.end).toLocaleString();
      },
      execute: function (p, approval) { return client.createEvent(p, approval); },
      doneText: function (res) { return "تم ✓ اتضاف الحدث" + (res.htmlLink ? ": " + res.htmlLink : ""); }
    });
    render();
  }

  function bindDrive() {
    if (!$("driveConnectBtn")) return;
    var token = "";
    var client = new DriveClient({ getToken: function () { return token; } });
    function render() {
      $("driveConnStatus").textContent = token ? "مربوط" : "غير مربوط";
      $("driveConnectBtn").hidden = !!token;
      $("driveBox").hidden = !token;
      $("driveDisconnectBtn").hidden = !token;
      updateSummary();
    }
    $("driveConnectBtn").onclick = function () {
      googleConnect(DRIVE_SCOPE, function (t) {
        token = t; render();
        note("driveNote", "اتربط ✓ Astra يوصل لملفاته هو بس في Drive.");
      }, "driveNote");
    };
    $("driveDisconnectBtn").onclick = function () {
      googleDisconnect(token, function () { token = ""; render(); note("driveNote", "اتفصل ✓"); });
    };
    $("driveListBtn").onclick = function () {
      note("driveNote", "بنقرأ…");
      client.listFiles(10).then(function (files) {
        $("driveList").textContent = files.length
          ? files.map(function (f) { return "• " + f.name; }).join("\n")
          : "مفيش ملفات من Astra لسه.";
        note("driveNote", "");
      }).catch(function (e) { note("driveNote", "القراءة ما كملتش: " + e.message); });
    };
    approvalFlow({
      toolId: "drive.create", noteId: "driveNote",
      reviewBtnId: "driveReviewBtn", approveBtnId: "driveApproveBtn",
      cancelBtnId: "driveCancelBtn", reviewId: "driveReview",
      reviewTextId: "driveReviewText",
      inputIds: ["driveName", "driveContent"],
      payload: function () {
        var name = ($("driveName").value || "").trim();
        if (!name) throw new Error("اكتب اسم الملف الأول.");
        return { name: name, content: $("driveContent").value || "" };
      },
      summary: function (p) { return "ملف Drive: " + p.name; },
      reviewText: function (p) { return "الملف: " + p.name + "\n\n" + p.content.slice(0, 2000); },
      execute: function (p, approval) { return client.createTextFile(p, approval); },
      doneText: function (res) { return "تم ✓ اتعمل الملف" + (res.webViewLink ? ": " + res.webViewLink : ""); }
    });
    render();
  }

  function bindTelegram() {
    if (!$("telegramConnectBtn")) return;
    var token = ""; // ذاكرة الصفحة فقط
    var client = new TelegramClient({ getToken: function () { return token; } });
    function render(name) {
      $("telegramConnStatus").textContent = token ? "مربوط @" + name : "غير مربوط";
      $("telegramConnectBox").hidden = !!token;
      $("telegramBox").hidden = !token;
      $("telegramDisconnectBtn").hidden = !token;
      updateSummary();
    }
    $("telegramConnectBtn").onclick = function () {
      var value = ($("telegramToken").value || "").trim();
      if (!validTelegramToken(value)) { note("telegramNote", "الصق توكن البوت الصحيح الأول."); return; }
      token = value;
      note("telegramNote", "بنربط…");
      client.getMe().then(function (me) {
        $("telegramToken").value = "";
        render(me.username || "bot");
        note("telegramNote", "اتربط ✓ التوكن في ذاكرة الصفحة بس.");
      }).catch(function () {
        token = ""; render("");
        note("telegramNote", "الربط ما كملش. اتأكد من التوكن.");
      });
    };
    $("telegramDisconnectBtn").onclick = function () {
      token = ""; render(""); note("telegramNote", "اتفصل ✓ التوكن اتمسح من الصفحة.");
    };
    approvalFlow({
      toolId: "telegram.send", noteId: "telegramNote",
      reviewBtnId: "telegramReviewBtn", approveBtnId: "telegramApproveBtn",
      cancelBtnId: "telegramCancelBtn", reviewId: "telegramReview",
      reviewTextId: "telegramReviewText",
      inputIds: ["telegramChatId", "telegramText"],
      payload: function () {
        var chatId = ($("telegramChatId").value || "").trim();
        var text = $("telegramText").value || "";
        if (!validChatId(chatId)) throw new Error("اكتب معرّف المحادثة أو @القناة.");
        if (!text.trim()) throw new Error("اكتب الرسالة الأول.");
        return { chatId: chatId, text: text };
      },
      summary: function (p) { return "رسالة تيليجرام إلى " + p.chatId; },
      reviewText: function (p) { return "إلى: " + p.chatId + "\n\n" + p.text; },
      execute: function (p, approval) { return client.sendMessage(p, approval); },
      doneText: function () { return "تم ✓ اتبعتت الرسالة."; }
    });
    render("");
  }

  function bindWebhook() {
    if (!$("webhookReviewBtn")) return;
    var client = new WebhookClient({});
    function render() {
      var ok = validWebhookUrl(($("webhookUrl").value || "").trim());
      $("webhookConnStatus").textContent = ok ? "جاهز" : "غير مربوط";
      updateSummary();
    }
    $("webhookUrl").addEventListener("input", render);
    $("webhookClearBtn").onclick = function () {
      $("webhookUrl").value = ""; render(); note("webhookNote", "اتمسح الرابط من الصفحة.");
    };
    approvalFlow({
      toolId: "webhook.send", noteId: "webhookNote",
      reviewBtnId: "webhookReviewBtn", approveBtnId: "webhookApproveBtn",
      cancelBtnId: "webhookCancelBtn", reviewId: "webhookReview",
      reviewTextId: "webhookReviewText",
      inputIds: ["webhookUrl", "webhookText"],
      payload: function () {
        var url = ($("webhookUrl").value || "").trim();
        var text = $("webhookText").value || "";
        if (!validWebhookUrl(url)) throw new Error("الصق رابط ويب هوك https صحيح.");
        if (!text.trim()) throw new Error("اكتب الرسالة الأول.");
        return { url: url, text: text };
      },
      summary: function (p) {
        var host = ""; try { host = new URL(p.url).hostname; } catch (e) {}
        return "ويب هوك إلى " + host; // بلا الرابط السري نفسه في السجل
      },
      reviewText: function (p) {
        var host = ""; try { host = new URL(p.url).hostname; } catch (e) {}
        return "إلى: " + host + "\n\n" + p.text;
      },
      execute: function (p, approval) { return client.send(p, approval); },
      doneText: function () { return "تم ✓ اتبعتت الرسالة."; }
    });
    render();
  }

  function bind() {
    bindCalendar(); bindDrive(); bindTelegram(); bindWebhook();
    updateSummary();
    // حالة الإيميل وGitHub تتغير من ملفاتهما؛ الملخص يلحقها.
    if (typeof MutationObserver !== "undefined") {
      ["gmailConnStatus", "githubConnStatus"].forEach(function (id) {
        var el = $(id);
        if (el) new MutationObserver(updateSummary).observe(el,
          { childList: true, characterData: true, subtree: true });
      });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})(typeof window !== "undefined" ? window : globalThis);
