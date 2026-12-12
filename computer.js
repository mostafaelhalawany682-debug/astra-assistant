// Astra — بديل مجاني جزئي للكمبيوتر على جهاز المستخدم نفسه.
// 1) مساحة ملفات دائمة داخل المتصفح (OPFS) أو ذاكرة مؤقتة عند غيابها.
// 2) تشغيل JavaScript في iframe معزول بأصل مبهم وCSP يمنع الشبكة،
//    ولا يعمل إلا بعد مراجعة الكود وموافقة صريحة من المستخدم.
// ده مش كمبيوتر خادمي: لا نظام تشغيل، لا ملفات خارج مساحة Astra،
// ولا عمل في الخلفية بعد إغلاق الصفحة.
(function (global) {
  "use strict";

  var MAX_FILE_BYTES = 5 * 1024 * 1024;
  var MAX_CODE_CHARS = 50000;
  var MAX_INPUT_CHARS = 100000;
  var MAX_OUTPUT_CHARS = 100000;

  function fail(code, message) {
    var err = new Error(message || code);
    err.code = code;
    return err;
  }

  function normalizePath(path, allowRoot) {
    var raw = String(path == null ? "" : path).trim().replace(/\\/g, "/");
    raw = raw.replace(/^\/+|\/+$/g, "");
    if (!raw) {
      if (allowRoot) return "";
      throw fail("bad_path", "اسم الملف مطلوب");
    }
    if (raw.length > 240) throw fail("bad_path", "المسار طويل قوي");
    var parts = raw.split("/");
    if (parts.length > 12) throw fail("bad_path", "المسار عميق قوي");
    parts.forEach(function (part) {
      if (!part || part === "." || part === ".." || part.length > 100 ||
          /[\u0000-\u001f<>:"|?*]/.test(part)) {
        throw fail("bad_path", "مسار غير مسموح: " + raw);
      }
    });
    return parts.join("/");
  }

  function toBytes(data) {
    if (typeof data === "string") return Promise.resolve(new TextEncoder().encode(data));
    if (data instanceof Uint8Array) return Promise.resolve(new Uint8Array(data));
    if (data instanceof ArrayBuffer) return Promise.resolve(new Uint8Array(data));
    if (typeof Blob !== "undefined" && data instanceof Blob) {
      return data.arrayBuffer().then(function (buf) { return new Uint8Array(buf); });
    }
    return Promise.reject(fail("bad_data", "البيانات لازم نص أو بايتات أو Blob"));
  }

  function checkSize(bytes) {
    if (bytes.byteLength > MAX_FILE_BYTES) {
      throw fail("too_large", "الملف أكبر من حد مساحة Astra المحلية (5MB)");
    }
    return bytes;
  }

  function capabilities(env) {
    env = env || global;
    var nav = env.navigator || {};
    return {
      opfs: Boolean(nav.storage && typeof nav.storage.getDirectory === "function"),
      storageEstimate: Boolean(nav.storage && typeof nav.storage.estimate === "function"),
      persistentStorage: Boolean(nav.storage && typeof nav.storage.persist === "function"),
      filePicker: typeof env.showOpenFilePicker === "function",
      savePicker: typeof env.showSaveFilePicker === "function",
      directoryPicker: typeof env.showDirectoryPicker === "function",
      webAssembly: typeof env.WebAssembly !== "undefined",
      worker: typeof env.Worker === "function"
    };
  }

  function memoryWorkspace() {
    var files = new Map();
    var api = {
      backend: "memory",
      write: function (path, data) {
        var clean;
        try { clean = normalizePath(path); } catch (e) { return Promise.reject(e); }
        return toBytes(data).then(function (bytes) {
          checkSize(bytes);
          files.set(clean, new Uint8Array(bytes));
          return { path: clean, size: bytes.byteLength, backend: "memory" };
        });
      },
      readBytes: function (path) {
        var clean;
        try { clean = normalizePath(path); } catch (e) { return Promise.reject(e); }
        if (!files.has(clean)) return Promise.reject(fail("not_found", "الملف مش موجود: " + clean));
        return Promise.resolve(new Uint8Array(files.get(clean)));
      },
      readText: function (path) {
        return api.readBytes(path).then(function (bytes) {
          return new TextDecoder().decode(bytes);
        });
      },
      list: function (prefix) {
        var clean;
        try { clean = normalizePath(prefix || "", true); } catch (e) { return Promise.reject(e); }
        var out = [];
        files.forEach(function (bytes, path) {
          if (!clean || path === clean || path.indexOf(clean + "/") === 0) {
            out.push({ path: path, size: bytes.byteLength, kind: "file" });
          }
        });
        out.sort(function (a, b) { return a.path.localeCompare(b.path); });
        return Promise.resolve(out);
      },
      stat: function (path) {
        var clean;
        try { clean = normalizePath(path); } catch (e) { return Promise.reject(e); }
        if (!files.has(clean)) return Promise.reject(fail("not_found", "الملف مش موجود: " + clean));
        return Promise.resolve({ path: clean, size: files.get(clean).byteLength, kind: "file" });
      },
      remove: function (path) {
        var clean;
        try { clean = normalizePath(path); } catch (e) { return Promise.reject(e); }
        var removed = 0;
        Array.from(files.keys()).forEach(function (key) {
          if (key === clean || key.indexOf(clean + "/") === 0) {
            files.delete(key);
            removed++;
          }
        });
        if (!removed) return Promise.reject(fail("not_found", "المسار مش موجود: " + clean));
        return Promise.resolve({ path: clean, removed: removed });
      },
      clear: function (options) {
        if (!options || options.approved !== true) {
          return Promise.reject(fail("approval_required", "مسح مساحة العمل محتاج موافقة صريحة"));
        }
        var removed = files.size;
        files.clear();
        return Promise.resolve({ removed: removed });
      }
    };
    return api;
  }

  function opfsWorkspace(rootPromise, nav) {
    function root() { return Promise.resolve(rootPromise); }

    function directory(parts, create) {
      return root().then(function (dir) {
        var chain = Promise.resolve(dir);
        parts.forEach(function (part) {
          chain = chain.then(function (current) {
            return current.getDirectoryHandle(part, { create: Boolean(create) });
          });
        });
        return chain;
      });
    }

    function parentAndName(path, createParent) {
      var parts = path.split("/");
      var name = parts.pop();
      return directory(parts, createParent).then(function (dir) {
        return { dir: dir, name: name };
      });
    }

    function entriesOf(dir) {
      var out = [];
      var iterable = null;
      if (typeof dir.entries === "function") iterable = dir.entries();
      else if (typeof dir.values === "function") iterable = dir.values();
      if (!iterable) return Promise.resolve(out);
      function step() {
        return iterable.next().then(function (next) {
          if (next.done) return out;
          var value = next.value;
          var handle = Array.isArray(value) ? value[1] : value;
          if (handle) out.push(handle);
          return step();
        });
      }
      return step();
    }

    function walk(dir, prefix, out) {
      return entriesOf(dir).then(function (handles) {
        var chain = Promise.resolve();
        handles.forEach(function (handle) {
          chain = chain.then(function () {
            var path = prefix ? prefix + "/" + handle.name : handle.name;
            if (handle.kind === "directory") return walk(handle, path, out);
            return handle.getFile().then(function (file) {
              out.push({ path: path, size: file.size, kind: "file" });
            });
          });
        });
        return chain.then(function () { return out; });
      });
    }

    var api = {
      backend: "opfs",
      write: function (path, data) {
        var clean;
        try { clean = normalizePath(path); } catch (e) { return Promise.reject(e); }
        return toBytes(data).then(function (bytes) {
          checkSize(bytes);
          return parentAndName(clean, true).then(function (target) {
            return target.dir.getFileHandle(target.name, { create: true });
          }).then(function (handle) {
            return handle.createWritable();
          }).then(function (writable) {
            return writable.write(bytes).then(function () { return writable.close(); });
          }).then(function () {
            return { path: clean, size: bytes.byteLength, backend: "opfs" };
          });
        });
      },
      readBytes: function (path) {
        var clean;
        try { clean = normalizePath(path); } catch (e) { return Promise.reject(e); }
        return parentAndName(clean, false).then(function (target) {
          return target.dir.getFileHandle(target.name);
        }).then(function (handle) { return handle.getFile(); })
          .then(function (file) {
            if (file.size > MAX_FILE_BYTES) throw fail("too_large", "الملف أكبر من حد القراءة المحلي (5MB)");
            return file.arrayBuffer();
          }).then(function (buf) { return new Uint8Array(buf); })
          .catch(function (err) {
            if (err && err.code) throw err;
            throw fail("not_found", "الملف مش موجود: " + clean);
          });
      },
      readText: function (path) {
        return api.readBytes(path).then(function (bytes) {
          return new TextDecoder().decode(bytes);
        });
      },
      list: function (prefix) {
        var clean;
        try { clean = normalizePath(prefix || "", true); } catch (e) { return Promise.reject(e); }
        var start = clean ? directory(clean.split("/"), false) : root();
        return start.then(function (dir) { return walk(dir, clean, []); })
          .then(function (out) {
            out.sort(function (a, b) { return a.path.localeCompare(b.path); });
            return out;
          }).catch(function () { return []; });
      },
      stat: function (path) {
        var clean;
        try { clean = normalizePath(path); } catch (e) { return Promise.reject(e); }
        return parentAndName(clean, false).then(function (target) {
          return target.dir.getFileHandle(target.name);
        }).then(function (handle) { return handle.getFile(); })
          .then(function (file) { return { path: clean, size: file.size, kind: "file" }; })
          .catch(function () { throw fail("not_found", "الملف مش موجود: " + clean); });
      },
      remove: function (path) {
        var clean;
        try { clean = normalizePath(path); } catch (e) { return Promise.reject(e); }
        return parentAndName(clean, false).then(function (target) {
          return target.dir.removeEntry(target.name, { recursive: true });
        }).then(function () { return { path: clean, removed: 1 }; })
          .catch(function () { throw fail("not_found", "المسار مش موجود: " + clean); });
      },
      clear: function (options) {
        if (!options || options.approved !== true) {
          return Promise.reject(fail("approval_required", "مسح مساحة العمل محتاج موافقة صريحة"));
        }
        return api.list("").then(function (files) {
          return root().then(function (dir) { return entriesOf(dir); })
            .then(function (handles) {
              var chain = Promise.resolve();
              handles.forEach(function (handle) {
                chain = chain.then(function () {
                  return dirRemove(dir, handle.name);
                });
              });
              function dirRemove(dir, name) {
                return dir.removeEntry(name, { recursive: true });
              }
              return chain.then(function () { return { removed: files.length }; });
            });
        });
      },
      estimate: function () {
        if (!nav || !nav.storage || typeof nav.storage.estimate !== "function") {
          return Promise.resolve(null);
        }
        return nav.storage.estimate();
      }
    };
    return api;
  }

  function createWorkspace(options) {
    options = options || {};
    if (options.memory) return memoryWorkspace();
    if (options.rootHandle) return opfsWorkspace(options.rootHandle, options.navigator || global.navigator);
    var nav = options.navigator || global.navigator;
    if (nav && nav.storage && typeof nav.storage.getDirectory === "function") {
      return opfsWorkspace(nav.storage.getDirectory(), nav);
    }
    return memoryWorkspace();
  }

  function randomNonce() {
    if (global.crypto && typeof global.crypto.getRandomValues === "function") {
      var bytes = new Uint8Array(16);
      global.crypto.getRandomValues(bytes);
      return Array.from(bytes).map(function (b) {
        return b.toString(16).padStart(2, "0");
      }).join("");
    }
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  // مستند التنفيذ المعزول. CSP يمنع أي اتصال شبكي، وsandbox في الأب
  // بلا allow-same-origin يجعل الأصل مبهماً: لا DOM الأب ولا تخزينه.
  function buildSandboxDocument(code, input, nonce) {
    var payload = JSON.stringify({ code: String(code || ""), input: input == null ? null : input, nonce: nonce })
      .replace(/</g, "\\u003c");
    return "<!doctype html><html><head><meta charset=\"utf-8\">" +
      "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; " +
      "script-src 'unsafe-inline' 'unsafe-eval'; connect-src 'none'; img-src data:; " +
      "style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'\">" +
      "</head><body><script>(function(){\"use strict\";" +
      "var payload=" + payload + ";var logs=[];" +
      "function show(v){try{return typeof v==='string'?v:JSON.stringify(v);}catch(e){return String(v);}}" +
      "var safeConsole={};['log','info','warn','error'].forEach(function(k){" +
      "safeConsole[k]=function(){if(logs.length<100)logs.push(Array.prototype.map.call(arguments,show).join(' ').slice(0,500));};});" +
      "function send(ok,value,error){var text='';try{text=JSON.stringify(value==null?null:value);}catch(e){text=JSON.stringify(String(value));}" +
      "if(text&&text.length>" + MAX_OUTPUT_CHARS + "){ok=false;error='النتيجة أكبر من الحد المسموح';value=null;}" +
      "parent.postMessage({astraSandbox:true,nonce:payload.nonce,ok:ok,value:value==null?null:value,error:error||null,logs:logs},'*');}" +
      "try{var fn=new Function('input','console','\"use strict\";\\n'+payload.code);" +
      "Promise.resolve(fn(payload.input,safeConsole)).then(function(v){send(true,v,null);}," +
      "function(e){send(false,null,String(e&&e.message||e).slice(0,1000));});" +
      "}catch(e){send(false,null,String(e&&e.message||e).slice(0,1000));}" +
      "})();<\/script></body></html>";
  }

  function runJavaScript(code, options) {
    options = options || {};
    if (options.approved !== true) {
      return Promise.reject(fail("approval_required", "تشغيل الكود محتاج مراجعة الكود وموافقة صريحة"));
    }
    code = String(code || "");
    if (!code.trim()) return Promise.reject(fail("empty_code", "الكود فاضي"));
    if (code.length > MAX_CODE_CHARS) return Promise.reject(fail("too_large", "الكود أكبر من الحد المسموح"));
    var inputText = "";
    try { inputText = JSON.stringify(options.input == null ? null : options.input); }
    catch (e) { return Promise.reject(fail("bad_input", "المدخلات لازم تكون قابلة للتحويل إلى JSON")); }
    if (inputText.length > MAX_INPUT_CHARS) {
      return Promise.reject(fail("too_large", "المدخلات أكبر من الحد المسموح"));
    }
    var doc = options.document || global.document;
    var win = options.window || global;
    if (!doc || typeof doc.createElement !== "function" || !doc.body ||
        typeof win.addEventListener !== "function") {
      return Promise.reject(fail("unsupported", "بيئة التنفيذ المعزول غير متاحة هنا"));
    }
    var timeoutMs = Math.max(100, Math.min(10000, Number(options.timeoutMs) || 3000));
    var nonce = randomNonce();

    return new Promise(function (resolve, reject) {
      var iframe = doc.createElement("iframe");
      var settled = false;
      var timer = null;
      function cleanup() {
        if (timer) clearTimeout(timer);
        if (typeof win.removeEventListener === "function") win.removeEventListener("message", onMessage);
        if (iframe.parentNode && typeof iframe.parentNode.removeChild === "function") {
          iframe.parentNode.removeChild(iframe);
        } else if (typeof iframe.remove === "function") iframe.remove();
      }
      function finish(fn, value) {
        if (settled) return;
        settled = true;
        cleanup();
        fn(value);
      }
      function onMessage(event) {
        var data = event && event.data;
        if (!data || data.astraSandbox !== true || data.nonce !== nonce) return;
        if (iframe.contentWindow && event.source !== iframe.contentWindow) return;
        if (data.ok) finish(resolve, { value: data.value, logs: data.logs || [] });
        else finish(reject, fail("code_error", data.error || "الكود فشل"));
      }
      iframe.setAttribute("sandbox", "allow-scripts");
      iframe.setAttribute("referrerpolicy", "no-referrer");
      iframe.setAttribute("aria-hidden", "true");
      iframe.style.display = "none";
      iframe.srcdoc = buildSandboxDocument(code, options.input == null ? null : options.input, nonce);
      win.addEventListener("message", onMessage);
      timer = setTimeout(function () {
        finish(reject, fail("timeout", "الكود عدّى وقت التنفيذ المسموح واتوقف"));
      }, timeoutMs);
      doc.body.appendChild(iframe);
    });
  }

  var api = {
    MAX_FILE_BYTES: MAX_FILE_BYTES,
    normalizePath: normalizePath,
    capabilities: capabilities,
    createWorkspace: createWorkspace,
    buildSandboxDocument: buildSandboxDocument,
    runJavaScript: runJavaScript
  };
  global.AstraComputer = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
