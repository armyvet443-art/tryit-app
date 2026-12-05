/*
 * TryIt — STAGING signup confirmation page (Preview only).
 *
 * Supabase client: @supabase/supabase-js 2.119.0, official UMD build
 * (package dist/umd/supabase.js), self-hosted as
 * /vendor/supabase-js-2.119.0.umd.js (already on main; do not add a copy).
 *   Source tarball: https://registry.npmjs.org/@supabase/supabase-js/-/supabase-js-2.119.0.tgz
 *   Tarball integrity (npm): sha512-MKP49G6bJbPhvsZDegZ/IXS/ITApPgplDCF5+F65KZ5kIArS5Y90WFxwvWAYALx2bsxdrSuHvkCiXHYr3dU8+sw==
 *   sha256(dist/umd/supabase.js): a867edbcfb029370aeec7223dd6180b560b621fbe3bc64c6584fb0369d1b7bce
 *   Same official UMD already live at /vendor/supabase-js-2.119.0.umd.js.
 *   No CDN.
 *
 * Config: STAGING project only (ulypvkjizdnrszaulzqy, "TryIt Staging"), with its
 * PUBLISHABLE key (public by design). Copied from the live
 * /staging/reset-password.js. Never a service-role/secret key or a
 * production URL/key.
 *
 * Token rules: the confirmation token_hash is read from the URL fragment, the
 * fragment is removed immediately, and the token lives only in a JS variable.
 * It is never stored, logged or displayed. No network request happens before
 * the user taps Confirm email (the client is created lazily on that tap).
 * That avoids Outlook / Microsoft Safe Links prefetch consuming the one-time
 * link.
 */
(function () {
  "use strict";

  // ---- 1. Capture the fragment and remove it before anything else. --------
  var params = new URLSearchParams(location.hash.slice(1));
  var tokenHash = params.get("token_hash");
  var linkType = params.get("type");
  params = null;
  history.replaceState(null, "", location.pathname);

  var SUPABASE_URL = "https://ulypvkjizdnrszaulzqy.supabase.co";
  var SUPABASE_PUBLISHABLE_KEY = "sb_publishable_ymoS40WyL8bgo616l7a8CQ__ZTkKCqU";

  // Official ConfirmationURL uses type=email for signup confirmation.
  // Also accept type=signup in case an older or alternate link is used.
  var ALLOWED_TYPES = { email: true, signup: true };

  var MSG_INVALID = "This confirmation link is invalid. Request a new one from the TryIt Staging app.";
  var MSG_EXPIRED = "This link has expired or was already used. Request a new one from the TryIt app.";
  var MSG_VERIFY_TEMP = "Something went wrong. Please try again in a moment.";

  var client = null;
  var busy = false;

  function getClient() {
    if (client) return client;
    if (!window.supabase || typeof window.supabase.createClient !== "function") return null;
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
    return client;
  }

  function errStatus(err) {
    return err && typeof err.status === "number" ? err.status : 0;
  }
  function errCode(err) {
    return err && typeof err.code === "string" ? err.code : "";
  }
  function isTemporary(err) {
    if (!err) return false;
    var status = errStatus(err);
    var code = errCode(err);
    if (err.name === "AuthRetryableFetchError") return true;
    if (status === 0 || status === 429 || status >= 500) return true;
    if (code === "over_request_rate_limit" || code === "over_email_send_rate_limit" || code === "request_timeout") return true;
    return false;
  }

  var STATES = ["state-invalid", "state-start", "state-expired", "state-done"];
  function $(id) { return document.getElementById(id); }
  function show(stateId) {
    STATES.forEach(function (id) { $(id).hidden = id !== stateId; });
  }
  function setText(id, text) {
    var el = $(id);
    el.textContent = text || "";
    el.hidden = !text;
  }

  function goExpired() {
    tokenHash = null;
    show("state-expired");
  }

  async function onContinue() {
    if (busy || !tokenHash) return;
    var btn = $("continue-btn");
    setText("start-error", "");
    var sb = getClient();
    if (!sb) {
      setText("start-error", MSG_VERIFY_TEMP);
      return;
    }
    busy = true;
    btn.disabled = true;
    var result;
    var verifyType = (linkType === "signup") ? "signup" : "email";
    try {
      result = await sb.auth.verifyOtp({ token_hash: tokenHash, type: verifyType });
    } catch (e) {
      result = { error: { name: "AuthRetryableFetchError", status: 0 } };
    }
    busy = false;
    var error = result && result.error;
    if (!error) {
      tokenHash = null;
      try { await sb.auth.signOut({ scope: "local" }); } catch (e) { /* local only */ }
      show("state-done");
      return;
    }
    if (isTemporary(error)) {
      // Keep tokenHash in memory so Confirm email can be retried.
      setText("start-error", MSG_VERIFY_TEMP);
      btn.disabled = false;
      return;
    }
    goExpired();
  }

  function init() {
    if (!tokenHash || !ALLOWED_TYPES[linkType]) {
      tokenHash = null;
      show("state-invalid");
    } else {
      show("state-start");
    }
    $("continue-btn").addEventListener("click", onContinue);
  }

  // A new link pasted into this same tab only changes the fragment (no page
  // load). Reload so the capture-and-clear step above runs again for it.
  window.addEventListener("hashchange", function () {
    if (location.hash.length > 1) location.reload();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
