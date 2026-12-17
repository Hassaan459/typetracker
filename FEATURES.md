# TypeTracker web: feature list

This list comes from reading `typetracker.py` end to end. Where it disagrees with the
brief, the Python wins. Each item names where it comes from in the Python.
`[x]` = built and checked (a Playwright test, or a screenshot compared with the desktop app)
`[ ]` = not done.


## Shell / window — `MainWindow`, `build_style`, `NavButton`, `page_scroll`
- [x] Window is the keyboard case (`BG`); pages are centred, max width 1100 (`PAGE_W`), scroll vertically; page margins 36/28 (`page_scroll`, every page layout)
- [x] Logo "**type**tracker": "type" bold in case text, "tracker" in case-dim (`refresh_nav`)
- [x] Five tabs as keycaps with a hand-painted icon + label: Test, History, Stats, Keyboard, Settings; the current tab is the accent key (`NavButton`, `nav_pixmap`)
- [x] Tab hover: cap face mixes 6% toward legend colour; pressed tab drops (`NavButton.paintEvent`, `paint_cap`)
- [x] The top bar hides (keeps its space) while a test is running (`focusChanged` → `top_holder`)
- [x] Switching back to Test resets an idle test and focuses the paper (`on_tab`)
- [x] Minimum window 900×640, default 1180×860 (`MainWindow.__init__`)
- [x] Title bar coloured as the case — web: `<meta name="theme-color">` (`style_title_bar`)
- [x] App icon: Tippo's face pixel art (`make_app_icon`, `ICON_ROWS`) → favicon

## Look — `THEMES`, `theme_colors`, `set_theme`, `build_style`, `paint_cap`
- [x] Themes from one dict each: Graphite (default), Sakura, Aluminium, Navy; optional keys worked out (`THEMES`, `theme_colors`)
- [x] Contrast helpers `mix`, `luminance`, `contrast`, `readable` ported 1:1; derived colours HOVER, LINE, SEL, ALT, BORDER, IS_LIGHT, CASE_LIGHT (`set_theme`)
- [x] Custom accent: edge = accent mixed 32% to black, legend = best-contrast of theme legend/white/#1c1405, deep tone fallback below 4.5:1 (`theme_colors`)
- [x] Keycaps: 1px edge border + 4px darker bottom edge, radius 6; pressed: drops 3px, bottom edge 1px (`build_style` `cap`, `QPushButton:pressed`)
- [x] Accent key (`accentbtn`), soft button (`softbtn`), danger legend (`danger` → `BAD_ON_CAP`), segmented latched keys (`seg:checked` = cap mixed 40% to edge, pressed)
- [x] Small keycap label `kbd` (Tab / Enter / Esc hints), 3px bottom edge, radius 4
- [x] Toggles are small keycaps that latch down with a tick (`QCheckBox::indicator`)
- [x] Sliders: groove + keycap handle (`QSlider`)
- [x] Text fields sunk into paper (`QLineEdit`, `QPlainTextEdit`), focus border = ink
- [x] Combo boxes are keycaps with an arrow; popup is paper with cap-edge border (`QComboBox`)
- [x] Menus: paper, cap-edge border, radius 6, checked item bold with tick, submenu arrows (`QMenu`, `make_menu`)
- [x] Cards: flat paper, radius 8, no border (`card`); no gradients, glows or shadows anywhere
- [x] LCD displays: `LCD` colour in a 2px `LCD_EDGE` bezel, radius 6, Share Tech Mono (`paint_lcd`, `LcdStrip`)
- [x] Silk-screen labels: small bold spaced capitals on the case (`silk_font`)
- [x] Fonts: Instrument Sans (UI), Courier Prime (paper), Share Tech Mono (LCD) from `fonts/` (`load_bundled_fonts`)
- [x] Themed confirm dialog: paper sheet, 2px cap-edge border, "!" icon, Cancel is default (Enter = safe), danger action (`ConfirmDialog`)
- [x] Scrollbar thin, case-coloured (`QScrollBar`)
- [x] Hand cursor on everything clickable (`hand_cursors`)

