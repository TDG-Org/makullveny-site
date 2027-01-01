(function (root) {
  "use strict";

  /* STUDY PLACES -- the DOM-free rules, ONE owner (2026-11-16).
   *
   * The owner: "places that are not just one person's selah, but areas /
   * locations they can go together and digitally go and study there
   * together". "these features are ONLY for study teams, for their session,
   * the individual sessions are still the exact same". "the background will
   * be completely changed to the area". "friends as a row and column on the
   * left side, and the focus timer on the right". "they can leave whenever
   * they want". Three places at first; the Rainy Cafe and the Lantern Study
   * were added the same day ("and that's it for now"). All free for teams.
   *
   * WHAT THIS FILE OWNS (pure: every "now" is a parameter, no DOM, no timer)
   *   - THE PLACES: key, name, the theme each belongs to, its art (a
   *     landscape PNG, a portrait PNG, a picker card). The keys are the
   *     contract with the server (mak_team_lock_ins.place, the same list in
   *     supabase/migrations/20261117120000_mak_study_places.sql) and with
   *     the website's guest page.
   *   - THE TILES: how big they are for this many people in this much room
   *     (few = big, many = small, then "+N more here"), their order (me,
   *     friends, teammates, guests), a tile's time in THIS session ("1h
   *     12m"; never a daily total, never ranked) and its opt-in flag.
   *   - THE TIMERS in one room: the team's shared one, my own, or none --
   *     and the endless room's "still here?" after two hours without input.
   *   - A GUEST'S NAME (one word, 2-16, no numbers that read as a phone, no
   *     words src/teamNameCheck.js keeps out) and the seven avatars.
   *   - REACTIONS: a fixed list of presets. A guest never gets free text.
   *   - The "your team is in the Cabin" ping (2+ live, once a local day)
   *     and Community's "Join a session now" list (3+ only, never an empty
   *     room).
   *
   * WHAT IT DOES NOT OWN: study time (src/focusSession.js), the shared
   * clock (src/teamLockIn.js), who is in the room (src/lockInRoster.js and
   * the server). A solo Lock In, a friend's Lock In and the Lock Pad never
   * read this file.
   */

  /* THE ART, AS WHOLE FILE NAMES -- never built from pieces. The iPhone
   * build (scripts/build-ios-web.js) reads every script for picture names to
   * decide what must stay a PNG; a path glued together from a variable reads
   * as a wildcard there ("every PNG with a hyphen"), and on 2026-11-16 that
   * kept ~50 MB of Selah's art as PNG and pushed ios/www 65 MB over budget.
   * tests/studyPlaces.test.js pins that no art path here is a template. */
  const ART = Object.freeze({
    cabin: Object.freeze({
      landscape: "../assets/places/cabin-landscape.png",
      portrait: "../assets/places/cabin-portrait.png",
      card: "../assets/places/cabin-card.jpg"
    }),
    "reading-room": Object.freeze({
      landscape: "../assets/places/reading-room-landscape.png",
      portrait: "../assets/places/reading-room-portrait.png",
      card: "../assets/places/reading-room-card.jpg"
    }),
    "night-train": Object.freeze({
      landscape: "../assets/places/night-train-landscape.png",
      portrait: "../assets/places/night-train-portrait.png",
      card: "../assets/places/night-train-card.jpg"
    }),
    "rainy-cafe": Object.freeze({
      landscape: "../assets/places/rainy-cafe-landscape.png",
      portrait: "../assets/places/rainy-cafe-portrait.png",
      card: "../assets/places/rainy-cafe-card.jpg"
    }),
    "lantern-study": Object.freeze({
      landscape: "../assets/places/lantern-study-landscape.png",
      portrait: "../assets/places/lantern-study-portrait.png",
      card: "../assets/places/lantern-study-card.jpg"
    })
  });

  function place(key, name, inName, theme, line, emoji) {
    return Object.freeze({ key, name, inName, theme, line, emoji, free: true });
  }

  /* EACH ROOM'S EMOJI (owner, 2026-12-11: "show a train emoji with that
   * button, and have matching emojis for each inside theme too, for their
   * titles"). Kept HERE, with the name, so no second table can drift. It
   * goes before the room's name wherever the name is a title or a way back,
   * always as its own aria-hidden span (emojiNode below): a screen reader
   * hears the name once and no emoji. Unicode 6 or older only, so nothing
   * draws as an empty box on Windows 10 or an older iPhone
   * (tests/studyPlaceEmoji.test.js). The Cabin is a house in its garden: the
   * hut (U+1F6D6) is Unicode 13 and Windows 10 has no picture for it. */
  const PLACES = Object.freeze([
    place("cabin", "The Cabin", "the Cabin", "cozy-cabin", "By the fire, snow at the window", "\u{1F3E1}"),
    place("reading-room", "The Reading Room", "the Reading Room", "woodland-library", "Tall shelves, green lamps, rain on the glass", "\u{1F4DA}"),
    place("night-train", "The Night Train", "the Night Train", "night-train", "A window seat, lights passing in the dark", "\u{1F682}"),
    place("rainy-cafe", "The Rainy Café", "the Rainy Café", "rainy-cafe", "A long table, warm cups, rain outside", "\u2615"),
    place("lantern-study", "The Lantern Study", "the Lantern Study", "lantern-study", "Paper lanterns and a quiet night garden", "\u{1F3EE}")
  ]);
  const KEYS = Object.freeze(PLACES.map((p) => p.key));
  const DEFAULT_PLACE = "cabin";

  function isPlainObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  function placeKey(value) {
    const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
    return KEYS.includes(raw) ? raw : "";
  }

  function placeFor(value) {
    const key = placeKey(value);
    return key ? PLACES.find((p) => p.key === key) : null;
  }

  // The picker's pre-selection: the team's home place, else the Cabin.
  function pickFor(homePlace) {
    return placeKey(homePlace) || DEFAULT_PLACE;
  }

  // PNG, on purpose: a WebP background crashed the phone closing Selah.
  function artFor(value, options) {
    const key = placeKey(value);
    if (!key) return "";
    return options && options.portrait === true ? ART[key].portrait : ART[key].landscape;
  }

  // The room's emoji ("" for no room).
  function emojiFor(value) {
    const where = placeFor(value);
    return where ? where.emoji : "";
  }

  /* The emoji as a node to put before the name: an aria-hidden span, so the
   * name is all a screen reader says. `doc` is the caller's document (this
   * file never reaches for one); null when there is no room or no doc. */
  function emojiNode(doc, value) {
    const emoji = emojiFor(value);
    if (!emoji || !doc || typeof doc.createElement !== "function") return null;
    const span = doc.createElement("span");
    span.className = "mk-place-emoji";
    span.setAttribute("aria-hidden", "true");
    span.textContent = emoji;
    return span;
  }

  /* A label that is the room's name or a way back to it: the emoji, then the
   * words. Writes only when what it says changed (a beat repaints the pill
   * every few seconds), and returns the node. */
  function labelWithEmoji(doc, node, value, words) {
    if (!node) return node;
    const text = String(words == null ? "" : words);
    const emoji = emojiFor(value);
    const said = `${emoji}|${text}`;
    if (node.dataset && node.dataset.placeLabel === said && node.textContent === (emoji ? `${emoji} ${text}` : text)) return node;
    const span = emojiNode(doc, value);
    if (span && doc && typeof doc.createTextNode === "function") node.replaceChildren(span, doc.createTextNode(` ${text}`));
    else node.textContent = text;
    if (node.dataset) node.dataset.placeLabel = said;
    return node;
  }

  function cardFor(value) {
    const key = placeKey(value);
    return key ? ART[key].card : "";
  }

  // ---- the tiles ---------------------------------------------------------------

  // The disc's width per size; a tile is the disc plus its words below.
  const TILE_SIZES = Object.freeze([
    Object.freeze({ size: "xl", tile: 168, compactTile: 150, compactUpTo: 4 }),
    Object.freeze({ size: "l", tile: 132, compactTile: 112, compactUpTo: 9 }),
    Object.freeze({ size: "m", tile: 104, compactTile: 92, compactUpTo: 15 }),
    Object.freeze({ size: "s", tile: 84, compactTile: 76, compactUpTo: 60 })
  ]);
  const TILE_WORDS_PX = 56;
  // The phone's grid scrolls, so its height is not the limit: each size has
  // its own count there (compactUpTo: big faces for a few, small for many),
  // and this is the most tiles drawn before "+N more here".
  const COMPACT_MAX_TILES = 60;

  /* How many tiles, how big. -> { size, tile, gap, columns, rows, capacity,
   * shown, more }. `more` people ride in one "+N more here" tile, which
   * takes a tile's place (so shown is capacity - 1 then). No seat limit, by
   * the owner's choice: the count is whatever the room holds. */
  function tileLayout(count, box) {
    const n = Math.max(0, Math.floor(Number(count) || 0));
    const b = isPlainObject(box) ? box : {};
    const compact = b.compact === true;
    const width = Number(b.width) > 0 ? Number(b.width) : (compact ? 370 : 640);
    const height = Number(b.height) > 0 ? Number(b.height) : 600;
    const gap = compact ? 10 : 12;
    let chosen = null;
    for (let i = 0; i < TILE_SIZES.length; i += 1) {
      const entry = TILE_SIZES[i];
      const tile = compact ? entry.compactTile : entry.tile;
      const columns = Math.max(1, Math.floor((width + gap) / (tile + gap)));
      const rows = compact
        ? Math.max(1, Math.ceil(COMPACT_MAX_TILES / columns))
        : Math.max(1, Math.floor((height + gap) / (tile + TILE_WORDS_PX + gap)));
      const capacity = compact ? Math.min(COMPACT_MAX_TILES, entry.compactUpTo, columns * rows) : columns * rows;
      chosen = { size: entry.size, tile, gap, columns, rows, capacity, at: i };
      if (capacity >= n) break;
    }
    // ON THE PHONE, ONE SIZE SMALLER WHEN THAT SHOWS EVERYONE AT ONCE (seen
    // in the Simulator, 2026-11-17: four people at the biggest size ran
    // under the screen's edge, the last name cut in half). Only one step,
    // and only when that step is what makes everyone fit: a small face is
    // worse than a scroll.
    if (compact && n > 0 && chosen.at + 1 < TILE_SIZES.length) {
      const tall = (tile, columns) => { const r = Math.ceil(n / columns); return r * (tile + TILE_WORDS_PX) + (r - 1) * gap; };
      const next = TILE_SIZES[chosen.at + 1];
      const nextColumns = Math.max(1, Math.floor((width + gap) / (next.compactTile + gap)));
      if (tall(chosen.tile, Math.min(chosen.columns, n)) > height && tall(next.compactTile, nextColumns) <= height) {
        chosen = { size: next.size, tile: next.compactTile, gap, columns: nextColumns, rows: chosen.rows, capacity: Math.max(n, chosen.capacity), at: chosen.at + 1 };
      }
    }
    const fits = n <= chosen.capacity;
    const shown = fits ? n : Math.max(0, chosen.capacity - 1);
    const { at: _at, ...layout } = chosen;
    return {
      ...layout,
      columns: Math.max(1, Math.min(chosen.columns, Math.max(1, fits ? n : chosen.columns))),
      shown,
      more: n - shown
    };
  }

  function joinedMs(person) {
    const at = Date.parse((person && person.joinedAt) || "");
    return Number.isFinite(at) ? at : Number.MAX_SAFE_INTEGER;
  }

  function rank(person) {
    if (person.me === true) return 0;
    if (person.guest === true) return 4;
    if (person.isFriend === true) return 1;
    if (person.visitor === true) return 3;
    return 2;
  }

  // Me, then friends, then teammates, then guests; earliest first in each.
  // Someone who left has no tile (a ghost tile destroys trust).
  function orderPeople(people) {
    return (Array.isArray(people) ? people : [])
      .filter((p) => isPlainObject(p) && p.left !== true)
      .map((p, index) => ({ p, index }))
      .sort((a, b) => rank(a.p) - rank(b.p) || joinedMs(a.p) - joinedMs(b.p) || a.index - b.index)
      .map((entry) => entry.p);
  }

  /* Everyone in the room as tiles, in tile order: seats (teammates and
   * visitors) and guests, never someone who left. `key` is the tile's
   * address ("u:<id>" a person, "g:<id>" a guest) -- the same one a
   * reaction, a report and a removal name. A member the server hid (a
   * block) is nobody in particular: no name, no flag, one fixed animal. */
  function roomPeople(session, options) {
    const s = isPlainObject(session) ? session : {};
    const friends = new Set(Array.isArray(options && options.friendIds) ? options.friendIds : []);
    const out = [];
    (Array.isArray(s.members) ? s.members : []).forEach((m) => {
      if (!isPlainObject(m) || !m.userId || m.left === true) return;
      const hidden = m.hidden === true;
      out.push({
        key: `u:${m.userId}`,
        id: m.userId,
        me: m.isMe === true,
        guest: false,
        hidden,
        name: hidden ? "Someone" : ((typeof window !== "undefined" && window.MakullvenyFriendsSheet?.nicknameOf?.(m.userId)) || m.displayName || (m.username ? `@${m.username}` : "Teammate")),
        username: hidden ? "" : (m.username || ""),
        avatar: hidden ? 0 : (Number(m.avatarId) || 0),
        seed: hidden ? "makullveny" : String(m.userId),
        isFriend: !hidden && (m.isFriend === true || friends.has(m.userId)),
        visitor: m.visitor === true,
        isHost: Boolean(s.startedBy) && m.userId === s.startedBy,
        joinedAt: m.joinedAt || "",
        flag: hidden ? "" : (m.flag || ""),
        hideTime: m.hideTime === true
      });
    });
    (Array.isArray(s.guests) ? s.guests : []).forEach((g) => {
      if (!isPlainObject(g) || !g.id || g.left === true) return;
      out.push({
        key: `g:${g.id}`,
        id: g.id,
        me: false,
        guest: true,
        hidden: false,
        name: g.name || "Guest",
        username: "",
        avatar: guestAvatar(g.avatarId),
        seed: String(g.id),
        isFriend: false,
        visitor: false,
        isHost: false,
        joinedAt: g.joinedAt || "",
        flag: "",
        hideTime: false
      });
    });
    return orderPeople(out);
  }

  // "1h 12m": the time in THIS session. A length, so midnight means nothing.
  function sessionTimeText(joinedAt, now) {
    const at = Date.parse(typeof joinedAt === "string" ? joinedAt : "");
    if (!Number.isFinite(at)) return "";
    const minutes = Math.floor(Math.max(0, Number(now) - at) / 60000);
    if (minutes < 1) return "just joined";
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest ? `${hours}h ${rest}m` : `${hours}h`;
  }

  function tileTime(person, now) {
    if (!isPlainObject(person) || person.hideTime === true) return "";
    return sessionTimeText(person.joinedAt, now);
  }

  // ---- the flag: the student's own choice, never guessed -------------------------

  const COUNTRY_LIST = "AF:Afghanistan|AL:Albania|DZ:Algeria|AD:Andorra|AO:Angola|AG:Antigua and Barbuda|AR:Argentina|AM:Armenia|AU:Australia|AT:Austria|AZ:Azerbaijan|BS:Bahamas|BH:Bahrain|BD:Bangladesh|BB:Barbados|BY:Belarus|BE:Belgium|BZ:Belize|BJ:Benin|BT:Bhutan|BO:Bolivia|BA:Bosnia and Herzegovina|BW:Botswana|BR:Brazil|BN:Brunei|BG:Bulgaria|BF:Burkina Faso|BI:Burundi|KH:Cambodia|CM:Cameroon|CA:Canada|CV:Cape Verde|CF:Central African Republic|TD:Chad|CL:Chile|CN:China|CO:Colombia|KM:Comoros|CG:Congo|CD:Congo (DRC)|CR:Costa Rica|CI:Côte d'Ivoire|HR:Croatia|CU:Cuba|CY:Cyprus|CZ:Czechia|DK:Denmark|DJ:Djibouti|DM:Dominica|DO:Dominican Republic|EC:Ecuador|EG:Egypt|SV:El Salvador|GQ:Equatorial Guinea|ER:Eritrea|EE:Estonia|SZ:Eswatini|ET:Ethiopia|FJ:Fiji|FI:Finland|FR:France|GA:Gabon|GM:Gambia|GE:Georgia|DE:Germany|GH:Ghana|GR:Greece|GD:Grenada|GT:Guatemala|GN:Guinea|GW:Guinea-Bissau|GY:Guyana|HT:Haiti|HN:Honduras|HK:Hong Kong|HU:Hungary|IS:Iceland|IN:India|ID:Indonesia|IR:Iran|IQ:Iraq|IE:Ireland|IL:Israel|IT:Italy|JM:Jamaica|JP:Japan|JO:Jordan|KZ:Kazakhstan|KE:Kenya|KI:Kiribati|KW:Kuwait|KG:Kyrgyzstan|LA:Laos|LV:Latvia|LB:Lebanon|LS:Lesotho|LR:Liberia|LY:Libya|LI:Liechtenstein|LT:Lithuania|LU:Luxembourg|MG:Madagascar|MW:Malawi|MY:Malaysia|MV:Maldives|ML:Mali|MT:Malta|MH:Marshall Islands|MR:Mauritania|MU:Mauritius|MX:Mexico|FM:Micronesia|MD:Moldova|MC:Monaco|MN:Mongolia|ME:Montenegro|MA:Morocco|MZ:Mozambique|MM:Myanmar|NA:Namibia|NR:Nauru|NP:Nepal|NL:Netherlands|NZ:New Zealand|NI:Nicaragua|NE:Niger|NG:Nigeria|KP:North Korea|MK:North Macedonia|NO:Norway|OM:Oman|PK:Pakistan|PW:Palau|PS:Palestine|PA:Panama|PG:Papua New Guinea|PY:Paraguay|PE:Peru|PH:Philippines|PL:Poland|PT:Portugal|PR:Puerto Rico|QA:Qatar|RO:Romania|RU:Russia|RW:Rwanda|KN:Saint Kitts and Nevis|LC:Saint Lucia|VC:Saint Vincent and the Grenadines|WS:Samoa|SM:San Marino|ST:São Tomé and Príncipe|SA:Saudi Arabia|SN:Senegal|RS:Serbia|SC:Seychelles|SL:Sierra Leone|SG:Singapore|SK:Slovakia|SI:Slovenia|SB:Solomon Islands|SO:Somalia|ZA:South Africa|KR:South Korea|SS:South Sudan|ES:Spain|LK:Sri Lanka|SD:Sudan|SR:Suriname|SE:Sweden|CH:Switzerland|SY:Syria|TW:Taiwan|TJ:Tajikistan|TZ:Tanzania|TH:Thailand|TL:Timor-Leste|TG:Togo|TO:Tonga|TT:Trinidad and Tobago|TN:Tunisia|TR:Türkiye|TM:Turkmenistan|TV:Tuvalu|UG:Uganda|UA:Ukraine|AE:United Arab Emirates|GB:United Kingdom|US:United States|UY:Uruguay|UZ:Uzbekistan|VU:Vanuatu|VA:Vatican City|VE:Venezuela|VN:Vietnam|YE:Yemen|ZM:Zambia|ZW:Zimbabwe";
  const COUNTRIES = Object.freeze(COUNTRY_LIST.split("|").map((entry) => {
    const cut = entry.indexOf(":");
    return Object.freeze({ code: entry.slice(0, cut), name: entry.slice(cut + 1) });
  }));
  const COUNTRY_CODES = new Set(COUNTRIES.map((c) => c.code));

  function flagCode(value) {
    const raw = typeof value === "string" ? value.trim().toUpperCase() : "";
    return COUNTRY_CODES.has(raw) ? raw : "";
  }

  // "US" -> the two regional-indicator letters that draw the flag.
  function flagFor(value) {
    const code = flagCode(value);
    if (!code) return "";
    return String.fromCodePoint(0x1f1e6 + code.charCodeAt(0) - 65, 0x1f1e6 + code.charCodeAt(1) - 65);
  }

  // Off by default; never for a guest, never for a member the server hid.
  function tileFlag(person) {
    if (!isPlainObject(person) || person.guest === true || person.hidden === true) return "";
    return flagFor(person.flag);
  }

  // ---- the timers in one room ----------------------------------------------------

  const TIMER_MODES = Object.freeze(["shared", "own", "endless"]);

  function timerMode(value) {
    return TIMER_MODES.includes(value) ? value : "shared";
  }

  /* What MY timer is in this room: "shared" follows the team's countdown,
   * "own" is my own length in the same room (people arrive late), "endless"
   * is no timer at all. An endless room has no shared timer to follow. */
  function timerModeFor(session, wanted, countUp) {
    if (countUp === true) return "endless";
    if (session && session.endless === true) return "own";
    return timerMode(wanted) === "own" ? "own" : "shared";
  }

  const STILL_HERE_AFTER_MS = 2 * 60 * 60 * 1000;
  const STILL_HERE_ANSWER_MS = 2 * 60 * 1000;

  /* The endless room's honesty check. -> "ok" | "ask" (show it now) |
   * "asking" (shown, waiting) | "drop" (unanswered: the tile goes). Any
   * input after the ask is the answer. A counted-down timer ends by itself
   * and is never asked. */
  function stillHere(input) {
    const o = isPlainObject(input) ? input : {};
    if (o.countUp !== true) return "ok";
    const now = Number(o.now) || 0;
    const last = Number(o.lastInputAt) || 0;
    const asked = Number(o.askedAt) || 0;
    if (asked) {
      if (last > asked) return "ok";
      return now - asked >= STILL_HERE_ANSWER_MS ? "drop" : "asking";
    }
    return now - last >= STILL_HERE_AFTER_MS ? "ask" : "ok";
  }

  // ---- a guest's name and face -----------------------------------------------------

  const GUEST_NAME_MIN = 2;
  const GUEST_NAME_MAX = 16;
  const GUEST_AVATARS = Object.freeze([1, 2, 3, 4, 5, 6, 7]);
  const GUEST_NAME_WHY = Object.freeze({
    length: "Pick a name from 2 to 16 characters.",
    "one-word": "One word, please: a first name or a nickname.",
    letters: "Letters and numbers only.",
    numbers: "No phone numbers, please.",
    words: "That name has a word we keep out. Try another one."
  });

  function nameCheck() {
    if (root && root.MakullvenyTeamNameCheck) return root.MakullvenyTeamNameCheck;
    if (typeof require === "function") { try { return require("./teamNameCheck.js"); } catch (_error) { return null; } }
    return null;
  }

  /* -> { ok: true, name } | { ok: false, why, message }. The server holds
   * the same rule (mak_place_name_ok) and is the one that counts. */
  function guestName(value) {
    const name = typeof value === "string" ? value.trim() : "";
    const no = (why) => ({ ok: false, why, message: GUEST_NAME_WHY[why] });
    const length = Array.from(name).length;
    if (length < GUEST_NAME_MIN || length > GUEST_NAME_MAX) return no("length");
    if (/\s/.test(name)) return no("one-word");
    if (!/^[\p{L}\p{N}_.\-]+$/u.test(name)) return no("letters");
    if (/\d{4,}/.test(name.replace(/[_.\-]/g, ""))) return no("numbers");
    const check = nameCheck();
    if (check && typeof check.isBlocked === "function" && check.isBlocked(name)) return no("words");
    return { ok: true, name };
  }

  function guestAvatar(value) {
    const n = Math.floor(Number(value));
    return GUEST_AVATARS.includes(n) ? n : GUEST_AVATARS[0];
  }

  // ---- reactions: presets only -------------------------------------------------------

  const REACTIONS = Object.freeze([
    Object.freeze({ key: "clap", emoji: "\u{1F44F}", label: "Cheer" }),
    Object.freeze({ key: "heart", emoji: "\u{1F49B}", label: "Kind" }),
    Object.freeze({ key: "fire", emoji: "\u{1F525}", label: "On fire" })
  ]);
  const HIGH_FIVE = Object.freeze({ key: "highfive", emoji: "\u{270B}", label: "High-five" });

  function reactionFor(kind) {
    if (kind === HIGH_FIVE.key) return HIGH_FIVE;
    return REACTIONS.find((r) => r.key === kind) || null;
  }

  /* The reactions not drawn yet, each with the tile its bubble floats on:
   * the person it was for, or (a high-five to everyone) the one who sent
   * it. `seen` is the caller's Set of drawn ids; it is filled here. */
  function freshReactions(list, seen) {
    const out = [];
    (Array.isArray(list) ? list : []).forEach((row) => {
      if (!isPlainObject(row) || row.id == null || !reactionFor(row.kind)) return;
      const id = String(row.id);
      if (seen && seen.has(id)) return;
      if (seen) seen.add(id);
      const tile = (typeof row.to === "string" && row.to) || (typeof row.from === "string" && row.from) || "";
      if (!tile) return;
      out.push({ id: row.id, kind: row.kind, emoji: reactionFor(row.kind).emoji, from: row.from || "", to: row.to || "", tile });
    });
    return out;
  }

  // ---- "your team is in the Cabin" ----------------------------------------------------

  function localDay(date) {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return "";
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  /* Only when 2+ teammates are live in a place and I am not in it, and at
   * most once a local day per team. -> { title, body } | null. */
  function pingFor(live, state) {
    const l = isPlainObject(live) ? live : {};
    const s = isPlainObject(state) ? state : {};
    const where = placeFor(l.place);
    if (!where || l.mine === true || !(Number(l.joinedCount) >= 2)) return null;
    if (s.today && s.lastDay === s.today) return null;
    const count = Math.floor(Number(l.joinedCount));
    const team = typeof l.teamName === "string" ? l.teamName.trim().slice(0, 40) : "";
    return {
      title: `Your team is in ${where.inName}`,
      body: `${team ? `${team} · ` : ""}${count} studying now`
    };
  }

  // ---- Community's "Join a session now" -------------------------------------------------

  const PUBLIC_MIN_PEOPLE = 3;

  // Never "0 studying", never a room of one: three or more, a known place,
  // not locked. Fullest first.
  // `nowMs` (2026-12-07, "who is studying now" never outlives the session): a
  // row whose shared end has passed is not shown, however recent the read.
  // An endless room has no end and stays.
  function publicSessions(rows, nowMs) {
    const at = Number(nowMs);
    const ended = (r) => {
      const end = Date.parse(r.endsAt || "");
      return Number.isFinite(at) && Number.isFinite(end) && r.endless !== true && end <= at;
    };
    return (Array.isArray(rows) ? rows : [])
      .filter((r) => isPlainObject(r) && r.lockInId && placeKey(r.place) && r.locked !== true && Number(r.count) >= PUBLIC_MIN_PEOPLE && !ended(r))
      .map((r, index) => ({ r, index }))
      .sort((a, b) => Number(b.r.count) - Number(a.r.count) || a.index - b.index)
      .map((entry) => entry.r);
  }

  // ---- the opening line and the closing check ---------------------------------------------

  const OPENING_MAX = 80;

  function openingLine(value) {
    if (typeof value !== "string") return "";
    return value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, OPENING_MAX);
  }

  // Kind either way: a "not yet" is never a failure.
  function closingWords(didIt) {
    return didIt === true ? "You did what you came to do." : "Still a real sitting. Pick it up next time.";
  }

  // ---- the room's clock: a real clock (owner, 2026-11-17) ----------------------
  // "get more creative with the clock, like a real clock in the background
  // theme or something that changes". The hands tell the real time of day.
  // An arc on the rim runs from the minute hand to the minute the session
  // ends ("down"), so the hand walks to the end of the arc; counting up, the
  // arc is the time already sat ("up"). Angles are degrees clockwise from 12,
  // in half-degree steps (the minute hand moves once every five seconds, so
  // the clock is repainted that often and no faster).
  const HALF = (deg) => Math.round(deg * 2) / 2;
  const turn = (deg) => ((deg % 360) + 360) % 360;

  function clockFace(input) {
    const o = isPlainObject(input) ? input : {};
    const hours = Number.isFinite(Number(o.hours)) ? Number(o.hours) : 0;
    const minutes = Number.isFinite(Number(o.minutes)) ? Number(o.minutes) : 0;
    const seconds = Number.isFinite(Number(o.seconds)) ? Number(o.seconds) : 0;
    const minute = turn(HALF((minutes + seconds / 60) * 6));
    const hour = turn(HALF(((hours % 12) + minutes / 60) * 30));
    const ms = Number(o.ms);
    const span = Number.isFinite(ms) && ms > 0 ? (ms / 3600000) * 360 : 0;
    const arcSweep = Math.min(360, HALF(span));
    const up = o.mode === "up";
    // THE END, HELD STILL: when the caller knows the minute and second the
    // session ends (the room holds that steady, src/studyPlaceRoom.js
    // paintEnds), the mark sits on THAT minute and the arc runs to it, so
    // neither shimmers by half a degree as "what is left" wobbles.
    const endMinutes = Number(o.endMinutes);
    if (!up && span > 0 && Number.isFinite(endMinutes)) {
      const endSeconds = Number.isFinite(Number(o.endSeconds)) ? Number(o.endSeconds) : 0;
      const endMark = turn(HALF((endMinutes + endSeconds / 60) * 6));
      const full = span >= 360;
      return { hour, minute, arcStart: minute, arcSweep: full ? 360 : turn(endMark - minute), endMark, full };
    }
    return {
      hour,
      minute,
      arcStart: up ? turn(minute - arcSweep) : minute,
      arcSweep,
      endMark: !up && span > 0 ? turn(HALF(minute + span)) : null,
      full: span >= 360
    };
  }

  // "Something that changes": the room settles toward evening as the session
  // goes. 0 at the start, 1 at the end, in steps of 0.05 (one quiet change
  // every few minutes). With no timer it settles over two hours.
  const DUSK_ENDLESS_MS = 2 * 60 * 60 * 1000;

  function roomDusk(input) {
    const o = isPlainObject(input) ? input : {};
    const done = Number(o.doneMs);
    if (!Number.isFinite(done) || done <= 0) return 0;
    const left = Number(o.leftMs);
    const whole = o.endless === true ? DUSK_ENDLESS_MS : done + (Number.isFinite(left) && left > 0 ? left : 0);
    if (!(whole > 0)) return 0;
    return Math.min(1, Math.floor((done / whole) * 20 + 1e-9) / 20);
  }

  const api = {
    PLACES,
    KEYS,
    DEFAULT_PLACE,
    placeKey,
    placeFor,
    pickFor,
    artFor,
    cardFor,
    TILE_SIZES,
    COMPACT_MAX_TILES,
    tileLayout,
    orderPeople,
    roomPeople,
    sessionTimeText,
    tileTime,
    COUNTRIES,
    flagCode,
    flagFor,
    tileFlag,
    TIMER_MODES,
    timerMode,
    timerModeFor,
    STILL_HERE_AFTER_MS,
    STILL_HERE_ANSWER_MS,
    stillHere,
    GUEST_NAME_MIN,
    GUEST_NAME_MAX,
    GUEST_AVATARS,
    GUEST_NAME_WHY,
    guestName,
    guestAvatar,
    REACTIONS,
    HIGH_FIVE,
    reactionFor,
    freshReactions,
    localDay,
    pingFor,
    emojiFor,
    emojiNode,
    labelWithEmoji,
    PUBLIC_MIN_PEOPLE,
    publicSessions,
    OPENING_MAX,
    openingLine,
    closingWords,
    clockFace,
    roomDusk
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.MakullvenyStudyPlaces = api;
})(typeof window !== "undefined" ? window : null);
