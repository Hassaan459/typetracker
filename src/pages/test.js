// Port of class TestPage + class ResultPanel.
import {
  MODES, SOURCES, CONTENTS, DIFFICULTIES, KEY_TIERS, WORD_POOLS, UNIQUE, HARD_WORDS, TIER_WORDS, WORDS,
  genWords, quoteWords, quoteNote, numberWords, sprinkleNumbers, punctuate, weakestDigits, weakestKeys,
  keyScores, streakInfo, levelFor, levelIndex, levelColour, LEVELS, ordinal, clockText, todayIso, rnd, C,
  plural,
} from "../core.js";
import { h, esc, key, kbd, LcdStrip, Segmented, openMenu, veil, show } from "../ui.js";
import { TypingArea, MAX_EXTRA } from "../typing.js";
import { StatusLights, SpeedChart, MiniSpark, Celebration } from "../widgets.js";
import { loggedWords } from "../store.js";

const MAX_CHIPS = 7;
const uniq = (a) => [...new Set(a)];

export class TestPage {
  constructor(app) {
    this.app = app;
    this.mode = 30;
    this.weakInTier = new Set(); this.weakDigits = []; this.trouble = [];
    this.drill = null; this.nextDrill = null;
    this.started = this.finished = false;
    this._focus = null;

    // header
    this.greet = h("div.greet");
    this.lights = new StatusLights();
    this.head = h("div.testhead", this.greet, h("div.grow"), this.lights.el);

    // controls row
    this.modeSeg = new Segmented(MODES.map((m) => `${m}s`), (t) => this.setMode(parseInt(t, 10)), "modes");
    this.modeSeg.set(`${this.mode}s`);
    this.optTxt = h("span.opttxt");
    this.optBtn = h("button.key.optbtn", { type: "button", tabindex: "-1", "aria-haspopup": "menu" },
      this.optTxt, h("span.arrow"));
    this.optBtn.addEventListener("mousedown", (e) => e.preventDefault());
    this.optBtn.addEventListener("click", () => this.openOptions());
    this.best = new LcdStrip([["best", "best 30s"]], { value: 18, caption: 12, pad: [12, 5], inline: true, cls: "bestlcd" });
    this.note = h("div.casenote");
    this.ctl = h("div.ctlrow", this.modeSeg.el, this.optBtn, h("div.grow"), this.best.el);

    // typing box: LCD + paper + restart key
    this.lcd = new LcdStrip([["time", "time"], ["wpm", "wpm"], ["acc", "acc"]]);
    this.area = new TypingArea({
      onChar: (ch) => this.onChar(ch), onSpace: () => this.onSpace(),
      onBackspace: (w) => this.onBackspace(w), onRestart: () => this.reset(),
    });
    this.restartBtn = key("Restart", "accent", () => this.reset(), { tabindex: "-1" });
    this.restartBtn.addEventListener("mousedown", (e) => e.preventDefault());
    this.restartRow = h("div.restartrow", this.restartBtn, kbd("Tab"));
    this.typingBox = h("div.typingbox", this.lcd.el, this.area.el, this.restartRow);

    this.buildResult();
    this.fx = new Celebration();
    document.body.append(this.fx.el);

    this.el = h("section.page.testpage", { "data-page": "test" },
      h("div.pagein.testin", this.head, h("div.ctlcard", this.ctl, this.note),
        h("div.float-top"), this.typingBox, this.result, h("div.float-bottom")));
    this.clock = null;
    this.updateOptionState();
  }

