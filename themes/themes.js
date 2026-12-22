/*
  /themes/ — picking a room.

  The page already works without this file: the windows are radio inputs and
  the CSS shows the checked one's room and light. What this adds is timing.
  A room is turned to once its big picture can be drawn, so the cross-fade
  never fades to an empty frame, and a window that is hovered, focused or
  pressed has its picture fetched before it is asked for.
*/
(function () {
  "use strict";

  var page = document.querySelector("[data-rooms]");
  if (!page) return;
  var radios = [].slice.call(page.querySelectorAll('input[name="room"]'));
  var panels = [].slice.call(page.querySelectorAll(".panel"));
  var lights = [].slice.call(page.querySelectorAll(".light i"));
  if (!radios.length || radios.length !== panels.length || radios.length !== lights.length) return;

  // A lazy picture in a room that is not shown is never fetched; asking for
  // it is turning it eager.
  function fetch(img) {
    if (img && img.loading === "lazy") img.loading = "eager";
  }
  function capture(i) {
    return panels[i].querySelector(".shot img");
  }

  function show(i) {
    panels.forEach(function (el, k) { el.classList.toggle("is-shown", k === i); });
    lights.forEach(function (el, k) { el.classList.toggle("is-shown", k === i); });
  }

  var asked = 0;
  function pick(i) {
    var turn = ++asked;
    var img = capture(i);
    var go = function () {
      if (turn !== asked) return;
      turn = -1;
      [].forEach.call(panels[i].querySelectorAll("img"), fetch);
      show(i);
    };
    fetch(img);
    if (!img || !img.decode || (img.complete && img.naturalWidth)) return go();
    img.decode().then(go, go);
    // a slow line still turns the page: the room's words and light arrive now
    setTimeout(go, 900);
  }

  radios.forEach(function (radio, i) {
    var label = radio.parentNode;
    var intent;
    // a pointer that rests on a window, not one sweeping past all of them
    label.addEventListener("pointerenter", function (e) {
      if (e.pointerType === "mouse") intent = setTimeout(function () { fetch(capture(i)); }, 80);
    });
    label.addEventListener("pointerleave", function () { clearTimeout(intent); });
    label.addEventListener("pointerdown", function () { fetch(capture(i)); });
    radio.addEventListener("focus", function () { fetch(capture(i)); });
    radio.addEventListener("change", function () { if (radio.checked) pick(i); });
  });

  var first = 0;
  radios.forEach(function (radio, i) { if (radio.checked) first = i; });
  show(first);
  [].forEach.call(panels[first].querySelectorAll("img"), fetch);
  page.classList.add("is-js");
  // transitions start one painted frame later, so the first room does not fade in
  requestAnimationFrame(function () {
    requestAnimationFrame(function () { page.classList.add("is-live"); });
  });
})();
