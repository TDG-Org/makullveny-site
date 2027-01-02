/*
  WHAT A STUDENT ANSWERS ONCE, answered once.

  A throwaway profile meets everything the app says to a new version's first
  morning: the What's New show (its big buttons open MORE, so its own x is the
  one to press), "Start Home with your day?", and the strip that offers the
  study pet. All three stood over the pictures until they were answered. Both
  capture tools run this in the page after clearTheWay(), at the start and
  again before a frame; when nothing is asked it does nothing.
*/
export const FIRST_ANSWERS = `
  const firstAnswers = async () => {
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    const up = (el) => Boolean(el && !el.closest("[hidden]") && el.getClientRects().length && getComputedStyle(el).visibility !== "hidden");
    const named = (re) => [...document.querySelectorAll("button")].find((b) => up(b) && re.test((b.getAttribute("aria-label") || b.textContent).trim()));
    const gone = [];
    const news = document.getElementById("whatsNewCloseBtn");
    if (up(news)) { news.click(); gone.push("what's new"); await nap(700); }
    for (const [re, say] of [[/^Try it$/, "Home starts with the day"], [/^Done$/, "done"], [/^Keep it$/, "kept"]]) {
      const b = named(re);
      if (b) { b.click(); gone.push(say); await nap(900); }
    }
    const line = [...document.querySelectorAll("*")].find((e) => !e.children.length && /^Meet your AI study pet$/.test(e.textContent.trim()) && up(e));
    for (let box = line; box && box !== document.body; box = box.parentElement) {
      const all = box.querySelectorAll("button");
      if (all.length > 1) { all[all.length - 1].click(); gone.push("pet strip"); await nap(700); break; }
    }
    return gone.join(", ") || "nothing asked";
  };
`;