  // ------------------------------------------------------------ results card
  buildResult() {
    this.rlcd = new LcdStrip([["wpm", "wpm"], ["acc", "accuracy"], ["raw", "raw"], ["con", "consistency"],
      ["keys", "correct / wrong"]], { value: 40 });
    this.levelLbl = h("div.levellbl");
    this.badges = h("div.badges");
    this.rankLbl = h("div.cardtitle.rank");
    this.spark = new MiniSpark();
    this.chart = new SpeedChart();
    this.missTitle = h("div.cardtitle", "Words you stumbled on");
    this.missRow = h("div.chiprow");
    this.cleanLbl = h("div.cardtitle", "Not a single fumbled word. Clean run!");
    this.drillBtn = key("Practice these words", "soft", () => this.startDrill(this.missed), { tabindex: "-1" });
    this.nextBtn = key("Next test", "accent", () => this.reset(), { tabindex: "-1" });
    this.hint = h("div.hint", kbd("Tab"), kbd("Enter"), kbd("Esc"), h("span.cardtitle", "new test"));
    this.result = h("div.card.result", { tabindex: "-1" },
      this.rlcd.el,
      h("div.resulttop", h("div.resleft", this.levelLbl, this.badges), h("div.resright", this.rankLbl, this.spark.el)),
      this.chart.el, this.missTitle, this.missRow, this.cleanLbl,
      h("div.resbtns", this.nextBtn, this.drillBtn, h("div.grow"), this.hint));
    this.result.hidden = true;
    this.result.addEventListener("keydown", (e) => {
      if (e.key === "Tab" || e.key === "Enter") {
        e.preventDefault();
        this.countShortcut();
        this.reset();
      }
    });
  }

  // ------------------------------------------------------------ page hooks
  onShow() {
    if (!this.started || this.finished) {
      if (!this.started) this.reset();
    }
    if (this.result.hidden) this.area.focus();
    else this.result.focus();
  }

  onKey(e) {                       // window-level keys while this page is shown
    if (e.key === "Escape" && !document.querySelector(".menu,.dlgcover")) {
      e.preventDefault();
      if (!this.result.hidden) this.countShortcut();
      this.reset();
    }
  }

  setFocusMode(on) {
    if (this._focus === on) return;
    this._focus = on;
    for (const el of [this.head, this.modeSeg.el, this.optBtn, this.best.el, this.restartRow]) veil(el, on);
    this.refreshNote();
    this.app.setFocusMode(on);
  }

  refreshHeader() {
    const rows = this.app.store.all();
    const hr = new Date().getHours();
    let hello = hr < 12 ? "Good Morning" : hr < 17 ? "Good Afternoon" : "Good Evening";
    const name = this.app.prefs.name.trim();
    if (name) hello += `, ${name}`;
    this.greet.textContent = hello;
    const [cur] = streakInfo(rows);
    const today = todayIso();
    const cnt = rows.filter((r) => r.ts.startsWith(today)).length;
    this.lights.set(cur, cnt, Math.max(1, this.app.prefs.goal));
    this.lcd.showCell("wpm", this.app.prefs.live);
    const mw = rows.filter((r) => r.mode === this.mode).map((r) => r.wpm);
    this.best.caption("best", `best ${this.mode}s`);
    this.best.set("best", mw.length ? Math.max(...mw).toFixed(1) : "–");
  }

  // ------------------------------------------------------------ options
  openOptions() {
    const p = this.app.prefs;
    const custom = p.source === "Custom list", quotes = p.source === "Quotes";
    const sub = (names, cur, fn, extra = {}) => names.map((n) => ({
      label: n, checked: n === cur, onClick: () => fn(n), ...(extra[n] || {}),
    }));
    this.optBtn.classList.add("sunk");
    openMenu(this.optBtn, [
      { label: "Source", sub: sub(SOURCES, p.source, (t) => this.onSource(t)) },
      { label: "Content", disabled: custom,
        sub: sub(CONTENTS, p.content, (t) => this.onContent(t), { Numbers: { disabled: quotes } }) },
      { label: "Difficulty", disabled: custom,
        sub: sub(DIFFICULTIES, p.difficulty, (t) => this.onDifficulty(t), {
          Easy: { title: "Weak keys: home row" }, Medium: { title: "Weak keys: top row" },
          Hard: { title: "Weak keys: bottom row" } }) },
    ], { onClose: () => { this.optBtn.classList.remove("sunk"); setTimeout(() => this.area.focus(), 0); } });
  }

  onSource(t) { this.app.prefs.source = t; this.app.prefs.save(); this.updateOptionState(); this.reset(); }
  onContent(t) { this.app.prefs.content = t; this.app.prefs.save(); this.updateOptionState(); this.reset(); }
  onDifficulty(t) { this.app.prefs.difficulty = t; this.app.prefs.save(); this.updateOptionState(); this.reset(); }

