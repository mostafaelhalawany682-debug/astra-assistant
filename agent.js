// Astra — طبقة تنفيذ المهام جوه المحادثة، بنمط المساعدين الكبار:
// فهم الطلب ← تنفيذ مباشر بأداة حقيقية ← نتيجة جاهزة، من غير انتظار
// النموذج ومن غير كلام كثير. الأدوات هنا محلية وحتمية (حساب، تحويل،
// تاريخ، قائمة، تذكير، ملف، كلمة سر، تنظيف قائمة) فتشتغل فوراً وبنفس
// النتيجة كل مرة. أي تنفيذ خارجي (نشر/إرسال/رفع/تقديم) لا يتنفذ هنا:
// يُكتشف فقط، ويجهّزه النموذج، ثم بوابة موافقة صريحة قبل أي تنفيذ.
(function (global) {
  "use strict";

  // ---------- تطبيع النص والأرقام ----------
  function normalize(t) {
    return String(t || "")
      .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
      .replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
      .replace(/٫/g, ".").replace(/٪/g, "%").replace(/٬/g, "")
      .replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
      .replace(/ؤ/g, "و").replace(/ئ/g, "ي")
      .toLowerCase().trim();
  }
  function num(s) {
    if (s == null) return null;
    const v = parseFloat(String(s).replace(/,/g, ""));
    return Number.isFinite(v) ? v : null;
  }
  function fmt(v) {
    if (!Number.isFinite(v)) return String(v);
    const r = Math.round(v * 1e10) / 1e10;
    return Number.isInteger(r) ? r.toLocaleString("en-US")
      : r.toLocaleString("en-US", { maximumFractionDigits: 6 });
  }

  // ---------- آلة حاسبة آمنة (بلا eval) ----------
  // يدعم + - * / × ÷ ^ % والأقواس والسالب، بأسبقية عمليات صحيحة.
  function calcExpr(src) {
    const s = String(src).replace(/×/g, "*").replace(/÷/g, "/").replace(/,/g, "");
    if (!/^[\d\s.+\-*/^()%]+$/.test(s) || !/\d/.test(s)) return null;
    let i = 0;
    function peek() { while (s[i] === " ") i++; return s[i]; }
    function parseExpr() {
      let v = parseTerm();
      for (;;) { const c = peek(); if (c === "+") { i++; v += parseTerm(); }
        else if (c === "-") { i++; v -= parseTerm(); } else return v; }
    }
    function parseTerm() {
      let v = parseFactor();
      for (;;) { const c = peek(); if (c === "*") { i++; v *= parseFactor(); }
        else if (c === "/") { i++; const d = parseFactor(); if (d === 0) throw new Error("div0"); v /= d; }
        else return v; }
    }
    function parseFactor() {
      let v = parseUnary();
      if (peek() === "^") { i++; v = Math.pow(v, parseFactor()); }
      return v;
    }
    function parseUnary() {
      const c = peek();
      if (c === "-") { i++; return -parseUnary(); }
      if (c === "+") { i++; return parseUnary(); }
      let v = parsePrimary();
      if (peek() === "%") { i++; v = v / 100; }
      return v;
    }
    function parsePrimary() {
      if (peek() === "(") { i++; const v = parseExpr(); if (peek() !== ")") throw new Error("paren"); i++; return v; }
      const m = /^\d*\.?\d+/.exec(s.slice(i));
      if (!m) throw new Error("num");
      i += m[0].length;
      return parseFloat(m[0]);
    }
    try {
      const v = parseExpr();
      if (peek() !== undefined) return null;
      return Number.isFinite(v) && Math.abs(v) < 1e15 ? v : null;
    } catch (e) { return null; }
  }

  function result(toolId, title, text, extra) {
    return Object.assign({ handled: true, toolId, title, result: text }, extra || {});
  }

  // ---------- أدوات حسابية ----------
  function tryCalc(t) {
    let m;
    // خصم: "خصم 20% على 500" / "500 بعد خصم 20%"
    m = t.match(/خصم\s*(\d+(?:\.\d+)?)\s*%\s*(?:علي|من|عن)?\s*(\d[\d,]*(?:\.\d+)?)/) ||
        t.match(/(\d[\d,]*(?:\.\d+)?)\s*(?:جنيه|ريال|دولار)?\s*بعد\s*خصم\s*(\d+(?:\.\d+)?)\s*%/);
    if (m) {
      const a = num(m[1]), b = num(m[2]);
      const pct = /بعد\s*خصم/.test(t) ? b : a, price = /بعد\s*خصم/.test(t) ? a : b;
      if (pct != null && price != null && pct <= 100) {
        const off = price * pct / 100;
        return result("calc", "حساب خصم",
          "السعر بعد خصم " + fmt(pct) + "%: " + fmt(price - off) +
          "\nالخصم نفسه: " + fmt(off) + " · قبل الخصم: " + fmt(price));
      }
    }
    // نسبة من مبلغ: "15% من 2000" / "كام 15 في الميه من 2000"
    m = t.match(/(\d+(?:\.\d+)?)\s*(?:%|في الميه|بالمايه|بالمائه)\s*من\s*(\d[\d,]*(?:\.\d+)?)/);
    if (m) {
      const pct = num(m[1]), base = num(m[2]);
      if (pct != null && base != null)
        return result("calc", "حساب نسبة", fmt(pct) + "% من " + fmt(base) + " = " + fmt(base * pct / 100));
    }
    // قسط: "قسط 12000 على 12 شهر" (+ فايدة 10%)
    m = t.match(/قسط\s*(\d[\d,]*(?:\.\d+)?)\s*(?:جنيه|ريال|دولار)?\s*علي\s*(\d+)\s*(?:شهر|شهور|قسط|اقساط)?/);
    if (m) {
      const total = num(m[1]), months = num(m[2]);
      const fm = t.match(/فايد[هة]?\s*(\d+(?:\.\d+)?)\s*%/);
      if (total != null && months > 0) {
        const rate = fm ? num(fm[1]) : 0;
        const grand = total * (1 + rate / 100);
        return result("calc", "حساب قسط",
          "القسط الشهري: " + fmt(grand / months) + " × " + fmt(months) + " شهر" +
          (rate ? "\nالإجمالي بفايدة " + fmt(rate) + "%: " + fmt(grand) : "\nالإجمالي: " + fmt(grand)));
      }
    }
    // ربح/هامش: "اشتريت بـ800 وبعت بـ1000"
    m = t.match(/(?:اشتريت|تكلفه|التكلفه)\s*(?:ب|بـ)?\s*(\d[\d,]*(?:\.\d+)?)[\s\S]*?(?:بعت|بيع|البيع)\s*(?:ب|بـ)?\s*(\d[\d,]*(?:\.\d+)?)/);
    if (m) {
      const cost = num(m[1]), sell = num(m[2]);
      if (cost > 0 && sell != null) {
        const profit = sell - cost;
        return result("calc", "حساب ربح",
          "الربح: " + fmt(profit) + " (" + fmt(profit / cost * 100) + "% على التكلفة)" +
          "\nهامش الربح من سعر البيع: " + (sell ? fmt(profit / sell * 100) : "—") + "%");
      }
    }
    // تعبير حسابي صريح: "احسب ..." / "كام ..." / تعبير وحده
    m = t.match(/(?:احسب|حساب|كام|يساوي|=)\s*:?\s*([\d\s.+\-*/^()%×÷]+)/) ||
        t.match(/^([\d][\d\s.+\-*/^()%×÷]*[\d)%])\s*=?\s*$/);
    if (m && /[+\-*/^×÷]/.test(m[1])) {
      const v = calcExpr(m[1]);
      if (v != null)
        return result("calc", "حساب", m[1].trim().replace(/\*/g, "×").replace(/\//g, "÷") + " = " + fmt(v));
    }
    return null;
  }

  // ---------- تحويل وحدات ----------
  const UNITS = {
    // طول (متر)
    "متر": ["len", 1], "امتار": ["len", 1], "كيلومتر": ["len", 1000], "كم": ["len", 1000],
    "كيلو متر": ["len", 1000], "ميل": ["len", 1609.344], "اميال": ["len", 1609.344],
    "قدم": ["len", 0.3048], "بوصه": ["len", 0.0254], "انش": ["len", 0.0254], "إنش": ["len", 0.0254],
    "سم": ["len", 0.01], "سنتيمتر": ["len", 0.01], "مم": ["len", 0.001], "ياردة": ["len", 0.9144], "ياردا": ["len", 0.9144],
    // وزن (كيلوجرام) — "كيلو" وزن ما لم يتبعها متر
    "كيلوجرام": ["mass", 1], "كجم": ["mass", 1], "كيلو": ["mass", 1],
    "جرام": ["mass", 0.001], "جم": ["mass", 0.001], "رطل": ["mass", 0.453592],
    "باوند": ["mass", 0.453592], "طن": ["mass", 1000], "اوقيه": ["mass", 0.0283495],
    // حجم (لتر)
    "لتر": ["vol", 1], "مل": ["vol", 0.001], "مللي": ["vol", 0.001], "جالون": ["vol", 3.78541],
    // وقت (ثانية)
    "ثانيه": ["time", 1], "ثواني": ["time", 1], "دقيقه": ["time", 60], "دقايق": ["time", 60],
    "ساعه": ["time", 3600], "ساعات": ["time", 3600], "يوم": ["time", 86400], "ايام": ["time", 86400]
  };
  const UNIT_NAMES = Object.keys(UNITS).sort((a, b) => b.length - a.length);
  function tryConvert(t) {
    // حرارة
    let m = t.match(/(-?\d+(?:\.\d+)?)\s*(?:درجه\s*)?(?:ميويه|سيليزيوس|°c|c)\s*(?:ل|الي|إلي|to)\s*(?:فهرنهايت|°f|f)/);
    if (m) { const c = num(m[1]); return result("convert", "تحويل حرارة", fmt(c) + "° مئوية = " + fmt(c * 9 / 5 + 32) + "° فهرنهايت"); }
    m = t.match(/(-?\d+(?:\.\d+)?)\s*(?:درجه\s*)?(?:فهرنهايت|°f|f)\s*(?:ل|الي|إلي|to)\s*(?:ميويه|سيليزيوس|°c|c)/);
    if (m) { const f = num(m[1]); return result("convert", "تحويل حرارة", fmt(f) + "° فهرنهايت = " + fmt((f - 32) * 5 / 9) + "° مئوية"); }
    const unitRe = "(" + UNIT_NAMES.join("|") + ")";
    m = t.match(new RegExp("(?:حول|حوّل|تحويل)?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*" + unitRe + "\\s*(?:ل|الي|إلي|to)\\s*" + unitRe));
    if (!m) return null;
    const value = num(m[1]), from = UNITS[m[2]], to = UNITS[m[3]];
    if (value == null || !from || !to || from[0] !== to[0]) return null;
    return result("convert", "تحويل وحدات",
      fmt(value) + " " + m[2] + " = " + fmt(value * from[1] / to[1]) + " " + m[3]);
  }

  // ---------- تاريخ ووقت ----------
  const DAY = 86400000;
  function fmtDate(d) {
    return d.toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }
  function tryDate(t, now) {
    let m = t.match(/الفرق بين\s*(\d{4}-\d{2}-\d{2})\s*(?:و|و\s|and)\s*(\d{4}-\d{2}-\d{2})/);
    if (m) {
      const a = new Date(m[1] + "T00:00:00"), b = new Date(m[2] + "T00:00:00");
      if (!isNaN(a) && !isNaN(b)) {
        const days = Math.round(Math.abs(b - a) / DAY);
        return result("date", "فرق تاريخين", "الفرق: " + fmt(days) + " يوم (" + fmt(days / 7) + " أسبوع تقريباً)");
      }
    }
    m = t.match(/(?:بعد|كمان)\s*(\d+)\s*(يوم|ايام|اسبوع|اسابيع|شهر|شهور|سنه|سنين)/);
    if (m && /(تاريخ|يوم|امتي|هيبقي|يبقي|بعد|كمان)/.test(t)) {
      const n = num(m[1]);
      const mult = { "يوم": 1, "ايام": 1, "اسبوع": 7, "اسابيع": 7, "شهر": 30, "شهور": 30, "سنه": 365, "سنين": 365 }[m[2]];
      const d = new Date(now.getTime() + n * mult * DAY);
      return result("date", "تاريخ", "بعد " + fmt(n) + " " + m[2] + ": " + fmtDate(d));
    }
    if (/(النهارده|النهاردة|اليوم)\s*(ايه|كام|تاريخ)|تاريخ\s*(النهارده|اليوم)|^النهارده/.test(t)) {
      return result("date", "تاريخ اليوم", fmtDate(now));
    }
    return null;
  }

  // ---------- قائمة مهام تفاعلية ----------
  function splitItems(raw) {
    return String(raw || "").split(/[\n،,؛;]+|\s+-\s+/)
      .map(s => s.replace(/^[-•*\d.)\s]+/, "").trim()).filter(Boolean).slice(0, 50);
  }
  function tryChecklist(t, original) {
    if (!/(?:قائمه\s*مهام|قايمه\s*مهام|تشيك\s*ليست|مهام\s*[:：]|checklist|to-?do)/.test(t)) return null;
    const items = splitItems(afterColon(original));
    if (items.length < 2) return null;
    return result("checklist", "قائمة مهام",
      items.map(i => "☐ " + i).join("\n"), { checklist: items });
  }

  // ---------- تذكير بمؤقت حقيقي ----------
  function tryReminder(t, original) {
    const m = t.match(/(?:فكرني|ذكرني|نبهني|منبه|تذكير)\s*(?:بعد)?\s*(\d+(?:\.\d+)?)\s*(ثانيه|ثواني|دقيقه|دقايق|ساعه|ساعات)(?:\s*(?:ب|ان|إني|اني)?\s*([\s\S]*))?/);
    if (!m) return null;
    const n = num(m[1]);
    const mult = { "ثانيه": 1000, "ثواني": 1000, "دقيقه": 60000, "دقايق": 60000, "ساعه": 3600000, "ساعات": 3600000 }[m[2]];
    const delayMs = n * mult;
    if (!delayMs || delayMs > 7 * DAY) return null;
    const origLabel = String(original || "").match(/(?:ثانيه|ثواني|دقيقه|دقايق|ساعه|ساعات|دقائق|ساعة|دقيقة)\s*(?:ب|إن|ان|إني|اني)?\s*([\s\S]*)$/);
    const label = ((origLabel && origLabel[1]) || m[3] || "").replace(/^(?:ب|ان|اني)\s+/, "").trim() || "التذكير اللي طلبته";
    return result("reminder", "تذكير",
      "تمام ✓ هفكرك بعد " + fmt(n) + " " + m[2] + ": " + label,
      { reminder: { delayMs, label } });
  }

  // ---------- كلمة سر قوية مولّدة محلياً ----------
  function tryPassword(t, rand) {
    if (!/(كلمه سر|باسورد|password)/.test(t) || !/(اعمل|ولد|انشئ|جديده|قويه|generate)/.test(t)) return null;
    const lm = t.match(/(\d+)\s*(?:حرف|رمز|characters?)/);
    const len = Math.min(64, Math.max(8, lm ? num(lm[1]) : 16));
    const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "!@#$%^&*_-"];
    const all = sets.join("");
    const pick = set => set[Math.floor(rand() * set.length)];
    let chars = sets.map(pick);
    while (chars.length < len) chars.push(pick(all));
    for (let i = chars.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1)); [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    const pw = chars.join("");
    return result("password", "كلمة سر جديدة", pw + "\nاتولدت على جهازك ومش محفوظة عندي. انسخها واحفظها في مكان آمن.",
      { copyText: pw });
  }

  // ---------- عدّ وتنظيف نص ----------
  function afterColon(original) {
    const i = String(original).search(/[:：]/);
    return i >= 0 ? String(original).slice(i + 1).trim() : "";
  }
  function tryText(t, original) {
    if (/(عدد|عد|كام)\s*(الكلمات|كلمات|الحروف|حروف)/.test(t)) {
      const body = afterColon(original);
      if (!body) return null;
      const words = body.split(/\s+/).filter(Boolean).length;
      return result("text.count", "عدّ نص",
        "الكلمات: " + fmt(words) + " · الحروف: " + fmt(body.replace(/\s/g, "").length) +
        " · السطور: " + fmt(body.split(/\n/).filter(Boolean).length));
    }
    if (/(رتب|رتّب|شيل التكرار|احذف التكرار|نضف القايمه|نظف القائمه)/.test(t)) {
      const body = afterColon(original);
      const items = splitItems(body);
      if (items.length < 2) return null;
      const unique = [...new Set(items)];
      const sorted = /رتب/.test(t) ? unique.slice().sort((a, b) => a.localeCompare(b, "ar")) : unique;
      return result("text.clean", "قائمة منظمة", sorted.join("\n"),
        { copyText: sorted.join("\n") });
    }
    return null;
  }

  // ---------- إنشاء ملف قابل للتنزيل ----------
  function tryFile(t, original) {
    if (/(نزل|نزّل|حمل|حمّل)\s*(الرد|النتيجه|دي|ده)?\s*(?:ك)?\s*ملف/.test(t) && !afterColon(original)) {
      return result("file.last", "تنزيل ملف", "بنزّل آخر رد كملف…", { fileLast: true });
    }
    const m = t.match(/(?:اعمل|انشئ|جهز)\s*(?:لي)?\s*ملف\s*(نصي|txt|md|ماركداون|csv|اكسل|json)?\b/);
    if (!m || !afterColon(original)) return null;
    const kind = m[1] || "txt";
    const ext = { "نصي": "txt", "txt": "txt", "md": "md", "ماركداون": "md", "csv": "csv", "اكسل": "csv", "json": "json" }[kind] || "txt";
    let content = afterColon(original);
    if (ext === "csv" && !content.includes(",")) {
      content = splitItems(content).join("\n");
    }
    const nameMatch = String(original).match(/اسمه\s*([^\s:：]+)/);
    const name = ((nameMatch && nameMatch[1]) || "astra-file").replace(/[\\/:*?"<>|]/g, "-") + "." + ext;
    return result("file.create", "ملف جاهز", "الملف جاهز للتنزيل: " + name,
      { artifact: { filename: name, content, mime: ext === "json" ? "application/json" : "text/plain;charset=utf-8" } });
  }

  // ---------- كشف تنفيذ خارجي: تجهيز + موافقة، لا تنفيذ صامت ----------
  const EXTERNAL = [
    { toolId: "social.publish", re: /(?:^|\s)و?(انشر|انشره|انشرها|نزله|نزلها)\s+(?:علي|في|البوست|المنشور|ده|دي|فيسبوك|انستجرام|تيك|يوتيوب|تويتر|اكس)/ },
    { toolId: "gmail.send_reply", re: /و?(?:ابعت|ارسل|أرسل)\s+(?:ايميل|إيميل|رساله|رسالة)\s+(?:ل|الي|إلي)/ },
    { toolId: "github.push", re: /و?(?:ارفع|اعمل\s*push|push)\s*(?:الكود|المشروع|الملفات)?\s*(?:علي|الي)?\s*(?:github|جيت\s*هاب|جيتهاب)/ },
    { toolId: "page.publish", re: /و?(?:انشر|ارفع)\s+(?:الصفحه|الموقع)\s*(?:علي|برابط|لايف|حي)/ },
    { toolId: "social.publish", re: /(?:رد|ردي)\s+علي\s+(?:التعليق|التعليقات|الرساله|رسائل المتابعين)\s+(?:وانشر|وابعت|بنفسك)/ }
  ];
  function detectExternal(text) {
    const t = normalize(text);
    for (const e of EXTERNAL) if (e.re.test(t)) return { toolId: e.toolId };
    return null;
  }

  // ---------- المدخل الرئيسي ----------
  // يرجع نتيجة منفذة فعلاً، أو null فيكمل النموذج عادي.
  function tryExecute(text, options) {
    options = options || {};
    const now = options.now || new Date();
    const rand = options.random || Math.random;
    const t = normalize(text);
    if (!t) return null;
    // رابط في الطلب؟ التصفح والمعاينة شغل الخادم/الواجهة، لا أداة محلية.
    if (/(?:https?:\/\/|www\.)/.test(t)) return null;
    return tryFile(t, text) || tryChecklist(t, text) || tryReminder(t, text) ||
      tryPassword(t, rand) || tryConvert(t) || tryCalc(t) ||
      tryDate(t, now) || tryText(t, text) || null;
  }

  const api = { tryExecute, detectExternal, calcExpr, normalize, fmt };
  global.AstraAgent = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
