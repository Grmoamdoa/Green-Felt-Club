export const BOOT_DIAGNOSTICS_QUERY = "gfc-debug";
export const BOOT_DIAGNOSTIC_MARKER = "gfc-boot-diagnostics";
export const MODULE_BOOTSTRAP_MARKER = "gfc-module-bootstrap";

/**
 * React's RSC renderer currently emits its bootstrapScriptContent as a
 * classic inline script. Keep a module-context import beside it as a
 * temporary compatibility fallback for WebKit builds that fetch the
 * modulepreloads but do not execute that streamed classic script.
 *
 * The fallback selects the exact entry URL already present in the generated
 * modulepreload links. Importing that same URL uses the browser's ES module
 * cache, so the existing classic import and this fallback cannot evaluate the
 * entry module twice.
 */
export function getModuleBootstrapScript() {
  return String.raw`(function () {
  "use strict";

  var MAX_ATTEMPTS = 40;
  var attempt = 0;
  var started = false;

  function safe(value, limit) {
    return String(value == null ? "" : value)
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/https?:\/\/[^\s"'<>]+/gi, "[url]")
      .replace(/\b(?:authorization|cookie|set-cookie|token|secret|password|csrf|recovery|idempotency[-_]?key|api[-_]?key)\s*[:=]\s*[^\s,;]+/gi, "$1=[redacted]")
      .replace(/\b[A-Fa-f0-9]{32,}\b/g, "[redacted]")
      .slice(0, limit || 180);
  }

  function emit(name, detail) {
    try { window.dispatchEvent(new CustomEvent(name, { detail: detail || {} })); } catch (_) {}
  }

  function assetLabel(value) {
    var path = String(value || "").split("?")[0];
    return safe(path.split("/").pop() || "unknown", 90);
  }

  function errorDetails(error) {
    return {
      errorName: safe(error && error.name || typeof error, 80),
      errorMessage: safe(error && error.message || error || "module import rejected", 180)
    };
  }

  function findEntry() {
    var links = document.querySelectorAll("link[rel=modulepreload][href]");
    for (var index = 0; index < links.length; index += 1) {
      var rawHref = links[index].getAttribute("href") || "";
      var label = assetLabel(rawHref);
      var generatedEntry = /^index-[A-Za-z0-9_-]+\.js$/.test(label);
      var devEntry = /(?:^|\/)entry-browser(?:[/?]|$)/.test(rawHref);
      if (!generatedEntry && !devEntry) continue;
      var href = rawHref;
      try { href = new URL(rawHref, document.baseURI).href; } catch (_) {}
      return { href: href, asset: label };
    }
    return null;
  }

  function tryStart() {
    if (started) return;
    var entry = findEntry();
    if (!entry) {
      attempt += 1;
      if (attempt <= MAX_ATTEMPTS) {
        window.setTimeout(tryStart, 50);
      } else {
        emit("gfc-bootstrap-module-error", { errorName: "entry-not-found", errorMessage: "No generated module entry link was found." });
      }
      return;
    }
    started = true;
    emit("gfc-bootstrap-module-start", { asset: entry.asset });
    import(entry.href).then(function () {
      emit("gfc-bootstrap-module-resolved", { asset: entry.asset });
    }, function (error) {
      emit("gfc-bootstrap-module-error", Object.assign({ asset: entry.asset }, errorDetails(error)));
    });
  }

  tryStart();
})();`;
}

/**
 * This script intentionally stays self-contained. It is injected into the
 * server-rendered shell so it can still run when the application stylesheet or
 * hydration bundle is blocked, rejected, or never executed.
 */