  updateOptionState() {
    const p = this.app.prefs;
    if (p.source === "Quotes" && p.content === "Numbers") {
      p.content = "Words";
      p.save();
    }
    this.optTxt.textContent = p.source === "Custom list" ? p.source
      : `${p.source}  •  ${p.content}  •  ${p.difficulty}`;
    this.refreshNote();
  }

  refreshNote() {
    const p = this.app.prefs;
    let text = p.source === "Quotes" ? quoteNote(p.content) : "";
    if (this.drill) {
      text = `Practice round: the ${plural(this.drill.length, "word")} you just fumbled. Not saved to history.`;
    } else if (p.source === "Trouble words" && this.trouble.length < 5) {
      text = "Trouble words kicks in once you've missed a few words more than once. Random words until then.";
    }
    this.note.textContent = text;
    show(this.note, !!text);
    veil(this.note, !!this._focus);
  }

  // ------------------------------------------------------------ words
  makeWords(n, last = null) {
    const p = this.app.prefs;
    let src = p.source;
    const diff = p.difficulty, content = p.content;
    if (this.drill) return genWords(n, last, this.drill);
    if (src === "Trouble words") {
      if (this.trouble.length >= 5) {
        const pool = this.trouble.map((t) => t[0]);
        const weights = this.trouble.map(([, seen, m]) => 1 + (10 * (m + 1)) / (seen + 3));
        let base = genWords(n, last, pool, weights).map((w) => (rnd.random() < 0.7 ? w : rnd.choice(WORD_POOLS[diff])));
        if (content.includes("Numbers") && content !== "Numbers") base = sprinkleNumbers(base, diff);
        if (content.includes("Punctuation")) base = punctuate(base, diff, last);
        return base;
      }
      src = "Random words";
    }
    if (src === "Custom list") {
      const pool = p.custom.replace(/,/g, " ").split(/\s+/).filter(Boolean);
      if (pool.length >= 2) return genWords(n, last, pool);
      src = "Random words";
    }
    const weakD = src === "Weak keys" ? this.weakDigits : null;
    if (src === "Quotes") return quoteWords(n, diff, content);
    if (content === "Numbers") return numberWords(n, diff, weakD);
    let base;
    if (src === "Weak keys") {
      const tier = KEY_TIERS[diff];
      const pool = uniq([...UNIQUE, ...HARD_WORDS, ...TIER_WORDS[diff]]);
      const weights = pool.map((w) => {
        const frac = [...w].filter((ch) => tier.includes(ch)).length / w.length;
        const weakHits = new Set([...w].filter((ch) => this.weakInTier.has(ch))).size;
        return 1 + 8 * frac * frac + 3 * weakHits;
      });
      base = genWords(n, last, pool, weights);
    } else {
      base = genWords(n, last, WORD_POOLS[diff] || WORDS);
    }
    if (content.includes("Numbers")) base = sprinkleNumbers(base, diff, weakD);
    if (content.includes("Punctuation")) base = punctuate(base, diff, last);
    return base;
  }

  setMode(m) {
    this.mode = m;
    this.reset();
  }

  // ------------------------------------------------------------ test flow
  reset() {
    clearInterval(this.clock);
    this.clock = null;
    this.fx.clear();
    this.setFocusMode(false);
    const store = this.app.store;
    const scores = keyScores(store.keyTotals());
    const tier = KEY_TIERS[this.app.prefs.difficulty];
    this.weakInTier = new Set(weakestKeys(Object.fromEntries(Object.entries(scores).filter(([c]) => tier.includes(c))), 4));
    this.weakDigits = weakestDigits(scores);
    this.trouble = store.troubleWords();
    this.drill = this.nextDrill;
    this.nextDrill = null;
    this.words = this.makeWords(150);
    this.idx = 0; this.cur = ""; this.typed = [];
    this.correctChars = this.rawChars = 0;
    this.ksOk = this.ksTotal = 0;
    this.keyStats = {};
    this.pace = [];
    this.keySecs = new Array(this.mode).fill(0);
    this.errSecs = new Array(this.mode).fill(0);
    this.errWords = new Set();
    this.wordMarks = [];
    this.lastKeyT = null;
    this.started = this.finished = false;
    this.t0 = 0;
    this.lcd.set("time", clockText(this.mode));
    this.lcd.set("wpm", "–");
    this.lcd.set("acc", "–");
    this.result.hidden = true;
    this.typingBox.hidden = false;
    this.area.newTest(this.words, this.typed);
    if (this.app.page === "test") this.area.focus();
    this.refreshHeader();
    this.refreshNote();
    this.app.mascot?.stateChanged();
  }

