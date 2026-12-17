// A 1:1 port of the data and helper functions at the top of typetracker.py:
// constants, word lists and generators, colour maths (mix / contrast / readable /
// theme_colors), levels, streaks and key scores. Nothing in here touches the DOM.

export const MODES = [15, 30, 60];
export const SOURCES = ["Random words", "Quotes", "Weak keys", "Trouble words", "Custom list"];
export const CONTENTS = ["Words", "Words + Numbers", "Numbers", "Words + Punctuation",
  "Words + Punctuation + Numbers"];
export const DIFFICULTIES = ["Easy", "Medium", "Hard"];
export const KEY_TIERS = { Easy: "asdfghjkl", Medium: "qwertyuiop", Hard: "zxcvbnm" };

// (minimum WPM, label, colour)
export const LEVELS = [
  [0, "Beginner", "#9aa0a6"],
  [20, "Below Average", "#f28b82"],
  [40, "Average", "#fbbc04"],
  [50, "Good", "#a8dc6f"],
  [70, "Advanced", "#4fc3f7"],
  [90, "Pro", "#b388ff"],
  [110, "Elite", "#ff6e9c"],
];

export const BUNDLED_UI_FONT = "Instrument Sans";
export const BUNDLED_TYPE_FONT = "Courier Prime";
export const BUNDLED_LCD_FONT = "Share Tech Mono";
export const OLD_TYPE_FONT = "Spline Sans Mono";

// ---- "Keyboard hardware" themes. To add a theme, add one entry with these keys:
//   case, cap, cap_text, cap_edge, accent, accent_text, accent_edge, lcd, lcd_text,
//   paper, ink, muted, error.  Optional: lcd_dim, lcd_edge, case_text, font.
export const THEMES = {
  Graphite: { case: "#2b2d31", cap: "#d9d6cf", cap_text: "#2b2d31", cap_edge: "#9c9992",
    accent: "#ff8a1f", accent_text: "#2b1700", accent_edge: "#b5600f",
    lcd: "#15110a", lcd_text: "#ffb000", lcd_dim: "#a67300", lcd_edge: "#1a1a1a",
    paper: "#3a3d42", ink: "#ece8dd", muted: "#7d8087", error: "#ff6b5a" },
  Sakura: { case: "#ecd9d4", cap: "#fbf6ee", cap_text: "#5a3f3f", cap_edge: "#cdb5ae",
    accent: "#e8706a", accent_text: "#ffffff", accent_edge: "#b34a45",
    lcd: "#3b3b40", lcd_text: "#e8e6df", lcd_dim: "#a5a39b", lcd_edge: "#2a2a2e",
    paper: "#fffaf3", ink: "#3d2c2c", muted: "#b8a49e", error: "#c0392b" },
  Aluminium: { case: "#c4c8cc", cap: "#2c2f33", cap_text: "#d8dade", cap_edge: "#14161a",
    accent: "#b8893a", accent_text: "#1c1405", accent_edge: "#7d5b22",
    lcd: "#e7e5dc", lcd_text: "#1d1d1b", lcd_dim: "#6f6e66", lcd_edge: "#8e9094",
    paper: "#dedcd2", ink: "#1d1d1b", muted: "#8a897f", error: "#b03a2e" },
  Navy: { case: "#1d3557", cap: "#f1ead8", cap_text: "#1d3557", cap_edge: "#bdb394",
    accent: "#f08a24", accent_text: "#2b1700", accent_edge: "#a85d0f",
    lcd: "#0f2038", lcd_text: "#7fe3d1", lcd_dim: "#4a9d90", lcd_edge: "#0a1626",
    paper: "#f1ead8", ink: "#1d3557", muted: "#9aa3b0", error: "#c1392b" },
};

export const DEFAULT_THEME = "Graphite";
export const DEFAULT_SIZE = 30;
export const PAGE_W = 1100;
export const PRESET_COLORS = ["#ff8a1f", "#e8706a", "#b8893a", "#f5c542", "#ff6e9c",
  "#b388ff", "#4fc3f7", "#7ee081"];
