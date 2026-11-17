(function () {
  "use strict";

  /* THE STUDY TEAM NAME CHECKER (owner batch, 2026-10-01).
   *
   * The owner: a team name (and a school a student adds) must be checked for
   * words that do not belong in a study app, on the computer before it is
   * sent AND on the server, which is the one that counts
   * (public.mak_text_blocked in
   * supabase/migrations/20261001220000_mak_team_name_checker.sql). The two
   * lists below are the SAME lists, in the same order, as the SQL arrays;
   * tests/teamNameCheck.test.js reads the migration and fails if they drift,
   * and runs the same cases through both rules.
   *
   * DOM-free, no network. One owner: the Community page, Settings' School
   * row and logic/studyTeamService.js all ask this file.
   *
   * HOW A NAME IS READ (each step exactly as the SQL does it):
   *   1. lower case; a few accented letters folded (é -> e, ñ -> n ...);
   *   2. leetspeak folded: 0 o, 1 i, 3 e, 4 a, 5 s, 7 t, 8 b, 9 g, @ a, $ s,
   *      ! i, | i, + t  ("sh1t", "@ss", "$hit");
   *   3. split into words on anything that is not a-z;
   *   4. single letters in a row are joined into one word, so spacing and
   *      dots cannot hide a word ("f u c k", "s.h.i.t", "a-s-s");
   *   5. each word is BLOCKED when it
   *        - IS a listed word, or a listed word + s / es / ed / er / ers /
   *          ing / z ("asses", "bitches");
   *        - is a listed word with letters stretched ("fuuuck", "asss":
   *          doubled letters squeezed, and at least as long as the word);
   *        - CONTAINS one of a short list of words that never appear inside
   *          an innocent one ("fuckboys", "bullshit") -- unless the word is
   *          on the allow list ("snigger", "shiitake").
   *
   * NO SCUNTHORPE PROBLEM. Every short word ("ass", "cunt", "tit", "sex",
   * "dick", "cock") is matched as a WHOLE word only, never inside another,
   * so "Class of 2027", "Scunthorpe", "Assassins", "Essex", "Dickinson",
   * "Hancock", "Grape Escape" and "Therapists" are all fine. "cum" is not on
   * the list at all ("Summa Cum Laude"), nor "dyke" ("Van Dyke"), nor "negro"
   * ("Rio Negro").
   */

  // Whole words (and their simple plurals / -ing / -er forms).
  const WORDS = Object.freeze([
    "fuck", "fuk", "fuq", "fck", "fcuk", "phuck", "motherfucker", "shit", "sht", "shite",
    "bitch", "biatch", "btch", "bastard", "cunt", "dick", "dickhead", "cock", "pussy",
    "ass", "arse", "asshole", "arsehole", "jackass", "dumbass", "twat", "wanker", "wank",
    "slut", "whore", "piss", "sex", "sexy", "porn", "porno", "nude", "nudes", "penis",
    "vagina", "boob", "boobs", "tits", "titty", "jizz", "dildo", "horny", "rape", "rapist",
    "molest", "pedo", "pedophile", "nazi", "hitler", "heil", "kkk", "nigger", "nigga", "niga",
    "chink", "gook", "spic", "kike", "wetback", "beaner", "faggot", "fag", "tranny",
    "retard", "retarded", "coon", "raghead", "towelhead", "kys", "killyourself"
  ]);

  // Found INSIDE any word too: none of these is part of an innocent word
  // (the allow list holds the few that would be).
  const INSIDE = Object.freeze([
    "fuck", "shit", "bitch", "whore", "porn", "dildo", "motherf", "pedophil",
    "nigger", "nigga", "faggot", "jizz"
  ]);

  // Real words that contain an INSIDE word.
  const ALLOW = Object.freeze([
    "shitake", "shiitake", "mishit", "snigger", "sniggers", "sniggered", "sniggering",
    "niggard", "niggardly"
  ]);

  const SUFFIXES = Object.freeze(["s", "es", "ed", "er", "ers", "ing", "z"]);

  const ACCENTS_FROM = "àáâãäåèéêëìíîïòóôõöùúûüýÿñç";
  const ACCENTS_TO = "aaaaaaeeeeiiiiooooouuuuyync";
  const LEET_FROM = "01345789@$!|+";
  const LEET_TO = "oieastbgasiit";

  const WORD_SET = new Set(WORDS);
  const ALLOW_SET = new Set(ALLOW);

  // SQL translate(): every character of `from` becomes the one at the same
  // place in `to`.
  function translate(text, from, to) {
    let out = "";
    for (const ch of text) {
      const at = from.indexOf(ch);
      out += at >= 0 ? to.charAt(at) : ch;
    }
    return out;
  }

  // Doubled letters squeezed: "fuuuck" -> "fuck" (SQL: regexp_replace(w, '(.)\1+', '\1', 'g')).
  function squeeze(word) {
    return word.replace(/(.)\1+/g, "$1");
  }

  function normalize(text) {
    const lower = String(typeof text === "string" ? text : "").toLowerCase();
    return translate(translate(lower, ACCENTS_FROM, ACCENTS_TO), LEET_FROM, LEET_TO);
  }

  // The words to check: every a-z word of two letters or more, plus each run
  // of two or more single letters joined together.
  function units(text) {
    const tokens = normalize(text).split(/[^a-z]+/).filter(Boolean);
    const out = [];
    let run = "";
    tokens.forEach((token) => {
      if (token.length === 1) {
        run += token;
        return;
      }
      if (run.length >= 2) out.push(run);
      run = "";
      out.push(token);
    });
    if (run.length >= 2) out.push(run);
    return out;
  }

  function stems(word) {
    const out = [word];
    SUFFIXES.forEach((suffix) => {
      if (word.length - suffix.length >= 3 && word.endsWith(suffix)) out.push(word.slice(0, -suffix.length));
    });
    return out;
  }

  // The one listed word this word trips, or "".
  function unitHit(word) {
    const squeezed = squeeze(word);
    const stretched = squeezed !== word;
    for (const stem of stems(word)) {
      if (WORD_SET.has(stem)) return stem;
    }
    if (stretched) {
      for (const listed of WORDS) {
        if (word.length >= listed.length && squeezed === squeeze(listed)) return listed;
      }
    }
    if (!ALLOW_SET.has(word)) {
      for (const inside of INSIDE) {
        if (word.indexOf(inside) >= 0) return inside;
        if (inside === squeeze(inside) && squeezed.indexOf(inside) >= 0) return inside;
      }
    }
    return "";
  }

  /** True when the text holds a word a Study Team name may not use. */
  function isBlocked(text) {
    return units(text).some((word) => unitHit(word) !== "");
  }

  const MESSAGE = "That name has a word we keep out of Study Teams. Try another one.";
  const SCHOOL_MESSAGE = "That school name has a word we keep out. Check the spelling and try again.";

  /** { ok: true } or { ok: false, code: "name_not_allowed", message }. */
  function checkName(text) {
    return isBlocked(text) ? { ok: false, code: "name_not_allowed", message: MESSAGE } : { ok: true };
  }

  const api = {
    WORDS,
    INSIDE,
    ALLOW,
    SUFFIXES,
    ACCENTS_FROM,
    ACCENTS_TO,
    LEET_FROM,
    LEET_TO,
    MESSAGE,
    SCHOOL_MESSAGE,
    normalize,
    units,
    isBlocked,
    checkName
  };

  if (typeof window !== "undefined") window.MakullvenyTeamNameCheck = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