## Test page — `TestPage`
- [x] Greeting "Good Morning/Afternoon/Evening[, name]" 21px semibold on the case (`refresh_header`)
- [x] Status lights top right: "STREAK" label + small LCD "N days"; "TODAY n/goal ✓" + LED row (one LED per test, a 10-step bar meter when goal > 10) (`StatusLights`)
- [x] Mode segmented keys 15s / 30s / 60s; default 30 (`MODES`, `Segmented`)
- [x] Options keycap button "Source • Content • Difficulty" (only "Custom list" when custom) opening a menu with three sub-menus (`opt_menu`, `OptButton`, `update_option_state`)
  - [x] Source: Random words, Quotes, Weak keys, Trouble words, Custom list (`SOURCES`)
  - [x] Content: Words, Words + Numbers, Numbers, Words + Punctuation, Words + Punctuation + Numbers (`CONTENTS`); "Numbers" disabled for Quotes; Content + Difficulty disabled for Custom list
  - [x] Difficulty: Easy, Medium, Hard with tooltips "Weak keys: home/top/bottom row" (`DIFFICULTIES`, `KEY_TIERS`)
  - [x] Choices remembered (`Prefs`)
- [x] "best 30s" inline LCD at the right of the controls row (`best_lbl`)
- [x] Case note under the row: quotes-with-numbers disclaimer, drill note, trouble-words fallback note (`refresh_note`, `quote_note`)
- [x] LCD strip: time (m:ss countdown), wpm (hidden when live WPM is off), acc (`lcd`, `clock_text`)
- [x] Paper panel, 3 visible lines, Courier Prime at the chosen size, line height = font height × 1.6, padding 28/22 (`TypingArea`)
  - [x] Typed correct letters in the accent (made readable at 3:1 on paper), wrong letters red **(web: also bold on a red-tinted box, so they stand out from the accent in every theme; asked for by the user)**, extra letters show what you typed, skipped letters faded red (`paintEvent`)
  - [x] Current word: typed letters + rest in a lighter muted (mix DIM→TEXT 45%); upcoming words muted
  - [x] A finished wrong word gets one red underline (alpha 170)
  - [x] Caret: thin accent bar 2.6px wide, glides (exp smoothing τ=55 ms); fades in when it jumps lines (`_step`)
  - [x] Smooth scroll: the current line stays the 2nd line; the line scrolling off fades out
  - [x] Words after the current one shift while the current word is longer than its target (`_extra_w`)
  - [x] Up to 6 extra letters per word (`MAX_EXTRA`)
  - [x] Word wrap locked for already-typed words so lines don't jump (`relayout(lock=True)`)
  - [x] Unfocused: paper veil + "Click here to focus, then start typing"
- [x] Ghost caret racing your best run in this mode: replays its per-second pace, or steady pace at its WPM for old tests (`start_ghost`, `_ghost_point`)
- [x] Restart accent key + "Tab" kbd hint under the paper (`restart_row`)
- [x] Focus mode while running: header, mode keys, options, best, restart row hidden but keep their space (`set_focus_mode`)
- [x] Word generation 1:1: `gen_words`, `quote_words`, `number_words`, `sprinkle_numbers`, `punctuate`, `WORD_POOLS`, `HARD_WORDS`, `TIER_WORDS`, `NUM_LEN`, `NUM_MIX`, `PUNCT_RATE`, `PUNCT_ENDS`, `quote_pool`
- [x] Weak keys source: weights by tier letters + weakest keys in that tier; weak digits for numbers (`make_words`, `weakest_keys`, `weakest_digits`)
- [x] Trouble words source: 70% trouble words weighted, 30% everyday; falls back to random under 5 (`make_words`)
- [x] Custom list: split on spaces/commas, untouched; falls back under 2 words
- [x] Endless words: 150 at start, +100 when fewer than 60 remain (`reset`, `on_space`)
- [x] Scoring 1:1: per-key hits/misses/latency (<2 s gaps), keystrokes per second, errors per second, pace per second, WPM = correct chars/5/min, raw, accuracy = correct keystrokes / all (`on_char`, `on_space`, `tick`, `finish`)
- [x] Live WPM after 2 s, live accuracy (`tick`)
- [x] Practice drill round of fumbled words: not saved to history, word log still kept (`start_drill`, `finish`)
- [x] Keys: Tab = restart (in the paper), Esc = restart (anywhere), Backspace, Ctrl+Backspace = delete word, Space = next word (only if something typed), Ctrl-combos ignored (`keyPressEvent`, `on_esc`)