export const FONT_CANDIDATES = [BUNDLED_TYPE_FONT, OLD_TYPE_FONT, "Times New Roman", "Georgia", "Garamond",
  "Palatino Linotype", "Book Antiqua", "Cambria", "Constantia", "Segoe UI", "Calibri",
  "Verdana", "Trebuchet MS", "Arial", "Tahoma", "Consolas",
  "Courier New", "Lucida Console", "Comic Sans MS"];
export const UI_FONT_CANDIDATES = [BUNDLED_UI_FONT, "Segoe UI Variable Text", "Segoe UI", "Calibri", "Arial",
  "Verdana", "Tahoma", "Trebuchet MS", "Consolas", "Georgia", "Cambria",
  "Constantia", "Times New Roman", "Courier New", "Comic Sans MS"];
export const UI_FALLBACK = "'Segoe UI','Helvetica Neue',Arial,sans-serif";

export const WORDS = `the be of and a to in he have it that for they with as not on she at by this we you do but from or which
one would all will there say who make when can more if no man out other so what time up go about than into could
state only new year some take come these know see use get like then first any work now may such give over think most
even find day also after way many must look before great back through long where much should well people down own
just because good each those feel seem how high too place little world very still nation hand old life tell write
become here show house both between need mean call develop under last right move thing general school never same
another begin while number part turn real leave might want point form off child few small since against ask late
home interest large person end open public follow during present without again hold govern around possible head
consider word program problem however lead system set order eye plan run keep face fact group play stand increase
early course change help line quick zero jump fix extra quality maybe wise zone exact equal judge quiet box size
queen buzz mix axis jazz proof value weight young bright carry basic cabin vivid grape plenty window`.split(/\s+/);

export const QUOTES = [
  "A journey of a thousand miles begins with a single step.",
  "The early bird catches the worm.",
  "Actions speak louder than words.",
  "All that glitters is not gold.",
  "Where there is a will, there is a way.",
  "Rome was not built in a day.",
  "Fortune favors the bold.",
  "Practice makes perfect, but only if you practice the right way.",
  "A rolling stone gathers no moss.",
  "Do not count your chickens before they hatch.",
  "Better late than never.",
  "Slow and steady wins the race.",
  "Knowledge is power.",
  "Time and tide wait for no man.",
  "Honesty is the best policy.",
  "The pen is mightier than the sword.",
  "Every cloud has a silver lining.",
  "Well begun is half done.",
  "To be, or not to be, that is the question.",
  "All the world's a stage, and all the men and women merely players.",
  "Early to bed and early to rise makes a man healthy, wealthy, and wise.",
  "Genius is one percent inspiration and ninety-nine percent perspiration.",
  "The quick brown fox jumps over the lazy dog.",
  "Patience is bitter, but its fruit is sweet.",
  "Measure twice and cut once.",
  "Birds of a feather flock together.",
  "Don't put off until tomorrow what you can do today.",
  "Courage is not the absence of fear, but the triumph over it.",
];

export const NUM_QUOTES = [
  "A journey of 1,000 miles begins with a single step.",
  "Genius is 1% inspiration and 99% perspiration.",
  "A stitch in time saves 9.",
  "A bird in the hand is worth 2 in the bush.",
  "Don't put all your eggs in 1 basket.",
  "If you chase 2 rabbits, you will catch neither.",
  "2 wrongs don't make a right.",
  "In 1492, Columbus sailed the ocean blue.",
  "The best time to plant a tree was 20 years ago. The second best time is now.",
  "Four score and 7 years ago, our fathers brought forth on this continent a new nation.",
  "There are 10 kinds of people in the world: those who understand binary and those who don't.",
  "You miss 100% of the shots you don't take.",
  "Rome was not built in 1 day.",
];

