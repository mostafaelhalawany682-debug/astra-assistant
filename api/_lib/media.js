// Astra — مرفقات صور وPDF: تحقق خادمي صارم (نوع/حجم/بصمة ملف) قبل ما
// توصل لأي مزود. الملفات النصية بتتقرأ على جهاز العميل وتوصل كنص.
"use strict";

const MAX_FILES = 4;
const MAX_EACH_BYTES = 2.5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 3.5 * 1024 * 1024;
const ALLOWED = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"]);

function magicOk(mime, buf) {
  if (!buf || buf.length < 4) return false;
  if (mime === "image/png") return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (mime === "image/jpeg") return buf[0] === 0xff && buf[1] === 0xd8;
  if (mime === "image/gif") return buf.toString("ascii", 0, 4) === "GIF8";
  if (mime === "image/webp") return buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP";
  if (mime === "application/pdf") return buf.toString("ascii", 0, 4) === "%PDF";
  return false;
}

// يرجع { ok, attachments } أو { ok:false, error } — أي مرفق غلط يرفض الكل
// برسالة واضحة بدل تجاهل صامت يخلي العميل يفتكر إنه اتقرأ.
function cleanAttachments(body) {
  const list = body && Array.isArray(body.attachments) ? body.attachments : [];
  if (!list.length) return { ok: true, attachments: [] };
  if (list.length > MAX_FILES) return { ok: false, error: "too_many_files" };
  const out = [];
  let total = 0;
  for (const item of list) {
    if (!item || typeof item !== "object") return { ok: false, error: "bad_file" };
    const mime = String(item.mimeType || "").toLowerCase();
    if (!ALLOWED.has(mime)) return { ok: false, error: "unsupported_file" };
    const data = String(item.data || "").replace(/\s/g, "");
    if (!data || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return { ok: false, error: "bad_file" };
    let buf;
    try { buf = Buffer.from(data, "base64"); } catch (e) { return { ok: false, error: "bad_file" }; }
    if (!buf.length || buf.length > MAX_EACH_BYTES) return { ok: false, error: "file_too_large" };
    if (!magicOk(mime, buf)) return { ok: false, error: "bad_file" };
    total += buf.length;
    if (total > MAX_TOTAL_BYTES) return { ok: false, error: "file_too_large" };
    out.push({
      mimeType: mime, data,
      name: String(item.name || "مرفق").slice(0, 120),
      bytes: buf.length
    });
  }
  return { ok: true, attachments: out };
}

function hasImage(atts) { return (atts || []).some(a => a.mimeType.startsWith("image/")); }
function hasPdf(atts) { return (atts || []).some(a => a.mimeType === "application/pdf"); }

// أجزاء Gemini: نص + inlineData (صور وPDF).
function geminiParts(text, atts) {
  const parts = [{ text }];
  for (const a of atts || []) parts.push({ inlineData: { mimeType: a.mimeType, data: a.data } });
  return parts;
}

// محتوى OpenAI-compatible: صور كـ data URI. PDF لا يدعمه الشكل ده.
function openAiContent(text, atts) {
  const images = (atts || []).filter(a => a.mimeType.startsWith("image/"));
  if (!images.length) return text;
  return [
    { type: "text", text },
    ...images.map(a => ({ type: "image_url", image_url: { url: "data:" + a.mimeType + ";base64," + a.data } }))
  ];
}

module.exports = {
  MAX_FILES, MAX_EACH_BYTES, MAX_TOTAL_BYTES,
  cleanAttachments, hasImage, hasPdf, geminiParts, openAiContent, magicOk
};
