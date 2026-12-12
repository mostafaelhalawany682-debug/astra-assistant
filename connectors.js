// Astra — الموصلات زي المساعدين الكبار.
// كل موصل بإذن صاحبه وحده: الربط من حساب المستخدم نفسه (نافذة جوجل
// الرسمية أو توكن/رابط يلصقه بنفسه)، والأسرار تعيش في ذاكرة الصفحة فقط
// ولا تُحفظ ولا تصل لخادم Astra. أي كتابة/إرسال لا يتم إلا بعد مراجعة
// الطلب بالظبط وموافقة صريحة مربوطة ببصمته في مركز الموافقات؛ أي تعديل
// بعد المراجعة يلغيها. الموصلات «قريباً» معلنة بصراحة وبلا ادعاء تنفيذ.
(function (global) {
  "use strict";

  // سجل الموصلات: كل البرامج المهمة في صورة واحدة نظيفة.
  // live = ربط فعلي من الواجهة، setup = محتاج تطبيق/مراجعة/إعداد صاحب
  // المشروع قبل الربط العام، inchat = مالوش ربط حساب عام ويشتغل هنا،
  // soon = مرحلة لاحقة معلنة بصراحة. لا زر وهمي ولا ادعاء تنفيذ.
  function conn(id, name, category, status, mode, description, connectUrl, extra) {
    var c = { id: id, name: name, category: category, status: status, mode: mode,
      description: description, connectUrl: connectUrl || "", scopes: [],
      writeTool: null, note: description, icon: name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "•" };
    if (extra) Object.keys(extra).forEach(function (k) { c[k] = extra[k]; });
    return c;
  }
  var SETUP_NOTE = "محتاج تطبيق وصلاحيات من صاحب المشروع قبل الربط العام؛ الضغط يفتح صفحة الإعداد الرسمية.";
  var INCHAT_NOTE = "مالوش ربط حساب عام؛ اشتغل عليه هنا في المحادثة وصدّر النتيجة للبرنامج.";
  var CONNECTORS = [
    conn("gmail", "الإيميل (Gmail)", "جوجل", "live", "google", "اقرأ إيميلك وجهّز ردوداً، والإرسال بموافقتك.", "https://console.cloud.google.com/apis/library/gmail.googleapis.com",
      { scopes: ["gmail.readonly", "gmail.send"], writeTool: "gmail.send_reply", icon: "G" }),
    conn("calendar", "تقويم جوجل", "جوجل", "live", "google", "شوف أحداثك وضيف حدث بموافقتك.", "https://console.cloud.google.com/apis/library/calendar-json.googleapis.com",
      { scopes: ["calendar.events"], writeTool: "calendar.add", icon: "31" }),
    conn("drive", "Google Drive", "جوجل", "live", "google", "ملفات Astra في Drive، إنشاء بموافقتك.", "https://console.cloud.google.com/apis/library/drive.googleapis.com",
      { scopes: ["drive.file"], writeTool: "drive.create", icon: "D" }),
    conn("youtube", "YouTube", "جوجل", "live", "google", "اربط قناتك وشوف بياناتها.", "https://console.cloud.google.com/apis/library/youtube.googleapis.com",
      { scopes: ["youtube.readonly"], scopeUrl: "https://www.googleapis.com/auth/youtube.readonly", icon: "▶" }),
    conn("sheets", "Google Sheets", "جوجل", "live", "google", "اقرأ جدولاً واعمل جدولاً جديداً بموافقتك.", "https://console.cloud.google.com/apis/library/sheets.googleapis.com",
      { scopes: ["spreadsheets"], scopeUrl: "https://www.googleapis.com/auth/spreadsheets", writeTool: "sheets.create", icon: "S" }),
    conn("docs", "Google Docs", "جوجل", "live", "google", "اقرأ مستنداً واعمل مستنداً بموافقتك.", "https://console.cloud.google.com/apis/library/docs.googleapis.com",
      { scopes: ["documents"], scopeUrl: "https://www.googleapis.com/auth/documents", writeTool: "docs.create", icon: "D" }),
    conn("tasks", "Google Tasks", "جوجل", "live", "google", "شوف قوائم مهامك وضيف مهمة بموافقتك.", "https://console.cloud.google.com/apis/library/tasks.googleapis.com",
      { scopes: ["tasks"], scopeUrl: "https://www.googleapis.com/auth/tasks", writeTool: "tasks.create", icon: "✓" }),

    conn("notion", "Notion", "شغل وتنظيم", "live", "token", "ابحث في صفحاتك واعمل صفحة بموافقتك.", "https://www.notion.so/my-integrations",
      { scopes: ["internal-token"], writeTool: "notion.create_page", icon: "N" }),
    conn("trello", "Trello", "شغل وتنظيم", "live", "token", "شوف لوحاتك واعمل كارت بموافقتك.", "https://trello.com/power-ups/admin",
      { scopes: ["api-key", "token"], writeTool: "trello.create_card", icon: "T" }),
    conn("todoist", "Todoist", "شغل وتنظيم", "live", "token", "شوف مهامك وضيف مهمة بموافقتك.", "https://todoist.com/app/settings/integrations/developer",
      { scopes: ["api-token"], writeTool: "todoist.create_task", icon: "✓" }),
    conn("microsoft365", "Microsoft 365", "شغل وتنظيم", "setup", "oauth", "Outlook وOneDrive وTeams وOffice. " + SETUP_NOTE, "https://portal.azure.com/", { icon: "M" }),
    conn("asana", "Asana", "شغل وتنظيم", "setup", "oauth", SETUP_NOTE, "https://app.asana.com/0/my-apps", { icon: "A" }),
    conn("clickup", "ClickUp", "شغل وتنظيم", "setup", "oauth", SETUP_NOTE, "https://app.clickup.com/settings/apps", { icon: "C" }),
    conn("monday", "monday.com", "شغل وتنظيم", "setup", "oauth", SETUP_NOTE, "https://monday.com/developers/apps", { icon: "M" }),
    conn("airtable", "Airtable", "شغل وتنظيم", "setup", "oauth", SETUP_NOTE, "https://airtable.com/create/tokens", { icon: "A" }),
    conn("jira", "Jira", "شغل وتنظيم", "setup", "oauth", SETUP_NOTE, "https://id.atlassian.com/manage-profile/security/api-tokens", { icon: "J" }),
    conn("confluence", "Confluence", "شغل وتنظيم", "setup", "oauth", SETUP_NOTE, "https://id.atlassian.com/manage-profile/security/api-tokens", { icon: "C" }),
    conn("calendly", "Calendly", "شغل وتنظيم", "setup", "oauth", SETUP_NOTE, "https://calendly.com/integrations/api_keys", { icon: "C" }),
    conn("zoom", "Zoom", "شغل وتنظيم", "setup", "oauth", SETUP_NOTE, "https://marketplace.zoom.us/develop/build", { icon: "Z" }),

    conn("telegram", "تيليجرام (بوتك)", "تواصل", "live", "token", "ابعت لقناتك أو محادثة ببوتك وبموافقتك.", "https://t.me/BotFather",
      { scopes: ["bot-token"], writeTool: "telegram.send", icon: "T" }),
    conn("slack", "Slack", "تواصل", "live", "webhook", "ابعت لقناة Slack برابط ويب هوك وبموافقتك.", "https://api.slack.com/messaging/webhooks",
      { scopes: ["webhook-url"], writeTool: "webhook.send", icon: "S" }),
    conn("discord", "Discord", "تواصل", "live", "webhook", "ابعت لقناة Discord برابط ويب هوك وبموافقتك.", "https://discord.com/developers/docs/resources/webhook",
      { scopes: ["webhook-url"], writeTool: "webhook.send", icon: "D" }),
    conn("whatsapp", "واتساب", "تواصل", "soon", "oauth", "محتاج رقم مخصص ومراجعة ميتا ورسوم محادثات.", "https://developers.facebook.com/apps/", { icon: "W" }),
    conn("meta", "فيسبوك وإنستجرام", "تواصل", "soon", "oauth", "محتاج تطبيق ميتا ومراجعة صلاحيات النشر.", "https://developers.facebook.com/apps/", { icon: "M" }),
    conn("tiktok", "TikTok", "تواصل", "setup", "oauth", SETUP_NOTE, "https://developers.tiktok.com/apps/", { icon: "T" }),
    conn("x", "X", "تواصل", "setup", "oauth", SETUP_NOTE, "https://developer.x.com/en/portal/dashboard", { icon: "X" }),
    conn("linkedin", "LinkedIn", "تواصل", "setup", "oauth", SETUP_NOTE, "https://www.linkedin.com/developers/apps", { icon: "in" }),
    conn("pinterest", "Pinterest", "تواصل", "setup", "oauth", SETUP_NOTE, "https://developers.pinterest.com/apps/", { icon: "P" }),
    conn("snapchat", "Snapchat", "تواصل", "setup", "oauth", SETUP_NOTE, "https://business.snapchat.com/", { icon: "S" }),

    conn("github", "GitHub", "ملفات وبرمجة", "live", "token", "ارفع ملفات على حسابك بموافقتك.", "https://github.com/settings/tokens",
      { scopes: ["repo"], writeTool: "github.push", icon: "GH" }),
    conn("dropbox", "Dropbox", "ملفات وبرمجة", "live", "token", "شوف ملفاتك وارفع ملفاً نصياً بموافقتك.", "https://www.dropbox.com/developers/apps",
      { scopes: ["access-token"], writeTool: "dropbox.upload", icon: "D" }),
    conn("webhook", "ويب هوك", "ملفات وبرمجة", "live", "webhook", "ابعت لأي خدمة برابط ويب هوك وبموافقتك.", "",
      { scopes: ["webhook-url"], writeTool: "webhook.send", icon: "↗" }),
    conn("gitlab", "GitLab", "ملفات وبرمجة", "setup", "oauth", SETUP_NOTE, "https://gitlab.com/-/user_settings/personal_access_tokens", { icon: "G" }),
    conn("box", "Box", "ملفات وبرمجة", "setup", "oauth", SETUP_NOTE, "https://app.box.com/developers/console", { icon: "B" }),
    conn("wordpress", "WordPress", "ملفات وبرمجة", "setup", "oauth", SETUP_NOTE, "https://developer.wordpress.com/apps/", { icon: "W" }),

    conn("figma", "Figma", "تصميم وفيديو وذكاء", "live", "token", "اقرأ ملف تصميم وعلّق عليه بموافقتك.", "https://www.figma.com/settings",
      { scopes: ["personal-access-token"], writeTool: "figma.comment", icon: "F" }),
    conn("canva", "Canva", "تصميم وفيديو وذكاء", "setup", "oauth", "ربط Canva محتاج تطبيق OAuth وخادم لتبديل الكود قبل الربط العام.", "https://www.canva.dev/docs/apps/rest-apis/authentication/", { icon: "C" }),
    conn("capcut", "CapCut", "تصميم وفيديو وذكاء", "inchat", "inchat", INCHAT_NOTE, "https://www.capcut.com/", { icon: "C" }),
    conn("claude", "Claude", "تصميم وفيديو وذكاء", "inchat", "inchat", INCHAT_NOTE, "https://claude.ai/", { icon: "C" }),
    conn("antigravity", "Antigravity", "تصميم وفيديو وذكاء", "inchat", "inchat", INCHAT_NOTE, "https://antigravity.google/", { icon: "A" }),
    conn("adobe", "Adobe Creative Cloud", "تصميم وفيديو وذكاء", "setup", "oauth", SETUP_NOTE, "https://developer.adobe.com/console/projects", { icon: "A" }),
    conn("davinci", "DaVinci Resolve", "تصميم وفيديو وذكاء", "inchat", "inchat", INCHAT_NOTE, "https://www.blackmagicdesign.com/products/davinciresolve", { icon: "D" }),
    conn("obs", "OBS Studio", "تصميم وفيديو وذكاء", "inchat", "inchat", INCHAT_NOTE, "https://obsproject.com/", { icon: "O" }),

    conn("shopify", "Shopify", "بيع وتسويق", "setup", "oauth", SETUP_NOTE, "https://partners.shopify.com/", { icon: "S" }),
    conn("woocommerce", "WooCommerce", "بيع وتسويق", "setup", "oauth", SETUP_NOTE, "https://woocommerce.com/document/woocommerce-rest-api/", { icon: "W" }),
    conn("stripe", "Stripe", "بيع وتسويق", "setup", "oauth", SETUP_NOTE, "https://dashboard.stripe.com/apikeys", { icon: "S" }),
    conn("paypal", "PayPal", "بيع وتسويق", "setup", "oauth", SETUP_NOTE, "https://developer.paypal.com/dashboard/applications", { icon: "P" }),
    conn("mailchimp", "Mailchimp", "بيع وتسويق", "setup", "oauth", SETUP_NOTE, "https://admin.mailchimp.com/account/api/", { icon: "M" }),
    conn("hubspot", "HubSpot", "بيع وتسويق", "setup", "oauth", SETUP_NOTE, "https://app.hubspot.com/private-apps", { icon: "H" }),
    conn("salesforce", "Salesforce", "بيع وتسويق", "setup", "oauth", SETUP_NOTE, "https://login.salesforce.com/", { icon: "S" }),
    conn("zapier", "Zapier", "بيع وتسويق", "setup", "webhook", "اعمل Zap برابط ويب هوك، وبعدها اربطه من موصل ويب هوك هنا.", "https://zapier.com/apps/webhook/integrations", { icon: "Z" }),
    conn("make", "Make", "بيع وتسويق", "setup", "webhook", "اعمل سيناريو برابط ويب هوك، وبعدها اربطه من موصل ويب هوك هنا.", "https://www.make.com/en/integrations", { icon: "M" })
  ];
  var CONNECTOR_ALIASES = {
    gmail: "ايميل بريد", calendar: "تقويم مواعيد", drive: "درايف ملفات",
    youtube: "يوتيوب قناة", sheets: "جداول شيت", docs: "مستندات وورد",
    tasks: "مهام", notion: "نوشن", trello: "تريلو", todoist: "تودويست مهام",
    microsoft365: "مايكروسوفت اوتلوك وندرايف تيمز اوفيس", asana: "اسانا",
    clickup: "كليك اب", monday: "ماندي", airtable: "ايرتابل", jira: "جيرا",
    confluence: "كونفلوينس", calendly: "كالندلي حجوزات", zoom: "زووم اجتماعات",
    telegram: "تيليجرام بوت قناة", slack: "سلاك", discord: "ديسكورد",
    whatsapp: "واتساب", meta: "فيسبوك انستجرام", tiktok: "تيك توك",
    x: "تويتر اكس", linkedin: "لينكدإن لينكدان", pinterest: "بنترست",
    snapchat: "سناب شات", github: "جيتهاب كود", dropbox: "دروبوكس ملفات",
    webhook: "ويب هوك", gitlab: "جيتلاب كود", box: "بوكس ملفات",
    wordpress: "ووردبريس موقع", figma: "فيجما تصميم", canva: "كانفا تصميم",
    capcut: "كاب كات مونتاج فيديو", claude: "كلود", antigravity: "انتجرافيتي",
    adobe: "ادوبي فوتوشوب", davinci: "دافنشي مونتاج", obs: "او بي اس بث",
    shopify: "شوبيفاي متجر", woocommerce: "ووكومرس متجر", stripe: "سترايب دفع",
    paypal: "بايبال دفع", mailchimp: "ميلتشيمب ايميل", hubspot: "هبسبوت",
    salesforce: "سيلزفورس", zapier: "زابير اتمتة", make: "ميك اتمتة"
  };
  CONNECTORS.forEach(function (c) { c.aliases = CONNECTOR_ALIASES[c.id] || ""; });
  function connector(id) {
    for (var i = 0; i < CONNECTORS.length; i++)
      if (CONNECTORS[i].id === id) return CONNECTORS[i];
    return null;
  }
  function normalizeSearch(text) {
    return String(text || "").toLowerCase()
      .replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
      .replace(/\s+/g, " ").trim();
  }
  function filterConnectors(list, query) {
    var q = normalizeSearch(query);
    if (!q) return list.slice();
    return list.filter(function (c) {
      return normalizeSearch([c.id, c.name, c.category, c.description, c.aliases].join(" ")).indexOf(q) >= 0;
    });
  }
  function connectorAction(c, connected) {
    if (connected) return "manage";
    if (!c) return "soon";
    return c.status === "live" ? "connect" : c.status;
  }
  function connectorActionLabel(c, connected) {
    var action = connectorAction(c, connected);
    return { manage: "إدارة", connect: "ربط", setup: "إعداد", inchat: "استخدام", soon: "قريباً" }[action] || "ربط";
  }
  function connectorStatusLabel(c, connected) {
    if (connected) return "مربوط";
    if (!c) return "غير مربوط";
    return { live: "غير مربوط", setup: "يحتاج إعداد", inchat: "داخل المحادثة", soon: "قريباً" }[c.status] || "غير مربوط";
  }

  // حالة توكن جوجل: الصلاحية والانتهاء جزء من «مربوط»، مش مجرد وجود توكن.
  function googleTokenState(resp, requestedScope, now) {
    resp = resp || {};
    var expiresIn = Number(resp.expires_in) || 3600;
    return {
      token: resp.access_token || "",
      scope: resp.scope || requestedScope || "",
      expiresAt: (now || Date.now()) + Math.max(0, expiresIn) * 1000
    };
  }
  function googleTokenValid(state, now, skewMs) {
    return Boolean(state && state.token && state.expiresAt &&
      state.expiresAt > (now || Date.now()) + (skewMs == null ? 60000 : skewMs));
  }
  function verifyGoogleToken(state, expectedScope, fetchFn, clientId) {
    if (!googleTokenValid(state, Date.now(), 0))
      return Promise.reject(new Error("انتهى ربط جوجل؛ اربط من جديد"));
    var body = new URLSearchParams({ access_token: state.token });
    return fetchFn("https://oauth2.googleapis.com/tokeninfo", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString()
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) throw new Error("جوجل لم يؤكد الربط");
        var scopes = String(data.scope || "").split(/\s+/).filter(Boolean);
        if (expectedScope && scopes.indexOf(expectedScope) < 0)
          throw new Error("صلاحية جوجل المطلوبة غير ممنوحة");
        if (clientId && data.aud && data.aud !== clientId &&
            data.azp !== clientId)
          throw new Error("توكن جوجل لا يخص Astra");
        var expiresIn = Number(data.expires_in);
        if (expiresIn > 0) state.expiresAt = Date.now() + expiresIn * 1000;
        state.scope = data.scope || state.scope;
        return state;
      });
    });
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
            (data && (data.message || data.error_description || data.description)) ||
            ("خطأ " + r.status);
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
  function webhookService(url) {
    if (!validWebhookUrl(url)) return "";
    var host = new URL(String(url).trim()).hostname.toLowerCase();
    if (host === "hooks.slack.com") return "slack";
    if (host === "discord.com" || host === "discordapp.com") return "discord";
    return "webhook";
  }
  function webhookMatchesService(service, url) {
    return service === "webhook" ? validWebhookUrl(url)
      : webhookService(url) === service;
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

  // ---------- برامج تتربط فعلياً من المتصفح بتوكن صاحبها ----------
  // الأسرار من حقول الواجهة لذاكرة الصفحة بس؛ الكتابة بموافقة على بصمة
  // الحمولة نفسها زي باقي الموصلات.
  function bearer(token) { return { Authorization: "Bearer " + token }; }
  function jsonInit(method, headers, body) {
    var h = { "Content-Type": "application/json" };
    Object.keys(headers || {}).forEach(function (k) { h[k] = headers[k]; });
    return { method: method, headers: h,
      body: body === undefined ? undefined : JSON.stringify(body) };
  }
  function figmaFileKey(value) {
    var text = String(value || "").trim();
    var m = text.match(/figma\.com\/(?:file|design)\/([A-Za-z0-9]+)/);
    return m ? m[1] : text;
  }
  var ProgramClients = {
    notion: {
      connect: function (cred, fetchFn) {
        return jsonRequest(fetchFn, "https://api.notion.com/v1/users/me", {
          headers: { Authorization: "Bearer " + cred.token, "Notion-Version": "2022-06-28" }
        }).then(function (d) { return { account: d.name || "Notion" }; });
      },
      read: function (cred, input, fetchFn) {
        return jsonRequest(fetchFn, "https://api.notion.com/v1/search",
          jsonInit("POST", { Authorization: "Bearer " + cred.token, "Notion-Version": "2022-06-28" },
            { query: String(input.query || ""), page_size: 10 }))
          .then(function (d) {
            var rows = (d.results || []).map(function (x) {
              var title = "", props = x.properties || {};
              Object.keys(props).some(function (k) {
                var arr = props[k] && props[k].title;
                if (Array.isArray(arr) && arr[0]) { title = arr[0].plain_text || ""; return true; }
                return false;
              });
              return "• " + (title || x.id) + (x.url ? "\n" + x.url : "");
            });
            return rows.length ? rows.join("\n") : "مفيش نتائج.";
          });
      },
      write: function (cred, payload, approval, fetchFn) {
        assertApproval(payload, approval);
        return jsonRequest(fetchFn, "https://api.notion.com/v1/pages",
          jsonInit("POST", { Authorization: "Bearer " + cred.token, "Notion-Version": "2022-06-28" }, {
            parent: { page_id: String(payload.parent || "").trim() },
            properties: { title: [{ text: { content: String(payload.title || "").trim() } }] }
          })).then(function (d) { return "اتعملت الصفحة." + (d.url ? "\n" + d.url : ""); });
      }
    },
    figma: {
      connect: function (cred, fetchFn) {
        return jsonRequest(fetchFn, "https://api.figma.com/v1/me",
          { headers: { "X-Figma-Token": cred.token } })
          .then(function (d) { return { account: d.handle || d.email || "Figma" }; });
      },
      read: function (cred, input, fetchFn) {
        var key = figmaFileKey(input.file);
        return jsonRequest(fetchFn, "https://api.figma.com/v1/files/" + encodeURIComponent(key),
          { headers: { "X-Figma-Token": cred.token } })
          .then(function (d) {
            return "الملف: " + (d.name || key) + "\nآخر تعديل: " + (d.lastModified || "—");
          });
      },
      write: function (cred, payload, approval, fetchFn) {
        assertApproval(payload, approval);
        var key = figmaFileKey(payload.file);
        return jsonRequest(fetchFn,
          "https://api.figma.com/v1/files/" + encodeURIComponent(key) + "/comments",
          jsonInit("POST", { "X-Figma-Token": cred.token },
            { message: String(payload.message || "").trim() }))
          .then(function () { return "اتنشر التعليق على ملف Figma."; });
      }
    },
    trello: {
      connect: function (cred, fetchFn) {
        return jsonRequest(fetchFn, "https://api.trello.com/1/members/me?key=" +
          encodeURIComponent(cred.key) + "&token=" + encodeURIComponent(cred.token), {})
          .then(function (d) { return { account: d.fullName || d.username || "Trello" }; });
      },
      read: function (cred, input, fetchFn) {
        return jsonRequest(fetchFn, "https://api.trello.com/1/members/me/boards?key=" +
          encodeURIComponent(cred.key) + "&token=" + encodeURIComponent(cred.token), {})
          .then(function (rows) {
            return rows && rows.length
              ? rows.map(function (b) { return "• " + b.name + " — " + b.id; }).join("\n")
              : "مفيش لوحات.";
          });
      },
      write: function (cred, payload, approval, fetchFn) {
        assertApproval(payload, approval);
        return jsonRequest(fetchFn, "https://api.trello.com/1/cards?key=" +
          encodeURIComponent(cred.key) + "&token=" + encodeURIComponent(cred.token) +
          "&idList=" + encodeURIComponent(String(payload.listId || "").trim()) +
          "&name=" + encodeURIComponent(String(payload.title || "").trim()),
          { method: "POST" })
          .then(function (d) { return "اتعمل الكارت." + (d.url ? "\n" + d.url : ""); });
      }
    },
    dropbox: {
      connect: function (cred, fetchFn) {
        return jsonRequest(fetchFn, "https://api.dropboxapi.com/2/users/get_current_account",
          jsonInit("POST", bearer(cred.token)))
          .then(function (d) {
            return { account: (d.name && d.name.display_name) || d.email || "Dropbox" };
          });
      },
      read: function (cred, input, fetchFn) {
        return jsonRequest(fetchFn, "https://api.dropboxapi.com/2/files/list_folder",
          jsonInit("POST", bearer(cred.token), { path: "", limit: 20 }))
          .then(function (d) {
            var rows = (d.entries || []).map(function (x) { return "• " + x.name; });
            return rows.length ? rows.join("\n") : "المجلد الرئيسي فاضي.";
          });
      },
      write: function (cred, payload, approval, fetchFn) {
        assertApproval(payload, approval);
        var path = String(payload.path || "").trim();
        if (path.charAt(0) !== "/") path = "/" + path;
        return fetchFn("https://content.dropboxapi.com/2/files/upload", {
          method: "POST",
          headers: { Authorization: "Bearer " + cred.token,
            "Content-Type": "application/octet-stream",
            "Dropbox-API-Arg": JSON.stringify({ path: path, mode: "add", autorename: true }) },
          body: String(payload.content || "")
        }).then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (d) {
            if (!r.ok) throw new Error((d && d.error_summary) || ("Dropbox رفض الرفع (" + r.status + ")."));
            return "اترفع الملف: " + (d.path_display || path);
          });
        });
      }
    },
    todoist: {
      connect: function (cred, fetchFn) {
        return jsonRequest(fetchFn, "https://api.todoist.com/api/v1/projects",
          { headers: bearer(cred.token) })
          .then(function () { return { account: "Todoist" }; });
      },
      read: function (cred, input, fetchFn) {
        return jsonRequest(fetchFn, "https://api.todoist.com/api/v1/tasks",
          { headers: bearer(cred.token) })
          .then(function (d) {
            var rows = Array.isArray(d) ? d : (d.results || d.items || []);
            return rows.length
              ? rows.slice(0, 20).map(function (t) { return "• " + t.content; }).join("\n")
              : "مفيش مهام.";
          });
      },
      write: function (cred, payload, approval, fetchFn) {
        assertApproval(payload, approval);
        return jsonRequest(fetchFn, "https://api.todoist.com/api/v1/tasks",
          jsonInit("POST", bearer(cred.token), { content: String(payload.title || "").trim() }))
          .then(function () { return "اتضافت المهمة في Todoist."; });
      }
    },
    youtube: {
      connect: function (cred, fetchFn) {
        return jsonRequest(fetchFn,
          "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
          { headers: bearer(cred.token) }).then(function (d) {
            var ch = d.items && d.items[0];
            return { account: ch && ch.snippet ? ch.snippet.title : "YouTube" };
          });
      },
      read: function (cred, input, fetchFn) {
        return jsonRequest(fetchFn,
          "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
          { headers: bearer(cred.token) }).then(function (d) {
            var ch = d.items && d.items[0];
            if (!ch) return "مفيش قناة على الحساب ده.";
            return "القناة: " + ch.snippet.title + "\nالمشتركين: " +
              (ch.statistics.subscriberCount || "—") + "\nالفيديوهات: " +
              (ch.statistics.videoCount || "—");
          });
      }
    },
    sheets: {
      read: function (cred, input, fetchFn) {
        var id = String(input.spreadsheetId || "").trim();
        var range = String(input.range || "A1:Z20").trim();
        return jsonRequest(fetchFn, "https://sheets.googleapis.com/v4/spreadsheets/" +
          encodeURIComponent(id) + "/values/" + encodeURIComponent(range),
          { headers: bearer(cred.token) }).then(function (d) {
            var rows = (d.values || []).map(function (r) { return r.join(" | "); });
            return rows.length ? rows.join("\n") : "النطاق فاضي.";
          });
      },
      write: function (cred, payload, approval, fetchFn) {
        assertApproval(payload, approval);
        return jsonRequest(fetchFn, "https://sheets.googleapis.com/v4/spreadsheets",
          jsonInit("POST", bearer(cred.token),
            { properties: { title: String(payload.title || "").trim() } }))
          .then(function (d) {
            return "اتعمل الجدول." + (d.spreadsheetUrl ? "\n" + d.spreadsheetUrl : "");
          });
      }
    },
    docs: {
      read: function (cred, input, fetchFn) {
        var id = String(input.documentId || "").trim();
        return jsonRequest(fetchFn,
          "https://docs.googleapis.com/v1/documents/" + encodeURIComponent(id),
          { headers: bearer(cred.token) }).then(function (d) {
            var text = [];
            ((d.body && d.body.content) || []).forEach(function (block) {
              ((block.paragraph && block.paragraph.elements) || []).forEach(function (e) {
                if (e.textRun && e.textRun.content) text.push(e.textRun.content);
              });
            });
            return (d.title || "مستند") + "\n" + text.join("").trim().slice(0, 4000);
          });
      },
      write: function (cred, payload, approval, fetchFn) {
        assertApproval(payload, approval);
        return jsonRequest(fetchFn, "https://docs.googleapis.com/v1/documents",
          jsonInit("POST", bearer(cred.token), { title: String(payload.title || "").trim() }))
          .then(function (d) {
            return "اتعمل المستند." + (d.documentId
              ? "\nhttps://docs.google.com/document/d/" + d.documentId + "/edit" : "");
          });
      }
    },
    tasks: {
      connect: function (cred, fetchFn) {
        return jsonRequest(fetchFn, "https://tasks.googleapis.com/tasks/v1/users/@me/lists",
          { headers: bearer(cred.token) })
          .then(function () { return { account: "Google Tasks" }; });
      },
      read: function (cred, input, fetchFn) {
        return jsonRequest(fetchFn, "https://tasks.googleapis.com/tasks/v1/users/@me/lists",
          { headers: bearer(cred.token) }).then(function (d) {
            var rows = (d.items || []).map(function (x) { return "• " + x.title + " — " + x.id; });
            return rows.length ? rows.join("\n") : "مفيش قوائم مهام.";
          });
      },
      write: function (cred, payload, approval, fetchFn) {
        assertApproval(payload, approval);
        return jsonRequest(fetchFn, "https://tasks.googleapis.com/tasks/v1/lists/" +
          encodeURIComponent(String(payload.tasklistId || "").trim()) + "/tasks",
          jsonInit("POST", bearer(cred.token), { title: String(payload.title || "").trim() }))
          .then(function () { return "اتضافت المهمة في Google Tasks."; });
      }
    }
  };

  var api = {
    CONNECTORS: CONNECTORS, connector: connector,
    fingerprint: fingerprint, createApproval: createApproval, assertApproval: assertApproval,
    CALENDAR_SCOPE: CALENDAR_SCOPE, DRIVE_SCOPE: DRIVE_SCOPE,
    CalendarClient: CalendarClient, DriveClient: DriveClient,
    TelegramClient: TelegramClient, WebhookClient: WebhookClient,
    validTelegramToken: validTelegramToken, validChatId: validChatId,
    validWebhookUrl: validWebhookUrl, webhookPayload: webhookPayload,
    webhookService: webhookService, webhookMatchesService: webhookMatchesService,
    googleTokenState: googleTokenState, googleTokenValid: googleTokenValid,
    verifyGoogleToken: verifyGoogleToken,
    normalizeSearch: normalizeSearch, filterConnectors: filterConnectors,
    connectorAction: connectorAction, connectorActionLabel: connectorActionLabel,
    connectorStatusLabel: connectorStatusLabel, figmaFileKey: figmaFileKey,
    ProgramClients: ProgramClients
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
      if (el && el.textContent && /^(مربوط|جاهز)/.test(el.textContent.trim())) live++;
    });
    Object.keys(programState).forEach(function (id) {
      if (programState[id] && programState[id].connected) live++;
    });
    var el = $("connectorsSummary");
    if (el) el.textContent = live ? live + " مربوط" : "";
    syncConnectorRows();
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
  // لا يعلن «مربوط» إلا بعد tokeninfo، ويجدد صامتاً قبل الانتهاء؛ لو فشل
  // التجديد تظهر حالة إعادة ربط بدل حالة مربوطة كاذبة.
  var googleClearers = [];
  function clearGoogleStates() {
    googleClearers.forEach(function (clear) { try { clear(); } catch (e) {} });
    Object.keys(programState).forEach(function (id) {
      var c = connector(id);
      if (c && c.mode === "google" && programState[id]) {
        if (programState[id].timer) clearTimeout(programState[id].timer);
        delete programState[id];
      }
    });
    syncConnectorRows();
    updateSummary();
  }
  if (typeof global.addEventListener === "function") {
    global.addEventListener("astra-google-revoked", clearGoogleStates);
  }
  function googleConnect(scope, onState, noteId, options) {
    options = options || {};
    function fail(message) {
      if (options.onError) options.onError(new Error(message));
      else note(noteId, message);
    }
    var id = clientId();
    if (!id) { fail("الربط لسه في الإعداد من صاحب المشروع."); return; }
    if (!global.google || !global.google.accounts || !global.google.accounts.oauth2) {
      fail("خدمة جوجل لسه بتحمّل؛ جرّب تاني."); return;
    }
    var tc = global.google.accounts.oauth2.initTokenClient({
      client_id: id, scope: scope,
      callback: function (resp) {
        if (!resp || resp.error || !resp.access_token) {
          fail("الربط ما كملش."); return;
        }
        var state = googleTokenState(resp, scope);
        verifyGoogleToken(state, scope, fetch.bind(global), id)
          .then(function () { onState(state); })
          .catch(function (e) { fail(e.message || "الربط ما كملش."); });
      },
      error_callback: function () { fail("الربط ما كملش."); }
    });
    tc.requestAccessToken({ prompt: options.prompt || "consent" });
  }
  function scheduleGoogleRenewal(scope, getState, setState, onExpired) {
    var state = getState();
    if (!state) return null;
    var delay = Math.max(1000, state.expiresAt - Date.now() - 90000);
    return setTimeout(function () {
      googleConnect(scope, function (next) {
        setState(next);
      }, "", {
        prompt: "",
        onError: function () { onExpired(); }
      });
    }, Math.min(delay, 2147483647));
  }
  function googleDisconnect(token, done) {
    if (token && global.google && global.google.accounts && global.google.accounts.oauth2)
      global.google.accounts.oauth2.revoke(token, function () {});
    clearGoogleStates();
    if (typeof global.dispatchEvent === "function" &&
        typeof CustomEvent !== "undefined") {
      global.dispatchEvent(new CustomEvent("astra-google-revoked"));
    }
    done();
  }

  function bindCalendar() {
    if (!$("calendarConnectBtn")) return;
    var googleState = null;
    var renewTimer = null;
    var needsReconnect = false;
    var client = new CalendarClient({
      getToken: function () {
        return googleTokenValid(googleState) ? googleState.token : "";
      }
    });
    function render() {
      var connected = googleTokenValid(googleState);
      $("calendarConnStatus").textContent = connected ? "مربوط"
        : needsReconnect ? "يحتاج إعادة ربط" : "غير مربوط";
      $("calendarConnectBtn").hidden = connected;
      $("calendarConnectBtn").textContent = needsReconnect
        ? "أعد ربط التقويم بجوجل" : "اربط التقويم بجوجل";
      $("calendarBox").hidden = !connected;
      $("calendarDisconnectBtn").hidden = !connected;
      updateSummary();
    }
    function setState(state) {
      googleState = state;
      needsReconnect = false;
      if (renewTimer) clearTimeout(renewTimer);
      renewTimer = scheduleGoogleRenewal(CALENDAR_SCOPE,
        function () { return googleState; }, setState, expire);
      render();
    }
    function expire() {
      googleState = null;
      needsReconnect = true;
      render();
      note("calendarNote", "انتهى ربط التقويم؛ أعد الربط.");
    }
    googleClearers.push(function () {
      if (renewTimer) clearTimeout(renewTimer);
      googleState = null; needsReconnect = false; render();
    });
    $("calendarConnectBtn").onclick = function () {
      note("calendarNote", "بنفتح جوجل…");
      googleConnect(CALENDAR_SCOPE, function (state) {
        var probe = new CalendarClient({ getToken: function () { return state.token; } });
        probe.listUpcoming(1).then(function () {
          setState(state);
          note("calendarNote", "اتربط ✓ تقدر تشوف أحداثك وتضيف بموافقتك.");
        }).catch(function (e) {
          note("calendarNote", "الربط ما كملش: " + e.message);
        });
      }, "calendarNote");
    };
    $("calendarDisconnectBtn").onclick = function () {
      var token = googleState && googleState.token;
      googleDisconnect(token, function () {
        note("calendarNote", "اتفصل ✓ فصل جوجل قد يفصل باقي خدمات جوجل.");
      });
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
    var googleState = null;
    var renewTimer = null;
    var needsReconnect = false;
    var client = new DriveClient({
      getToken: function () {
        return googleTokenValid(googleState) ? googleState.token : "";
      }
    });
    function render() {
      var connected = googleTokenValid(googleState);
      $("driveConnStatus").textContent = connected ? "مربوط"
        : needsReconnect ? "يحتاج إعادة ربط" : "غير مربوط";
      $("driveConnectBtn").hidden = connected;
      $("driveConnectBtn").textContent = needsReconnect
        ? "أعد ربط Drive بجوجل" : "اربط Drive بجوجل";
      $("driveBox").hidden = !connected;
      $("driveDisconnectBtn").hidden = !connected;
      updateSummary();
    }
    function setState(state) {
      googleState = state;
      needsReconnect = false;
      if (renewTimer) clearTimeout(renewTimer);
      renewTimer = scheduleGoogleRenewal(DRIVE_SCOPE,
        function () { return googleState; }, setState, expire);
      render();
    }
    function expire() {
      googleState = null;
      needsReconnect = true;
      render();
      note("driveNote", "انتهى ربط Drive؛ أعد الربط.");
    }
    googleClearers.push(function () {
      if (renewTimer) clearTimeout(renewTimer);
      googleState = null; needsReconnect = false; render();
    });
    $("driveConnectBtn").onclick = function () {
      note("driveNote", "بنفتح جوجل…");
      googleConnect(DRIVE_SCOPE, function (state) {
        var probe = new DriveClient({ getToken: function () { return state.token; } });
        probe.listFiles(1).then(function () {
          setState(state);
          note("driveNote", "اتربط ✓ Astra يوصل لملفاته هو بس في Drive.");
        }).catch(function (e) {
          note("driveNote", "الربط ما كملش: " + e.message);
        });
      }, "driveNote");
    };
    $("driveDisconnectBtn").onclick = function () {
      var token = googleState && googleState.token;
      googleDisconnect(token, function () {
        note("driveNote", "اتفصل ✓ فصل جوجل قد يفصل باقي خدمات جوجل.");
      });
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

  var webhookIntendedService = "webhook";
  function bindWebhook() {
    if (!$("webhookReviewBtn")) return;
    var client = new WebhookClient({});
    function render() {
      var url = ($("webhookUrl").value || "").trim();
      var service = webhookService(url);
      $("webhookConnStatus").textContent = service
        ? "جاهز" + (service === "webhook" ? "" : " " + connector(service).name)
        : "غير مربوط";
      updateSummary();
    }
    $("webhookUrl").addEventListener("input", render);
    $("webhookClearBtn").onclick = function () {
      $("webhookUrl").value = ""; webhookIntendedService = "webhook";
      render(); note("webhookNote", "اتمسح الرابط من الصفحة.");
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
        if (!webhookMatchesService(webhookIntendedService, url))
          throw new Error("الرابط ده مش رابط " +
            connector(webhookIntendedService).name + ".");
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

  // ---------- كتالوج البرامج والضغط المباشر للربط ----------
  var EXISTING_IDS = { gmail: 1, github: 1, calendar: 1, drive: 1,
    telegram: 1, webhook: 1, whatsapp: 1, meta: 1 };
  var programState = {}; // توكنات شخصية في ذاكرة الصفحة؛ OAuth الخادمي بلا توكن هنا
  var selectedProgramId = "";
  var serverOAuthConfigured = {};
  var SERVER_OAUTH_IDS = { notion: 1, figma: 1, dropbox: 1, todoist: 1 };
  var PROGRAM_ACTIONS = {
    notion: { credentials: [{ id: "token", label: "توكن Notion", type: "password" }],
      readLabel: "ابحث في Notion", readFields: [{ id: "query", label: "كلمة البحث" }],
      writeLabel: "إنشاء صفحة", writeFields: [
        { id: "parent", label: "معرّف الصفحة الأم" }, { id: "title", label: "عنوان الصفحة" }] },
    figma: { credentials: [{ id: "token", label: "توكن Figma", type: "password" }],
      readLabel: "اقرأ ملف Figma", readFields: [{ id: "file", label: "رابط أو معرّف الملف" }],
      writeLabel: "نشر تعليق", writeFields: [
        { id: "file", label: "رابط أو معرّف الملف" }, { id: "message", label: "التعليق", type: "textarea" }] },
    trello: { credentials: [
        { id: "key", label: "مفتاح Trello API", type: "password" },
        { id: "token", label: "توكن Trello", type: "password" }],
      readLabel: "لوحاتي", readFields: [],
      writeLabel: "إنشاء كارت", writeFields: [
        { id: "listId", label: "معرّف القائمة" }, { id: "title", label: "عنوان الكارت" }] },
    dropbox: { credentials: [{ id: "token", label: "توكن Dropbox", type: "password" }],
      readLabel: "ملفاتي", readFields: [],
      writeLabel: "رفع ملف نصي", writeFields: [
        { id: "path", label: "اسم الملف" }, { id: "content", label: "المحتوى", type: "textarea" }] },
    todoist: { credentials: [{ id: "token", label: "توكن Todoist", type: "password" }],
      readLabel: "مهامي", readFields: [],
      writeLabel: "إضافة مهمة", writeFields: [{ id: "title", label: "المهمة" }] },
    youtube: { readLabel: "بيانات قناتي", readFields: [] },
    sheets: { readLabel: "اقرأ جدولاً", readFields: [
        { id: "spreadsheetId", label: "معرّف الجدول" }, { id: "range", label: "النطاق (A1:Z20)" }],
      writeLabel: "إنشاء جدول", writeFields: [{ id: "title", label: "اسم الجدول" }] },
    docs: { readLabel: "اقرأ مستنداً", readFields: [{ id: "documentId", label: "معرّف المستند" }],
      writeLabel: "إنشاء مستند", writeFields: [{ id: "title", label: "اسم المستند" }] },
    tasks: { readLabel: "قوائم مهامي", readFields: [],
      writeLabel: "إضافة مهمة", writeFields: [
        { id: "tasklistId", label: "معرّف قائمة المهام" }, { id: "title", label: "المهمة" }] }
  };
  var INCHAT_PROMPTS = {
    capcut: "اعمل لي خطة فيديو CapCut: ",
    claude: "اكتب لي نصاً جاهزاً للاستخدام في Claude: ",
    antigravity: "ابني لي تطبيقاً بـAntigravity: ",
    davinci: "اعمل لي خطة مونتاج DaVinci Resolve: ",
    obs: "ظبط لي مشهد OBS Studio: "
  };
  function makeEl(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function isExistingConnected(id) {
    var el = $(id + "ConnStatus");
    return !!(el && el.textContent && /^(مربوط|جاهز)/.test(el.textContent.trim()));
  }
  function isProgramConnected(c) {
    if (c.id === "slack" || c.id === "discord") {
      var input = $("webhookUrl");
      return Boolean(input && webhookMatchesService(c.id, input.value || ""));
    }
    var state = programState[c.id];
    if (!state || !state.connected) return false;
    if (c.mode === "google") return googleTokenValid(state.googleState);
    return true;
  }
  function serverApi(path, init) {
    if (!global.AstraAuth || !global.AstraAuth.apiRequest)
      return Promise.reject(new Error("سجّل دخولك في Astra الأول."));
    return global.AstraAuth.apiRequest(path, init);
  }
  function loadServerConnections() {
    if (!global.AstraAuth || !global.AstraAuth.apiRequest)
      return Promise.resolve();
    return serverApi("/api/connections", { method: "GET" }).then(function (data) {
      serverOAuthConfigured = data.configured || {};
      (data.connections || []).forEach(function (row) {
        if (!SERVER_OAUTH_IDS[row.provider]) return;
        if (programState[row.provider] && programState[row.provider].credentials)
          return;
        programState[row.provider] = {
          connected: !row.needsReconnect,
          needsReconnect: Boolean(row.needsReconnect),
          server: true,
          account: row.account || connector(row.provider).name
        };
      });
      syncConnectorRows();
      updateSummary();
      if (selectedProgramId && !$("programPanel").hidden) {
        var selected = connector(selectedProgramId);
        if (selected) renderProgramPanel(selected);
      }
    }).catch(function () {});
  }
  function startServerOAuth(c) {
    note("programNote", "بنفتح " + c.name + "…");
    global.AstraAuth.getSession().then(function (session) {
      if (!session) throw new Error("سجّل دخولك في Astra الأول، وبعدها اربط " + c.name + ".");
      return serverApi("/api/oauth/" + c.id, { method: "POST", body: "{}" });
    }).then(function (data) {
      if (!data.authorizeUrl) throw new Error("تعذر بدء الربط.");
      global.location.assign(data.authorizeUrl);
    }).catch(function (e) {
      note("programNote", e.message || "تعذر بدء الربط.");
    });
  }
  function syncConnectorRows() {
    document.querySelectorAll("[data-connector-card]").forEach(function (card) {
      var id = card.getAttribute("data-connector-card");
      var c = connector(id);
      if (!c) return;
      var connected = EXISTING_IDS[id] ? isExistingConnected(id) : isProgramConnected(c);
      var action = card.querySelector("[data-connect-action]");
      if (action) action.textContent = connectorActionLabel(c, connected);
      if (!EXISTING_IDS[id]) {
        var status = card.querySelector(".connect-status");
        if (status) status.textContent = connected && programState[id] && programState[id].account
          ? "مربوط " + programState[id].account
          : programState[id] && programState[id].needsReconnect
            ? "يحتاج إعادة ربط" : connectorStatusLabel(c, connected);
      }
      card.classList.toggle("is-connected", connected);
    });
  }
  function closeConnectorPanels(exceptId) {
    document.querySelectorAll("[data-connector-open]").forEach(function (row) {
      var id = row.getAttribute("data-connector-open");
      if (id === exceptId) return;
      row.setAttribute("aria-expanded", "false");
      var panel = $(row.getAttribute("aria-controls"));
      if (panel) panel.hidden = true;
    });
    if (exceptId !== selectedProgramId) {
      var programPanel = $("programPanel");
      if (programPanel) programPanel.hidden = true;
      selectedProgramId = "";
    }
  }
  function focusPanel(panel) {
    if (!panel) return;
    panel.tabIndex = -1;
    panel.focus({ preventScroll: true });
  }
  function openExistingConnector(id, intendedService) {
    if (id === "webhook") webhookIntendedService = intendedService || "webhook";
    var card = document.querySelector('[data-connector-card="' + id + '"]');
    var row = document.querySelector('[data-connector-open="' + id + '"]');
    var panel = $(id + "Panel");
    var c = connector(id);
    if (!card || !row || !panel || !c) return;
    var connected = isExistingConnected(id);
    if (!panel.hidden && (connected || c.status === "soon")) {
      panel.hidden = true;
      row.setAttribute("aria-expanded", "false");
      return;
    }
    closeConnectorPanels(id);
    panel.hidden = false;
    row.setAttribute("aria-expanded", "true");
    card.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (!connected && c.status === "live") {
      if (id === "gmail" || id === "calendar" || id === "drive") {
        var connectBtn = $(id + "ConnectBtn");
        if (connectBtn && !connectBtn.hidden && !connectBtn.disabled) {
          connectBtn.click();
          return;
        }
      }
      var first = panel.querySelector("input:not([type=checkbox]), textarea");
      if (first && !first.closest("[hidden]")) { first.focus(); return; }
    }
    focusPanel(panel);
  }
  function officialLink(c) {
    if (!c.connectUrl) return null;
    var label = c.mode === "token" ? "احصل على التوكن ↗"
      : c.status === "setup" || c.status === "soon" ? "افتح إعداد الربط ↗"
      : c.status === "inchat" ? "افتح البرنامج ↗" : "إعداد API ↗";
    var a = makeEl("a", "connect-official", label);
    a.href = c.connectUrl;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  }
  function fieldControl(prefix, field) {
    var label = makeEl("label", "", field.label);
    var input = document.createElement(field.type === "textarea" ? "textarea" : "input");
    input.id = prefix + field.id;
    if (field.type !== "textarea") input.type = field.type || "text";
    if (field.type === "textarea") input.rows = 4;
    input.autocomplete = "off";
    input.spellcheck = false;
    if (field.type === "password") input.dir = "ltr";
    label.appendChild(input);
    return label;
  }
  function fieldValues(prefix, fields) {
    var values = {};
    (fields || []).forEach(function (field) {
      var el = $(prefix + field.id);
      values[field.id] = el ? el.value.trim() : "";
    });
    return values;
  }
  function requireFields(values, fields) {
    var missing = (fields || []).filter(function (field) { return !values[field.id]; });
    if (missing.length) throw new Error("اكتب " + missing[0].label + " الأول.");
  }
  function renderProgramPanel(c) {
    var panel = $("programPanel");
    if (!panel) return;
    panel.textContent = "";
    var connected = isProgramConnected(c);
    var head = makeEl("div", "program-head");
    head.appendChild(makeEl("span", "connect-icon", c.icon));
    var title = makeEl("div", "connect-main");
    title.appendChild(makeEl("strong", "", c.name));
    var stateForStatus = programState[c.id] || {};
    title.appendChild(makeEl("small", "connect-status",
      !connected && stateForStatus.needsReconnect ? "يحتاج إعادة ربط"
        : connectorStatusLabel(c, connected)));
    head.appendChild(title);
    panel.appendChild(head);
    panel.appendChild(makeEl("p", "program-desc", c.description));
    var link = officialLink(c);
    if (link) panel.appendChild(link);
    var noteEl = makeEl("p", "memory-note", "");
    noteEl.id = "programNote";
    noteEl.setAttribute("aria-live", "polite");

    if (c.status === "setup" || c.status === "soon") {
      panel.appendChild(noteEl);
      note("programNote", "صفحة الإعداد الرسمية اتفتحت. الربط العام يشتغل بعد إعداد التطبيق والصلاحيات.");
      return;
    }
    if (c.status === "inchat") {
      var useBtn = makeEl("button", "", "استخدمه هنا في المحادثة");
      useBtn.type = "button";
      useBtn.onclick = function () {
        var drawer = $("drawer"), scrim = $("scrim"), input = $("input");
        if (drawer) { drawer.classList.remove("open"); drawer.setAttribute("aria-hidden", "true"); }
        if (scrim) scrim.classList.remove("show");
        if (input) {
          input.value = INCHAT_PROMPTS[c.id] || ("اعمل لي مهمة " + c.name + ": ");
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.focus();
        }
      };
      panel.appendChild(useBtn);
      panel.appendChild(noteEl);
      return;
    }

    var action = PROGRAM_ACTIONS[c.id] || {};
    var state = programState[c.id] || {};
    if (!connected) {
      if (c.mode === "google") {
        var googleBtn = makeEl("button", "",
          (state.needsReconnect ? "أعد ربط " : "اربط ") + c.name + " بجوجل");
        googleBtn.type = "button";
        googleBtn.id = "programConnectBtn";
        googleBtn.onclick = function () { startGoogleProgram(c); };
        panel.appendChild(googleBtn);
      } else {
        if (SERVER_OAUTH_IDS[c.id] && serverOAuthConfigured[c.id]) {
          var oauthBtn = makeEl("button", "",
            (state.needsReconnect ? "أعد ربط " : "اربط ") + c.name + " رسمياً");
          oauthBtn.type = "button";
          oauthBtn.id = "programOAuthBtn";
          oauthBtn.onclick = function () { startServerOAuth(c); };
          panel.appendChild(oauthBtn);
          panel.appendChild(makeEl("p", "program-desc",
            "الربط الرسمي يفضل شغال بعد قفل الصفحة، والتوكن مشفر على الخادم ومش بيظهر هنا."));
        } else if (SERVER_OAUTH_IDS[c.id]) {
          panel.appendChild(makeEl("p", "program-desc",
            "الربط الرسمي لسه في إعداد صاحب المشروع؛ التوكن الشخصي شغال دلوقتي."));
        }
        (action.credentials || []).forEach(function (field) {
          panel.appendChild(fieldControl("programCred-", field));
        });
        var tokenBtn = makeEl("button", "",
          serverOAuthConfigured[c.id] ? "اربط بتوكن شخصي" : "اربط " + c.name);
        tokenBtn.type = "button";
        tokenBtn.id = "programConnectBtn";
        tokenBtn.onclick = function () { connectTokenProgram(c); };
        panel.appendChild(tokenBtn);
        panel.appendChild(makeEl("p", "program-desc", "التوكن يقعد في ذاكرة الصفحة بس، ومش بيتحفظ."));
      }
      panel.appendChild(noteEl);
      return;
    }

    var account = makeEl("p", "program-desc",
      "مربوط" + (state.account ? ": " + state.account : "") + " ✓" +
      (state.server ? " — ربط رسمي محفوظ مشفراً" : ""));
    panel.appendChild(account);
    var disconnect = makeEl("button", "", "افصل " + c.name);
    disconnect.type = "button";
    disconnect.onclick = function () { disconnectProgram(c); };
    panel.appendChild(disconnect);

    (action.readFields || []).forEach(function (field) {
      panel.appendChild(fieldControl("programRead-", field));
    });
    var readBtn = makeEl("button", "", action.readLabel || "اقرأ");
    readBtn.type = "button";
    readBtn.onclick = function () {
      var input = fieldValues("programRead-", action.readFields || []);
      try { requireFields(input, action.readFields || []); }
      catch (e) { note("programNote", e.message); return; }
      note("programNote", "بنقرأ…");
      var readPromise = state.server
        ? serverApi("/api/connections", {
            method: "POST",
            body: JSON.stringify({ action: "read", provider: c.id, input: input })
          }).then(function (data) { return data.text || ""; })
        : ProgramClients[c.id].read(state.credentials, input, fetch.bind(global));
      readPromise
        .then(function (text) {
          $("programResult").textContent = text;
          $("programResult").hidden = false;
          note("programNote", "");
        }).catch(function (e) { note("programNote", "القراءة ما كملتش: " + e.message); });
    };
    panel.appendChild(readBtn);
    var result = makeEl("div", "gmail-body", "");
    result.id = "programResult";
    result.hidden = true;
    panel.appendChild(result);

    if (action.writeLabel && c.writeTool) {
      (action.writeFields || []).forEach(function (field) {
        panel.appendChild(fieldControl("programWrite-", field));
      });
      var reviewBtn = makeEl("button", "", action.writeLabel + " — راجع ووافق");
      reviewBtn.type = "button";
      reviewBtn.id = "programReviewBtn";
      panel.appendChild(reviewBtn);
      var review = makeEl("div", "gmail-review", "");
      review.id = "programReview";
      review.hidden = true;
      var reviewText = makeEl("div", "gmail-body", "");
      reviewText.id = "programReviewText";
      var approveBtn = makeEl("button", "", "أوافق وأنفّذ");
      approveBtn.type = "button";
      approveBtn.id = "programApproveBtn";
      var cancelBtn = makeEl("button", "", "إلغاء");
      cancelBtn.type = "button";
      cancelBtn.id = "programCancelBtn";
      review.appendChild(reviewText);
      review.appendChild(approveBtn);
      review.appendChild(cancelBtn);
      panel.appendChild(review);
    }
    panel.appendChild(noteEl);

    if (action.writeLabel && c.writeTool && state.server) {
      var reviewedServer = null;
      (action.writeFields || []).forEach(function (field) {
        var input = $("programWrite-" + field.id);
        if (input) input.addEventListener("input", function () {
          if (reviewedServer) {
            reviewedServer = null;
            $("programReview").hidden = true;
            note("programNote", "اتعدل الطلب؛ راجعه ووافق من جديد.");
          }
        });
      });
      $("programReviewBtn").onclick = function () {
        var payload = fieldValues("programWrite-", action.writeFields || []);
        try { requireFields(payload, action.writeFields || []); }
        catch (e) { note("programNote", e.message); return; }
        note("programNote", "بنجهز المراجعة…");
        serverApi("/api/connections", {
          method: "POST",
          body: JSON.stringify({
            action: "prepare_write", provider: c.id, payload: payload
          })
        }).then(function (data) {
          reviewedServer = { payload: payload, fingerprint: data.fingerprint };
          $("programReviewText").textContent = data.summary + "\n\n" +
            (action.writeFields || []).map(function (field) {
              return field.label + ": " + payload[field.id];
            }).join("\n");
          $("programReview").hidden = false;
          note("programNote", "راجع ووافق، ومفيش تنفيذ قبل موافقتك.");
        }).catch(function (e) {
          note("programNote", "التجهيز ما كملش: " + e.message);
        });
      };
      $("programCancelBtn").onclick = function () {
        reviewedServer = null;
        $("programReview").hidden = true;
        note("programNote", "اتلغى، ومفيش حاجة اتنفذت.");
      };
      $("programApproveBtn").onclick = function () {
        if (!reviewedServer) { note("programNote", "راجع الأول."); return; }
        var current = fieldValues("programWrite-", action.writeFields || []);
        if (JSON.stringify(current) !== JSON.stringify(reviewedServer.payload)) {
          reviewedServer = null;
          $("programReview").hidden = true;
          note("programNote", "اتعدل الطلب؛ راجعه ووافق من جديد.");
          return;
        }
        var reviewed = reviewedServer;
        reviewedServer = null;
        $("programReview").hidden = true;
        note("programNote", "بنفّذ…");
        serverApi("/api/connections", {
          method: "POST",
          body: JSON.stringify({
            action: "execute_write", provider: c.id,
            payload: reviewed.payload, fingerprint: reviewed.fingerprint
          })
        }).then(function (data) {
          note("programNote", "تم ✓ " + (data.text || ""));
          updateSummary();
        }).catch(function (e) {
          note("programNote", "التنفيذ ما كملش: " + e.message);
        });
      };
    } else if (action.writeLabel && c.writeTool) {
      approvalFlow({
        toolId: c.writeTool, noteId: "programNote",
        reviewBtnId: "programReviewBtn", approveBtnId: "programApproveBtn",
        cancelBtnId: "programCancelBtn", reviewId: "programReview",
        reviewTextId: "programReviewText",
        inputIds: (action.writeFields || []).map(function (f) { return "programWrite-" + f.id; }),
        payload: function () {
          var payload = fieldValues("programWrite-", action.writeFields || []);
          requireFields(payload, action.writeFields || []);
          return payload;
        },
        summary: function () { return action.writeLabel + " في " + c.name; },
        reviewText: function (payload) {
          return (action.writeFields || []).map(function (field) {
            return field.label + ": " + payload[field.id];
          }).join("\n");
        },
        execute: function (payload, approval) {
          return ProgramClients[c.id].write(state.credentials, payload, approval, fetch.bind(global));
        },
        doneText: function (text) { return "تم ✓ " + text; }
      });
    }
  }
  function setGoogleProgramState(c, state, account) {
    var previous = programState[c.id] || {};
    if (previous.timer) clearTimeout(previous.timer);
    programState[c.id] = {
      connected: true, needsReconnect: false,
      account: account || previous.account || "حساب جوجل",
      credentials: { token: state.token },
      googleState: state,
      timer: null
    };
    programState[c.id].timer = scheduleGoogleRenewal(c.scopeUrl,
      function () {
        return programState[c.id] && programState[c.id].googleState;
      },
      function (next) { setGoogleProgramState(c, next); },
      function () {
        programState[c.id] = {
          connected: false, needsReconnect: true,
          account: previous.account || "حساب جوجل"
        };
        if (selectedProgramId === c.id) renderProgramPanel(c);
        syncConnectorRows();
        updateSummary();
        note("programNote", "انتهى ربط " + c.name + "؛ أعد الربط.");
      });
  }
  function startGoogleProgram(c) {
    note("programNote", "بنفتح جوجل…");
    googleConnect(c.scopeUrl, function (state) {
      var client = ProgramClients[c.id];
      var probe = client && client.connect
        ? client.connect({ token: state.token }, fetch.bind(global))
        : Promise.resolve({ account: "حساب جوجل" });
      probe.then(function (res) {
        setGoogleProgramState(c, state, res.account || "حساب جوجل");
        renderProgramPanel(c);
        syncConnectorRows();
        updateSummary();
        note("programNote", "اتربط ✓");
      }).catch(function (e) {
        note("programNote", "الربط ما كملش: " + e.message);
      });
    }, "programNote");
  }
  function connectTokenProgram(c) {
    var action = PROGRAM_ACTIONS[c.id] || {};
    var credentials = fieldValues("programCred-", action.credentials || []);
    try { requireFields(credentials, action.credentials || []); }
    catch (e) { note("programNote", e.message); return; }
    note("programNote", "بنربط…");
    ProgramClients[c.id].connect(credentials, fetch.bind(global))
      .then(function (res) {
        programState[c.id] = { connected: true, account: res.account || c.name,
          credentials: credentials };
        renderProgramPanel(c);
        syncConnectorRows();
        updateSummary();
        note("programNote", "اتربط ✓ التوكن في ذاكرة الصفحة بس.");
      }).catch(function (e) {
        note("programNote", "الربط ما كملش: " + (e.message || "اتأكد من التوكن."));
      });
  }
  function disconnectProgram(c) {
    var state = programState[c.id] || {};
    function done(message) {
      if (state.timer) clearTimeout(state.timer);
      delete programState[c.id];
      renderProgramPanel(c);
      syncConnectorRows();
      updateSummary();
      note("programNote", message || "اتفصل ✓");
    }
    if (state.server) {
      note("programNote", "بنفصل…");
      serverApi("/api/connections", {
        method: "POST",
        body: JSON.stringify({ action: "disconnect", provider: c.id })
      }).then(function (data) {
        done(data.revoked
          ? "اتفصل واتلغى عند " + c.name + " ✓"
          : "اتفصل من Astra ✓ ولو عاوز إلغاء كامل شيل Astra من إعدادات " + c.name + ".");
      }).catch(function (e) {
        note("programNote", "الفصل ما كملش: " + e.message);
      });
    } else if (c.mode === "google" && state.credentials && state.credentials.token) {
      googleDisconnect(state.credentials.token, function () {
        done("اتفصل ✓ فصل جوجل قد يفصل باقي خدمات جوجل.");
      });
    } else done();
  }
  function openProgram(c, card, row) {
    if (c.id === "slack" || c.id === "discord") {
      openExistingConnector("webhook", c.id);
      note("webhookNote", "الصق رابط ويب هوك " + c.name + " هنا، وبعدها راجع ووافق على الرسالة.");
      return;
    }
    var panel = $("programPanel");
    if (!panel) return;
    if (selectedProgramId === c.id && !panel.hidden &&
        (isProgramConnected(c) || c.status !== "live")) {
      panel.hidden = true;
      row.setAttribute("aria-expanded", "false");
      selectedProgramId = "";
      return;
    }
    closeConnectorPanels(c.id);
    selectedProgramId = c.id;
    renderProgramPanel(c);
    card.parentNode.insertBefore(panel, card.nextSibling);
    panel.hidden = false;
    row.setAttribute("aria-expanded", "true");
    card.scrollIntoView({ block: "nearest", behavior: "smooth" });

    if (c.status === "setup" || c.status === "soon") {
      if (c.connectUrl) global.open(c.connectUrl, "_blank", "noopener,noreferrer");
      focusPanel(panel);
      return;
    }
    if (c.status === "inchat") { focusPanel(panel); return; }
    if (!isProgramConnected(c)) {
      if (c.mode === "google") { startGoogleProgram(c); return; }
      if (SERVER_OAUTH_IDS[c.id] && serverOAuthConfigured[c.id]) {
        focusPanel(panel);
        return;
      }
      var first = panel.querySelector("input, textarea");
      if (first) { first.focus(); return; }
    }
    focusPanel(panel);
  }
  function renderCatalog() {
    var host = $("programCatalog");
    if (!host) return;
    host.textContent = "";
    var groups = {};
    CONNECTORS.forEach(function (c) {
      if (EXISTING_IDS[c.id]) return;
      if (!groups[c.category]) {
        var group = makeEl("div", "connector-group");
        group.setAttribute("data-connector-group", c.category);
        group.appendChild(makeEl("h3", "connector-group-title", c.category));
        host.appendChild(group);
        groups[c.category] = group;
      }
      var card = makeEl("div", "connect-card");
      card.setAttribute("data-connector-card", c.id);
      card.setAttribute("data-search", [c.id, c.name, c.category, c.description, c.aliases].join(" "));
      var row = makeEl("button", "connect-row");
      row.type = "button";
      row.setAttribute("data-connector-open", c.id);
      row.setAttribute("aria-expanded", "false");
      row.setAttribute("aria-controls", "programPanel");
      row.appendChild(makeEl("span", "connect-icon", c.icon));
      var main = makeEl("span", "connect-main");
      main.appendChild(makeEl("strong", "", c.name));
      main.appendChild(makeEl("small", "connect-status", connectorStatusLabel(c, false)));
      row.appendChild(main);
      var action = makeEl("span", "connect-action", connectorActionLabel(c, false));
      action.setAttribute("data-connect-action", "");
      row.appendChild(action);
      var chevron = makeEl("span", "connect-chevron", "‹");
      chevron.setAttribute("aria-hidden", "true");
      row.appendChild(chevron);
      row.onclick = function () { openProgram(c, card, row); };
      card.appendChild(row);
      groups[c.category].appendChild(card);
    });
  }
  function bindConnectorCatalog() {
    renderCatalog();
    document.querySelectorAll("[data-connector-card]").forEach(function (card) {
      var id = card.getAttribute("data-connector-card");
      if (!EXISTING_IDS[id]) return;
      var row = card.querySelector("[data-connector-open]");
      if (row) row.onclick = function () { openExistingConnector(id); };
    });
    var search = $("connectorSearch");
    if (search) search.addEventListener("input", function () {
      var q = normalizeSearch(search.value);
      var visible = 0;
      document.querySelectorAll("[data-connector-card]").forEach(function (card) {
        var match = !q || normalizeSearch(card.getAttribute("data-search") || "").indexOf(q) >= 0;
        card.hidden = !match;
        if (match) visible++;
      });
      document.querySelectorAll("[data-connector-group]").forEach(function (group) {
        var any = Array.prototype.some.call(
          group.querySelectorAll("[data-connector-card]"), function (card) { return !card.hidden; });
        group.hidden = !any;
      });
      var empty = $("connectorEmpty");
      if (empty) empty.hidden = visible !== 0;
      if (q) closeConnectorPanels("");
    });
    var openBtn = $("connectorsBtn");
    if (openBtn) openBtn.onclick = function () {
      var drawer = $("drawer"), scrim = $("scrim"), section = $("connectorsSection");
      if (drawer) { drawer.classList.add("open"); drawer.setAttribute("aria-hidden", "false"); }
      if (scrim) scrim.classList.add("show");
      if (section) {
        section.open = true;
        setTimeout(function () {
          section.scrollIntoView({ block: "start", behavior: "smooth" });
          var summary = section.querySelector("summary");
          if (summary) summary.focus({ preventScroll: true });
        }, 60);
      }
    };
    syncConnectorRows();
  }

  function handleOAuthReturn() {
    var params;
    try { params = new URLSearchParams(global.location.search); }
    catch (e) { return; }
    var connected = params.get("connected");
    var failed = params.get("connect_error");
    if (!connected && !failed) return;
    var id = connected || failed;
    var c = connector(id);
    params.delete("connected");
    params.delete("connect_error");
    var clean = global.location.pathname +
      (params.toString() ? "?" + params.toString() : "") + global.location.hash;
    if (global.history && global.history.replaceState)
      global.history.replaceState(null, "", clean);
    var drawer = $("drawer"), scrim = $("scrim"), section = $("connectorsSection");
    if (drawer) { drawer.classList.add("open"); drawer.setAttribute("aria-hidden", "false"); }
    if (scrim) scrim.classList.add("show");
    if (section) section.open = true;
    loadServerConnections().then(function () {
      if (!c) return;
      var card = document.querySelector('[data-connector-card="' + id + '"]');
      var row = document.querySelector('[data-connector-open="' + id + '"]');
      if (card && row && !EXISTING_IDS[id]) openProgram(c, card, row);
      else if (EXISTING_IDS[id]) openExistingConnector(id);
      setTimeout(function () {
        note(id === "github" ? "githubNote" : "programNote", connected
          ? "اتربط " + c.name + " رسمياً ✓"
          : "ربط " + c.name + " ما كملش؛ جرّب من جديد.");
      }, 80);
    });
  }
  function bind() {
    bindCalendar(); bindDrive(); bindTelegram(); bindWebhook();
    bindConnectorCatalog();
    updateSummary();
    loadServerConnections();
    handleOAuthReturn();
    // حالة الإيميل وGitHub تتغير من ملفاتهما؛ الملخص يلحقها.
    if (typeof MutationObserver !== "undefined") {
      ["gmailConnStatus", "githubConnStatus", "calendarConnStatus",
       "driveConnStatus", "telegramConnStatus", "webhookConnStatus"].forEach(function (id) {
        var el = $(id);
        if (el) new MutationObserver(updateSummary).observe(el,
          { childList: true, characterData: true, subtree: true });
      });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})(typeof window !== "undefined" ? window : globalThis);