// ---- tiny Python-random stand-ins
export const rnd = {
  random: () => Math.random(),
  choice: (a) => a[Math.floor(Math.random() * a.length)],
  randint: (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1)),
  uniform: (lo, hi) => lo + Math.random() * (hi - lo),
  weighted(pool, weights) {
    let total = 0;
    for (const w of weights) total += w;
    let r = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r < 0) return pool[i];
    }
    return pool[pool.length - 1];
  },
  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  },
};

const unique = (a) => [...new Set(a)];

export function genWords(n, last = null, pool = null, weights = null) {
  pool = pool && pool.length ? pool : WORDS;
  const distinct = new Set(pool).size > 1;
  const out = [];
  while (out.length < n) {
    const w = weights ? rnd.weighted(pool, weights) : rnd.choice(pool);
    if (distinct && w === last) continue;
    out.push(w);
    last = w;
  }
  return out;
}

export const HARD_WORDS = `rhythm quarantine awkward jewelry exquisite pharmacy mnemonic luxurious bureaucracy
questionnaire acquaintance vocabulary jeopardy synchronize knowledge environment extraordinary
xylophone zeppelin boutique maximize quizzical overwhelming photographic psychology pneumonia
yesterday wavelength equivalent juxtapose kilometer lieutenant mischievous occurrence parliament
recommendation sophisticated temperature unbelievable vulnerability worthwhile zucchini dazzling
frequency gymnastics hypothesis impossible journalism labyrinth magnificent necessary opportunity
perspective questionable reluctantly separation thoroughly unforgettable vigorously whenever
exaggerate`.split(/\s+/);

export const TIER_WORDS = {
  Easy: "ask dad gas sad lad flag glass salad shall flash slash hall fall half hash dash gash lash flask glad".split(" "),
  Medium: "property pretty power queue require tower report write quite youth equity poetry purity".split(" "),
  Hard: "zoom carbon convince maximum examine number combine mixed vexing climb voice cabin".split(" "),
};

export const UNIQUE = unique(WORDS);
const hasAny = (w, chars) => [...w].some((c) => chars.includes(c));
export const EASY_POOL = UNIQUE.filter((w) => w.length <= 4 && !hasAny(w, "qzxj"));
export const HARD_POOL = unique([...UNIQUE.filter((w) => w.length >= 6 || hasAny(w, "qzxj")), ...HARD_WORDS]);
export const WORD_POOLS = { Easy: EASY_POOL, Medium: UNIQUE, Hard: HARD_POOL };

const NUM_LEN = { Easy: [1, 3], Medium: [3, 5], Hard: [5, 8] };
const NUM_MIX = { Easy: 0.20, Medium: 0.30, Hard: 0.40 };
const PUNCT_RATE = { Easy: 0.15, Medium: 0.28, Hard: 0.42 };
const PUNCT_ENDS = {
  Easy: [",", "."],
  Medium: [",", ".", ".", "?", "!", ";"],
  Hard: [",", ".", "?", "!", ";", ":", "..."],
};

function quotePool(base, diff) {
  const ok = { Easy: (n) => n <= 6, Medium: (n) => n >= 6 && n <= 10, Hard: (n) => n >= 9 }[diff] || (() => true);
  const out = base.filter((q) => ok(q.split(" ").length));
  return out.length ? out : base;
}

export function quoteWords(n, diff = "Medium", content = "Words") {
  const pool = quotePool(content.includes("Numbers") ? NUM_QUOTES : QUOTES, diff);
  const out = [];
  let prev = null;
  while (out.length < n) {
    const q = rnd.choice(pool);
    if (q === prev && pool.length > 1) continue;
    prev = q;
    out.push(...q.split(" "));
  }
  return out;
}

export function quoteNote(content) {
  return content.includes("Numbers") ? "Only a few quotes contain numbers, so expect repeats." : "";
}

