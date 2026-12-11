// Astra — نقطة الأدوات والموافقات وسجل النشاط خادمياً.
// GET: تعريفات الأدوات (قراءة/كتابة/موافقة) من نفس سجل الواجهة.
// POST: مزامنة طلب موافقة/قرار/حدث نشاط لحساب المستخدم في Supabase.
// من غير إعداد Supabase ترجع 503 setup والواجهة تكمل محلياً على الجهاز.
// لا تنفيذ خارجي هنا أبداً: دي طبقة موافقات وسجل، والتنفيذ عند صاحب
// الأداة بعد الموافقة الصريحة.
"use strict";
const core = require("./_lib/core");
const tools = require("../tools.js");

module.exports = async (req, res) => {
  if (!core.originAllowed(req)) return res.status(403).json({ error: "origin" });

  if (req.method === "GET") {
    return res.status(200).json({
      tools: tools.TOOLS.map(t => ({
        id: t.id, name: t.name, access: t.access,
        requiresApproval: t.requiresApproval, description: t.description
      }))
    });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "method" });

  const session = await core.verifySession(req);
  if (!session.ok) return res.status(session.status).json({ error: session.error });
  if (!session.user || !core.supabaseConfigured()) {
    return res.status(503).json({ error: "setup" });
  }

  const body = core.parseBody(req);
  if (!body) return res.status(400).json({ error: "bad_json" });
  const action = body.action;
  const toolDef = tools.tool(body.toolId);
  if (!toolDef) return res.status(400).json({ error: "unknown_tool" });

  try {
    if (action === "request_approval") {
      if (!toolDef.requiresApproval) return res.status(400).json({ error: "no_approval_needed" });
      const summary = String(body.summary || "").slice(0, 500);
      const fp = String(body.fingerprint || "").slice(0, 80);
      if (!summary || !fp) return res.status(400).json({ error: "missing_fields" });
      await core.supabaseInsert("approvals", {
        user_id: session.user.id, tool_id: toolDef.id,
        summary, fingerprint: fp, status: "pending"
      });
      await core.supabaseInsert("activity_log", {
        user_id: session.user.id, type: "approval_requested",
        tool_id: toolDef.id, summary
      });
      return res.status(200).json({ ok: true });
    }
    if (action === "decide") {
      const fp = String(body.fingerprint || "").slice(0, 80);
      const approved = body.approved === true;
      if (!fp) return res.status(400).json({ error: "missing_fields" });
      const updated = await core.supabaseRpc("astra_decide_approval", {
        p_user_id: session.user.id, p_tool_id: toolDef.id,
        p_fingerprint: fp, p_approved: approved
      });
      if (updated !== true) return res.status(409).json({ error: "not_pending" });
      await core.supabaseInsert("activity_log", {
        user_id: session.user.id,
        type: approved ? "approval_approved" : "approval_rejected",
        tool_id: toolDef.id, summary: String(body.summary || "").slice(0, 300)
      });
      return res.status(200).json({ ok: true });
    }
    if (action === "log_activity") {
      const type = String(body.type || "").slice(0, 60);
      if (!/^[a-z_]+$/.test(type)) return res.status(400).json({ error: "bad_type" });
      await core.supabaseInsert("activity_log", {
        user_id: session.user.id, type, tool_id: toolDef.id,
        summary: String(body.summary || "").slice(0, 300)
      });
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: "unknown_action" });
  } catch (e) {
    return res.status(502).json({ error: "sync_failed" });
  }
};