  countShortcut() {
    const p = this.app.prefs;
    if (p.shortcut_uses < 99) {
      p.shortcut_uses += 1;
      p.save();
    }
  }

  startDrill(words) {
    this.nextDrill = uniq(words);
    this.reset();
  }

  _sec(now) {
    return Math.min(this.mode - 1, Math.max(0, Math.floor((now - this.t0) / 1000)));
  }

  startGhost() {
    if (!this.app.prefs.ghost) return;
    const best = this.app.store.bestRun(this.mode);
    if (!best || best[0] <= 0) return;
    const [wpm, pace] = best;
    let fn;
    if (pace && pace.length >= 2) {
      const pts = [0, ...pace.map(Number)];
      fn = (t) => {
        if (t >= pts.length - 1) return pts[pts.length - 1];
        const i = Math.floor(t);
        return pts[i] + (pts[i + 1] - pts[i]) * (t - i);
      };
    } else {
      const rate = (wpm * 5) / 60;
      fn = (t) => rate * t;
    }
    this.area.startGhost(fn);
  }

  push() {
    this.area.setState(this.idx, this.cur, this.typed);
  }

  onChar(ch) {
    if (this.finished) return;
    const target = this.words[this.idx];
    if (this.cur.length >= target.length + MAX_EXTRA) return;
    const now = performance.now();
    if (!this.started) {
      this.started = true;
      this.t0 = now;
      this.clock = setInterval(() => this.tick(), 100);
      this.setFocusMode(true);
      this.startGhost();
      this.app.mascot?.stateChanged();
    }
    const pos = this.cur.length;
    const expected = pos < target.length ? target[pos] : null;
    const correct = expected !== null && ch === expected;
    this.ksTotal += 1;
    const sec = this._sec(now);
    this.keySecs[sec] += 1;
    if (correct) this.ksOk += 1;
    else {
      this.errSecs[sec] += 1;
      this.errWords.add(this.idx);
    }
    if (expected !== null) {
      const st = (this.keyStats[expected.toLowerCase()] ||= [0, 0, 0, 0]);
      if (correct) {
        st[0] += 1;
        if (this.lastKeyT !== null && now - this.lastKeyT < 2000) {
          st[2] += now - this.lastKeyT;
          st[3] += 1;
        }
      } else st[1] += 1;
    }
    this.lastKeyT = now;
    this.cur += ch;
    this.push();
  }

  onBackspace(wholeWord) {
    if (this.finished || !this.cur) return;
    this.cur = wholeWord ? "" : this.cur.slice(0, -1);
    this.push();
  }

  onSpace() {
    if (this.finished || !this.cur) return;
    const target = this.words[this.idx];
    const ok = this.cur === target;
    this.ksTotal += 1;
    this.lastKeyT = performance.now();
    const sec = this._sec(this.lastKeyT);
    this.keySecs[sec] += 1;
    if (!ok) {
      this.errSecs[sec] += 1;
      this.errWords.add(this.idx);
    }
    this.wordMarks.push([target, this.errWords.has(this.idx)]);
    if (ok) {
      this.ksOk += 1;
      this.correctChars += target.length + 1;
    }
    this.rawChars += this.cur.length + 1;
    this.typed.push(this.cur);
    this.cur = "";
    this.idx += 1;
    if (this.idx > this.words.length - 60) {
      this.words.push(...this.makeWords(100, this.words[this.words.length - 1]));
      this.area.setWords(this.words, false);
    }
    this.push();
  }

  partialCorrect() {
    const target = this.words[this.idx];
    return this.cur && target.startsWith(this.cur) ? this.cur.length : 0;
  }