function numberToken(diff, weak = null) {
  const [lo, hi] = NUM_LEN[diff] || NUM_LEN.Medium;
  const n = rnd.randint(lo, hi);
  const digits = "0123456789".split("");
  const wts = weak && weak.length ? digits.map((d) => (weak.includes(d) ? 4 : 1)) : null;
  const pick = () => (wts ? rnd.weighted(digits, wts) : rnd.choice(digits));
  const out = [];
  for (let i = 0; i < n; i++) {
    let d = pick();
    while (i === 0 && n > 1 && d === "0") d = pick();
    out.push(d);
  }
  return out.join("");
}

export function numberWords(n, diff, weak = null) {
  const out = [];
  let prev = null;
  while (out.length < n) {
    const t = numberToken(diff, weak);
    if (t === prev) continue;
    out.push(t);
    prev = t;
  }
  return out;
}

export function sprinkleNumbers(words, diff, weak = null) {
  const p = NUM_MIX[diff] ?? 0.3;
  return words.map((w) => (rnd.random() < p ? numberToken(diff, weak) : w));
}

export function punctuate(words, diff, last = null) {
  const rate = PUNCT_RATE[diff] ?? 0.28;
  const ends = PUNCT_ENDS[diff] || PUNCT_ENDS.Medium;
  let start = last === null || [".", "!", "?"].includes(last.slice(-1));
  const out = [];
  let i = 0;
  while (i < words.length) {
    let w = words[i];
    i += 1;
    if (start) {
      w = w.slice(0, 1).toUpperCase() + w.slice(1);
      start = false;
    }
    if (diff === "Hard" && i < words.length && rnd.random() < 0.06) {
      w += "-" + words[i];
      i += 1;
    }
    if (diff !== "Easy" && rnd.random() < (diff === "Medium" ? 0.04 : 0.07)) {
      const wrap = rnd.choice(diff === "Hard" ? ['"%s"', "(%s)"] : ['"%s"']);
      w = wrap.replace("%s", w);
    }
    if (rnd.random() < rate) {
      const e = rnd.choice(ends);
      w += e;
      start = [".", "!", "?", "..."].includes(e);
    }
    out.push(w);
  }
  return out;
}

const isDigit = (c) => c >= "0" && c <= "9";
const isAlpha = (c) => c.toLowerCase() !== c.toUpperCase();

export function weakestDigits(scores, k = 3, minN = 6) {
  const ds = Object.entries(scores).filter(([c]) => isDigit(c));
  const speeds = ds.filter(([, v]) => v.ms && v.n >= minN).map(([, v]) => v.ms).sort((a, b) => a - b);
  const med = speeds.length ? speeds[Math.floor(speeds.length / 2)] : null;
  const ranked = [];
  for (const [ch, v] of ds) {
    if (v.n < minN) continue;
    const err = 1 - v.acc / 100;
    const slow = med && v.ms ? Math.max(0, v.ms / med - 1) : 0;
    ranked.push([err * 4 + slow * 0.7, ch]);
  }
  ranked.sort((a, b) => b[0] - a[0] || (b[1] > a[1] ? 1 : -1));
  return ranked.slice(0, k).filter(([s]) => s > 0.03).map(([, c]) => c);
}

