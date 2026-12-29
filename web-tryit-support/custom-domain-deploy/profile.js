(function () {
  "use strict";

  // Production-only public profile preview. Uses the production publishable key
  // (safe to embed; access is mediated by production RLS).
  var SUPABASE_URL = "https://vhodwfkxvodppfgmtmdi.supabase.co";
  var SUPABASE_ANON_KEY = "sb_publishable_Msp-8Geaixn3qs-Vq8d8Yw_52KOfnpg";
  var APP_STORE_URL = "https://apps.apple.com/us/app/tryit-discover-try-inspire/id6810960190";
  var PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.tryitapp.app";

  // re-enable once production 1.0.18 is fully available on both platforms and verified
  // (set to true in both post.js and profile.js; requires a separately approved deployment).
  const OPEN_IN_APP_PRIMARY = false;

  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var USERNAME_RE = /^[a-zA-Z0-9._-]{1,40}$/;
  // Anchored at both ends: /staging/@... and /staging/u/... never match.
  var HANDLE_PATH_RE = /^\/@([^/?#]+)\/?$/;
  var U_PATH_RE = /^\/u\/([^/?#]+)\/?$/;
  var SELECT = "?select=id,username,display_name,bio,avatar_url&";

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function clearMain() {
    var main = document.getElementById("main");
    if (main) main.textContent = "";
    return main;
  }

  function link(className, href, text, external) {
    var a = el("a", className, text);
    a.setAttribute("href", href);
    if (external) a.setAttribute("rel", "noopener noreferrer");
    return a;
  }

  // ---- Handoff ----
  // Default: App Store and Google Play are the primary buttons; "Open in TryIt" is hidden.
  // Setting OPEN_IN_APP_PRIMARY to true restores "Open in TryIt" as the primary button.
  function appendHandoff(parent, appUrl, noteText) {
    var showApp = OPEN_IN_APP_PRIMARY === true;
    if (showApp && appUrl) parent.appendChild(link("cta", appUrl, "Open in TryIt", false));
    var stores = el("div", showApp ? "stores" : "stores storesPrimary");
    var storeClass = showApp ? "store" : "store storePrimary";
    var appStore = link(storeClass, APP_STORE_URL, "App Store", true);
    var playStore = link(storeClass, PLAY_STORE_URL, "Google Play", true);
    var ua = "";
    if (!showApp && typeof navigator !== "undefined" && navigator) ua = String(navigator.userAgent || "");
    var android = /Android/i.test(ua);
    var ios = !android && /iPhone|iPad|iPod/i.test(ua);
    if (android) playStore.className += " storeMatch";
    if (ios) appStore.className += " storeMatch";
    if (android) {
      stores.appendChild(playStore);
      stores.appendChild(appStore);
    } else {
      stores.appendChild(appStore);
      stores.appendChild(playStore);
    }
    parent.appendChild(stores);
    if (noteText) parent.appendChild(el("p", "note", noteText));
  }

  function renderMessage(headingText, bodyText, withStores) {
    var main = clearMain();
    if (!main) return;
    var wrap = el("div", "center");
    wrap.appendChild(el("div", "logo", "T"));
    wrap.appendChild(el("h1", null, headingText));
    wrap.appendChild(el("p", null, bodyText));
    if (withStores) appendHandoff(wrap, null, "Discover. Try. Inspire.");
    main.appendChild(wrap);
  }

  function invalidLink() {
    renderMessage("Invalid link", "This TryIt profile link is malformed or incomplete. Open the TryIt app directly to continue.", false);
  }

  function unavailable() {
    renderMessage("This profile is no longer available", "The link may be outdated, or this account could not be found.", true);
  }

  var AVATAR_PATHS = [
    "/storage/v1/object/public/avatars/",
    "/storage/v1/object/public/profile-pictures/"
  ];

  function avatarBucketPath(p) {
    for (var i = 0; i < AVATAR_PATHS.length; i++) {
      if (p.indexOf(AVATAR_PATHS[i]) === 0 && p.length > AVATAR_PATHS[i].length) return AVATAR_PATHS[i];
    }
    return null;
  }

  // Reject dot segments, empty segments, separators and changes after decoding.
  function isCleanAvatarPath(p, bucketPath) {
    var current = p;
    for (var depth = 0; depth < 5; depth++) {
      var normalized = current.normalize("NFKC");
      if (/[\u0000-\u001f\u007f-\u009f\\]/.test(normalized)) return false;
      if (avatarBucketPath(normalized) !== bucketPath) return false;
      var segments = normalized.slice(1).split("/");
      for (var i = 0; i < segments.length; i++) {
        if (!segments[i] || segments[i] === "." || segments[i].indexOf("..") !== -1) return false;
      }
      if (current.indexOf("%") === -1) return true;
      var decoded = decodeURIComponent(current);
      // Any percent-encoded slash would change the path structure.
      if (decoded.split("/").length !== current.split("/").length) return false;
      current = decoded;
    }
    return false;
  }

  // Only production public avatars and profile-pictures may be rendered.
  function safeAvatar(u) {
    if (typeof u !== "string" || !u) return null;
    try {
      if (/[\u0000-\u0020\u007f-\u009f\\]/.test(u)) return null;
      if (u.indexOf(SUPABASE_URL + "/") !== 0) return null;
      var parsed = new URL(u);
      if (parsed.protocol !== "https:" || parsed.origin !== SUPABASE_URL ||
          parsed.username || parsed.password || parsed.port) return null;
      // Check the raw path too: the URL constructor normalizes dot segments away.
      var rawPath = u.slice(SUPABASE_URL.length).split(/[?#]/)[0];
      var bucketPath = avatarBucketPath(rawPath);
      if (!bucketPath) return null;
      if (!isCleanAvatarPath(rawPath, bucketPath) || !isCleanAvatarPath(parsed.pathname, bucketPath)) return null;
      return parsed.href;
    } catch (e) {
      return null;
    }
  }

  // Escape SQL LIKE/ILIKE metacharacters so "_" and "%" are matched literally.
  // Backslash is PostgreSQL's default LIKE escape character.
  function escapeLike(value) {
    return String(value).replace(/[\\%_]/g, function (c) { return "\\" + c; });
  }

  // Never trust rows[0]: pick only a row whose username equals the target
  // case-insensitively. Ambiguous results (more than one) are refused.
  function pickExactUsername(rows, target) {
    if (!Array.isArray(rows)) return null;
    var want = String(target).toLowerCase();
    var found = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r && typeof r.username === "string" && r.username.toLowerCase() === want) found.push(r);
    }
    return found.length === 1 ? found[0] : null;
  }

  function render(profile, appUrl) {
    var username = String(profile.username || "").trim();
    var displayName = String(profile.display_name || "").trim() || username || "TryIt creator";
    var bio = String(profile.bio || "").trim();
    var initial = displayName.charAt(0).toUpperCase();
    var avatar = safeAvatar(profile.avatar_url);

    var main = clearMain();
    if (!main) return;
    var card = el("div", "card cardPad");
    var avatarBox = el("div", "avatar avatarLg");
    if (avatar) {
      var img = el("img");
      img.setAttribute("alt", "");
      img.addEventListener("error", function () {
        avatarBox.textContent = "";
        avatarBox.textContent = initial;
      });
      img.setAttribute("src", avatar);
      avatarBox.appendChild(img);
    } else {
      avatarBox.textContent = initial;
    }
    card.appendChild(avatarBox);
    card.appendChild(el("div", "dnLg", displayName));
    if (username) card.appendChild(el("div", "unLg", "@" + username));
    if (bio) card.appendChild(el("div", "bio", bio));
    appendHandoff(card, appUrl, "Follow and explore their Tries in the TryIt app.");
    main.appendChild(card);

    document.title = username ? displayName + " (@" + username + ") on TryIt" : displayName + " on TryIt";
  }

  // ---- Route validation BEFORE any network call ----
  var pathname = String(window.location.pathname || "");
  var handleMatch = pathname.match(HANDLE_PATH_RE);
  var uMatch = handleMatch ? null : pathname.match(U_PATH_RE);
  var rawSegment = handleMatch ? handleMatch[1] : (uMatch ? uMatch[1] : "");
  if (!rawSegment) {
    invalidLink();
    return;
  }

  var target = "";
  try {
    target = decodeURIComponent(rawSegment);
  } catch (e) {
    invalidLink();
    return;
  }
  if (handleMatch) target = target.replace(/^@/, "");

  var query = null;
  var appUrl = "";
  var byUsername = false;
  if (UUID_RE.test(target)) {
    target = target.toLowerCase();
    query = SELECT + "id=eq." + encodeURIComponent(target);
    appUrl = "rork-app://u/" + encodeURIComponent(target);
  } else if (
    USERNAME_RE.test(target) &&
    target !== "." &&
    target !== ".." &&
    target.indexOf("..") === -1
  ) {
    byUsername = true;
    query = SELECT + "username=ilike." + encodeURIComponent(escapeLike(target)) + "&limit=10";
    appUrl = "rork-app://@" + encodeURIComponent(target);
  } else {
    invalidLink();
    return;
  }

  fetch(SUPABASE_URL + "/rest/v1/user_profiles" + query, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY }
  })
    .then(function (r) {
      if (!r.ok) throw new Error("rest_" + r.status);
      return r.json();
    })
    .then(function (rows) {
      var profile = null;
      if (byUsername) {
        profile = pickExactUsername(rows, target);
      } else if (Array.isArray(rows)) {
        for (var i = 0; i < rows.length; i++) {
          if (rows[i] && String(rows[i].id || "").toLowerCase() === target) { profile = rows[i]; break; }
        }
      }
      if (!profile) return unavailable();
      render(profile, appUrl);
    })
    .catch(function () { unavailable(); });
})();