  tick() {
    const elapsed = (performance.now() - this.t0) / 1000;
    const left = this.mode - elapsed;
    if (left <= 0) {
      this.finish();
      return;
    }
    while (this.pace.length < Math.floor(elapsed)) this.pace.push(this.correctChars + this.partialCorrect());
    this.lcd.set("time", clockText(Math.ceil(left)));
    if (elapsed >= 2) {
      const wpm = (this.correctChars + this.partialCorrect()) / 5 / (elapsed / 60);
      this.lcd.set("wpm", wpm.toFixed(0));
    }
    if (this.ksTotal) this.lcd.set("acc", `${((this.ksOk / this.ksTotal) * 100).toFixed(0)}%`);
  }

  async finish() {
    clearInterval(this.clock);
    this.clock = null;
    this.finished = true;
    this.setFocusMode(false);
    this.rawChars += this.cur.length;
    this.correctChars += this.partialCorrect();
    this.area.stopGhost();
    this.pace.length = Math.min(this.pace.length, this.mode);
    while (this.pace.length < this.mode) this.pace.push(this.correctChars);
    this.lcd.set("time", clockText(0));

    const minutes = this.mode / 60;
    const round1 = (v) => Math.round(v * 10) / 10;
    const wpm = round1(this.correctChars / 5 / minutes);
    const raw = round1(this.rawChars / 5 / minutes);
    const acc = round1(this.ksTotal ? (this.ksOk / this.ksTotal) * 100 : 0);

    const marks = [...this.wordMarks];
    if (this.cur && this.errWords.has(this.idx)) marks.push([this.words[this.idx], true]);
    const missed = uniq(marks.filter(([, m]) => m).map(([w]) => w));
    const logged = loggedWords(marks);
    const practice = !!this.drill;

    const store = this.app.store;
    const before = store.all();
    const bW = before.map((r) => r.wpm);
    const modeW = before.filter((r) => r.mode === this.mode).map((r) => r.wpm);
    const prevBest = modeW.length ? Math.max(...modeW) : null;
    const bestRun = store.bestRun(this.mode);
    const last10 = (a) => a.slice(-10);
    const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const lvlBefore = bW.length ? levelIndex(avg(last10(bW))) : null;
    const today = todayIso();
    const cntBefore = before.filter((r) => r.ts.startsWith(today)).length;
    const [streakBefore] = streakInfo(before);
    const goal = Math.max(1, this.app.prefs.goal);

    let pb = false, levelUp = false, goalHit = false, streakUp = false;
    let lvlAfter = lvlBefore, cntAfter = cntBefore, streakAfter = streakBefore;
    const pace = [...this.pace];
    if (practice) {
      await store.add({ mode: this.mode, wpm, raw, acc, words: logged, practice: true });
    } else {
      await store.add({ mode: this.mode, wpm, raw, acc, pace, keys: this.keyStats, words: logged });
      const after = store.all();
      lvlAfter = levelIndex(avg(last10(after.map((r) => r.wpm))));
      cntAfter = cntBefore + 1;
      [streakAfter] = streakInfo(after);
      pb = prevBest !== null && wpm > prevBest;
      levelUp = lvlBefore !== null && lvlAfter > lvlBefore;
      goalHit = cntBefore < goal && goal <= cntAfter;
      streakUp = streakAfter > streakBefore && streakAfter >= 2;
    }

    const [, label, colour] = levelFor(wpm);
    const extras = [];
    if (levelUp) extras.push(`<span style="color:${levelColour(LEVELS[lvlAfter][2])}">Level up! You're now ${LEVELS[lvlAfter][1]}</span>`);
    if (pb) extras.push(`<span style="color:${C.TEXT};font-weight:600">New ${this.mode}s personal best!</span>`);
    else if (prevBest !== null && !practice) {
      const gap = prevBest - wpm;
      extras.push(gap >= 0.5 ? `<span style="color:${C.LIGHT}">${gap.toFixed(0)} wpm off your best (${prevBest.toFixed(0)})</span>`
        : `<span style="color:${C.LIGHT}">Matched your best</span>`);
    }
    if (goalHit) extras.push(`<span style="color:${levelColour("#7ee081")}">Daily goal reached!</span>`);
    if (streakUp) extras.push(`<span style="color:${C.LIGHT}">${streakAfter} day streak</span>`);

    const n = this.mode;
    const runWpm = Array.from({ length: n }, (_, i) => (pace[i] * 12) / (i + 1));
    const rawSec = this.keySecs.map((k) => (k * 60) / 5);
    let bestLine = [];
    if (bestRun && bestRun[1] && bestRun[1].length >= n && !pb) {
      bestLine = Array.from({ length: n }, (_, i) => (Number(bestRun[1][i]) * 12) / (i + 1));
    }
    const live = rawSec.filter((v) => v > 0);
    let con = 0;
    if (live.length >= 3) {
      const mean = avg(live);
      const sd = Math.sqrt(live.reduce((s, v) => s + (v - mean) ** 2, 0) / live.length);
      con = Math.max(0, 100 * (1 - sd / mean));
    }

    this.typingBox.hidden = true;
    this.showResult({ wpm, raw, acc, label, colour, extras, con, ok: this.ksOk, bad: this.ksTotal - this.ksOk,
      series: [runWpm, rawSec, bestLine, [...this.errSecs]], missed, practice,
      modeHist: store.all().filter((r) => r.mode === this.mode).map((r) => r.wpm),
      showHint: this.app.prefs.shortcut_uses < 3 });
    this.app.refreshAll();
    this.app.mascot?.stateChanged();

    if (levelUp) this.fx.showBanner("LEVEL UP!", `You're now ${LEVELS[lvlAfter][1]}`);
    if (pb) this.fx.showBanner("NEW PERSONAL BEST", `${wpm.toFixed(0)} WPM  •  ${this.mode}s  •  previous best ${prevBest.toFixed(0)}`);
    if (goalHit) this.fx.showBanner("DAILY GOAL REACHED", `${cntAfter}/${goal} tests today` + (streakAfter >= 2 ? `  •  ${streakAfter} day streak` : ""));
    if (levelUp || pb || goalHit) this.fx.burst();
  }