// ---------------------------------------------------------------- colours
function hexToRgb(h) {
  h = h.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
export const rgbToHex = (r, g, b) =>
  "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.trunc(v))).toString(16).padStart(2, "0")).join("");

export function mix(a, b, t) {
  const ca = hexToRgb(a), cb = hexToRgb(b);
  return rgbToHex(ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t);
}

export function luminance(hex) {
  const ch = (v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

export function contrast(a, b) {
  const [la, lb] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (la + 0.05) / (lb + 0.05);
}

/** fg, nudged toward `toward` just far enough to reach `target` contrast on bg. */
export function readable(fg, bg, toward, target = 4.5) {
  for (let i = 0; i < 21; i++) {
    const c = mix(fg, toward, i / 20);
    if (contrast(c, bg) >= target) return c;
  }
  return toward;
}

/** HSL lightness on Qt's 0..255 scale (QColor.lightness). */
export function lightness(hex) {
  const [r, g, b] = hexToRgb(hex);
  return Math.round((Math.max(r, g, b) + Math.min(r, g, b)) / 2);
}

const maxBy = (arr, f) => arr.reduce((best, x) => (f(x) > f(best) ? x : best));

/** Everything the UI needs, worked out from one THEMES entry (and an accent override). */
export function themeColors(t, accent = null) {
  const { case: cse, paper, ink } = t;
  const c = { case: cse, paper, ink, muted: readable(t.muted, paper, ink, 3.0), error: t.error,
    cap: t.cap, cap_text: t.cap_text, cap_edge: t.cap_edge, lcd: t.lcd, lcd_text: t.lcd_text };
  c.lcd_dim = readable(t.lcd_dim || mix(t.lcd_text, t.lcd, 0.4), t.lcd, t.lcd_text);
  c.lcd_edge = t.lcd_edge || mix(t.lcd, "#000000", 0.3);
  c.case_text = t.case_text || maxBy([ink, paper, t.cap, t.cap_text], (x) => contrast(x, cse));
  c.case_dim = readable(mix(c.case_text, cse, 0.42), cse, c.case_text);
  c.light = readable(t.muted, paper, ink);
  const acc = (accent || t.accent).toLowerCase();
  c.accent = acc;
  if (acc === t.accent.toLowerCase()) {
    c.accent_text = t.accent_text;
    c.accent_edge = t.accent_edge;
  } else {
    c.accent_edge = mix(acc, "#000000", 0.32);
    c.accent_text = maxBy([t.accent_text, "#ffffff", "#1c1405"], (x) => contrast(x, acc));
  }
  if (contrast(c.accent_text, acc) < 4.5) {
    const deep = mix(acc, "#000000", 0.8);
    c.accent_text = maxBy([c.accent_text, deep], (x) => contrast(x, acc));
  }
  c.bad_on_cap = readable(t.error, t.cap, t.cap_text);
  return c;
}

/** The live palette, like set_theme() fills the module globals in the Python. */
export const C = {};
export function setTheme(name, accent) {
  const c = themeColors(THEMES[name] || THEMES[DEFAULT_THEME], accent);
  Object.assign(C, {
    BG: c.case, PANEL: c.paper, TEXT: c.ink, DIM: c.muted, LIGHT: c.light, BAD: c.error,
    ACCENT: c.accent, ACC_TEXT: c.accent_text, ACC_EDGE: c.accent_edge,
    CAP: c.cap, CAP_TEXT: c.cap_text, CAP_EDGE: c.cap_edge,
    LCD: c.lcd, LCD_TEXT: c.lcd_text, LCD_DIM: c.lcd_dim, LCD_EDGE: c.lcd_edge,
    CASE_TEXT: c.case_text, CASE_DIM: c.case_dim, BAD_ON_CAP: c.bad_on_cap,
  });
  C.HOVER = mix(C.PANEL, C.TEXT, 0.08);
  C.LINE = mix(C.PANEL, C.TEXT, 0.14);
  C.SEL = mix(C.PANEL, C.TEXT, 0.20);
  C.ALT = mix(C.PANEL, C.TEXT, 0.04);
  C.IS_LIGHT = lightness(C.PANEL) > 140;
  C.CASE_LIGHT = lightness(C.BG) > 140;
  C.BORDER = mix(C.PANEL, C.TEXT, 0.14);
  return C;
}

export const ledOff = () => mix(C.LCD, C.LCD_TEXT, 0.20);

// ---------------------------------------------------------------- levels
export function levelColour(c, onLight = null) {
  const light = onLight === null ? C.IS_LIGHT : onLight;
  return light ? mix(c, "#000000", 0.38) : c;
}

export function levelFor(wpm, onLight = null) {
  let cur = LEVELS[0];
  for (const lv of LEVELS) if (wpm >= lv[0]) cur = lv;
  return [cur[0], cur[1], levelColour(cur[2], onLight)];
}

export function levelIndex(wpm) {
  let best = 0;
  LEVELS.forEach((lv, i) => { if (wpm >= lv[0] || i === 0) best = i; });
  return best;
}

export function nextLevel(wpm) {
  return LEVELS.find((lv) => lv[0] > wpm) || null;
}

// ---------------------------------------------------------------- dates
export const pad2 = (n) => String(n).padStart(2, "0");
/** Local time as the desktop stores it: 2026-12-17T09:30:05 */
export function isoLocal(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}
export const todayIso = () => isoLocal().slice(0, 10);
export function parseTs(ts) {
  // "YYYY-MM-DDTHH:MM:SS" (local, no zone) -> Date
  const [d, t = "00:00:00"] = ts.split("T");
  const [y, m, dd] = d.split("-").map(Number);
  const [hh, mm, ss] = t.split(":").map(Number);
  return new Date(y, m - 1, dd, hh || 0, mm || 0, Math.floor(ss || 0));
}
export function dayDiff(a, b) {
  // whole days from day a to day b ("YYYY-MM-DD")
  const pa = a.split("-").map(Number), pb = b.split("-").map(Number);
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}
export function addDays(day, n) {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`;
}
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** A small strftime for the formats the desktop uses. */
export function strftime(d, fmt) {
  return fmt.replace(/%([aAdbBYHMm])/g, (_, k) => ({
    a: DOW[d.getDay()], d: pad2(d.getDate()), b: MON[d.getMonth()], Y: String(d.getFullYear()),
    H: pad2(d.getHours()), M: pad2(d.getMinutes()), m: pad2(d.getMonth() + 1),
  })[k]);
}
export function dayToDate(day) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** rows: tests with .ts. Returns [current, longest] streak in days. */
export function streakInfo(rows) {
  const days = [...new Set(rows.map((r) => r.ts.slice(0, 10)))].sort();
  if (!days.length) return [0, 0];
  let longest = 1, run = 1;
  for (let i = 1; i < days.length; i++) {
    run = dayDiff(days[i - 1], days[i]) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  if (dayDiff(days[days.length - 1], todayIso()) > 1) return [0, longest];
  let cur = 1, i = days.length - 1;
  while (i > 0 && dayDiff(days[i - 1], days[i]) === 1) {
    cur += 1;
    i -= 1;
  }
  return [cur, longest];
}

/** totals: [[ch, hits, misses, lat_sum, lat_n], ...] -> {ch: {n, acc, ms}} */
export function keyScores(totals) {
  const out = {};
  for (const [ch, hits, misses, latSum, latN] of totals) {
    const n = hits + misses;
    out[ch] = { n, acc: n ? (hits / n) * 100 : null, ms: latN ? latSum / latN : null };
  }
  return out;
}

export function weakestKeys(scores, k = 6, minN = 8) {
  const speeds = Object.values(scores).filter((v) => v.ms && v.n >= minN).map((v) => v.ms).sort((a, b) => a - b);
  const med = speeds.length ? speeds[Math.floor(speeds.length / 2)] : null;
  const ranked = [];
  for (const [ch, v] of Object.entries(scores)) {
    if (v.n < minN || !isAlpha(ch)) continue;
    const err = 1 - v.acc / 100;
    const slow = med && v.ms ? Math.max(0, v.ms / med - 1) : 0;
    ranked.push([err * 4 + slow * 0.7, ch]);
  }
  ranked.sort((a, b) => b[0] - a[0] || (b[1] > a[1] ? 1 : -1));
  return ranked.slice(0, k).filter(([s]) => s > 0.03).map(([, c]) => c);
}

/** How a word is remembered for 'Trouble words': lowercase letters only. */
export function wordKey(w) {
  let k = [...w.toLowerCase()].filter((c) => isAlpha(c) || c === "'").join("");
  k = k.replace(/^'+|'+$/g, "");
  return k.length >= 2 ? k : null;
}

export function niceMax(v) {
  for (const step of [20, 40, 50, 100]) {
    const top = Math.ceil(v / step) * step;
    if (top / step <= 6) return [top, step];
  }
  return [Math.ceil(v / 50) * 50, 50];
}

export function ordinal(n) {
  const suf = n % 100 >= 10 && n % 100 <= 20 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" })[n % 10] || "th";
  return `${n}${suf}`;
}

export function clockText(secs) {
  secs = Math.max(0, Math.trunc(secs));
  return `${Math.floor(secs / 60)}:${pad2(secs % 60)}`;
}

export const plural = (n, word) => `${n} ${word}${n !== 1 ? "s" : ""}`;

// ---- keyboard layout for the heatmap: (key, shifted symbol, width in key units)
export const KB_ROWS = [
  [["`", "~", 1], ...[..."1234567890"].map((d, i) => [d, "!@#$%^&*()"[i], 1]),
    ["-", "_", 1], ["=", "+", 1], [null, "Backspace", 2]],
  [[null, "Tab", 1.5], ...[..."qwertyuiop"].map((c) => [c, null, 1]),
    ["[", "{", 1], ["]", "}", 1], ["\\", "|", 1.5]],
  [[null, "Caps", 1.75], ...[..."asdfghjkl"].map((c) => [c, null, 1]),
    [";", ":", 1], ["'", '"', 1], [null, "Enter", 2.25]],
  [[null, "Shift", 2.25], ...[..."zxcvbnm"].map((c) => [c, null, 1]),
    [",", "<", 1], [".", ">", 1], ["/", "?", 1], [null, "Shift", 2.75]],
  [[null, "", 3.75], [null, "space", 6.25]],
];
export const KB_UNITS = 15;
export const SHIFTED = {};
for (const row of KB_ROWS) for (const [k, s] of row) if (k && s) SHIFTED[k] = s;
export const BASE_KEY = Object.fromEntries(Object.entries(SHIFTED).map(([k, s]) => [s, k]));

export function physicalTotals(totals) {
  const out = {};
  for (const [ch, hits, misses, latSum, latN] of totals) {
    const k = BASE_KEY[ch] ?? ch;
    const t = (out[k] ||= [k, 0, 0, 0, 0]);
    t[1] += hits || 0;
    t[2] += misses || 0;
    t[3] += latSum || 0;
    t[4] += latN || 0;
  }
  return Object.values(out);
}

export const keyChars = (k) => (SHIFTED[k] ? [k, SHIFTED[k]] : [k]);

export const FACTS = [
  "psst. in wpm, one 'word' is five characters, spaces included.",
  "the average typist sits around 40 wpm. past 70 is properly quick.",
  "qwerty comes from christopher sholes' typewriters in the 1870s.",
  "'typewriter' can be typed using only the top letter row.",
  "'stewardesses' is the longest common word you can type with just your left hand.",
  "court stenographers are certified at 225 wpm, on a special chord keyboard.",
  "the spacebar is usually the most-pressed key when typing english.",
  "e is the most common letter in english. your e key works hard.",
  "the dvorak layout dates from 1936. hardly anyone switched.",
  "barbara blackburn is often cited as the fastest sustained typist, peaking at a reported 212 wpm.",
  "raw wpm counts every keystroke. net wpm only counts the correct ones.",
  "accuracy first, speed second. speed follows once the mistakes stop.",
  "reading one word ahead of what you're typing is a big part of getting faster.",
  "a steady rhythm beats bursts. smooth 60 usually outruns jerky 60.",
  "short daily practice beats one long weekly session.",
  "look at the words, not the keys. that's the whole point of touch typing.",
  "keep your wrists relaxed. tension makes you slower and tires you out.",
  "stretch your fingers and wrists now and then.",
  "fixing a mistake costs more time than keeping your flow. keep going.",
];