export function getBootDiagnosticScript() {
  return String.raw`(function () {
  "use strict";

  var QUERY = "gfc-debug";
  var CSS_TIMEOUT_MS = 6000;
  var BOOT_TIMEOUT_MS = 8000;
  var debug = false;
  try { debug = new URLSearchParams(window.location.search).get(QUERY) === "1"; } catch (_) {}

  var startedAt = Date.now();
  var events = [];
  var panel = null;
  var statusBox = null;
  var reportBox = null;
  var fallback = null;
  var fallbackReason = "";
  var appReady = false;
  var cssApplied = false;
  var cssProbeState = "unknown";
  var cssMissingRecorded = false;
  var watchedStyles = [];
  var watchedAssets = [];
  var bootstrapScriptState = "";
  var bootstrapObserver = null;

  function elapsed() { return Date.now() - startedAt; }

  function safe(value, limit) {
    var text = String(value == null ? "" : value);
    return text
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/https?:\/\/[^\s"'<>]+/gi, "[url]")
      .replace(/\b(?:authorization|cookie|set-cookie|token|secret|password|csrf|recovery|idempotency[-_]?key|api[-_]?key)\s*[:=]\s*[^\s,;]+/gi, "$1=[redacted]")
      .replace(/\b[A-Fa-f0-9]{32,}\b/g, "[redacted]")
      .slice(0, limit || 180);
  }

  function browserSummary() {
    var ua = "";
    try { ua = navigator.userAgent || ""; } catch (_) {}
    var device = /iPhone/i.test(ua) ? "iPhone" : /iPad/i.test(ua) ? "iPad" : /Android/i.test(ua) ? "Android" : /Macintosh/i.test(ua) ? "Mac" : /Windows/i.test(ua) ? "Windows" : "Other";
    var browser = /CriOS/i.test(ua) ? "Chrome-iOS" : /FxiOS/i.test(ua) ? "Firefox-iOS" : /EdgiOS/i.test(ua) ? "Edge-iOS" : /Safari/i.test(ua) && !/Chrome|CriOS|Android/i.test(ua) ? "Safari" : /Chrome|Chromium/i.test(ua) ? "Chrome" : /Firefox/i.test(ua) ? "Firefox" : "Other";
    return device + "/" + browser;
  }

  function context() {
    var online = "unknown";
    var visibility = "unknown";
    try { online = Boolean(navigator.onLine); } catch (_) {}
    try { visibility = document.visibilityState || "unknown"; } catch (_) {}
    return { online: online, visibility: visibility, userAgent: browserSummary() };
  }

  function normalizeDetails(details) {
    var output = {};
    Object.keys(details || {}).forEach(function (key) {
      var value = details[key];
      if (value === null || typeof value === "boolean" || typeof value === "number") output[key] = value;
      else if (typeof value === "string") output[key] = safe(value);
      else output[key] = safe(typeof value + "");
    });
    return output;
  }

  function inspectBootstrapScript() {
    var script = document.getElementById("_R_");
    if (!script) return;
    var type = script.getAttribute("type") || "classic";
    var textLength = (script.textContent || "").length;
    var connected = Boolean(script.isConnected);
    var state = type + "|" + textLength + "|" + connected;
    if (state === bootstrapScriptState) return;
    bootstrapScriptState = state;
    record("BOOTSTRAP-SCRIPT-OBSERVED", { type: type, inline: true, textLength: textLength, connected: connected });
  }

  function watchBootstrapScript() {
    inspectBootstrapScript();
    if (typeof MutationObserver === "undefined" || bootstrapObserver) return;
    bootstrapObserver = new MutationObserver(function () { inspectBootstrapScript(); });
    bootstrapObserver.observe(document.documentElement || document, { childList: true, subtree: true, attributes: true, attributeFilter: ["id", "type"] });
  }

  function recordCapabilities() {
    var dynamicImportSyntax = "unknown";
    try {
      new Function("return import('./gfc-capability-probe.js')");
      dynamicImportSyntax = "supported";
    } catch (error) {
      dynamicImportSyntax = error && error.name === "EvalError" ? "blocked" : "unsupported";
    }
    var moduleScript = false;
    try { moduleScript = "noModule" in document.createElement("script"); } catch (_) {}
    var modulePreload = false;
    try {
      var link = document.createElement("link");
      modulePreload = Boolean(link.relList && link.relList.supports && link.relList.supports("modulepreload"));
    } catch (_) {}
    record("BOOT-CAPABILITIES", { dynamicImportSyntax: dynamicImportSyntax, moduleScript: moduleScript, modulePreload: modulePreload, promise: typeof Promise === "function", fetch: typeof fetch === "function" });
  }

  function makeReport() {
    var lines = ["TEMPORARY BOOT DIAGNOSTICS", "query=" + QUERY + ":1", ""];
    events.forEach(function (event) {
      var details = Object.keys(event.details || {}).length ? " " + JSON.stringify(event.details) : "";
      lines.push("+" + event.elapsedMs + "ms " + event.code + details);
    });
    return lines.join("\n");
  }

  function setInlineStyle(element, cssText) { element.style.cssText = cssText; }

  function button(label, handler) {
    var item = document.createElement("button");
    item.type = "button";
    item.textContent = label;
    setInlineStyle(item, "min-height:42px;border:1px solid #9a711c;border-radius:8px;padding:7px 10px;background:#f7ead0;color:#031f17;font:700 13px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;cursor:pointer;");
    item.addEventListener("click", handler);
    return item;
  }

  function ensurePanel() {
    if (!debug || panel) return;
    panel = document.createElement("section");
    panel.id = "${BOOT_DIAGNOSTIC_MARKER}";
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-label", "Temporary boot diagnostics");
    setInlineStyle(panel, "position:fixed;z-index:2147483647;right:8px;bottom:max(8px,env(safe-area-inset-bottom));left:8px;max-height:46vh;overflow:auto;border:2px solid #9a711c;border-radius:12px;padding:10px;background:#fffdf3;color:#031f17;box-shadow:0 8px 30px rgba(0,0,0,.45);font:13px/1.3 -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;");

    var heading = document.createElement("strong");
    heading.textContent = "Temporary boot debug";
    heading.setAttribute("aria-label", "Temporary boot debug");
    var title = document.createElement("div");
    setInlineStyle(title, "display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:6px;");
    title.appendChild(heading);
    var label = document.createElement("span");
    label.textContent = "?gfc-debug=1";
    setInlineStyle(label, "font-size:11px;color:#5d1115;");
    title.appendChild(label);
    panel.appendChild(title);

    statusBox = document.createElement("p");
    statusBox.setAttribute("aria-live", "polite");
    setInlineStyle(statusBox, "margin:0 0 7px;color:#5d1115;font-weight:700;");
    panel.appendChild(statusBox);

    reportBox = document.createElement("textarea");
    reportBox.readOnly = true;
    reportBox.setAttribute("aria-label", "Copyable temporary boot diagnostic report");
    reportBox.addEventListener("focus", function () { reportBox.select(); });
    setInlineStyle(reportBox, "display:block;width:100%;min-height:96px;resize:vertical;border:1px solid #9a711c;border-radius:7px;padding:7px;background:#031f17;color:#fff5df;font:11px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace;user-select:text;-webkit-user-select:text;");
    panel.appendChild(reportBox);

    var actions = document.createElement("div");
    setInlineStyle(actions, "display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:7px;");
    var copy = button("Copy report", function () {
      var report = makeReport();
      var manual = function () {
        reportBox.focus();
        reportBox.select();
        record("BOOT-DIAGNOSTIC-COPY-FAILED", { manualSelection: "available" });
        if (statusBox) statusBox.textContent = "Clipboard unavailable; report text selected.";
      };
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error("clipboard unavailable");
        navigator.clipboard.writeText(report).then(function () {
          record("BOOT-DIAGNOSTIC-COPY-SUCCESS", { clipboardApi: true });
          if (statusBox) statusBox.textContent = "Report copied; it is also selectable below.";
        }).catch(manual);
      } catch (_) { manual(); }
    });
    var reload = button("Reload page", function () { window.location.reload(); });
    actions.appendChild(copy);
    actions.appendChild(reload);
    panel.appendChild(actions);
    (document.body || document.documentElement).appendChild(panel);
  }

  function showFallback(reason) {
    if (appReady && reason !== "css") return;
    if (debug) {
      ensurePanel();
      if (statusBox) statusBox.textContent = "The page did not finish loading. Copy the report, then reload.";
      return;
    }
    if (fallback) return;
    fallback = document.createElement("section");
    fallbackReason = reason || "bootstrap";
    fallback.setAttribute("role", "alert");
    setInlineStyle(fallback, "position:fixed;z-index:2147483647;right:12px;bottom:max(12px,env(safe-area-inset-bottom));left:12px;border:2px solid #7b171b;border-radius:12px;padding:14px;background:#fffdf3;color:#031f17;box-shadow:0 8px 30px rgba(0,0,0,.45);font:15px/1.4 -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;");
    var title = document.createElement("strong");
    title.textContent = fallbackReason === "css" ? "Green Felt Club styles did not load." : "Green Felt Club did not finish loading.";
    fallback.appendChild(title);
    var message = document.createElement("p");
    message.textContent = fallbackReason === "css"
      ? "The page loaded without its styles. Reload the page. If this repeats, add ?gfc-debug=1 and send the temporary boot report."
      : "Reload the page. If this repeats, add ?gfc-debug=1 and send the temporary boot report.";
    setInlineStyle(message, "margin:7px 0;");
    fallback.appendChild(message);
    fallback.appendChild(button("Reload page", function () { window.location.reload(); }));
    (document.body || document.documentElement).appendChild(fallback);
  }

  function record(code, details) {
    if (!debug) return;
    events.push({ code: code, elapsedMs: elapsed(), details: normalizeDetails(Object.assign({}, context(), details || {})) });
    if (events.length > 80) events.shift();
    ensurePanel();
    if (reportBox) reportBox.value = makeReport();
    if (statusBox) statusBox.textContent = appReady ? "App bootstrap signaled ready." : "Watching stylesheet and app bootstrap…";
  }

  function assetName(element) {
    var href = element && element.getAttribute ? element.getAttribute("href") || element.getAttribute("src") || "inline" : "inline";
    return safe(href.split("?")[0].split("/").pop() || "inline", 90);
  }

  function checkStyleProbe() {
    var probe = document.getElementById("gfc-boot-style-probe");
    if (!probe) return;
    var position = "unknown";
    try { position = window.getComputedStyle(probe).position; } catch (_) {}
    var nextState = position === "fixed" ? "fixed" : "not-fixed";
    if (cssProbeState === nextState) return;
    cssProbeState = nextState;
    if (nextState === "fixed") {
      cssApplied = true;
      record("BOOT-CSS-APPLIED", { probe: "fixed" });
      if (fallback && fallbackReason === "css") { fallback.remove(); fallback = null; fallbackReason = ""; }
    } else record("BOOT-CSS-NOT-APPLIED", { probe: position });
  }

  function createStyleProbe() {
    if (document.getElementById("gfc-boot-style-probe") || !document.body) return;
    var probe = document.createElement("span");
    probe.id = "gfc-boot-style-probe";
    probe.className = "gfc-boot-style-probe";
    probe.setAttribute("aria-hidden", "true");
    setInlineStyle(probe, "position:absolute;width:1px;height:1px;overflow:hidden;pointer-events:none;opacity:0;");
    document.body.appendChild(probe);
  }

  function watchStyles() {
    createStyleProbe();
    var links = document.querySelectorAll("link[rel=stylesheet]");
    if (!links.length && elapsed() > 1000 && !cssMissingRecorded) {
      cssMissingRecorded = true;
      record("BOOT-CSS-LINK-MISSING", {});
      showFallback("css");
    }
    Array.prototype.forEach.call(links, function (link) {
      if (watchedStyles.indexOf(link) !== -1) return;
      watchedStyles.push(link);
      var state = { link: link, loaded: false, failed: false };
      var label = assetName(link);
      link.addEventListener("load", function () {
        if (state.loaded || state.failed) return;
        state.loaded = true;
        record("BOOT-CSS-LOAD", { asset: label });
        window.setTimeout(checkStyleProbe, 0);
      });
      link.addEventListener("error", function () {
        if (state.loaded || state.failed) return;
        state.failed = true;
        record("BOOT-CSS-ERROR", { asset: label });
        showFallback("css");
      });
      window.setTimeout(function () {
        if (!state.loaded && !state.failed) {
          try { state.loaded = Boolean(link.sheet); } catch (_) {}
          if (state.loaded) record("BOOT-CSS-LOAD", { asset: label, observed: "sheet-present" });
          else { record("BOOT-CSS-TIMEOUT", { asset: label, waitMs: CSS_TIMEOUT_MS }); showFallback("css"); }
        }
        checkStyleProbe();
        if (!cssApplied) showFallback("css");
      }, CSS_TIMEOUT_MS);
    });
    window.setTimeout(checkStyleProbe, 100);
  }

  function watchAssets() {
    var assets = document.querySelectorAll("script[src], link[rel=modulepreload]");
    Array.prototype.forEach.call(assets, function (asset) {
      if (watchedAssets.indexOf(asset) !== -1) return;
      watchedAssets.push(asset);
      asset.addEventListener("error", function () {
        record("BOOTSTRAP-ASSET-ERROR", { asset: assetName(asset), type: asset.tagName.toLowerCase() });
        showFallback("bootstrap");
      });
      asset.addEventListener("load", function () { record("BOOTSTRAP-ASSET-LOAD", { asset: assetName(asset), type: asset.tagName.toLowerCase() }); });
    });
    record("BOOTSTRAP-SCRIPT-SEEN", { inlineScript: Boolean(document.getElementById("_R_")), assetCount: assets.length });
  }

  function appBecameReady() {
    if (appReady) return;
    appReady = true;
    record("BOOTSTRAP-SUCCESS", { readySignal: "gfc-app-ready" });
    if (fallback && fallbackReason !== "css") { fallback.remove(); fallback = null; fallbackReason = ""; }
    window.setTimeout(checkStyleProbe, 0);
  }

  function eventError(event) {
    var target = event && event.target;
    var tag = target && target.tagName ? target.tagName.toLowerCase() : "window";
    if (tag === "link" && target.rel === "stylesheet") {
      record("BOOT-CSS-ERROR", { asset: assetName(target) });
    } else if (tag === "script" || tag === "link") {
      record("BOOTSTRAP-ASSET-ERROR", { asset: assetName(target), type: tag });
    } else {
      record("BOOTSTRAP-RUNTIME-ERROR", { errorName: "window-error", errorMessage: safe(event && event.message || "unknown error") });
    }
    if (!appReady) showFallback("bootstrap");
  }

  function rejectionError(event) {
    var reason = event && event.reason;
    record("BOOTSTRAP-ERROR", { errorName: reason && reason.name || typeof reason, errorMessage: reason && reason.message || reason || "unhandled rejection" });
    if (!appReady) showFallback("bootstrap");
  }

  function listenForBootstrapStage(name, code) {
    window.addEventListener(name, function (event) {
      record(code, event && event.detail || {});
      if (/ERROR$/.test(code) && !appReady) showFallback("bootstrap");
    });
  }

  function start() {
    if (debug) ensurePanel();
    record("BOOTSTRAP-START", { inlineWatch: "running", bootstrapScript: document.getElementById("_R_") ? "seen" : "not-yet-seen" });
    record("BOOT-ONLINE", {});
    record("BOOT-VISIBILITY", {});
    record("BOOT-UA", { browser: browserSummary() });
    window.addEventListener("gfc-app-ready", appBecameReady);
    listenForBootstrapStage("gfc-bootstrap-module-start", "BOOTSTRAP-MODULE-START");
    listenForBootstrapStage("gfc-bootstrap-module-resolved", "BOOTSTRAP-MODULE-RESOLVED");
    listenForBootstrapStage("gfc-bootstrap-module-error", "BOOTSTRAP-MODULE-ERROR");
    listenForBootstrapStage("gfc-client-module-evaluated", "BOOTSTRAP-CLIENT-MODULE-EVAL");
    listenForBootstrapStage("gfc-hydration-committed", "BOOTSTRAP-HYDRATION-COMMIT");
    window.addEventListener("error", eventError, true);
    window.addEventListener("unhandledrejection", rejectionError);
    window.addEventListener("online", function () { record("BOOT-ONLINE", { changed: true }); });
    window.addEventListener("offline", function () { record("BOOT-OFFLINE", { changed: true }); });
    document.addEventListener("visibilitychange", function () { record("BOOT-VISIBILITY", { changed: true }); });
    window.addEventListener("load", function () { record("BOOT-WINDOW-LOAD", { appReady: appReady }); });
    recordCapabilities();
    watchBootstrapScript();
    watchStyles();
    watchAssets();
    window.setTimeout(watchStyles, 1000);
    window.setTimeout(watchAssets, 1000);
    window.setTimeout(function () {
      if (!appReady) {
        record("BOOTSTRAP-TIMEOUT", { waitMs: BOOT_TIMEOUT_MS });
        showFallback("bootstrap");
      }
    }, BOOT_TIMEOUT_MS);
  }

  if (document.body) start();
  else window.addEventListener("DOMContentLoaded", start, { once: true });
})();`;
}
