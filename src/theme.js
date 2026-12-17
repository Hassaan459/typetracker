// The live theme as CSS custom properties. Port of set_theme() + the colour work in
// build_style(): every colour the stylesheet needs is derived here from one THEMES entry
// (via themeColors), so adding a theme is still just adding one entry to THEMES.
import { C, setTheme, mix, UI_FALLBACK, BUNDLED_UI_FONT } from "./core.js";

export function applyTheme(prefs) {
  setTheme(prefs.theme, prefs.accent);
  const v = {
    "case": C.BG, "paper": C.PANEL, "ink": C.TEXT, "muted": C.DIM, "light": C.LIGHT, "bad": C.BAD,
    "accent": C.ACCENT, "acc-text": C.ACC_TEXT, "acc-edge": C.ACC_EDGE,
    "cap": C.CAP, "cap-text": C.CAP_TEXT, "cap-edge": C.CAP_EDGE,
    "lcd": C.LCD, "lcd-text": C.LCD_TEXT, "lcd-dim": C.LCD_DIM, "lcd-edge": C.LCD_EDGE,
    "case-text": C.CASE_TEXT, "case-dim": C.CASE_DIM, "bad-on-cap": C.BAD_ON_CAP,
    "hover": C.HOVER, "line": C.LINE, "sel": C.SEL, "alt": C.ALT, "border": C.BORDER,
    // build_style() derivatives
    "cap-hover": mix(C.CAP, C.CAP_TEXT, 0.06),
    "cap-down": mix(C.CAP, C.CAP_EDGE, 0.40),
    "cap-off": mix(C.CAP_TEXT, C.CAP, 0.55),
    "cap-faint": mix(C.CAP_TEXT, C.CAP, 0.45),
    "acc-hover": mix(C.ACCENT, C.ACC_TEXT, 0.08),
    "field": mix(C.PANEL, C.TEXT, 0.06),
    "field-line": mix(C.PANEL, C.TEXT, 0.20),
    "rule": mix(C.PANEL, C.TEXT, 0.14),
    "danger-bg": mix(C.PANEL, C.BAD, 0.14),
    "chipval": mix(C.CAP_TEXT, C.CAP, 0.30),
    "chip-hover": mix(C.CAP, C.CAP_EDGE, 0.25),
    "groove": mix(C.PANEL, C.TEXT, 0.14),
    "groove-fill": mix(C.PANEL, C.TEXT, 0.45),
    "scroll": mix(C.BG, C.CASE_TEXT, 0.22),
    "scroll-hover": mix(C.BG, C.CASE_TEXT, 0.38),
    "row-hover": mix(C.PANEL, C.TEXT, 0.045),
    "row-sel": mix(C.PANEL, C.TEXT, 0.10),
    "day-rule": mix(C.PANEL, C.TEXT, 0.16),
    "lcd-rule": mix(C.LCD, C.LCD_TEXT, 0.14),
    "led-off": mix(C.LCD, C.LCD_TEXT, 0.20),
    "ui-font": `'${prefs.ui_font || BUNDLED_UI_FONT}',${UI_FALLBACK}`,
    "type-font": `'${prefs.font}','Courier Prime',monospace`,
  };
  const root = document.documentElement.style;
  for (const [k, val] of Object.entries(v)) root.setProperty(`--${k}`, val);
  document.documentElement.dataset.light = C.IS_LIGHT ? "1" : "0";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = C.BG;           // style_title_bar(): the browser bar in the case colour
  return C;
}

/** The interface font family for canvas painting (ui_font in the Python). */
export const uiFamily = () => getComputedStyle(document.documentElement).getPropertyValue("--ui-font").trim();
