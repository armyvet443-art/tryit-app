(function () {
  "use strict";

  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var USERNAME_RE = /^[a-zA-Z0-9._-]{1,40}$/;

  function renderCard(headingText, bodyText, appUrl) {
    var main = document.getElementById("main");
    if (!main) return;
    main.textContent = "";

    var card = document.createElement("div");
    card.className = "card cardPad";

    var heading = document.createElement("div");
    heading.className = "dnLg";
    heading.textContent = headingText;
    card.appendChild(heading);

    var desc = document.createElement("p");
    desc.className = "bio";
    desc.textContent = bodyText;
    card.appendChild(desc);

    if (appUrl) {
      var cta = document.createElement("a");
      cta.className = "cta";
      cta.setAttribute("href", appUrl);
      cta.textContent = "Open in TryIt Staging";
      card.appendChild(cta);

      var note = document.createElement("p");
      note.className = "note";
      note.textContent = "Private staging profiles are only accessible inside the installed TryIt Staging app.";
      card.appendChild(note);
    }

    main.appendChild(card);
  }

  var match = window.location.pathname.match(/^\/staging\/(?:@|u\/)([^/?#]+)/);
  var rawTarget = match ? match[1] : "";
  var target = "";
  try {
    target = decodeURIComponent(rawTarget).trim().replace(/^@/, "");
  } catch (e) {
    target = "";
  }

  var appUrl = null;
  if (UUID_RE.test(target)) {
    appUrl = "tryit-staging://u/" + encodeURIComponent(target);
  } else if (
    target
    && target !== "."
    && target !== ".."
    && target.indexOf("..") === -1
    && USERNAME_RE.test(target)
  ) {
    appUrl = "tryit-staging://@" + encodeURIComponent(target);
  }

  if (!appUrl) {
    renderCard(
      "Invalid staging link",
      "This staging profile link is malformed or incomplete. Open the TryIt Staging app directly to continue.",
      null
    );
    return;
  }

  renderCard(
    "Open profile in TryIt Staging",
    "Staging accounts and media are private and are never loaded or previewed on the public web.",
    appUrl
  );
})();