  showResult(r) {
    this.rlcd.set("wpm", r.wpm.toFixed(0));
    this.rlcd.set("acc", `${r.acc.toFixed(0)}%`);
    this.rlcd.set("raw", r.raw.toFixed(0));
    this.rlcd.set("con", `${r.con.toFixed(0)}%`);
    this.rlcd.set("keys", `${r.ok} / ${r.bad}`);
    this.levelLbl.innerHTML = `<div class="lvname" style="color:${r.colour}">${esc(r.label)}</div>`
      + (r.practice ? `<div class="practice">practice round, not saved to history</div>` : "");
    this.badges.innerHTML = r.extras.map((x) => `<div>${x}</div>`).join("");
    show(this.badges, r.extras.length > 0);
    this.hint.hidden = !r.showHint;
    this.result.hidden = false;
    this.chart.set(...r.series);
    const hist = r.modeHist;
    if (r.practice || hist.length < 2) {
      this.rankLbl.hidden = true;
      this.spark.set([]);
    } else {
      const rank = 1 + hist.filter((v) => v > r.wpm).length;
      const where = rank === 1 ? "Your best" : `Your ${ordinal(rank)} best`;
      this.rankLbl.textContent = `${where} of ${hist.length} tests at ${this.mode}s`;
      this.rankLbl.hidden = false;
      this.spark.set(hist.slice(-12));
    }
    this.missed = r.missed;
    this.missRow.replaceChildren(...r.missed.slice(0, MAX_CHIPS).map((w) => h("span.wordchip", h("span.chipword", w))));
    if (r.missed.length > MAX_CHIPS) this.missRow.append(h("span.cardtitle", `+${r.missed.length - MAX_CHIPS} more`));
    const has = r.missed.length > 0;
    show(this.missTitle, has);
    show(this.missRow, has);
    show(this.cleanLbl, !has);
    show(this.drillBtn, has);
    this.result.focus({ preventScroll: true });
  }

  /** Repaint after a theme / font change. */
  restyle() {
    const p = this.app.prefs;
    this.area.setStyle(p.font, p.size, C.ACCENT);
    this.lights.paint();
    this.chart.paint();
    this.spark.paint();
  }
}