## Results — `ResultPanel`, `SpeedChart`, `MiniSpark`, `WordChip`
- [x] Results card replaces the typing box (`finish`)
- [x] LCD strip: wpm, accuracy, raw, consistency, correct / wrong (value 40px)
- [x] Level name in its colour (18px semibold); "practice round, not saved to history" (`level_lbl`)
- [x] Badges: Level up!, New Ns personal best!, "N wpm off your best (B)" / "Matched your best", Daily goal reached!, "N day streak" (`extras`)
- [x] "Your best / Your Nth best of M tests at Ns" + mini sparkline of the last 12 at that length (`rank_lbl`, `MiniSpark`)
- [x] Speed chart: raw bars per second, WPM ink line, dashed personal-best line, red × error marks, grid with nice steps, x labels every 5/10 s, legend, hover column + dot + LCD tooltip "N wpm / at Ns • raw R / E errors • ±D vs best" (`SpeedChart`, `ChartTip`)
- [x] Consistency = 100 × (1 − sd/mean) of per-second raw (`finish`)
- [x] "Words you stumbled on" chips (max 7 + "+N more"), or "Not a single fumbled word. Clean run!" (`miss_row`, `clean_lbl`)
- [x] "Next test" accent key, "Practice these words" soft key (`next_btn`, `drill_btn`)
- [x] Hint "Tab Enter Esc new test" shown until a key shortcut was used 3 times (`hint`, `shortcut_uses`)
- [x] Tab / Enter / Esc on results start the next test (`keyPressEvent`, `on_esc`, `count_shortcut`)

## Celebrations — `Celebration`
- [x] Confetti burst (140 pieces, gravity, spin, fade) on level up / new best / daily goal (`burst`)
- [x] Banners queued, as an LCD read-out: "LEVEL UP!", "NEW PERSONAL BEST", "DAILY GOAL REACHED" with subtitles; pop-in (back-ease scale) + fade, 3 s each (`show_banner`, `paintEvent`)

## History — `HistoryPage`, `HistoryDelegate`
- [x] Title "Test history" + "Delete selected test" danger key (disabled when empty)
- [x] LCD strip: tests, best wpm, average wpm, average accuracy, last test (today / yesterday / N days ago)
- [x] Table on paper; columns Date, Time, Length, WPM, Raw, Accuracy, Level; silk header
- [x] Rows grouped by day: date shown once per day (bold), a rule between days
- [x] Time in Courier Prime, light
- [x] Length as a small keycap (radius 4, depth 3)
- [x] WPM in Courier Prime bold 17px, right-aligned; "BEST" tag (ink pill, paper text) on the record for that length
- [x] LED speed meter: 20 segments, 0–max(120, best rounded up to 20) scale, lit in the level colour
- [x] Raw (light) and Accuracy (ink) right-aligned
- [x] Level: LED dot + level name
- [x] Whole row lights up on hover; selected row darker
- [x] Columns resize with the window (ideal → minimum widths, meter hidden when too narrow) (`_fit_columns`, `FIXED`, `WPM_MIN`)
- [x] Empty state "No tests yet. Every test you finish is listed here."
- [x] Delete confirm dialog "Delete this test?" (`delete_selected`)

