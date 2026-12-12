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
      .replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ـ/g, "")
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
    "ساعه": ["time", 3600], "ساعات": ["time", 3600], "يوم": ["time", 86400], "ايام": ["time", 86400],
    // مساحة (متر مربع)
    "متر مربع": ["area", 1], "امتار مربعه": ["area", 1], "كيلومتر مربع": ["area", 1000000],
    "هكتار": ["area", 10000], "فدان": ["area", 4200.83], "قيراط": ["area", 175.035], "سهم": ["area", 7.293],
    // بيانات (بايت)
    "بايت": ["data", 1], "كيلوبايت": ["data", 1024], "ميجابايت": ["data", 1048576], "ميجا": ["data", 1048576],
    "جيجابايت": ["data", 1073741824], "جيجا": ["data", 1073741824], "تيرابايت": ["data", 1099511627776], "تيرا": ["data", 1099511627776],
    // سرعة (م/ث)
    "متر في الثانيه": ["speed", 1], "كيلومتر في الساعه": ["speed", 1000/3600], "كم في الساعه": ["speed", 1000/3600],
    "ميل في الساعه": ["speed", 0.44704]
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
      { reminder: { delayMs, label },
        schedule: { label, repeat: null, delayMs } });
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


  // ---------- مهام مجدولة: بكرة/يوم معين/كل يوم/كل أسبوع ----------
  const WEEKDAYS = { "الاحد": 0, "الاثنين": 1, "الثلاثاء": 2, "الاربعاء": 3,
    "الخميس": 4, "الجمعه": 5, "السبت": 6 };
  function parseClock(t) {
    const m = t.match(/(?:الساعه|ساعه)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(صباحا|صباحاً|مساء|مساءً|ظهرا|عصرا|ليلا|بالليل|am|pm)?/);
    if (!m) return null;
    let hour = num(m[1]); const minute = m[2] ? num(m[2]) : 0;
    const period = m[3] || "";
    if (hour == null || hour > 23 || minute > 59) return null;
    if (/(مساء|عصرا|ليلا|بالليل|pm)/.test(period) && hour < 12) hour += 12;
    if (/(صباحا|am)/.test(period) && hour === 12) hour = 0;
    if (/ظهرا/.test(period) && hour < 12) hour += 12;
    return { hour, minute };
  }
  function scheduleLabel(original) {
    return String(original || "")
      .replace(/(?:فكرني|ذكرني|نبهني|تذكير|منبه)/g, " ")
      .replace(/(?:كل\s+يوم|يومياً|يوميا|كل\s+أسبوع|كل\s+اسبوع|أسبوعياً|اسبوعيا)/g, " ")
      .replace(/(?:بكرة|بكره|غداً|غدا|النهارده|النهاردة|اليوم)/g, " ")
      .replace(/(?:يوم\s+)?(?:الأحد|الاحد|الاثنين|الثلاثاء|الأربعاء|الاربعاء|الخميس|الجمعة|الجمعه|السبت)/g, " ")
      .replace(/(?:الساعة|الساعه|ساعة|ساعه)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:صباحاً|صباحا|مساءً|مساء|ظهراً|ظهرا|عصراً|عصرا|ليلاً|ليلا|بالليل|am|pm)?/gi, " ")
      .replace(/^\s*(?:ب(?=ال)|ب|إن|ان|إني|اني|على|علي)\s*/, " ")
      .replace(/\s+/g, " ").trim();
  }
  function trySchedule(t, original, now) {
    if (!/(فكرني|ذكرني|نبهني|تذكير|منبه)/.test(t)) return null;
    const clock = parseClock(t);
    if (!clock) return null;
    const label = scheduleLabel(original) || "التذكير اللي طلبته";
    const at = new Date(now);
    at.setHours(clock.hour, clock.minute, 0, 0);
    let repeat = null, when = "";
    if (/(كل يوم|يوميا)/.test(t)) {
      repeat = "daily";
      if (at <= now) at.setDate(at.getDate() + 1);
      when = "كل يوم الساعة " + fmt(clock.hour) + ":" + String(clock.minute).padStart(2, "0");
    } else if (/(كل اسبوع|اسبوعيا)/.test(t)) {
      repeat = "weekly";
      const dayName = Object.keys(WEEKDAYS).find(d => t.includes(d));
      if (dayName) {
        let add = (WEEKDAYS[dayName] - now.getDay() + 7) % 7;
        at.setDate(at.getDate() + add);
        if (at <= now) at.setDate(at.getDate() + 7);
      } else if (at <= now) at.setDate(at.getDate() + 7);
      when = "كل أسبوع " + fmtDate(at) + " الساعة " + fmt(clock.hour) + ":" + String(clock.minute).padStart(2, "0");
    } else if (/(بكره|غدا)/.test(t)) {
      at.setDate(at.getDate() + 1);
      when = "بكرة الساعة " + fmt(clock.hour) + ":" + String(clock.minute).padStart(2, "0");
    } else {
      const dayName = Object.keys(WEEKDAYS).find(d => t.includes(d));
      if (dayName && !/(النهارده|اليوم)/.test(t)) {
        let add = (WEEKDAYS[dayName] - now.getDay() + 7) % 7;
        at.setDate(at.getDate() + add);
        if (at <= now) at.setDate(at.getDate() + 7);
      } else if (at <= now) at.setDate(at.getDate() + 1);
      when = fmtDate(at) + " الساعة " + fmt(clock.hour) + ":" + String(clock.minute).padStart(2, "0");
    }
    return result("schedule", "مهمة مجدولة",
      "تمام ✓ هفكرك " + when + ": " + label,
      { schedule: { label, repeat, at: at.toISOString() } });
  }

  // ---------- ذاكرة وملاحظات ومهام وبحث محادثات (تنفيذها في الواجهة) ----------
  function tryMemory(t, original) {
    let pm = String(original).match(/^(?:اسمي|أنا اسمي|انا اسمي)\s+([\s\S]{2,60})$/);
    if (pm) return result("memory.add", "ذاكرة", "حفظتها ✓",
      { localAction: { type: "memory.profile", field: "name", value: pm[1].trim().replace(/[.。]+$/, "") } });
    pm = String(original).match(/^(?:شغلي|أنا بشتغل|انا بشتغل|مهنتي)\s+([\s\S]{2,80})$/);
    if (pm) return result("memory.add", "ذاكرة", "حفظتها ✓",
      { localAction: { type: "memory.profile", field: "job", value: pm[1].trim().replace(/[.。]+$/, "") } });
    let m = String(original).match(/(?:افتكر|احفظ|خليك فاكر|remember)\s*(?:ان|إن|that)?\s*[:：]?\s*([\s\S]+)/i);
    if (m && /(افتكر|احفظ|خليك فاكر|remember)/.test(t) && !/(ملاحظه|ملاحظة)/.test(t)) {
      const fact = m[1].trim().replace(/[.。]+$/, "").slice(0, 200);
      if (fact.length >= 2)
        return result("memory.add", "ذاكرة", "حفظتها ✓", { localAction: { type: "memory.add", fact } });
    }
    m = String(original).match(/(?:انسى|انس|امسح من ذاكرتك|forget)\s*(?:ان|إن|that)?\s*[:：]?\s*([\s\S]+)/i);
    if (m && /(انسى|انس|امسح من ذاكرتك|forget)/.test(t)) {
      const fact = m[1].trim().slice(0, 200);
      if (fact.length >= 2)
        return result("memory.remove", "ذاكرة", "بنمسحها من ذاكرتي…", { localAction: { type: "memory.remove", fact } });
    }
    if (/(ايه اللي فاكره عني|فاكر ايه عني|ايه ذاكرتك|ذاكرتك عني|what do you remember)/.test(t))
      return result("memory.list", "ذاكرتي عنك", "…", { localAction: { type: "memory.list" } });
    return null;
  }
  function tryNotes(t, original) {
    let m = String(original).match(/(?:احفظ|اكتب|سجل)\s*(?:لي)?\s*ملاحظة\s*[:：]?\s*([\s\S]+)/);
    if (m && m[1].trim().length >= 2)
      return result("notes.add", "ملاحظة", "اتحفظت ✓", { localAction: { type: "notes.add", text: m[1].trim().slice(0, 1000) } });
    m = String(original).match(/(?:دور|ابحث)\s*(?:لي)?\s*في\s*ملاحظاتي\s*(?:عن|علي|على)?\s*([\s\S]+)/);
    if (m && m[1].trim())
      return result("notes.search", "ملاحظاتك", "…", { localAction: { type: "notes.search", query: m[1].trim() } });
    if (/^(ملاحظاتي|اعرض ملاحظاتي|وريني ملاحظاتي)$/.test(t))
      return result("notes.list", "ملاحظاتك", "…", { localAction: { type: "notes.list" } });
    return null;
  }
  function tryTasks(t, original) {
    let m = String(original).match(/(?:ضيف|أضف|اضف)\s*(?:لي)?\s*(?:مهمة|مهمه|تاسك)\s*[:：]?\s*([\s\S]+)/);
    if (m && m[1].trim().length >= 2) {
      const raw = m[1].trim();
      const due = /(بكره|بكرة|غدا|غداً)/.test(normalize(raw)) ? "tomorrow"
        : /(النهارده|النهاردة|اليوم)/.test(normalize(raw)) ? "today" : null;
      return result("tasks.add", "مهامك", "اتضافت ✓",
        { localAction: { type: "tasks.add", text: raw.slice(0, 300), due } });
    }
    m = String(original).match(/(?:خلصت|أنجزت|انجزت|تم)\s*(?:مهمة|مهمه)\s*[:：]?\s*([\s\S]+)/);
    if (m && m[1].trim())
      return result("tasks.done", "مهامك", "…", { localAction: { type: "tasks.done", query: m[1].trim() } });
    m = String(original).match(/(?:امسح|احذف|شيل)\s*(?:مهمة|مهمه)\s*[:：]?\s*([\s\S]+)/);
    if (m && m[1].trim())
      return result("tasks.remove", "مهامك", "…", { localAction: { type: "tasks.remove", query: m[1].trim() } });
    if (/^(مهامي|اعرض مهامي|وريني مهامي|قائمة مهامي|قائمه مهامي)$/.test(t))
      return result("tasks.list", "مهامك", "…", { localAction: { type: "tasks.list" } });
    return null;
  }
  function tryHistorySearch(t, original) {
    const m = String(original).match(/(?:دور|ابحث)\s*(?:لي)?\s*في\s*محادثاتي\s*(?:عن|علي|على)?\s*([\s\S]+)/);
    if (m && m[1].trim().length >= 2)
      return result("history.search", "محادثاتك", "…", { localAction: { type: "history.search", query: m[1].trim() } });
    return null;
  }

  // ---------- أدوات حسابية ونصية إضافية ----------
  function tryMoreTools(t, original, now, rand) {
    let m;
    // تقسيم فاتورة
    m = t.match(/(?:اقسم|قسم|فاتوره|حساب)\s*(\d[\d,]*(?:\.\d+)?)\s*(?:جنيه|ريال|دولار)?\s*(?:علي|على|بين)\s*(\d+)\s*(?:شخص|اشخاص|أشخاص|افراد|أفراد|واحد)?/);
    if (m) {
      const total = num(m[1]), people = num(m[2]);
      const tipM = t.match(/(?:بقشيش|تيبس|خدمه|خدمة)\s*(\d+(?:\.\d+)?)\s*%/);
      const tip = tipM ? num(tipM[1]) : 0;
      if (total != null && people > 0) {
        const grand = total * (1 + tip / 100);
        return result("calc.split", "تقسيم فاتورة",
          "كل واحد يدفع: " + fmt(grand / people) + " (" + fmt(people) + " أشخاص)" +
          (tip ? "\nالإجمالي ببقشيش " + fmt(tip) + "%: " + fmt(grand) : ""));
      }
    }
    // ضريبة قيمة مضافة
    m = t.match(/(?:ضيف|اضف|أضف)\s*ضريبه\s*(\d+(?:\.\d+)?)\s*%\s*(?:علي|على|ل)?\s*(\d[\d,]*(?:\.\d+)?)/);
    if (m) {
      const rate = num(m[1]), base = num(m[2]);
      return result("calc.vat", "ضريبة", "الإجمالي بضريبة " + fmt(rate) + "%: " + fmt(base * (1 + rate / 100)) +
        "\nالضريبة نفسها: " + fmt(base * rate / 100));
    }
    m = t.match(/(?:شيل|اخصم|احسب)\s*الضريبه\s*(?:من)?\s*(\d[\d,]*(?:\.\d+)?)\s*(?:بنسبه|بنسبة)?\s*(\d+(?:\.\d+)?)\s*%/);
    if (m) {
      const gross = num(m[1]), rate = num(m[2]);
      const net = gross / (1 + rate / 100);
      return result("calc.vat", "ضريبة", "قبل الضريبة: " + fmt(net) + "\nالضريبة (" + fmt(rate) + "%): " + fmt(gross - net));
    }
    // نسبة تغير
    m = t.match(/(?:زاد|نقص|تغير|اتغير)\s*(?:من)?\s*(\d[\d,]*(?:\.\d+)?)\s*(?:ل|الي|إلي|لـ)\s*(\d[\d,]*(?:\.\d+)?)/);
    if (m) {
      const from = num(m[1]), to = num(m[2]);
      if (from) {
        const pct = (to - from) / from * 100;
        return result("calc.change", "نسبة تغير",
          (pct >= 0 ? "زيادة " : "نقص ") + fmt(Math.abs(pct)) + "% (من " + fmt(from) + " لـ" + fmt(to) + ")");
      }
    }
    // مؤشر كتلة الجسم
    if (/(موشر كتله|bmi)/.test(t)) {
      const w = t.match(/(?:وزني|الوزن)\s*(\d+(?:\.\d+)?)/);
      const h = t.match(/(?:طولي|الطول)\s*(\d+(?:\.\d+)?)/);
      if (w && h) {
        const weight = num(w[1]);
        let height = num(h[1]); if (height > 3) height = height / 100;
        const bmi = weight / (height * height);
        const label = bmi < 18.5 ? "أقل من الطبيعي" : bmi < 25 ? "طبيعي" : bmi < 30 ? "وزن زايد" : "سمنة";
        return result("calc.bmi", "مؤشر كتلة الجسم", fmt(Math.round(bmi*10)/10) + " — " + label +
          "\nده مؤشر عام مش تشخيص طبي.");
      }
    }
    // العمر
    m = t.match(/(?:عمري|احسب عمري|عمر)\s*(?:لو اتولدت|اتولدت|ميلادي|مولود)?\s*(?:في)?\s*(\d{4})[-/](\d{1,2})[-/](\d{1,2})/) ||
        t.match(/(?:عمري|احسب عمري)\s*(?:لو اتولدت|اتولدت|ميلادي)?\s*(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (m) {
      const ymd = m[1].length === 4 ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]];
      const birth = new Date(+ymd[0], +ymd[1] - 1, +ymd[2]);
      if (!isNaN(birth) && birth <= now) {
        let years = now.getFullYear() - birth.getFullYear();
        const hadBirthday = now.getMonth() > birth.getMonth() ||
          (now.getMonth() === birth.getMonth() && now.getDate() >= birth.getDate());
        if (!hadBirthday) years--;
        const days = Math.floor((now - birth) / DAY);
        return result("date.age", "عمرك", fmt(years) + " سنة (" + fmt(days) + " يوم)");
      }
    }
    // اختيار عشوائي / عملة / نرد
    if (/(ارمي عمله|ارمي عملة|وش ولا كتابه|coin flip)/.test(t))
      return result("random", "عملة", rand() < 0.5 ? "وش 🪙" : "كتابة 🪙");
    if (/(ارمي نرد|ارمي زهر|dice)/.test(t))
      return result("random", "نرد", "🎲 " + (1 + Math.floor(rand() * 6)));
    m = String(original).match(/(?:اختار|اختر)\s*(?:لي)?\s*(?:بين|من)?\s*[:：]?\s*([\s\S]+)/);
    if (m && /(اختار|اختر)/.test(t)) {
      const options = m[1].split(/\s+ولا\s+|\s+أو\s+|\s+او\s+|،|,|\s+و\s+/).map(s => s.trim()).filter(Boolean);
      if (options.length >= 2) {
        const pick = options[Math.floor(rand() * options.length)];
        return result("random", "اختيار", "اخترت لك: " + pick);
      }
    }
    // UUID
    if (/(?:اعمل|ولد|انشئ)\s*(?:لي)?\s*uuid/i.test(t)) {
      const hex = n => Math.floor(rand() * 16).toString(16);
      const uuid = "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c =>
        c === "x" ? hex() : (8 + Math.floor(rand() * 4)).toString(16));
      return result("uuid", "UUID", uuid, { copyText: uuid });
    }
    // تنسيق JSON
    if (/(نسق|نظّف|نظف|اتاكد من|تحقق من)\s*json/i.test(t) || /json\s*[:：]/i.test(t)) {
      const body = afterColon(original);
      if (body) {
        try {
          const pretty = JSON.stringify(JSON.parse(body), null, 2);
          return result("text.json", "JSON سليم ✓", pretty, { copyText: pretty });
        } catch (e) {
          return result("text.json", "JSON فيه خطأ", "مش JSON سليم: " + e.message);
        }
      }
    }
    // Base64
    m = String(original).match(/(?:حول|حوّل|شفر)\s*(?:لـ?|الي|إلي)?\s*base64\s*[:：]?\s*([\s\S]+)/i);
    if (m && m[1].trim()) {
      const text = m[1].trim();
      const encoded = typeof Buffer !== "undefined"
        ? Buffer.from(text, "utf8").toString("base64")
        : btoa(unescape(encodeURIComponent(text)));
      return result("text.base64", "Base64", encoded, { copyText: encoded });
    }
    m = String(original).match(/(?:فك|فك تشفير)\s*base64\s*[:：]?\s*([A-Za-z0-9+/=]+)/i);
    if (m) {
      try {
        const decoded = typeof Buffer !== "undefined"
          ? Buffer.from(m[1], "base64").toString("utf8")
          : decodeURIComponent(escape(atob(m[1])));
        return result("text.base64", "فك Base64", decoded, { copyText: decoded });
      } catch (e) { return result("text.base64", "Base64", "النص ده مش Base64 سليم."); }
    }
    // ألوان
    m = t.match(/#([0-9a-f]{6})\b/);
    if (m && /(لون|rgb|حول)/.test(t)) {
      const n = parseInt(m[1], 16);
      return result("color", "لون", "#" + m[1] + " = rgb(" + (n >> 16 & 255) + ", " + (n >> 8 & 255) + ", " + (n & 255) + ")");
    }
    m = t.match(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/);
    if (m && /(لون|hex|حول)/.test(t)) {
      const hex = "#" + [m[1], m[2], m[3]].map(v => Math.min(255, +v).toString(16).padStart(2, "0")).join("");
      return result("color", "لون", m[0] + " = " + hex, { copyText: hex });
    }
    // CSV لجدول
    if (/(حول|حوّل)\s*(?:لي)?\s*(?:ل)?جدول/.test(t)) {
      const body = afterColon(original);
      const rows = body.split(/\n/).map(r => r.split(/[,،;\t]/).map(c => c.trim())).filter(r => r.length > 1);
      if (rows.length >= 2) {
        const head = "| " + rows[0].join(" | ") + " |";
        const sep = "| " + rows[0].map(() => "---").join(" | ") + " |";
        const table = [head, sep, ...rows.slice(1).map(r => "| " + r.join(" | ") + " |")].join("\n");
        return result("text.table", "جدول", table, { copyText: table });
      }
    }
    return null;
  }

  // ---------- أدوات إنجاز إضافية: روابط واستخراج وحساب تجاري وهجري ----------
  function tryExtraTools(t, original, now) {
    let m;
    // سعر بيع بربح مستهدف: "عاوز أكسب 30% على تكلفة 800"
    m = t.match(/(?:اكسب|ربح|هامش)\s*(\d+(?:\.\d+)?)\s*%\s*(?:علي|على|من)?\s*(?:تكلفه|التكلفه)?\s*(\d[\d,]*(?:\.\d+)?)/);
    if (m) {
      const pct = num(m[1]), cost = num(m[2]);
      if (pct != null && cost > 0) {
        const sell = cost * (1 + pct / 100);
        return result("calc", "سعر البيع", "بيع بـ" + fmt(sell) + " (ربح " + fmt(sell - cost) + " = " + fmt(pct) + "% على التكلفة)");
      }
    }
    // خصم عكسي: "بعد خصم 20% بقى 400 كان كام"
    m = t.match(/بعد\s*خصم\s*(\d+(?:\.\d+)?)\s*%\s*(?:بقي|بقى|اصبح|صار)?\s*(\d[\d,]*(?:\.\d+)?)/);
    if (m && /(كان|اصل|قبل)/.test(t)) {
      const pct = num(m[1]), after = num(m[2]);
      if (pct != null && pct < 100 && after != null)
        return result("calc", "السعر قبل الخصم", "كان " + fmt(after / (1 - pct / 100)) + " قبل خصم " + fmt(pct) + "%");
    }
    // متوسط / مجموع أرقام
    m = t.match(/(متوسط|مجموع|اجمع|جمع)\s*(?:الارقام|الأرقام|دي|دول)?\s*[:：]?\s*([\d\s,،و+\-.]+)/);
    if (m && /(متوسط|مجموع|اجمع)/.test(t)) {
      const nums = (m[2].match(/\d[\d,]*(?:\.\d+)?/g) || []).map(num).filter(v => v != null);
      if (nums.length >= 2) {
        const sum = nums.reduce((a, b) => a + b, 0);
        return result("calc", m[1] === "متوسط" ? "متوسط" : "مجموع",
          (m[1] === "متوسط" ? "المتوسط: " + fmt(sum / nums.length) : "المجموع: " + fmt(sum)) +
          " (" + fmt(nums.length) + " أرقام · المجموع " + fmt(sum) + ")");
      }
    }
    // رابط واتساب من رقم (مصري أو دولي) + رسالة اختيارية بعد نقطتين
    m = String(original).match(/(?:رابط\s*)?واتساب\s*(?:لرقم|ل)?\s*([+\d][\d\s-]{7,}\d)\s*(?:[:：]\s*([\s\S]+))?/);
    if (m && /(واتساب|whatsapp)/i.test(t)) {
      let digits = m[1].replace(/\D/g, "");
      if (digits.startsWith("00")) digits = digits.slice(2);
      if (/^01\d{9}$/.test(digits)) digits = "20" + digits.slice(1);
      if (digits.length >= 10 && digits.length <= 15) {
        const link = "https://wa.me/" + digits + (m[2] && m[2].trim() ? "?text=" + encodeURIComponent(m[2].trim()) : "");
        return result("link.create", "رابط واتساب", link, { copyText: link });
      }
      return result("link.create", "رابط واتساب", "الرقم ده مش كامل. ابعته بكود الدولة أو رقم مصري 11 رقم.");
    }
    // رابط خرائط
    m = String(original).match(/(?:رابط\s*)?(?:خرائط|خريطة|لوكيشن|maps)\s*(?:ل|لـ)?\s*[:：]?\s*([\s\S]+)/i);
    if (m && m[1].trim().length >= 2 && /(خرائط|خرايط|خريطه|لوكيشن|maps)/.test(t)) {
      const link = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(m[1].trim());
      return result("link.create", "رابط خرائط", link, { copyText: link });
    }
    // استخراج إيميلات / أرقام موبايل من نص
    if (/(استخرج|طلع|هات)\s*(?:لي)?\s*(الايميلات|الإيميلات|ايميلات|ارقام الموبايل|أرقام الموبايل|الموبايلات)/.test(t)) {
      const body = afterColon(original) || String(original);
      const emails = [...new Set(body.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [])];
      const phones = [...new Set((body.match(/(?:\+?20)?01[0125]\d{8}/g) || []))];
      const wantPhones = /(موبايل|الموبايلات)/.test(t);
      const found = wantPhones ? phones : emails;
      return result("text.extract", wantPhones ? "أرقام الموبايل" : "الإيميلات",
        found.length ? found.join("\n") : "مش لاقي " + (wantPhones ? "أرقام موبايل" : "إيميلات") + " في النص.",
        found.length ? { copyText: found.join("\n") } : {});
    }
    // التاريخ الهجري
    if (/(هجري|الهجري)/.test(t) && /(تاريخ|النهارده|اليوم|كام)/.test(t)) {
      try {
        const hijri = new Intl.DateTimeFormat("ar-EG-u-ca-islamic", { day: "numeric", month: "long", year: "numeric" }).format(now);
        return result("date", "التاريخ الهجري", hijri);
      } catch (e) { return null; }
    }
    // قائمة / إلغاء التذكيرات المجدولة بالكلام
    if (/^(تذكيراتي|مهامي المجدوله|اعرض تذكيراتي|وريني تذكيراتي)$/.test(t))
      return result("schedule", "تذكيراتك", "…", { localAction: { type: "schedule.list" } });
    m = String(original).match(/(?:الغي|إلغاء|امسح|احذف)\s*(?:تذكير|منبه)\s*[:：]?\s*([\s\S]+)/);
    if (m && m[1].trim().length >= 2)
      return result("schedule", "تذكيراتك", "…", { localAction: { type: "schedule.cancel", query: m[1].trim() } });
    return null;
  }


  // ---------- تقويم وجهات اتصال وروابط وتوقيت ونسخة احتياطية ----------
  function icsDate(d){return d.toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";}
  function escIcs(x){return String(x).replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\n/g,"\\n");}
  function tryFreeTools(t, original, now) {
    let m;
    if (/^(اعمل|جهز|نزل)?\s*(لي)?\s*(نسخه احتياطيه|نسخة احتياطية|باك اب|backup)$/.test(t) ||
        /(اعمل|جهز|نزل)\s*(لي)?\s*نسخه احتياطيه/.test(t))
      return result("data.backup", "نسخة احتياطية", "بنزّل نسخة بياناتك ✓",
        { localAction: { type: "data.export" } });
    // حدث تقويم: "اعمل حدث: اجتماع بكرة الساعة 9" / "ضيف للتقويم ..."
    m = String(original).match(/(?:اعمل|أنشئ|انشئ|ضيف|أضف)\s*(?:لي)?\s*(?:حدث|موعد)?\s*(?:في\s*)?(?:التقويم|تقويم|كالندر|calendar)?\s*[:：]?\s*([\s\S]+)/i);
    if (m && /(حدث|تقويم|كالندر|calendar)/.test(t) && m[1].trim().length >= 2) {
      const clock = parseClock(t) || { hour: 9, minute: 0 };
      const at = new Date(now); at.setHours(clock.hour, clock.minute, 0, 0);
      const dm = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (dm) at.setFullYear(+dm[1], +dm[2] - 1, +dm[3]);
      else if (/(بكره|غدا)/.test(t)) at.setDate(at.getDate() + 1);
      else {
        const dayName = Object.keys(WEEKDAYS).find(d => t.includes(d));
        if (dayName) { let add = (WEEKDAYS[dayName] - now.getDay() + 7) % 7;
          at.setDate(at.getDate() + add); if (at <= now) at.setDate(at.getDate() + 7); }
        else if (at <= now) at.setDate(at.getDate() + 1);
      }
      const durM = t.match(/(?:لمده|مدة|مدته)\s*(\d+(?:\.\d+)?)\s*(ساعه|ساعات|دقيقه|دقايق)/);
      const durMin = durM ? num(durM[1]) * (/(ساعه|ساعات)/.test(durM[2]) ? 60 : 1) : 60;
      const end = new Date(at.getTime() + durMin * 60000);
      const title = scheduleLabel(m[1]).replace(/(?:حدث|تقويم|كالندر)/g, " ").replace(/\s+/g, " ").trim() || "موعد";
      const ics = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Astra//AR","BEGIN:VEVENT",
        "UID:" + Date.now() + "@astra","DTSTAMP:" + icsDate(now),
        "DTSTART:" + icsDate(at),"DTEND:" + icsDate(end),
        "SUMMARY:" + escIcs(title),"END:VEVENT","END:VCALENDAR"].join("\r\n");
      const g = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" +
        encodeURIComponent(title) + "&dates=" + icsDate(at) + "/" + icsDate(end);
      return result("calendar.create", "حدث تقويم",
        "الحدث جاهز ✓ " + title + " — " + fmtDate(at) + " الساعة " +
        fmt(clock.hour) + ":" + String(clock.minute).padStart(2, "0") +
        "\nنزّل ملف التقويم أو افتحه في تقويم جوجل:\n" + g,
        { artifact: { filename: "astra-event.ics", content: ics, mime: "text/calendar;charset=utf-8" },
          copyText: g });
    }
    // كارت اتصال vCard: "اعمل كارت اتصال: أحمد، 0100...، a@b.com"
    m = String(original).match(/(?:اعمل|أنشئ|انشئ|جهز)\s*(?:لي)?\s*(?:كارت|بطاقة|بطاقه)\s*(?:اتصال|تواصل|vcard)?\s*[:：]?\s*([\s\S]+)/i);
    if (m && /(كارت|بطاقه|vcard)/.test(t)) {
      const body = m[1];
      const email = (body.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/) || [])[0] || "";
      const phone = (body.match(/\+?[\d][\d\s-]{7,}\d/) || [])[0] || "";
      const name = body.replace(email, "").replace(phone, "").split(/[,،\n]/)[0].trim();
      if (name && (phone || email)) {
        const vcf = ["BEGIN:VCARD","VERSION:3.0","FN:" + name,
          phone ? "TEL;TYPE=CELL:" + phone.replace(/[\s-]/g, "") : "",
          email ? "EMAIL:" + email : "","END:VCARD"].filter(Boolean).join("\r\n");
        return result("contact.create", "كارت اتصال", "الكارت جاهز ✓ " + name,
          { artifact: { filename: "astra-contact.vcf", content: vcf, mime: "text/vcard;charset=utf-8" } });
      }
    }
    // روابط اتصال مباشرة
    m = String(original).match(/(?:رابط\s*)?(?:ايميل|إيميل|ميل)\s*(?:ل)?\s*([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\s*(?:[:：]\s*([\s\S]+))?/);
    if (m && /(رابط|ايميل|إيميل)/.test(t)) {
      const link = "mailto:" + m[1] + (m[2] && m[2].trim() ? "?subject=" + encodeURIComponent(m[2].trim()) : "");
      return result("link.create", "رابط إيميل", link, { copyText: link });
    }
    m = String(original).match(/(?:رابط\s*)?(?:اتصال|تليفون|مكالمة|مكالمه)\s*(?:ب|ل)?\s*([+\d][\d\s-]{7,}\d)/);
    if (m && /(رابط|اتصال|مكالمه)/.test(t)) {
      const link = "tel:" + m[1].replace(/[\s-]/g, "");
      return result("link.create", "رابط اتصال", link, { copyText: link });
    }
    // توقيت مدينة
    const CITIES = { "القاهره":"Africa/Cairo","الرياض":"Asia/Riyadh","دبي":"Asia/Dubai",
      "الكويت":"Asia/Kuwait","الدوحه":"Asia/Qatar","لندن":"Europe/London","باريس":"Europe/Paris",
      "برلين":"Europe/Berlin","نيويورك":"America/New_York","لوس انجلوس":"America/Los_Angeles",
      "طوكيو":"Asia/Tokyo","اسطنبول":"Europe/Istanbul","القدس":"Asia/Jerusalem","بغداد":"Asia/Baghdad",
      "عمان":"Asia/Amman","بيروت":"Asia/Beirut","الدار البيضاء":"Africa/Casablanca","تونس":"Africa/Tunis" };
    if (/(الساعه كام|الوقت|توقيت)/.test(t)) {
      const city = Object.keys(CITIES).find(c => t.includes(c));
      if (city) {
        try {
          const when = new Intl.DateTimeFormat("ar-EG", { timeZone: CITIES[city],
            weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(now);
          return result("date.timezone", "توقيت " + city, when);
        } catch (e) { return null; }
      }
    }
    return null;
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
    return tryFreeTools(t, text, now) || tryMemory(t, text) || tryNotes(t, text) || tryTasks(t, text) ||
      tryHistorySearch(t, text) || trySchedule(t, text, now) ||
      tryFile(t, text) || tryChecklist(t, text) || tryReminder(t, text) ||
      tryPassword(t, rand) || tryExtraTools(t, text, now) || tryMoreTools(t, text, now, rand) ||
      tryConvert(t) || tryCalc(t) ||
      tryDate(t, now) || tryText(t, text) || null;
  }

  const api = { tryExecute, detectExternal, calcExpr, normalize, fmt, parseClock, scheduleLabel };
  global.AstraAgent = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
