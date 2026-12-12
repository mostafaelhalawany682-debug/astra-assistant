// Astra — محرك الأدوات ومركز الموافقات وسجل النشاط.
// نمط الكبار في صورة واحدة: كل قدرة «أداة» بتعريف موحّد
// (اسم/وصف/قراءة أو كتابة/هل تحتاج موافقة)، وأي أداة كتابة لا تُنفَّذ
// إلا بعد موافقة صريحة من المستخدم على الطلب بعينه وبصمته، وكل حدث
// يتسجل في سجل نشاط يقدر المستخدم يراجعه.
// الحفظ محلي على الجهاز، ويُزامَن لخادم Supabase عند تسجيل الدخول
// (auth.js يتولى المزامنة) — من غير حساب يفضل السجل على الجهاز بس.
(function (global) {
  "use strict";

  // سجل الأدوات: التعريف فقط هنا؛ التنفيذ الفعلي عند صاحب الأداة
  // (gmail.js للإيميل مثلاً) ولا يمر إلا عبر بوابة الموافقة دي.
  var TOOLS = [
    { id: "gmail.list", name: "قراءة أحدث الإيميلات", access: "read", requiresApproval: false,
      description: "عرض أحدث رسائل صندوق الوارد بعد ربط الإيميل بإذن المستخدم." },
    { id: "gmail.draft_reply", name: "تجهيز مسودة رد إيميل", access: "read", requiresApproval: false,
      description: "صياغة مسودة رد للمراجعة، من غير أي إرسال." },
    { id: "gmail.send_reply", name: "إرسال رد إيميل", access: "write", requiresApproval: true,
      description: "إرسال الرد المراجَع من حساب المستخدم، بموافقته الصريحة على نصه بالظبط." },
    { id: "page.build", name: "بناء صفحة للمعاينة", access: "read", requiresApproval: false,
      description: "تجهيز صفحة HTML كاملة للمعاينة والنسخ والتنزيل جوه المحادثة." },
    { id: "page.publish", name: "نشر صفحة برابط حي", access: "write", requiresApproval: true,
      description: "نشر الصفحة برابط حي — مرحلة ربط لاحقة، ولا نشر إلا بموافقة صريحة." },
    { id: "github.prepare", name: "تجهيز مشروع GitHub", access: "read", requiresApproval: false,
      description: "هيكل ملفات وREADME وأوامر git جاهزة للنسخ جوه المحادثة." },
    { id: "github.push", name: "رفع على GitHub", access: "write", requiresApproval: true,
      description: "إنشاء مستودع ورفع ملف على حساب المستخدم المربوط، بموافقة صريحة على المحتوى بالظبط." },
    { id: "social.prepare", name: "تجهيز منشورات وردود سوشيال", access: "read", requiresApproval: false,
      description: "منشورات وردود جاهزة للمراجعة جوه المحادثة." },
    { id: "social.publish", name: "نشر على صفحات التواصل", access: "write", requiresApproval: true,
      description: "نشر أو رد على حساب المستخدم — مرحلة ربط لاحقة وبموافقة صريحة على كل نشر." },
    { id: "calc", name: "حساب فوري", access: "read", requiresApproval: false,
      description: "حسابات ونسب وخصم وقسط وربح تتنفذ جوه المحادثة على طول." },
    { id: "convert", name: "تحويل وحدات", access: "read", requiresApproval: false,
      description: "تحويل طول ووزن وحجم ووقت وحرارة جوه المحادثة." },
    { id: "date", name: "تاريخ ووقت", access: "read", requiresApproval: false,
      description: "تاريخ اليوم وتواريخ قادمة وفرق تاريخين." },
    { id: "checklist", name: "قائمة مهام", access: "read", requiresApproval: false,
      description: "قائمة مهام تفاعلية بعلامات إنجاز محفوظة على الجهاز." },
    { id: "reminder", name: "تذكير بمؤقت", access: "read", requiresApproval: false,
      description: "تذكير بعد مدة يحددها المستخدم، يظهر في المحادثة." },
    { id: "password", name: "كلمة سر قوية", access: "read", requiresApproval: false,
      description: "توليد كلمة سر على جهاز المستخدم، بلا حفظ عند Astra." },
    { id: "file.create", name: "إنشاء ملف للتنزيل", access: "read", requiresApproval: false,
      description: "ملف نصي أو CSV أو JSON جاهز للتنزيل من المحادثة." },
    { id: "memory.save", name: "حفظ ذاكرة المستخدم", access: "write", requiresApproval: true,
      description: "حفظ الاسم/الشغل/التفضيلات بإذن المستخدم، محلياً وخادمياً عند تسجيل الدخول." },
    { id: "web.search", name: "بحث ويب", access: "read", requiresApproval: false,
      description: "بحث مجاني وفتح أفضل النتائج ومصادر في آخر الرد." },
    { id: "web.browse", name: "تصفح رابط", access: "read", requiresApproval: false,
      description: "فتح رابط عام آمن ومعاينته وقراءة محتواه." },
    { id: "media.analyze", name: "فهم صورة أو ملف", access: "read", requiresApproval: false,
      description: "تحليل صورة أو PDF أو ملف نصي يرفعه المستخدم بنفسه." },
    { id: "memory.add", name: "حفظ حقيقة في الذاكرة", access: "read", requiresApproval: false,
      description: "حفظ ما يقوله المستخدم صراحة «افتكر إن…» على جهازه، ويقدر يمسحه." },
    { id: "schedule", name: "مهمة مجدولة", access: "read", requiresApproval: false,
      description: "تذكير في وقت معين أو كل يوم/أسبوع، محفوظ على الجهاز." },
    { id: "notes.add", name: "ملاحظات", access: "read", requiresApproval: false,
      description: "حفظ وبحث ملاحظات المستخدم على جهازه." },
    { id: "tasks.add", name: "مهام محفوظة", access: "read", requiresApproval: false,
      description: "قائمة مهام دائمة على الجهاز: إضافة وإنجاز وحذف." },
    { id: "link.create", name: "إنشاء رابط جاهز", access: "read", requiresApproval: false,
      description: "رابط واتساب من رقم أو رابط خرائط لمكان، جاهز للنسخ والمشاركة." },
    { id: "text.extract", name: "استخراج من نص", access: "read", requiresApproval: false,
      description: "استخراج الإيميلات أو أرقام الموبايل من نص يلصقه المستخدم." },
    { id: "calendar.create", name: "إنشاء حدث تقويم", access: "read", requiresApproval: false,
      description: "ملف تقويم ICS ورابط تقويم جوجل من كلام المستخدم، بلا ربط حساب." },
    { id: "contact.create", name: "إنشاء كارت اتصال", access: "read", requiresApproval: false,
      description: "ملف vCard جاهز للتنزيل من الاسم والرقم والإيميل." },
    { id: "data.backup", name: "نسخة احتياطية", access: "read", requiresApproval: false,
      description: "تنزيل واستيراد بيانات المستخدم المحلية (ذاكرة وملاحظات ومهام وتذكيرات ومحادثات) بلا أسرار أو حسابات." },
    { id: "date.timezone", name: "توقيت مدينة", access: "read", requiresApproval: false,
      description: "الوقت الحالي في مدينة يسميها المستخدم." },
    { id: "calendar.list", name: "قراءة أحداث التقويم", access: "read", requiresApproval: false,
      description: "عرض أحداث المستخدم القادمة بعد ربط تقويم جوجل بإذنه." },
    { id: "calendar.add", name: "إضافة حدث لتقويم جوجل", access: "write", requiresApproval: true,
      description: "إضافة حدث لتقويم المستخدم المربوط، بموافقة صريحة على عنوانه وميعاده بالظبط." },
    { id: "drive.list", name: "قراءة ملفات Drive", access: "read", requiresApproval: false,
      description: "عرض ملفات Astra في Drive المستخدم (صلاحية drive.file فقط)." },
    { id: "drive.create", name: "إنشاء ملف في Drive", access: "write", requiresApproval: true,
      description: "إنشاء ملف نصي في Drive المستخدم المربوط، بموافقة صريحة على اسمه ومحتواه." },
    { id: "telegram.send", name: "إرسال رسالة تيليجرام", access: "write", requiresApproval: true,
      description: "إرسال رسالة ببوت المستخدم نفسه، بموافقة صريحة على نصها ووجهتها." },
    { id: "webhook.send", name: "إرسال ويب هوك", access: "write", requiresApproval: true,
      description: "إرسال رسالة لرابط ويب هوك يلصقه المستخدم، بموافقة صريحة على نصها." },
    { id: "notion.create_page", name: "إنشاء صفحة Notion", access: "write", requiresApproval: true,
      description: "إنشاء صفحة في Notion المستخدم المربوط، بموافقة صريحة على عنوانها ومكانها." },
    { id: "figma.comment", name: "تعليق على ملف Figma", access: "write", requiresApproval: true,
      description: "نشر تعليق على ملف Figma المستخدم المربوط، بموافقة صريحة على نصه." },
    { id: "trello.create_card", name: "إنشاء كارت Trello", access: "write", requiresApproval: true,
      description: "إنشاء كارت في Trello المستخدم المربوط، بموافقة صريحة على عنوانه وقائمته." },
    { id: "dropbox.upload", name: "رفع ملف إلى Dropbox", access: "write", requiresApproval: true,
      description: "رفع ملف نصي إلى Dropbox المستخدم المربوط، بموافقة صريحة على اسمه ومحتواه." },
    { id: "todoist.create_task", name: "إضافة مهمة Todoist", access: "write", requiresApproval: true,
      description: "إضافة مهمة في Todoist المستخدم المربوط، بموافقة صريحة على نصها." },
    { id: "sheets.create", name: "إنشاء جدول Google Sheets", access: "write", requiresApproval: true,
      description: "إنشاء جدول في حساب جوجل المربوط، بموافقة صريحة على اسمه." },
    { id: "docs.create", name: "إنشاء مستند Google Docs", access: "write", requiresApproval: true,
      description: "إنشاء مستند في حساب جوجل المربوط، بموافقة صريحة على اسمه." },
    { id: "tasks.create", name: "إضافة مهمة Google Tasks", access: "write", requiresApproval: true,
      description: "إضافة مهمة لقائمة Google Tasks المربوطة، بموافقة صريحة على نصها وقائمتها." },
    { id: "github.connect", name: "ربط حساب GitHub", access: "write", requiresApproval: true,
      description: "ربط حساب المستخدم بتوكن يلصقه بنفسه؛ التوكن في ذاكرة الصفحة فقط ولا يُحفظ." }
  ];
  var TOOL_BY_ID = {};
  TOOLS.forEach(function (t) { TOOL_BY_ID[t.id] = t; });

  function tool(id) { return TOOL_BY_ID[id] || null; }

  // بصمة تربط الموافقة بالطلب بعينه (ليست أماناً تشفيرياً؛ الغرض منع
  // تنفيذ نسخة معدّلة لم يراجعها المستخدم).
  function fingerprint(value) {
    var s = typeof value === "string" ? value : JSON.stringify(value || {});
    var hash = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      hash ^= s.charCodeAt(i);
      hash = (hash * 0x01000193) >>> 0;
    }
    return "fp-" + hash.toString(16) + "-" + s.length;
  }

  function uid() {
    return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  // مخزن قابل للحقن للاختبار؛ في المتصفح localStorage.
  function defaultStore() {
    if (typeof localStorage !== "undefined") {
      return {
        get: function (k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } },
        set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
      };
    }
    var mem = {};
    return {
      get: function (k) { return mem[k] || null; },
      set: function (k, v) { mem[k] = v; }
    };
  }

  function createEngine(options) {
    options = options || {};
    var store = options.store || defaultStore();
    var onEvent = typeof options.onEvent === "function" ? options.onEvent : function () {};
    var APPROVALS_KEY = "astra_approvals";
    var ACTIVITY_KEY = "astra_activity";

    function load(key) { var v = store.get(key); return Array.isArray(v) ? v : []; }
    function save(key, list) { store.set(key, list.slice(-200)); }

    function logActivity(type, detail) {
      var entry = {
        id: uid(), at: new Date().toISOString(), type: type,
        toolId: (detail && detail.toolId) || null,
        summary: String((detail && detail.summary) || "").slice(0, 300)
      };
      var list = load(ACTIVITY_KEY);
      list.push(entry);
      save(ACTIVITY_KEY, list);
      onEvent("activity", entry);
      return entry;
    }

    // طلب موافقة لأداة كتابة: يرجع طلباً معلّقاً، ولا تنفيذ قبل قرار صريح.
    function requestApproval(toolId, summary, payload) {
      var t = tool(toolId);
      if (!t) throw new Error("أداة غير معروفة: " + toolId);
      if (!t.requiresApproval) throw new Error("الأداة دي لا تحتاج موافقة: " + toolId);
      var req = {
        id: uid(), toolId: toolId, toolName: t.name,
        summary: String(summary || "").slice(0, 500),
        fingerprint: fingerprint(payload == null ? summary : payload),
        status: "pending", requestedAt: new Date().toISOString(), decidedAt: null
      };
      var list = load(APPROVALS_KEY);
      list.push(req);
      save(APPROVALS_KEY, list);
      logActivity("approval_requested", { toolId: toolId, summary: req.summary });
      onEvent("approval", req);
      return req;
    }

    function decide(requestId, approved) {
      var list = load(APPROVALS_KEY);
      var req = null;
      list.forEach(function (r) { if (r.id === requestId) req = r; });
      if (!req) throw new Error("طلب موافقة غير موجود");
      if (req.status !== "pending") throw new Error("الطلب ده اتحسم قبل كده: " + req.status);
      req.status = approved ? "approved" : "rejected";
      req.decidedAt = new Date().toISOString();
      save(APPROVALS_KEY, list);
      logActivity(approved ? "approval_approved" : "approval_rejected",
        { toolId: req.toolId, summary: req.summary });
      onEvent("approval", req);
      return req;
    }

    // بوابة التنفيذ: أداة كتابة لا تمر إلا بطلب موافَق عليه وبصمة مطابقة
    // للحمولة الحالية؛ أي تعديل بعد الموافقة يوقف التنفيذ.
    function assertExecutable(toolId, approvalRequest, payload) {
      var t = tool(toolId);
      if (!t) throw new Error("أداة غير معروفة: " + toolId);
      if (!t.requiresApproval) return true;
      if (!approvalRequest || approvalRequest.toolId !== toolId ||
          approvalRequest.status !== "approved") {
        throw new Error("لا تنفيذ من غير موافقة صريحة على هذا الطلب");
      }
      if (payload != null && approvalRequest.fingerprint !== fingerprint(payload)) {
        throw new Error("الطلب اتعدل بعد الموافقة؛ راجعه ووافق من جديد");
      }
      return true;
    }

    function approvals() { return load(APPROVALS_KEY); }
    function pendingApprovals() {
      return load(APPROVALS_KEY).filter(function (r) { return r.status === "pending"; });
    }
    function activity() { return load(ACTIVITY_KEY); }
    function clearActivity() { save(ACTIVITY_KEY, []); }

    return {
      requestApproval: requestApproval, decide: decide,
      assertExecutable: assertExecutable, logActivity: logActivity,
      approvals: approvals, pendingApprovals: pendingApprovals,
      activity: activity, clearActivity: clearActivity
    };
  }

  var api = {
    TOOLS: TOOLS, tool: tool, fingerprint: fingerprint, createEngine: createEngine
  };
  global.AstraTools = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