## Stats — `StatsPage`, `LevelDisplay`, `LcdPanel`
- [x] Title "Stats"
- [x] Level display LCD: "wpm · last 10 tests" + big average; level name, note "N wpm to NEXT" / "top level reached"; 60-segment LED meter (0..max(120, avg↑20)); level thresholds as a scale; "NO LEVEL YET" + "take a test to get your level" when empty (`LevelDisplay`)
- [x] LCD panel, 3 rows: best ever, overall average, today's average, today's goal / current streak, longest streak, average accuracy, tests taken / best · 15/30/60 seconds with "avg X · N tests" or "no tests yet"; faint rules between rows/columns (`LcdPanel`)
- [x] Chart card split by a hairline: "One day" with a day picker (Today, dd Mon / dd Mon YYYY, Ddd), info line "N tests • average • best"; dashed day-average line, ink line, dots; x = test number; tooltip (WPM / accuracy · raw / test N · mode · time) (`draw_day`)
- [x] "All time, by day": daily average line + dots on a date axis, flat light fill under it, info "N days tracked • best day average"; tooltip (avg / accuracy · best / date · N tests) (`draw_life`)
- [x] Graph paper (minor grid lines) on value axes; nice y ranges (`_style_axis`, `_nice_y`, `nice_max`)
- [x] Empty: graph paper 0–100 with a message "No tests yet. Your day's tests appear here." / "…daily averages appear here." (`_empty_grid`, `_overlay`)

## Keyboard — `KeyboardPage`, `KeyboardHeat`, `TrendChart`, `KeyTip`, `Chip`
- [x] Title "Your keyboard", Overview / Progress segmented, Accuracy / Speed segmented
- [x] Full keyboard heatmap: number row with shifted symbols on the keys, Tab/Caps/Shift/Enter/Backspace/space plain caps (`KB_ROWS`)
- [x] Shifted characters count for their base key (`physical_totals`, `BASE_KEY`)
- [x] Colour: accuracy (0–10% error → green→red) or speed (your fastest→slowest, min 30 ms spread); pastel on light paper; uncoloured under 5 presses (`_tile_color`, `_heat`)
- [x] Hovered key goes down (animated); LCD pop-up next to the key: KEY, Accuracy, Speed, Presses (`KeyTip`, `place_near_key`)
- [x] Legend: Weak ▪▪▪▪▪ Strong
- [x] Hint text under the heatmap (Overview)
- [x] Weak spots card: Least accurate (5), Slowest (5) key chips, Most missed words (word chips "missed/seen"); chips hover lights the key, click opens its trend (`Chip`, `_fill`, `_fill_words`)
- [x] Empty: "Take a few tests and your keyboard fills in as you type."
- [x] "Practice my weak keys" accent key → Test with source Weak keys; "Practice trouble words" soft key (only with ≥5 trouble words) (`practice_weak`, `practice_trouble`)
- [x] Progress view: compact heatmap ("Click a key to see its trend"), selected key ringed, "Key X / All keys • accuracy | time per key by day", "Show all keys" (`set_view`, `refresh_trend`)
- [x] Trend chart: daily dots sized by presses (30% ink), weighted 5-day rolling line, hover dashed line + LCD tooltip; "Practise on a couple of different days…" when < 2 points (`TrendChart`)
- [x] Trend note "Trend over N days: A → B (x better/worse | ms faster/slower)"
- [x] Improved / Slipped this week vs the 4 weeks before (≥10 presses each, ±0.5% / ±4 ms), with notes when empty (`refresh_compare`)
- [x] Words you've fixed (4 clean in a row) (`fixed_words`)

