(function () {
  "use strict";

  // Production-only public web preview. Uses the production publishable key
  // (safe to embed; access is mediated by production RLS).
  var SUPABASE_URL = "https://vhodwfkxvodppfgmtmdi.supabase.co";
  var SUPABASE_ANON_KEY = "sb_publishable_Msp-8Geaixn3qs-Vq8d8Yw_52KOfnpg";
  var APP_STORE_URL = "https://apps.apple.com/us/app/tryit-discover-try-inspire/id6810960190";
  var PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.tryitapp.app";

  // re-enable once production 1.0.18 is fully available on both platforms and verified
  // (set to true in both post.js and profile.js; requires a separately approved deployment).
  const OPEN_IN_APP_PRIMARY = false;
  var MEDIA_PREFIX = SUPABASE_URL + "/storage/v1/object/public/post-media/";

  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  // Anchored at both ends: /staging/post/<uuid> and /staging/p/<uuid> never match.
  var POST_PATH_RE = /^\/(?:post|p)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i;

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
    renderMessage("Invalid link", "This TryIt link is malformed or incomplete. Open the TryIt app directly to continue.", false);
  }

  function unavailable() {
    renderMessage("This Try is no longer available", "The link may be old, or the Try may have been removed by its creator.", true);
  }

  function rest(table, query) {
    return fetch(SUPABASE_URL + "/rest/v1/" + table + query, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY }
    }).then(function (r) {
      if (!r.ok) throw new Error("rest_" + r.status);
      return r.json();
    });
  }

  function safeMedia(u) {
    // Only production app-managed public post media URLs are ever rendered.
    return typeof u === "string" && u.indexOf(MEDIA_PREFIX) === 0 ? u : null;
  }

  function parseJsonItems(raw, out) {
    try {
      var arr = JSON.parse(raw);
      if (Array.isArray(arr)) for (var i = 0; i < arr.length; i++) out.push(arr[i]);
      else if (arr && typeof arr === "object") out.push(arr);
    } catch (e) { /* malformed data: skip */ }
  }

  function parseMedia(post) {
    var items = [];
    if (Array.isArray(post.media_urls) && post.media_urls.length) items = items.concat(post.media_urls);
    else if (typeof post.media_urls === "string" && post.media_urls.trim().charAt(0) === "[") {
      parseJsonItems(post.media_urls, items);
    }
    var raw = post.media_url;
    if (typeof raw === "string" && raw.length > 0) {
      var c = raw.trim().charAt(0);
      if (c === "[" || c === "{") parseJsonItems(raw, items);
      else items.push({ url: raw, type: post.media_type === "video" ? "video" : "image", thumbnail: null });
    }
    return items;
  }

  function render(post, profile, postId, mediaSrc, showingVideoThumb) {
    var username = String(profile.username || "").trim();
    var displayName = String(profile.display_name || "").trim() || username || "TryIt creator";
    var initial = displayName.charAt(0).toUpperCase();
    var title = String(post.title || "").trim();
    var caption = String(post.caption || "").trim();

    var main = clearMain();
    if (!main) return;
    var card = el("div", "card");

    if (mediaSrc) {
      var wrap = el("div", "mediaWrap");
      var img = el("img", "media");
      img.setAttribute("alt", "");
      img.setAttribute("loading", "eager");
      img.addEventListener("error", function () {
        wrap.className = "mediaWrap mediaFailed";
      });
      img.setAttribute("src", mediaSrc);
      wrap.appendChild(img);
      if (showingVideoThumb) wrap.appendChild(el("div", "playBadge", "\u25B6 Video"));
      card.appendChild(wrap);
    }

    var body = el("div", "body");
    var who = el("div", "who");
    who.appendChild(el("div", "avatar", initial));
    var names = el("div", "names");
    names.appendChild(el("div", "dn", displayName));
    if (username) names.appendChild(el("div", "un", "@" + username));
    who.appendChild(names);
    body.appendChild(who);
    if (title) body.appendChild(el("div", "title", title));
    if (caption) body.appendChild(el("div", "caption", caption));

    appendHandoff(body, "rork-app://post/" + encodeURIComponent(postId), "Sign in to react, comment, and try it for yourself.");
    card.appendChild(body);
    main.appendChild(card);

    document.title = title ? displayName + " on TryIt \u2014 " + title : "TryIt \u2014 Discover. Try. Inspire.";
  }

  // ---- Route validation BEFORE any network call ----
  var pathname = String(window.location.pathname || "");
  try {
    decodeURIComponent(pathname);
  } catch (e) {
    invalidLink();
    return;
  }
  var match = pathname.match(POST_PATH_RE);
  var postId = match ? match[1].toLowerCase() : "";
  if (!postId || !UUID_RE.test(postId)) {
    invalidLink();
    return;
  }

  // RLS-mediated anon read: deleted/removed/inaccessible posts return no rows.
  rest("posts", "?select=id,title,caption,media_url,media_urls,media_type,thumbnail_url,user_id&id=eq." + encodeURIComponent(postId))
    .then(function (rows) {
      var post = rows && rows[0];
      if (!post) return unavailable();

      var items = parseMedia(post);
      var mediaSrc = null;
      var showingVideoThumb = false;
      var isVideo = post.media_type === "video";
      var videoThumb = safeMedia(post.thumbnail_url);

      for (var i = 0; i < items.length; i++) {
        var m = items[i] || {};
        var u = safeMedia(m.url);
        if (!u) continue;
        if (!mediaSrc && m.type === "image") mediaSrc = u;
        if (m.type === "video") {
          isVideo = true;
          if (!videoThumb) videoThumb = safeMedia(m.thumbnail);
        }
      }
      if (!mediaSrc && isVideo && videoThumb) {
        mediaSrc = videoThumb;
        showingVideoThumb = true;
      }

      var ownerId = typeof post.user_id === "string" && UUID_RE.test(post.user_id) ? post.user_id.toLowerCase() : "";
      if (!ownerId) {
        render(post, {}, postId, mediaSrc, showingVideoThumb);
        return;
      }
      rest("user_profiles", "?select=username,display_name&id=eq." + encodeURIComponent(ownerId))
        .then(function (prows) {
          var p = (prows && prows[0]) || {};
          render(post, p, postId, mediaSrc, showingVideoThumb);
        })
        .catch(function () { render(post, {}, postId, mediaSrc, showingVideoThumb); });
    })
    .catch(function () { unavailable(); });
})();
