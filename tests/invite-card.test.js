/*
  An invite link's card (2026-12-18): invite-card.js re-shapes what mak-share
  says, paints the team's name, mascot and faces (or the inviter's username
  and face), gives ONE download button for the device, talks to the pinned
  origin only, and leaves the page as it was when the server says nothing.
*/
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const C = require("../invite-card.js");
const invite = require("../i/invite.js");

const ROOT = path.join(__dirname, "..");

function fakeDoc(ids) {
  const nodes = {};
  ids.forEach(function (id) {
    nodes[id] = {
      id, hidden: true, textContent: "", href: "", className: "", src: "", kids: [],
      attrs: {},
      setAttribute(k, v) { this.attrs[k] = String(v); },
      appendChild(child) { this.kids.push(child); return child; },
      parentNode: null
    };
  });
  return {
    nodes,
    title: "",
    getElementById(id) { return nodes[id] || null; },
    createElement(tag) { return { tag, className: "", textContent: "", src: "", alt: "" }; }
  };
}

test("the one door: the App Store on an iPhone, the computer's download, 'for your computer' on Android and a tablet", function () {
  assert.equal(C.doorFor("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)").href, "https://apps.apple.com/app/id6822058954");
  assert.deepEqual(C.doorFor("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), { kind: "computer", href: "../#download", words: "Download Makullveny" });
  assert.equal(C.doorFor("Mozilla/5.0 (Linux; Android 14) Mobile").words, "Get it for your computer");
  assert.equal(C.doorFor("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5).kind, "other", "iPadOS asks for the desktop site");
});

test("nothing the server sends is trusted as is", function () {
  const card = C.shapeCard({
    ok: true, kind: "team",
    team: { name: "  Night\u0007 Owls  ", motto: "x".repeat(200), avatar: "team-acorn", memberCount: 3, full: false,
      owner: "../../admin", faces: [1, 9, "2", 99, 3, 4, 5, 6], email: "a@b.c", id: "uuid" }
  });
  assert.equal(card.name, "Night Owls");
  assert.equal(card.motto.length, 80);
  assert.equal(card.art, "../assets/teams/mak-team-acorn.png");
  assert.equal(card.owner, "", "'../../admin' is not a username");
  assert.deepEqual(card.faces, [1, 2, 3, 4, 5], "known faces only, five at most");
  assert.equal("email" in card || "id" in card, false);
  assert.equal(C.shapeCard({ ok: true, kind: "team", team: { name: "", avatar: "x" } }), null, "no name, no card");
  assert.equal(C.shapeCard({ ok: false }), null);
  assert.equal(C.shapeCard({ ok: true, kind: "room" }), null);
  assert.equal(C.shapeCard({ ok: true, kind: "team", team: { name: "Owls", avatar: "javascript:alert(1)" } }).art, "");
  const friend = C.shapeCard({ ok: true, kind: "friend", friend: { username: "maple", avatarId: 3 } });
  assert.deepEqual(friend, { kind: "friend", username: "maple", face: 3 });
  assert.equal(C.shapeCard({ ok: true, kind: "friend", friend: { username: "", avatarId: null } }).username, "", "a Private profile: no username");
});

test("the team's words: who invited you, the team, one line on what it is", function () {
  const words = C.teamWords({ name: "Night Owls", owner: "nate", members: 4, full: false });
  assert.equal(words.title, "Join Night Owls on Makullveny");
  assert.equal(words.lead, "@nate invited you to study with Night Owls.");
  assert.match(words.what, /locks in together.*4 people are in it so far\./);
  assert.equal(C.teamWords({ name: "Owls", owner: "", members: 1 }).lead, "You\u2019re invited to study with Owls.");
  assert.match(C.teamWords({ name: "Owls", owner: "", members: 10, full: true }).what, /full right now/);
  assert.equal(C.friendWords({ username: "maple" }).title, "@maple invited you to Makullveny");
  assert.equal(C.friendWords({ username: "" }).title, "A friend invited you to Makullveny");
});

test("painting a team: the mascot in the logo's place, the faces and '+N', the download door", function () {
  const doc = fakeDoc(["title", "lead", "what", "logo", "faces", "get"]);
  C.paintTeam(doc, { name: "Night Owls", owner: "nate", members: 7, full: false, art: "../assets/teams/mak-team-acorn.png", faces: [1, 2] });
  assert.equal(doc.nodes.title.textContent, "Join Night Owls on Makullveny");
  assert.equal(doc.nodes.what.hidden, false);
  assert.equal(doc.nodes.logo.src, "../assets/teams/mak-team-acorn.png");
  assert.equal(doc.nodes.faces.kids.length, 3);
  assert.equal(doc.nodes.faces.kids[2].textContent, "+5");
  assert.equal(doc.nodes.faces.kids[0].src, "../room/avatars/mak-avatar-1-turtle-duck.png");
  C.paintDoor(doc, C.doorFor("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"));
  assert.equal(doc.nodes.get.hidden, false);
  assert.equal(doc.nodes.get.textContent, "Download on the App Store");
  assert.equal(doc.nodes.get.target, "_blank");
});

test("the pinned origin only; anything else is never asked", function () {
  assert.equal(C.apiOriginAllowed("https://ddbksawvchsauiuiwvrl.supabase.co/functions/v1/mak-share"), true);
  assert.equal(C.apiOriginAllowed("https://evil.example/functions/v1/mak-share"), false);
  assert.equal(C.apiOriginAllowed("http://ddbksawvchsauiuiwvrl.supabase.co/x"), false);
  const config = fs.readFileSync(path.join(ROOT, "read", "config.js"), "utf8");
  assert.match(config, /https:\/\/ddbksawvchsauiuiwvrl\.supabase\.co\/functions\/v1\/mak-share/);
});

test("the friend page: on a computer the computer's download leads; with a code, the app's first-run question is named", function () {
  const doc = fakeDoc(["getStore", "getComputer", "how"]);
  const order = [];
  doc.nodes.getComputer.parentNode = { insertBefore(a, b) { order.push([a.id, b.id]); } };
  invite.arrange(doc, C.doorFor("Mozilla/5.0 (Windows NT 10.0)"), "K7QMW2XP");
  assert.equal(doc.nodes.getStore.className, "button quiet");
  assert.equal(doc.nodes.getComputer.className, "button");
  assert.deepEqual(order, [["getComputer", "getStore"]]);
  assert.match(doc.nodes.how.textContent, /Got an invite code from a friend\?.*K7QM-W2XP/);
  const phone = fakeDoc(["getStore", "getComputer", "how"]);
  phone.nodes.getStore.className = "button";
  invite.arrange(phone, C.doorFor("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"), "");
  assert.equal(phone.nodes.getStore.className, "button", "an iPhone keeps the App Store first");
  assert.equal(phone.nodes.how.textContent, "", "no code, no code line");
});

/* THE SELF-CHECK (2026-12-19). Three things the walk found. */

test("a NEW code in the same tab starts the page over (the old team's name or the old code's line never stays beside it)", function () {
  const team = require("../t/team.js");
  [team, invite].forEach(function (page) {
    assert.equal(typeof page.follow, "function", "each invite page exports follow()");
    let reloads = 0;
    const win = { location: { hash: "#ABCD-EFGH", reload() { reloads += 1; } } };
    assert.equal(page.follow(win, "K7QMW2XP"), true);
    assert.equal(reloads, 1, "another code reloads");
    win.location.hash = "#k7qm-w2xp";
    assert.equal(page.follow(win, "K7QMW2XP"), false);
    assert.equal(reloads, 1, "the same code (any case, any dash) stays");
  });
  ["t/team.js", "i/invite.js"].forEach(function (file) {
    const source = fs.readFileSync(path.join(ROOT, file), "utf8");
    assert.match(source, /addEventListener\("hashchange", function \(\) \{ follow\(window, first\); \}\)/, file + " follows a changed code");
  });
});

test("a team whose mascot is one of the student avatars shows that avatar, not the app's logo", function () {
  const card = C.shapeCard({ ok: true, kind: "team", team: { name: "Pond", avatar: "frog", memberCount: 2, faces: [] } });
  assert.equal(card.art, "../room/avatars/mak-avatar-2-frog.png");
  assert.equal(C.teamArt("turtle-duck"), "../room/avatars/mak-avatar-1-turtle-duck.png");
  assert.equal(C.teamArt("mushroom"), "../room/avatars/mak-avatar-7-mushroom.png");
  assert.equal(C.teamArt("team-acorn"), "../assets/teams/mak-team-acorn.png");
  assert.equal(C.teamArt("owl"), "", "an emblem keeps the app's logo");
  assert.equal(C.teamArt("dove"), "", "not a team mascot");
});

test("every control on the invite and room ends answers a press, and Maybe later answers a hover", function () {
  const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
  assert.match(read("t/team.css"), /a\.button:active\s*\{[^}]*transform/);
  assert.match(read("i/invite.css"), /a\.button:active\s*\{[^}]*transform/);
  assert.match(read("t/team.css"), /\.fine a:hover\s*\{/);
  assert.match(read("i/invite.css"), /\.fine a:hover\s*\{/);
  const room = read("room/room.css");
  assert.match(room, /\.rm-btn:active:not\(:disabled\)[^{]*\{[^}]*transform/);
  assert.match(room, /\.rm-ghost:active[^{]*\{[^}]*transform/);
  assert.match(room, /\.rm-linkbtn:hover\s*\{[^}]*color/);
  assert.match(read("guide/guide.css"), /\.gd-made-with:active\s*\{[^}]*transform/);
});
