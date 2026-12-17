// Port of class Prefs: every choice is remembered (localStorage), and when signed in
// also synced to users/{uid}/meta/prefs so another browser picks the same look.
import {
  THEMES, DEFAULT_THEME, SOURCES, CONTENTS, DIFFICULTIES, DEFAULT_SIZE, BUNDLED_TYPE_FONT, BUNDLED_UI_FONT,
} from "./core.js";

const KEY = "typetracker.prefs";
export const SYNCED = ["theme", "accent", "font", "ui_font", "name", "source", "custom", "content", "difficulty",
  "live", "mascot", "ghost", "size", "goal", "shortcut_uses"];

export class Prefs {
  constructor() {
    let q = {};
    try { q = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { q = {}; }
    this.listeners = new Set();
    this.load(q);
  }

  load(q) {
    this.theme = THEMES[q.theme] ? q.theme : DEFAULT_THEME;
    this.accent = String(q.accent || THEMES[this.theme].accent);
    this.font = String(q.font || THEMES[this.theme].font || BUNDLED_TYPE_FONT);
    this.name = String(q.name ?? "");
    this.ui_font = String(q.ui_font || BUNDLED_UI_FONT);
    this.source = SOURCES.includes(q.source) ? q.source : SOURCES[0];
    this.custom = String(q.custom ?? "");
    this.content = CONTENTS.includes(q.content) ? q.content : CONTENTS[0];
    this.difficulty = DIFFICULTIES.includes(q.difficulty) ? q.difficulty : "Medium";
    this.live = q.live ?? true;
    this.mascot = q.mascot ?? true;
    this.ghost = q.ghost ?? true;
    this.size = Number.isFinite(+q.size) && q.size ? Math.round(+q.size) : DEFAULT_SIZE;
    this.goal = Number.isFinite(+q.goal) && q.goal ? Math.round(+q.goal) : 5;
    this.shortcut_uses = Number.isFinite(+q.shortcut_uses) ? +q.shortcut_uses : 0;
    this.mode = [15, 30, 60].includes(q.mode) ? q.mode : 30;
    this.updated = q.updated || 0;
  }

  toJSON() {
    const o = { mode: this.mode, updated: this.updated };
    for (const k of SYNCED) o[k] = this[k];
    return o;
  }

  /** Save. local=true: a change that should not be pushed to other devices. */
  save({ fromCloud = false } = {}) {
    if (!fromCloud) this.updated = Date.now();
    localStorage.setItem(KEY, JSON.stringify(this.toJSON()));
    if (!fromCloud) for (const fn of this.listeners) fn(this);
  }

  onSave(fn) {
    this.listeners.add(fn);
  }

  /** Settings from the cloud win if they are newer than ours. */
  merge(remote) {
    if (!remote || (remote.updated || 0) <= this.updated) return false;
    this.load({ ...this.toJSON(), ...remote });
    this.save({ fromCloud: true });
    return true;
  }
}

export { DEFAULT_SIZE, BUNDLED_UI_FONT };
