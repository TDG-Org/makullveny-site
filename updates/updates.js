/*
  WHAT'S NEW — the rendering. Reads window.MAKULLVENY_UPDATES (updates-data.js)
  and builds the list with textContent only — this is our own first-party
  data, not user content, but there is no reason for it to ever touch
  innerHTML either. No build step, no framework, no dependency.

  The newest desktop release gets its own panel. The releases after it are
  grouped by month; past the first few, each folds to one line.
*/
(function () {
  "use strict";

  var OPEN_AT_FIRST = 4; // releases shown in full, counting the newest
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function list(value) {
    return Object.prototype.toString.call(value) === "[object Array]" ? value : [];
  }

  function dateParts(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m || !MONTHS[m[2] - 1]) return null;
    return { year: m[1], month: MONTHS[m[2] - 1], day: Number(m[3]) };
  }

  function time(iso) {
    var p = dateParts(iso);
    var node = el("time", "update-date", p ? p.month + " " + p.day + ", " + p.year : String(iso || ""));
    node.setAttribute("datetime", String(iso || ""));
    return node;
  }

  // a small drawn laptop or phone, so the two apps are told apart at a glance
  function icon(phone) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    var set = { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" };
    Object.keys(set).forEach(function (k) { svg.setAttribute(k, set[k]); });
    var path = document.createElementNS(ns, "path");
    path.setAttribute("d", phone
      ? "M8 2.5h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zM11 18.5h2"
      : "M5 5h14a1 1 0 0 1 1 1v10H4V6a1 1 0 0 1 1-1zM2 19.5h20");
    svg.appendChild(path);
    return svg;
  }

  function platform(phone) {
    var node = el("span", "update-platform");
    node.appendChild(icon(phone));
    node.appendChild(document.createTextNode(phone ? "iPhone app" : "Windows, macOS, Linux"));
    return node;
  }

  function highlights(entry) {
    var ul = el("ul", "update-highlights");
    list(entry.highlights).forEach(function (line) { ul.appendChild(el("li", null, String(line))); });
    return ul;
  }

  function links(entry) {
    var row = el("p", "update-links");
    list(entry.links).forEach(function (link) {
      if (!link || typeof link.href !== "string") return;
      if (row.childNodes.length) row.appendChild(document.createTextNode(" · "));
      var a = el("a", null, String(link.label || link.href));
      a.href = link.href;
      row.appendChild(a);
    });
    return row.childNodes.length ? row : null;
  }

  function body(entry, host) {
    if (list(entry.highlights).length) host.appendChild(highlights(entry));
    var row = links(entry);
    if (row) host.appendChild(row);
  }

  function open(entry, current, phone) {
    var item = el("article", "update-entry" + (current ? " update-entry-current" : "") + (phone ? " update-entry-iphone" : ""));
    var head = el("div", "update-head");
    head.appendChild(el("h3", "update-version", "v" + entry.version));
    if (entry.date) head.appendChild(time(entry.date));
    head.appendChild(platform(phone));
    if (current) head.appendChild(el("span", "update-current-tag", "Current"));
    item.appendChild(head);
    var main = el("div");
    body(entry, main);
    item.appendChild(main);
    return item;
  }

  function folded(entry, phone) {
    var item = el("details", "update-entry update-entry-old" + (phone ? " update-entry-iphone" : ""));
    var summary = el("summary");
    var head = el("span", "update-fold-head");
    head.appendChild(el("span", "update-version", "v" + entry.version));
    if (entry.date) {
      var p = dateParts(entry.date);
      var when = time(entry.date);
      if (p) when.textContent = p.month.slice(0, 3) + " " + p.day; // the month is in the heading
      head.appendChild(when);
    }
    summary.appendChild(head);
    summary.appendChild(el("span", "update-peek", String(list(entry.highlights)[0] || "")));
    item.appendChild(summary);
    var more = el("div", "update-body");
    if (phone) more.appendChild(platform(true));
    body(entry, more);
    item.appendChild(more);
    return item;
  }

  function month(label, count) {
    var row = el("div", "update-month");
    row.appendChild(el("h2", null, label));
    row.appendChild(el("p", null, count === 1 ? "1 release" : count + " releases"));
    return row;
  }

  function render() {
    var host = document.getElementById("updatesList");
    var entries = list(window.MAKULLVENY_UPDATES).filter(Boolean);

    if (!entries.length) {
      host.appendChild(el("p", "updates-empty", "Nothing published yet — check back soon."));
      return;
    }

    // "Current" is the newest DESKTOP release; an iPhone release (its own
    // version numbers, on the App Store) is marked as the iPhone app instead.
    var current = -1;
    for (var c = 0; c < entries.length; c += 1) {
      if (entries[c].platform !== "iphone") { current = c; break; }
    }

    var monthOf = function (entry) {
      var p = dateParts(entry.date);
      return p ? p.month + " " + p.year : "";
    };
    var shown = null;
    entries.forEach(function (entry, index) {
      var phone = entry.platform === "iphone";
      var label = monthOf(entry);
      // the newest release leads the page under no month heading of its own
      if (index > 0 && label && label !== shown) {
        host.appendChild(month(label, entries.filter(function (e, i) { return i > 0 && monthOf(e) === label; }).length));
        shown = label;
      }
      host.appendChild(index < OPEN_AT_FIRST || index === current ? open(entry, index === current, phone) : folded(entry, phone));
    });

    // one button to unfold everything, for a reader who wants the whole story
    var old = [].slice.call(host.querySelectorAll("details"));
    if (!old.length) return;
    var all = el("button", "unfold", "Open all older releases");
    all.type = "button";
    all.addEventListener("click", function () {
      var opening = old.some(function (d) { return !d.open; });
      old.forEach(function (d) { d.open = opening; });
    });
    var label = function () {
      all.textContent = old.every(function (d) { return d.open; }) ? "Fold older releases" : "Open all older releases";
    };
    old.forEach(function (d) { d.addEventListener("toggle", label); });
    var first = old[0].previousElementSibling;
    if (first && first.className === "update-month") first.appendChild(all);
    else host.insertBefore(all, old[0]);
  }

  render();
})();
