// Astra — ربط GitHub الحقيقي بموافقة المستخدم.
// التوكن يلصقه المستخدم بنفسه ويعيش في ذاكرة الصفحة فقط:
// لا يُحفظ في localStorage ولا يُرسل لأي مكان غير api.github.com.
// أي إنشاء مستودع أو رفع ملف لا يتم إلا بعد مراجعة المحتوى بالظبط
// وموافقة صريحة مربوطة ببصمة الطلب؛ أي تعديل بعد المراجعة يلغيها.
(function (global) {
  "use strict";
  var API_BASE = "https://api.github.com";

  function encodeBase64Utf8(text) {
    if (typeof Buffer !== "undefined") return Buffer.from(String(text), "utf8").toString("base64");
    var bytes = new TextEncoder().encode(String(text));
    var bin = "";
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin);
  }

  // اسم مستودع صالح عند GitHub: حروف وأرقام و- _ . فقط، بلا مسافات.
  function validRepoName(name) {
    return /^[A-Za-z0-9._-]{1,100}$/.test(String(name || "")) &&
      !/^\.+$/.test(String(name)) && String(name).indexOf("..") < 0;
  }
  function validFilePath(path) {
    var p = String(path || "").trim();
    return p.length > 0 && p.length <= 300 && p[0] !== "/" &&
      p.split("/").every(function (seg) { return seg && seg !== "." && seg !== ".."; });
  }

  function GitHubClient(options) {
    options = options || {};
    this.getToken = options.getToken || function () { return ""; };
    this.fetchFn = options.fetchFn || (typeof fetch !== "undefined" ? fetch : null);
  }
  GitHubClient.prototype.request = function (path, init) {
    var token = this.getToken();
    if (!token) return Promise.reject(new Error("اربط حساب GitHub الأول."));
    init = init || {};
    init.headers = Object.assign({
      "Authorization": "Bearer " + token,
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    }, init.headers || {});
    if (init.body && typeof init.body !== "string") init.body = JSON.stringify(init.body);
    return this.fetchFn(API_BASE + path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) {
          var err = new Error(data && data.message ? data.message : "GitHub رد بخطأ " + r.status);
          err.status = r.status;
          throw err;
        }
        return data;
      });
    });
  };
  GitHubClient.prototype.profile = function () { return this.request("/user"); };
  GitHubClient.prototype.createRepo = function (name, isPrivate) {
    return this.request("/user/repos", {
      method: "POST",
      body: { name: name, private: !!isPrivate, auto_init: true }
    });
  };
  GitHubClient.prototype.fileSha = function (owner, repo, path) {
    return this.request("/repos/" + owner + "/" + repo + "/contents/" +
      path.split("/").map(encodeURIComponent).join("/"))
      .then(function (d) { return d && d.sha ? d.sha : null; })
      .catch(function (e) { if (e.status === 404) return null; throw e; });
  };
  GitHubClient.prototype.putFile = function (owner, repo, path, content, message) {
    var self = this;
    return this.fileSha(owner, repo, path).then(function (sha) {
      var body = {
        message: message || "Add " + path + " via Astra",
        content: encodeBase64Utf8(content)
      };
      if (sha) body.sha = sha;
      return self.request("/repos/" + owner + "/" + repo + "/contents/" +
        path.split("/").map(encodeURIComponent).join("/"), { method: "PUT", body: body });
    });
  };

  // تنفيذ معتمد: إنشاء المستودع لو مش موجود، ثم رفع الملف.
  // لا يُستدعى إلا بعد موافقة صريحة على نفس الحمولة (assertExecutable).
  function executePush(client, owner, payload) {
    if (!validRepoName(payload.repo)) return Promise.reject(new Error("اسم المستودع مش صالح."));
    if (!validFilePath(payload.path)) return Promise.reject(new Error("مسار الملف مش صالح."));
    return client.createRepo(payload.repo, payload.private)
      .catch(function (e) { if (e.status !== 422) throw e; return null; }) // موجود أصلاً
      .then(function () {
        return client.putFile(owner, payload.repo, payload.path, payload.content, payload.message);
      })
      .then(function (res) {
        return {
          repoUrl: "https://github.com/" + owner + "/" + payload.repo,
          fileUrl: res && res.content && res.content.html_url ? res.content.html_url
            : "https://github.com/" + owner + "/" + payload.repo + "/blob/main/" + payload.path
        };
      });
  }

  var api = {
    GitHubClient: GitHubClient, executePush: executePush,
    validRepoName: validRepoName, validFilePath: validFilePath,
    encodeBase64Utf8: encodeBase64Utf8
  };
  global.AstraGitHub = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  // ---------- واجهة القائمة (متصفح فقط) ----------
  if (typeof document === "undefined") return;
  var token = ""; // توكن شخصي في ذاكرة الصفحة فقط، لا حفظ أبداً
  var serverConnected = false; // OAuth رسمي: التوكن مشفر على الخادم
  var oauthConfigured = false;
  var login = "";
  var reviewed = null; // {payload, approvalId}
  var client = new GitHubClient({ getToken: function () { return token; } });
  var engine = global.AstraTools ? global.AstraTools.createEngine() : null;

  function $(id) { return document.getElementById(id); }
  function note(text) { var el = $("githubNote"); if (el) el.textContent = text || ""; }
  function connected() { return Boolean(token || serverConnected); }
  function renderState() {
    var status = $("githubConnStatus");
    if (status) status.textContent = connected() ? "مربوط " + login : "غير مربوط";
    if ($("githubConnectBox")) $("githubConnectBox").hidden = connected();
    if ($("githubPushBox")) $("githubPushBox").hidden = !connected();
    if ($("githubDisconnectBtn")) $("githubDisconnectBtn").hidden = !connected();
    if ($("githubOAuthBtn")) $("githubOAuthBtn").hidden = !oauthConfigured || connected();
    if ($("githubOAuthNote")) $("githubOAuthNote").textContent = oauthConfigured
      ? "الربط الرسمي يفضل شغال بعد قفل الصفحة، والتوكن مشفر على الخادم."
      : "الربط الرسمي لسه في إعداد صاحب المشروع؛ التوكن الشخصي شغال دلوقتي.";
  }
  function serverApi(path, init) {
    if (!global.AstraAuth || !global.AstraAuth.apiRequest)
      return Promise.reject(new Error("سجّل دخولك في Astra الأول."));
    return global.AstraAuth.apiRequest(path, init);
  }
  function loadServerState() {
    if (!global.AstraAuth || !global.AstraAuth.apiRequest) return;
    serverApi("/api/connections", { method: "GET" }).then(function (data) {
      oauthConfigured = Boolean(data.configured && data.configured.github);
      var row = (data.connections || []).filter(function (item) {
        return item.provider === "github";
      })[0];
      if (row && !row.needsReconnect && !token) {
        serverConnected = true;
        login = row.account || "GitHub";
      }
      renderState();
    }).catch(function () {});
  }
  function cancelReview() {
    reviewed = null;
    if ($("githubReview")) $("githubReview").hidden = true;
  }
  function payloadFromForm() {
    return {
      repo: ($("githubRepo").value || "").trim(),
      private: !!$("githubPrivate").checked,
      path: ($("githubPath").value || "").trim() || "index.html",
      content: $("githubContent").value || "",
      message: "Add file via Astra"
    };
  }
  function bind() {
    if (!$("githubConnectBtn")) return;
    renderState();
    loadServerState();
    if ($("githubOAuthBtn")) $("githubOAuthBtn").onclick = function () {
      note("بنفتح GitHub…");
      global.AstraAuth.getSession().then(function (session) {
        if (!session) throw new Error("سجّل دخولك في Astra الأول، وبعدها اربط GitHub.");
        return serverApi("/api/oauth/github", { method: "POST", body: "{}" });
      }).then(function (data) {
        if (!data.authorizeUrl) throw new Error("تعذر بدء الربط.");
        global.location.assign(data.authorizeUrl);
      }).catch(function (e) { note(e.message || "تعذر بدء الربط."); });
    };
    $("githubConnectBtn").onclick = function () {
      var value = ($("githubToken").value || "").trim();
      if (!value) { note("الصق التوكن الأول."); return; }
      token = value;
      note("بنربط…");
      client.profile().then(function (p) {
        serverConnected = false;
        login = "@" + (p.login || "");
        $("githubToken").value = "";
        if (engine) engine.logActivity("github_connected", { toolId: "github.connect", summary: login });
        note("اتربط ✓ " + login + " — التوكن في ذاكرة الصفحة بس وبيتمسح بقفلها.");
        renderState();
      }).catch(function () {
        token = ""; login = "";
        note("الربط ما كملش. اتأكد من التوكن وصلاحياته.");
        renderState();
      });
    };
    $("githubDisconnectBtn").onclick = function () {
      if (serverConnected) {
        note("بنفصل…");
        serverApi("/api/connections", {
          method: "POST",
          body: JSON.stringify({ action: "disconnect", provider: "github" })
        }).then(function (data) {
          serverConnected = false; login = ""; cancelReview(); renderState();
          note(data.revoked ? "اتفصل واتلغى عند GitHub ✓" : "اتفصل من Astra ✓");
        }).catch(function (e) { note("الفصل ما كملش: " + e.message); });
        return;
      }
      token = ""; login = ""; cancelReview();
      note("اتفصل ✓ التوكن اتمسح من الصفحة.");
      renderState();
    };
    ["githubRepo", "githubPath", "githubContent", "githubPrivate"].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener("input", cancelReview);
    });
    $("githubReviewBtn").onclick = function () {
      var payload = payloadFromForm();
      if (!validRepoName(payload.repo)) { note("اسم المستودع: حروف إنجليزي وأرقام و- أو _ بس."); return; }
      if (!validFilePath(payload.path)) { note("مسار الملف مش صالح."); return; }
      if (!payload.content.trim()) { note("اكتب محتوى الملف الأول."); return; }
      var approvalId = null;
      if (engine) {
        var req = engine.requestApproval("github.push",
          "رفع " + payload.path + " على " + login.replace(/^@/, "") + "/" + payload.repo, payload);
        approvalId = req.id;
      }
      reviewed = { payload: payload, approvalId: approvalId };
      if (serverConnected) {
        note("بنجهز المراجعة…");
        serverApi("/api/connections", {
          method: "POST",
          body: JSON.stringify({
            action: "prepare_write", provider: "github", payload: payload
          })
        }).then(function (data) {
          if (!reviewed || reviewed.payload !== payload) return;
          reviewed.fingerprint = data.fingerprint;
          $("githubReview").hidden = false;
          note("راجع ووافق، ومفيش حاجة هتترفع قبل موافقتك.");
        }).catch(function (e) {
          cancelReview();
          note("التجهيز ما كملش: " + e.message);
        });
      }
      $("githubReviewText").textContent =
        "المستودع: " + login.replace(/^@/, "") + "/" + payload.repo + (payload.private ? " (خاص)" : " (عام)") +
        "\nالملف: " + payload.path + "\n\n" + payload.content.slice(0, 2000);
      if (!serverConnected) {
        $("githubReview").hidden = false;
        note("راجع ووافق، ومفيش حاجة هتترفع قبل موافقتك.");
      }
    };
    $("githubCancelBtn").onclick = function () {
      if (engine && reviewed && reviewed.approvalId) {
        try { engine.decide(reviewed.approvalId, false); } catch (e) {}
      }
      cancelReview();
      note("اتلغى، ومفيش حاجة اترفعت.");
    };
    $("githubApproveBtn").onclick = function () {
      if (!reviewed) { note("راجع الأول."); return; }
      var current = payloadFromForm();
      var approval = null;
      if (engine && reviewed.approvalId) {
        approval = engine.decide(reviewed.approvalId, true);
        try { engine.assertExecutable("github.push", approval, current); }
        catch (e) { cancelReview(); note("الطلب اتعدل بعد المراجعة؛ راجعه ووافق من جديد."); return; }
      }
      var payload = reviewed.payload;
      var fingerprint = reviewed.fingerprint;
      cancelReview();
      note("بنفّذ…");
      var execution = serverConnected
        ? serverApi("/api/connections", {
            method: "POST",
            body: JSON.stringify({
              action: "execute_write", provider: "github",
              payload: payload, fingerprint: fingerprint
            })
          }).then(function (data) { return { fileUrl: data.text || "" }; })
        : executePush(client, login.replace(/^@/, ""), payload);
      execution.then(function (res) {
        if (engine) engine.logActivity("github_pushed", { toolId: "github.push", summary: res.fileUrl });
        note(serverConnected ? "تم ✓ " + res.fileUrl : "تم ✓ اترفع: " + res.fileUrl);
      }).catch(function (e) {
        note("التنفيذ ما كملش: " + (e.message || "خطأ غير معروف"));
      });
    };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})(typeof window !== "undefined" ? window : globalThis);
