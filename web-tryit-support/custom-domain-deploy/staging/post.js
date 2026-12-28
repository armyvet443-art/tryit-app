(function () {
  "use strict";

  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
      note.textContent = "Private staging content is only accessible inside the installed TryIt Staging app.";
      card.appendChild(note);
    }

    main.appendChild(card);
  }

  var match = window.location.pathname.match(/^\/staging\/(?:post|p)\/([^/?#]+)/);
  var rawId = match ? match[1] : "";
  var postId = "";
  try {
    postId = decodeURIComponent(rawId).trim();
  } catch (e) {
    postId = "";
  }

  if (!postId || !UUID_RE.test(postId)) {
    renderCard(
      "Invalid staging link",
      "This staging link is malformed or incomplete. Open the TryIt Staging app directly to continue.",
      null
    );
    return;
  }

  var appUrl = "tryit-staging://post/" + encodeURIComponent(postId);
  renderCard(
    "Open shared try in TryIt Staging",
    "Staging posts are private and are never loaded or previewed on the public web.",
    appUrl
  );
})();
