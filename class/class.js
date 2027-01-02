/* A class link: hand the token to the app. No request is made from here. */
(function () {
  "use strict";
  var found = /^#?([A-Za-z0-9_-]{43})$/.exec(location.hash);
  var ua = navigator.userAgent;
  // An iPad says "Macintosh", but has a touch screen.
  var phone = /iphone|ipod|ipad/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  if (phone) document.getElementById("get").href = "https://apps.apple.com/app/id6822058954";
  if (found) { document.getElementById("open").href = "makullveny://class/" + found[1]; return; }
  document.getElementById("title").textContent = "This link is not whole";
  document.getElementById("line").textContent = "Ask your classmate to copy it again.";
  document.getElementById("open").hidden = true;
})();
