// Astra — بدائل مجانية لتقليل عبء تحقق المنصات، بلا أي تجاوز.
// الفكرة: أضيق صلاحية، وضع اختبار/دعوات أولاً، وروابط مشاركة رسمية
// أو موصلات بتوكن صاحب الحساب حيث تسمح المنصة. أي استخدام عام
// لصلاحيات حساسة يفضل محتاج تحقق المنصة نفسها.
(function (global) {
  "use strict";

  var GOOGLE_SCOPE_LEVELS = {
    "https://www.googleapis.com/auth/gmail.labels": "non-sensitive",
    "https://www.googleapis.com/auth/gmail.send": "sensitive",
    "https://www.googleapis.com/auth/gmail.readonly": "restricted",
    "https://www.googleapis.com/auth/gmail.metadata": "restricted",
    "https://www.googleapis.com/auth/gmail.compose": "restricted",
    "https://www.googleapis.com/auth/gmail.modify": "restricted",
    "https://mail.google.com/": "restricted",
    "https://www.googleapis.com/auth/calendar.events": "sensitive",
    "https://www.googleapis.com/auth/drive.file": "non-sensitive",
    "https://www.googleapis.com/auth/youtube.readonly": "sensitive",
    "https://www.googleapis.com/auth/spreadsheets": "sensitive",
    "https://www.googleapis.com/auth/documents": "sensitive",
    "https://www.googleapis.com/auth/tasks": "sensitive"
  };
  var LEVEL_RANK = { "non-sensitive": 0, sensitive: 1, restricted: 2, unknown: 3 };

  function googlePlan(scopes, options) {
    options = options || {};
    var list = Array.isArray(scopes) ? scopes.slice() : [];
    var classified = list.map(function (scope) {
      return { scope: scope, level: GOOGLE_SCOPE_LEVELS[scope] || "unknown" };
    });
    var highest = classified.reduce(function (acc, item) {
      return LEVEL_RANK[item.level] > LEVEL_RANK[acc] ? item.level : acc;
    }, "non-sensitive");
    var recommendations = [];
    if (list.indexOf("https://www.googleapis.com/auth/gmail.readonly") >= 0) {
      recommendations.push("افصل قراءة Gmail عن الإرسال: الإرسال وحده gmail.send أخف من قراءة الصندوق كله.");
      recommendations.push("gmail.metadata مش بديل خفيف؛ هو كمان restricted عند جوجل.");
    }
    if (highest === "restricted") {
      recommendations.push("للتجربة والدعوات: Testing + test users. للجمهور: تحقق restricted، وتقييم أمان لو البيانات بتتخزن أو تمر على خادم.");
    } else if (highest === "sensitive") {
      recommendations.push("للتجربة: Testing + test users. للجمهور: تحقق sensitive بصفحة رئيسية وخصوصية وفيديو شرح.");
    } else if (highest === "non-sensitive") {
      recommendations.push("صلاحيات غير حساسة: تحقق أساسي فقط، ولسه لازم شاشة موافقة صحيحة.");
    }
    if (options.mailtoFallback !== false) {
      recommendations.push("بديل بلا OAuth للمسودات: رابط mailto أو فتح Gmail compose ويراجع المستخدم ويرسل بنفسه.");
    }
    return {
      provider: "google",
      scopes: classified,
      highest: highest,
      publicVerificationRequired: highest !== "non-sensitive",
      securityAssessmentPossible: highest === "restricted" &&
        Boolean(options.storesOrTransmitsOnServer),
      testingRoute: "OAuth consent screen in Testing with named test users",
      recommendations: recommendations
    };
  }

  function metaPlan(options) {
    options = options || {};
    var audience = options.audience || "own-assets";
    var publicUse = audience === "public" || audience === "other-businesses";
    return {
      provider: "meta",
      access: publicUse ? "advanced" : "standard",
      appReviewRequired: publicUse,
      businessVerificationLikely: publicUse,
      freeRoutes: publicUse ? [
        "روابط مشاركة رسمية وwa.me بضغطة المستخدم، بلا نشر تلقائي باسم غيره",
        "تيليجرام ببوت صاحب الحساب وويب هوك كبدائل نشر/إشعار فورية",
        "تجهيز المحتوى داخل Astra والمستخدم ينشر بنفسه لحد اعتماد Advanced Access"
      ] : [
        "Standard Access لحسابات وصفحات صاحب التطبيق أو من لهم دور عليه",
        "اختبار كامل قبل طلب Advanced Access"
      ],
      blocker: publicUse
        ? "النشر التلقائي لحسابات الجمهور محتاج App Review لكل صلاحية وتوثيق نشاط غالباً"
        : null
    };
  }

  function mailtoLink(input) {
    input = input || {};
    var to = String(input.to || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new Error("إيميل غير صالح");
    var params = [];
    if (input.subject) params.push("subject=" + encodeURIComponent(String(input.subject).slice(0, 300)));
    if (input.body) params.push("body=" + encodeURIComponent(String(input.body).slice(0, 5000)));
    return "mailto:" + to + (params.length ? "?" + params.join("&") : "");
  }

  function whatsappLink(input) {
    input = input || {};
    var digits = String(input.phone || "").replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) throw new Error("رقم واتساب غير صالح");
    var text = String(input.text || "").slice(0, 2000);
    return "https://wa.me/" + digits + (text ? "?text=" + encodeURIComponent(text) : "");
  }

  var api = {
    GOOGLE_SCOPE_LEVELS: GOOGLE_SCOPE_LEVELS,
    googlePlan: googlePlan,
    metaPlan: metaPlan,
    mailtoLink: mailtoLink,
    whatsappLink: whatsappLink
  };
  global.AstraVerification = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