## Settings — `SettingsPage`, `ThemeSwatch`, `ColorWheel`, `ColorDot`
- [x] Profile: Name field (placeholder "Your name (shown in the greeting)"), Daily goal slider 1–30 "N tests / day", toggles: live WPM, ghost caret, Tippo
- [x] Theme: one swatch per THEMES entry, painted as a mini keyboard (accent key, caps, LCD, paper with typed/untyped bars + caret, name); ring on selected/hovered (`ThemeSwatch`)
- [x] Accent key colour: hue ring + saturation/value square wheel, live preview while dragging, commit on release (`ColorWheel`)
- [x] Presets: 8 round dots, ring on current/hover (`PRESET_COLORS`, `ColorDot`); "Current" sample key "Restart" + hex in LCD font
- [x] Fonts: App font, Typing font, Text size slider 20–48 "N px", Preview box in the typing font (`FONT_CANDIDATES`, `UI_FONT_CANDIDATES`)
- [x] Custom word list: textarea, word count tag "N words • need at least 2", hint, Clear button
- [x] Data: "Delete all tests..." danger key with confirm "Delete all tests?" (keeps settings)
- [x] "Reset look to defaults": size 30, UI font Instrument Sans, theme Graphite + its accent
- [x] Picking a theme resets the accent to the theme's (`pick_theme`)
- [x] All settings remembered (`Prefs`)

## Tippo the mascot — `Mascot`, `Bubble`, `cat_image`, `FACTS`
- [x] 16×12 pixel cat at 3× scale; palette depends on case lightness, collar = accent (`cat_palette`)
- [x] Walks along the bottom of the window and on top of cards/buttons, hops up/down between surfaces without overlapping anything (`_segments`, `_transition`, `_air_step`)
- [x] Idles, blinks, tail sways, walk cycle; actions hop / flip / wiggle only when there is room (`do`, `_act_room`)
- [x] Hides while a test runs; reacts after a test ("first test done…", "new personal best…", above/on/below average) (`mascot_react`)
- [x] Greets on start; says a fact or a personal line every 40–80 s (`greet`, `_fact`, `mascot_lines`)
- [x] Click: flip + quip, or hop + fact; 5 clicks in 3 s → "ok ok, that tickles." (`mousePressEvent`)
- [x] Speech bubble: paper slip with cap-edge outline + tail, above or below (`Bubble`)
- [x] Toggle in Settings

## Data — `Database`, `streak_info`, `key_scores`, `weakest_keys`, trouble words
- [x] Test: ts, mode, wpm, raw, acc, pace (per-second correct chars); key stats per char (hits, misses, lat_sum, lat_n); word log (word key, missed) (`Database`)
- [x] Best run per mode (wpm, pace) for the ghost (`best_run`)
- [x] Trouble words: missed ≥2 times, ranked by (missed+1)/(seen+3), fixed after 4 clean in a row (`trouble_words`, `fixed_words`, `FIXED_RUN`)
- [x] Word key: lowercase letters/apostrophes, ≥2 chars (`word_key`)
- [x] Streaks: current (today or yesterday) and longest (`streak_info`)
- [x] Levels: Beginner … Elite with colours, deepened 38% on light surfaces (`LEVELS`, `level_for`, `level_colour`, `next_level`)
- [x] Delete one test (and its keys/words); delete all (`delete`, `clear`)

## Web-only (from the brief)
- [x] Firebase Auth: email link + Google; works signed out (local only)
- [x] Firestore `users/{uid}/tests/{id}` (stats, keys, words embedded) + `users/{uid}/meta/summary` + `users/{uid}/meta/prefs`
- [x] IndexedDB cache; incremental sync by `updatedAt` > last sync; tombstones for deletes; wipe marker
- [x] Offline queue (outbox in IndexedDB), replayed when back online; idempotent document ids
- [x] `firestore.rules`: each user reads/writes only their own data
- [x] Desktop import: pick `tests.db`, read with sql.js, upload in batches, no duplicates on re-import
- [x] JSON export / import
- [x] Emulator Suite for dev and tests; placeholder config
- [x] Playwright: every page in Graphite + Sakura, real typing with mistakes, empty account, desktop import, 900 / 1400 px
