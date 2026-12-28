/**
 * Q-Tale Embed Player — design-driven player for WP-shortcode use.
 *
 * Served from qtale.no/static and bundled with the Q-Tale WordPress plugin
 * (loaded from the site itself there) — used when a [qtale-player id="..."] shortcode renders.
 *
 * v2.9.3 (2026-12-26): no warm-up on hover/touch/focus; the audio host is contacted
 *   only when the reader presses play or download.
 * v2.9.2 (2026-12-23): flag images are hardened against host-theme image rules.
 * v2.9.1 (2026-12-23): no network request at page load (credit lookup is skipped when the plugin
 *   supplies the plan), print is done in-page (no pop-up window, no
 *   document-write call, no generated script element), clipboard uses the async API only.
 *
 * v2.9 (2026-11-04): layout etter BEHOLDERENS bredde (Bar som ikke får plass → kompakt Card,
 *   ResizeObserver, aldri mens den spiller), .qte-compact-klasse i stedet for kun ≤480-media-query,
 *   data-layout="auto|bar|card", og audio-lyttere leser this._els live (var døde etter re-render).
 * v2 (2026-05-26): TOTAL REWRITE for 1:1 parity with the Player Designer
 * preview (app.qtale.no/player-designer). The player is now fully config-
 * driven and honors every design field instead of forcing a fixed pill:
 *   layout, width, height, shape, bg_mode/colors/angle, border, shadow,
 *   play_type, play_shape, play_bg/fg, synth_on/synth_color, ftext, timer_on,
 *   voice_gender (incl. ♂/♀ picker), translate_langs, engine badge.
 * Visual logic mirrors renderPreview() in portal_player_designer.js so the
 * live player matches what the customer designed.
 *
 * Markup (written by the plugin): a container with data-qtale-embed,
 * data-design-id, data-config (JSON), data-source-lang, data-audio-<lang>[-male|-female]
 * and data-poll-url.
 *
 * No external deps. Tested in Chrome 120+, Firefox 120+, Safari 17+.
 */
(function(global){
  'use strict';

  // ────────────────────────────────────────────────────────────────
  // CSS — ported from the Player Designer's .pd-pp preview rules so the
  // live player matches the designer. Self-contained (.qte-* prefix).
  // Colours that depend on the design (bg, play colours, label colours by
  // luminance, synth colour) are set INLINE by _render — these rules are
  // structure + spacing only.
  // ────────────────────────────────────────────────────────────────
  // v2.8 — gratisnivå: «Lest opp av Q-Tale»-lenke. Slås på av cfg.credit / cfg.tts_tier==='free'
  // (plugin ≥ 2.7.4) eller ved oppslag mot /api/public/credit/<slug> utledet fra lyd-URL-en
  // (/audio/<slug>/…), så eldre plugin-installasjoner på gratisnivået også viser lenken.
  // Når skriptet er pakket i WordPress-pluginen setter wp_localize_script QTALE_EMBED_ASSETS
  // (flags = lokal flaggmappe, api_base = qtale.no). Flaggene ligger alltid ved siden av
  // skriptet: /static/flags/ på qtale.no, assets/flags/ i pluginen (assets/js → ../flags).
  // Ingen CDN — alt serveres fra samme sted som skriptet.
  const ASSETS = (global.QTALE_EMBED_ASSETS && typeof global.QTALE_EMBED_ASSETS === 'object') ? global.QTALE_EMBED_ASSETS : {};
  // v2.9.5 — QHOME er eneste sted leverandør-verten står. Plugin-bygg for nettsteder som ikke
  // skal ha noen henvisning dit (lokal PDF, lokal lyd) setter den tom ved bygging; da finnes
  // det verken lenker eller reserveadresser i skriptet, og alt går via nettstedets egen server.
  const QHOME = 'https://qtale.no';
  const QBRAND = QHOME ? QHOME.replace(/^https?:\/\//, '') : 'Q-Tale';
  const API_BASE = String(ASSETS.api_base || QHOME).replace(/\/+$/, '');
  const _SELF = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? String(document.currentScript.src) : '';
  const _SELF_DIR = _SELF ? _SELF.replace(/[?#].*$/, '').replace(/\/[^/]*$/, '') : '';
  const LOCAL_FLAGS = (_SELF_DIR ? _SELF_DIR.replace(/\/js$/, '') : '/static') + '/flags';
  const FLAG_BASE = String(ASSETS.flags || LOCAL_FLAGS).replace(/\/+$/, '') + '/4x3/';
  const CREDIT_CACHE = {};
  const CREDIT_HTML = QHOME
    ? '<a class="qte-credit" href="' + QHOME + '/?utm_source=player&utm_medium=credit" target="_blank" rel="noopener">Lest opp av Q-Tale</a>'
    : '<span class="qte-credit">Lest opp av Q-Tale</span>';

  const CSS = `
@keyframes qte-drop{from{opacity:0;transform:translateY(-4px);}to{opacity:1;transform:translateY(0);}}
.qte .qte-credit{order:12;flex-basis:100%;font-size:11px;line-height:1;opacity:.62;color:inherit;text-decoration:none;letter-spacing:.01em;margin-top:-2px;}
.qte .qte-credit:hover{opacity:1;text-decoration:underline;}
@keyframes qte-spin{to{transform:rotate(360deg);}}
@keyframes qte-synth{0%,100%{height:25%;}50%{height:95%;}}

.qte{
  display:flex;align-items:center;gap:14px;padding:10px 18px;
  position:relative;box-sizing:border-box;max-width:100%;
  font-family:'DM Sans',-apple-system,BlinkMacSystemFont,'Inter',ui-sans-serif,system-ui,sans-serif;
}
.qte *{box-sizing:border-box;}
.qte.layout-bar{padding:10px 20px 10px 14px;gap:10px;}   /* v2.6.1 — venstre 14, høyre 20 (luft til download); gap 14→10 */
/* 2026-10-27 — BAR må alltid dekke sitt eget innhold. Når kundens beholder er smalere
   enn cfg.width (feiing: 560 px beholder, 762 px design) vokser baren til innholdsbredden
   i stedet for at utilbar (| Print A- A+ Del) henger utenfor bakgrunn/border.
   Kun ≥481 px — mobil (≤480) bryter til 2 rader og skal fortsatt kunne krympe. */
.qte.layout-bar:not(.qte-compact){min-width:max-content;}   /* v2.9: kompakt (mobil/smal spalte) via klasse, ikke viewport */

/* ─── v2.8 MOBIL ≤480px: 2-rads kort-arrangement for BÅDE bar (override) og card (Auto) ─── */
/* v2.9 — Kompakt-arrangementet styres av klassen .qte-compact (settes i JS: mobil ≤480 px,
   ELLER Bar som ikke får plass i beholderen — nettbrett/smale spalter, jf. gravsteinbutikken 4.11.2026). */
  /* Sikring — cap mobil-bredde (maks 448) + sentrert, uansett kundens desktop-width. */
.qte.qte-compact{margin-left:auto !important;margin-right:auto !important;}   /* sentrert; maks-bredde settes i JS (min(cfg.width,448)) */
  /* Boks: pent 2-rads kort (Auto-Card = bar→card, samt override-bar). Auto-høyde m/clamp. */
.qte.qte-compact.layout-bar, .qte.qte-compact.layout-card{
  flex-wrap:wrap;gap:8px;row-gap:12px;padding:12px 14px;
  height:auto !important;min-height:130px;max-height:220px;
  border-radius:18px !important;align-content:center;
}
  /* Rad 1: play + spektrum + tid + hastighet
     (hastighet flyttet hit fra rad 2 — bytte med lang for bedre høyde-balanse
   på mobile-auto per design-feedback 2026-06-12) */
.qte.qte-compact .qte-play{order:1;}
  /* Synth: flex:1 fyller resten av rad 1. Speed kommer rett etter time
     (ingen margin-left:auto — det forårsaket wrap til ny rad på smal mobil). */
.qte.qte-compact .qte-synth{order:2;flex:1 1 40px;min-width:0;margin:0 4px;}
.qte.qte-compact .qte-time{order:3;flex-shrink:0;}
.qte.qte-compact .qte-speed{order:4;flex-shrink:0;}
  /* Tvunget rad-brekk via pseudo-element */
.qte.qte-compact.layout-bar::after,.qte.qte-compact.layout-card::after{content:"";flex-basis:100%;height:0;order:5;}
  /* Rad 2: flagg + stemme + volum + les + nedlasting
     (flagg flyttet hit fra rad 1 — kommer rett før kjønn-toggle) */
.qte.qte-compact .qte-lang-pair,.qte.qte-compact .qte-lang-wrap{order:6;flex-shrink:0;margin-left:0;}
.qte.qte-compact .qte-voice{order:7;}
.qte.qte-compact .qte-vol{order:8;}
  /* Q-Text + Download høyrejustert som gruppe — design-feedback 2026-06-12:
   bredde-variasjoner på utility-bar gjorde perfekt høyrejustert Share
   pirkete. Løsning: Q-Text + Download til høyre, Share venstrejustert. */
.qte.qte-compact .qte-tx-trigger{order:9;margin-left:auto;}
.qte.qte-compact .qte-download{order:10;}
  /* Skjul body-tekst + engine-badge på mobil (ingen plass) */
.qte.qte-compact .qte-body{display:none;}
.qte.qte-compact .qte-engine-badge{display:none;}
  /* Utility-bar bryter til egen rad nederst hvis aktivert */
.qte.qte-compact .qte-utilbar{order:11;flex-basis:100%;justify-content:flex-start;}

/* Play button */
.qte-play{
  all:unset;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;
  cursor:pointer;width:48px;height:48px;margin-left:-3px;
  transition:transform .15s,box-shadow .15s,filter .15s;
}
.qte.layout-bar .qte-play{width:42px;height:42px;}
.qte-play.circle{border-radius:50%;}
.qte-play.square{border-radius:6px;}
.qte-play:hover{transform:scale(1.05);filter:brightness(1.06);}
.qte-play:active{transform:scale(.97);}
.qte-glyph{
  display:inline-flex;align-items:center;justify-content:center;
  width:55%;height:55%;font-family:'Inter',sans-serif;font-size:18px;font-weight:800;line-height:1;
}
.qte.layout-bar .qte-glyph{font-size:15px;}
.qte-glyph.q-glyph{font-size:0;width:65%;height:65%;}
.qte-glyph svg{width:100%;height:100%;display:block;}
.qte.is-loading .qte-play{opacity:.6;cursor:wait;}

/* Body */
.qte-body{flex:0 1 auto;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:1px;line-height:1.25;margin:0 12px;}
.qte-body-row{display:flex;align-items:center;gap:10px;justify-content:space-between;}
.qte-label-main{font-size:13px;font-weight:700;letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.qte-label-sub{font-size:11px;font-weight:500;letter-spacing:.015em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}

/* Free-text pill (ftext) */
.qte-ftext{
  align-self:flex-start;display:inline-flex;align-items:center;
  padding:2px 8px;border-radius:99px;margin-bottom:1px;
  background:rgba(232,81,36,.18);border:1px solid rgba(232,81,36,.50);
  font-family:'Inter',sans-serif;font-size:10px;font-weight:800;
  letter-spacing:.08em;text-transform:uppercase;color:#ff8a5c;
}

/* Time */
.qte-time{
  font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;
  white-space:nowrap;flex-shrink:0;
  height:24px;padding:0 9px;border-radius:99px;   /* matcher speed/volum-toggle høyde + padding */
  display:inline-flex;align-items:center;justify-content:center;
  position:relative;margin-left:auto;
  box-sizing:border-box;line-height:1;
}
.qte-time--boxed{border-radius:7px;}
.qte-time--minimal{background:transparent !important;border-color:transparent !important;padding:0 3px;}
.qte-time .qte-now{font-weight:700;}
/* MP3-generering: skjul tid-readout (behold pille-bredde) + pulserende aksent-dots oppå */
.qte.is-loading .qte-time .qte-readout{visibility:hidden;}
.qte-gen{display:none;position:absolute;inset:0;align-items:center;justify-content:center;gap:4px;}
.qte.is-loading .qte-gen{display:flex;}
.qte-gen i{width:5px;height:5px;border-radius:50%;background:var(--qte-gen-dot,var(--qte-accent,#2F6697));animation:qte-gendot 1s infinite ease-in-out;}
.qte-gen i:nth-child(2){animation-delay:.18s;}
.qte-gen i:nth-child(3){animation-delay:.36s;}
@keyframes qte-gendot{0%,80%,100%{opacity:.25;transform:scale(.7);}40%{opacity:1;transform:scale(1.15);}}

/* Neon synth — REAL audio-reactive waveform, sits inline AFTER the labels.
   Idle: gentle CSS animation. Playing: JS sets each bar's height from the Web
   Audio analyser (getByteFrequencyData) — same as the standard players. */
.qte-synth{display:flex;align-items:center;gap:2px;flex:0 0 auto;height:26px;margin:0 8px;}
.qte-synth-bar{
  width:2px;flex:0 0 2px;border-radius:1px;height:30%;
  background:var(--bar,#00E5FF);box-shadow:0 0 4px var(--bar,#00E5FF);
  animation:qte-synth 1.1s ease-in-out infinite;
}
.qte-synth-bar:nth-child(odd){animation-delay:.10s;}
.qte-synth-bar:nth-child(3n){animation-delay:.20s;}
.qte-synth-bar:nth-child(4n){animation-delay:.32s;}
.qte-synth-bar:nth-child(5n){animation-delay:.42s;}
.qte.is-playing .qte-synth-bar{animation:none;transition:height .07s linear;}  /* analyser drives heights */

/* Voice picker (♂/♀) */
.qte-voice{
  flex-shrink:0;display:inline-flex;align-items:center;gap:2px;
  height:32px;padding:0 4px;border-radius:99px;   /* matcher download/Q-Text-sirkel (32px) */
  background:rgba(var(--qte-spd-ink,15,23,42),.07);border:1px solid rgba(var(--qte-spd-ink,15,23,42),.14);
}
.qte-voice--boxed{border-radius:7px;}   /* Boks — matcher speed/vol/time-boxed */
.qte-voice--minimal{background:transparent !important;border-color:transparent !important;}
.qte-voice.single{pointer-events:none;}
.qte-voice-btn{
  all:unset;cursor:pointer;width:24px;height:24px;border-radius:50%;   /* -4px → luft i 32px-pille */
  display:flex;align-items:center;justify-content:center;
  color:rgba(var(--qte-spd-ink,15,23,42),.5);transition:color .15s,background .15s;
}
.qte-voice-btn svg{display:block;}
.qte-voice-btn:not(.is-active):hover{color:var(--qte-voice-bg,#97B6C8);background:color-mix(in srgb, var(--qte-voice-bg,#97B6C8) 2%, transparent);}
.qte-voice-btn.is-active{background:var(--qte-voice-bg,#97B6C8);color:var(--qte-voice-ic,#fff);}
.qte-voice-divider{width:1px;height:13px;background:rgba(var(--qte-spd-ink,15,23,42),.15);}

/* 2-flag pair (typically NO+EN) */
.qte-lang-pair{display:inline-flex;align-items:center;gap:6px;flex-shrink:0;margin-left:auto;margin-right:4px;}
.qte-lang-flagbtn{
  all:unset;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;
  width:19px;height:14px;border-radius:2px;opacity:.55;
  transition:transform .15s,box-shadow .15s,opacity .15s;
}
.qte-lang-flagbtn:hover{opacity:1;transform:scale(1.15);}
.qte-lang-flagbtn.is-active{opacity:1;box-shadow:0 0 0 1.5px #2F6697,0 1px 4px rgba(47,102,151,.4);}
.qte-lang-flag{display:inline-flex;width:19px;height:14px;border-radius:2px;overflow:hidden;}
.qte-lang-flag img,.qte-lang-flag svg{display:block;width:100%;height:100%;object-fit:cover;}
/* v2.9.2 — vertstemaets bilde-regler (lazy-/animasjonsklasser som setter opacity:0 eller height:auto,
   f.eks. tagDiv «td-animation-stack») skal ikke kunne skjule flaggene. */
.qte .qte-lang-flag img,.qte-lang-flag img{display:block !important;width:100% !important;height:100% !important;min-height:0 !important;max-width:none !important;margin:0 !important;padding:0 !important;object-fit:cover !important;opacity:1 !important;visibility:visible !important;transform:none !important;transition:none !important;animation:none !important;filter:none !important;}.qte-tx-flagbtn img{width:18px !important;height:13px !important;max-width:none !important;margin:0 !important;opacity:1 !important;visibility:visible !important;transform:none !important;transition:none !important;animation:none !important;}

/* Lang dropdown (3+ langs eller cfg.lang_dropdown_on)
   2026-06-11: høyde 36px → 32px (matcher .qte-voice kjønn-toggle), og bytter
   hardcoded rgba(15,23,42,...) til var(--qte-spd-ink) så border/bg flipper
   automatisk på dark theme (var ellers usynlig på mørkt panel). */
.qte-lang-wrap{position:relative;flex-shrink:0;margin-left:auto;}
.qte-lang{
  all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:6px;
  box-sizing:border-box;   /* all:unset nuller box-sizing → eksplisitt for 32px outer (matcher voice-pille) */
  height:32px;padding:0 8px 0 7px;border-radius:99px;
  background:rgba(var(--qte-spd-ink,15,23,42),.07);
  border:1px solid rgba(var(--qte-spd-ink,15,23,42),.14);
  color:rgba(var(--qte-spd-ink,15,23,42),.85);
  font-size:12px;font-weight:600;
  transition:background .15s,border-color .15s;
}
.qte-lang:hover{background:rgba(47,102,151,.10);border-color:rgba(47,102,151,.42);}
.qte-lang.is-open{background:rgba(47,102,151,.12);border-color:rgba(47,102,151,.55);}
.qte-lang .qte-lang-flag{width:18px;height:13px;}
.qte-lang-count{
  font-family:ui-monospace,monospace;font-size:9px;font-weight:700;letter-spacing:.04em;
  color:rgba(var(--qte-spd-ink,15,23,42),.55);
  padding-left:5px;border-left:1px solid rgba(var(--qte-spd-ink,15,23,42),.18);
}
.qte-chev{transition:transform .2s;color:rgba(var(--qte-spd-ink,15,23,42),.5);}
.qte-lang.is-open .qte-chev{transform:rotate(180deg);}
.qte-langpanel[hidden]{display:none !important;}
.qte-langpanel{
  position:absolute;top:calc(100% + 6px);right:0;z-index:99;min-width:160px;max-width:240px;
  background:rgba(255,255,255,.98);border:1px solid rgba(15,23,42,.10);border-radius:10px;
  box-shadow:0 8px 28px rgba(15,23,42,.15);padding:5px;
  display:flex;flex-direction:column;gap:2px;animation:qte-drop .18s ease-out;
}
.qte-langitem{
  all:unset;cursor:pointer;display:flex;align-items:center;gap:8px;padding:6px 9px;border-radius:6px;
  font-size:12px;color:rgba(15,23,42,.88);transition:background .12s;
}
.qte-langitem:hover{background:rgba(47,102,151,.08);color:#1e3a5f;}
.qte-langitem.is-active{background:rgba(47,102,151,.14);color:#2F6697;}
.qte-langitem.is-source{background:rgba(15,23,42,.03);}
.qte-langitem.is-pending{opacity:.55;cursor:wait;}
.qte-langitem-flag{display:inline-flex;flex-shrink:0;width:18px;height:13px;border-radius:2px;overflow:hidden;}
.qte-langitem-flag img,.qte-langitem-flag svg{display:block;width:100%;height:100%;object-fit:cover;}
.qte-langitem-name{flex:1;font-weight:600;white-space:nowrap;}
.qte-langitem-tag{
  font-size:9px;font-family:ui-monospace,monospace;padding:2px 6px;border-radius:99px;
  background:rgba(15,23,42,.06);color:rgba(15,23,42,.5);text-transform:uppercase;letter-spacing:.05em;font-weight:700;
}
.qte-langitem-spin{
  display:inline-block;width:11px;height:11px;border:2px solid rgba(15,23,42,.15);
  border-top-color:#2F6697;border-radius:50%;animation:qte-spin .8s linear infinite;
}

/* ═════ Dropdown språkvalg (Tor-stil) — 6-kol flagg-grid + Flagg/ABC-toggle ═════
   Aktiveres via cfg.lang_dropdown_on. Panelet får ekstra klassen
   qte-langpanel--grid og bytter helt rendrings-modell (ikke listemenuen). */
.qte-langpanel--grid{
  width:280px; padding:8px;
  /* aldri utenfor viewport — clamp ned til 240px på smale skjermer
     (ankeret er øvre høyre, så right:0 holder oss innenfor høyre kant) */
  max-width:min(280px, calc(100vw - 16px));
  min-width:240px;
}
/* Smal-mobil (≤360px): krympe panel til 240px og fall til 5 kolonner.
   Default 280px overflower venstre kant siden ankeret står helt høyre
   og parent-wrappen er smalere enn panelet. */
/* 2026-10-27 — Mobil ≤480: 2-rads-layouten (v2.8) setter flagg-knappen HELT TIL VENSTRE på
   rad 2, så right:0-ankeret (laget for flagg øverst til høyre) åpnet panelet mot venstre
   og utenfor skjermen (feiing: kun 2 av 7 flagg synlige). Anker venstre + viewport-clamp. */
@media (max-width: 480px){
  .qte-langpanel{left:0;right:auto;max-width:calc(100vw - 24px);}
  .qte-langpanel--grid{max-width:min(280px, calc(100vw - 24px));}
}
@media (max-width: 360px){
  .qte-langpanel--grid{
    width:240px;
    max-width:240px;
    min-width:240px;
  }
  .qte-langpanel--grid .qte-lgrid{
    grid-template-columns:repeat(5, 1fr);
  }
}
.qte-lgrid-toggle{
  display:flex; gap:4px; margin-bottom:7px; padding:2px;
  border-radius:8px; background:rgba(15,23,42,.04);
}
.qte-lgt-btn{
  all:unset; cursor:pointer; flex:1; padding:5px 8px; border-radius:6px;
  font-family:'Inter',ui-sans-serif,system-ui,sans-serif;
  font-size:11px; font-weight:700; letter-spacing:.02em;
  display:flex; align-items:center; justify-content:center;
  color:rgba(15,23,42,.45); transition:background .15s,color .15s;
}
.qte-lgt-btn:hover:not(.is-active){background:rgba(15,23,42,.06); color:rgba(15,23,42,.7);}
.qte-lgt-btn.is-active{background:rgba(232,81,36,.12); color:#E85124;}
.qte-lgrid{
  display:grid; grid-template-columns:repeat(6,1fr); gap:3px;
  max-height:280px; overflow-y:auto; padding:2px;
}
.qte-lgrid-item{
  all:unset; cursor:pointer; position:relative;
  display:flex; align-items:center; justify-content:center;
  height:36px; border-radius:8px;
  font-family:'Inter',ui-sans-serif,system-ui,sans-serif;
  font-size:11px; font-weight:800; color:rgba(15,23,42,.6);
  transition:background .12s, transform .12s, color .12s;
}
.qte-lgrid-item:hover:not(:disabled){background:rgba(15,23,42,.06); transform:scale(1.06);}
.qte-lgrid-item.is-active{
  background:rgba(232,81,36,.16);
  box-shadow:inset 0 0 0 1px rgba(232,81,36,.5);
  color:#E85124;
}
.qte-lgrid-item.is-source::after{
  /* lite kilde-merke nederst — viser hvilket språk som er originaltekst */
  content:''; position:absolute; bottom:3px; right:4px;
  width:4px; height:4px; border-radius:50%;
  background:rgba(232,81,36,.55);
}
.qte-lgrid-item.is-pending{opacity:.4; cursor:wait;}
.qte-lgrid-item .qte-lgrid-flag{display:inline-flex; line-height:0;}
.qte-lgrid-item .qte-lgrid-flag .fi{border-radius:3px; width:22px; height:16px;}
/* flagHTML() lager <img> (de fleste) ELLER inline <svg> (Sami) — begge må sizes, ellers 0×0 */
.qte-lgrid-item .qte-lgrid-flag img,
.qte-lgrid-item .qte-lgrid-flag svg{border-radius:3px; width:22px; height:16px; display:block; object-fit:cover;}

/* Engine chips (engine_badge_on) */
.qte-engines{flex-shrink:0;display:inline-flex;align-items:center;gap:4px;}
.qte-engine-chip{
  display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 9px;border-radius:99px;
  font-family:'Inter',sans-serif;font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;
  background:rgba(0,0,0,.05);border:1px solid rgba(15,23,42,.12);color:rgba(15,23,42,.6);
}
.qte-engine-chip.is-primary{background:rgba(167,139,250,.12);color:#7c3aed;border-color:rgba(167,139,250,.45);}
.qte-engine-dot{width:5px;height:5px;border-radius:50%;background:currentColor;}

/* Download button (download_on) */
.qte-download{
  all:unset;cursor:pointer;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;
  width:30px;height:30px;border-radius:50%;
  color:rgba(var(--qte-spd-ink,15,23,42),.5);background:rgba(var(--qte-spd-ink,15,23,42),.07);border:1px solid rgba(var(--qte-spd-ink,15,23,42),.14);
  transition:color .15s,background .15s,border-color .15s,transform .12s;
}
.qte-download:hover{color:var(--qte-accent,#2F6697);background:color-mix(in srgb, var(--qte-accent,#2F6697) 8%, transparent);border-color:color-mix(in srgb, var(--qte-accent,#2F6697) 65%, transparent);}
/* Boks — rounded rectangle (matcher speed/vol/time/tx-boxed: 24px høyde, 7px radius) */
.qte-download--boxed{width:auto;height:24px;padding:0 9px;border-radius:7px;}
.qte-download--boxed svg{width:14px;height:14px;}
.qte-download--minimal{background:transparent !important;border-color:transparent !important;}
.qte-download:active{transform:scale(.92);}
.qte-download.is-busy{opacity:.55;cursor:wait;}
.qte-download svg{display:block;width:15px;height:15px;}

/* Speed control (speed_control: toggle | slider) — Spotify-style cycler or continuous slider, w/ live speedometer gauge */
.qte-speed{flex-shrink:0;display:inline-flex;align-items:center;gap:6px;}
.qte-gauge{flex-shrink:0;display:block;overflow:visible;color:rgba(var(--qte-spd-ink,15,23,42),.42);}
.qte-gauge-needle{transition:transform .26s cubic-bezier(.34,1.56,.64,1);transform-box:view-box;transform-origin:11px 13px;}
.qte-speed-toggle{
  all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:5px;justify-content:center;
  height:24px;padding:0 9px;border-radius:99px;
  box-sizing:border-box;line-height:1;   /* v2.6.1 — matche timer-høyde (all:unset fjerner inherit fra .qte *{box-sizing:border-box}) */
  color:rgba(var(--qte-spd-ink,15,23,42),.62);background:rgba(var(--qte-spd-ink,15,23,42),.07);border:1px solid rgba(var(--qte-spd-ink,15,23,42),.14);
  transition:color .15s,background .15s,border-color .15s,transform .12s;
}
.qte-speed-num{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:700;letter-spacing:.01em;width:40px;text-align:center;flex-shrink:0;}
.qte-speed-x{font-size:1.3em;line-height:1;vertical-align:-0.05em;}  /* forstørret × (user 2026-05-28) */
.qte-speed-toggle:hover{color:var(--qte-accent,#2F6697);background:color-mix(in srgb,var(--qte-accent,#2F6697) 8%,transparent);border-color:color-mix(in srgb,var(--qte-accent,#2F6697) 65%,transparent);filter:drop-shadow(0 0 6px color-mix(in srgb, var(--qte-accent,#2F6697) 55%, transparent));}
.qte-speed-toggle:hover .qte-gauge{color:var(--qte-accent,#2F6697);}
.qte-speed-slider:hover .qte-speed-val{color:var(--qte-accent,#2F6697);}  /* hover → fargevalg på 1× (slider) */
.qte-speed-toggle.bump{transform:scale(1.16);}
/* Toggle visual styles (speed_toggle_style: pill | minimal | boxed) */
.qte-speed-toggle--boxed{border-radius:7px;}
.qte-speed-toggle--minimal{background:transparent;border-color:transparent;padding:0 3px;}
.qte-speed-toggle--minimal:hover{background:transparent;border-color:transparent;}
.qte-speed-slider{display:inline-flex;align-items:center;gap:7px;}
.qte-speed-slider input[type=range]{
  -webkit-appearance:none;appearance:none;width:66px;height:4px;border-radius:99px;
  background:rgba(var(--qte-spd-ink,15,23,42),.16);cursor:pointer;outline:none;transition:background .1s;
}
.qte-speed-slider input[type=range]::-webkit-slider-thumb{
  -webkit-appearance:none;appearance:none;width:13px;height:13px;border-radius:50%;
  background:var(--qte-accent,#2F6697);box-shadow:0 1px 4px rgba(0,0,0,.3);cursor:pointer;transition:transform .12s;
}
.qte-speed-slider input[type=range]:active::-webkit-slider-thumb{transform:scale(1.2);}
.qte-speed-slider input[type=range]::-moz-range-thumb{
  width:13px;height:13px;border:none;border-radius:50%;
  background:var(--qte-accent,#2F6697);box-shadow:0 1px 4px rgba(0,0,0,.3);cursor:pointer;
}
.qte-speed-val{
  font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:700;
  color:rgba(var(--qte-spd-ink,15,23,42),.55);width:42px;flex-shrink:0;text-align:left;
}
/* Volume control (volume_control: slider | toggle | mute) — speaker w/ dynamic waves */
.qte-vol{flex-shrink:0;display:inline-flex;align-items:center;gap:6px;color:rgba(var(--qte-spd-ink,15,23,42),.62);}
.qte-vol-svg{flex-shrink:0;display:block;}
.qte-vol-toggle,.qte-vol-mute,.qte-vol-mutebtn{
  all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:5px;justify-content:center;
  height:24px;border-radius:99px;color:inherit;
  box-sizing:border-box;line-height:1;   /* v2.6.1 — matche timer-høyde (all:unset fjerner box-sizing-inherit) */
  transition:color .15s,background .15s,border-color .15s,transform .12s;
}
.qte-vol-toggle{padding:0 9px;background:rgba(var(--qte-spd-ink,15,23,42),.07);border:1px solid rgba(var(--qte-spd-ink,15,23,42),.14);}
.qte-vol-mute,.qte-vol-mutebtn{padding:0 3px;}
.qte-vol-static{cursor:default;}
.qte-vol-num{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:700;letter-spacing:.01em;min-width:34px;text-align:center;}
.qte-vol-toggle--boxed{border-radius:7px;}
.qte-vol-toggle--minimal{background:transparent;border-color:transparent;padding:0 3px;}
.qte-vol-toggle:hover,.qte-vol-mute:hover,.qte-vol-mutebtn:hover{color:var(--qte-vol-accent,#2F6697);background:color-mix(in srgb, var(--qte-vol-accent,#2F6697) 8%, transparent);border-color:color-mix(in srgb, var(--qte-vol-accent,#2F6697) 65%, transparent);filter:drop-shadow(0 0 6px color-mix(in srgb, var(--qte-vol-accent,#2F6697) 55%, transparent));transition:color .15s,background .15s,border-color .15s,filter .15s;}
.qte-vol-toggle--minimal:hover,.qte-vol-mute.qte-vol-toggle--minimal:hover{background:transparent !important;border-color:transparent !important;}
.qte-vol-mute.qte-vol-active,.qte-vol-mutebtn.qte-vol-active{color:var(--qte-vol-accent,#2F6697);}  /* mute aktiv = alt i fargevalg */
.qte-vol-toggle.bump,.qte-vol-mute.bump{transform:scale(1.16);}
.qte-vol-slider{display:inline-flex;align-items:center;gap:7px;}
.qte-vol-slider input[type=range]{
  -webkit-appearance:none;appearance:none;width:60px;height:4px;border-radius:99px;
  background:rgba(var(--qte-spd-ink,15,23,42),.16);cursor:pointer;outline:none;transition:background .1s;
}
.qte-vol-slider input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:13px;height:13px;border-radius:50%;background:var(--qte-vol-accent,#2F6697);box-shadow:0 1px 4px rgba(0,0,0,.3);cursor:pointer;transition:transform .12s;}
.qte-vol-slider input[type=range]:active::-webkit-slider-thumb{transform:scale(1.2);}
.qte-vol-slider input[type=range]::-moz-range-thumb{width:13px;height:13px;border:none;border-radius:50%;background:var(--qte-vol-accent,#2F6697);box-shadow:0 1px 4px rgba(0,0,0,.3);cursor:pointer;}
.qte-vol-val{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:700;color:rgba(var(--qte-spd-ink,15,23,42),.55);min-width:34px;}
/* Utility-bar (CARD-addon: leser-verktøy) — ikoner i accent-stil (nøytral idle → accent hover) */
.qte.layout-card.qte-has-utilbar{flex-wrap:wrap;align-content:space-between;}
.qte-utilbar{
  flex:0 0 100%;order:100;display:flex;align-items:center;gap:4px;
  margin:9px -18px -10px;padding:7px 14px;
  border-top:1px solid rgba(var(--qte-spd-ink,15,23,42),.10);
}
.qte-utilbar-inline{
  flex:0 0 auto;order:0;margin:0 0 0 8px;padding:0 0 0 10px;border-top:none;
  border-left:1px solid rgba(var(--qte-spd-ink,15,23,42),.16);   /* «| Utilities»-divider */
}
.qte-util{
  all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:5px;
  font-family:'DM Sans',sans-serif;font-size:11px;font-weight:600;
  color:rgba(var(--qte-spd-ink,15,23,42),.6);padding:4px 8px;border-radius:7px;border:1px solid transparent;
  transition:color .15s,background .15s,border-color .15s,filter .15s;
}
.qte-util svg{width:14px;height:14px;display:block;flex-shrink:0;}
/* Sirkel-variant — ikon-only sirkel (matcher download/tx-trigger) */
/* Sirkel-variant — ikon-only sirkel (matcher download/tx-trigger 30×30). */
.qte-utilbar--pill .qte-util{width:30px;height:30px;padding:0;border-radius:50%;justify-content:center;background:rgba(var(--qte-spd-ink,15,23,42),.07);border:1px solid rgba(var(--qte-spd-ink,15,23,42),.14);}
.qte-utilbar--pill .qte-util-lbl{display:none;}
/* Boks-variant — rounded rectangles (32px outer, matcher A-/A+-toggle 32px
   og Sirkel-utilbar 32px). Tidligere 24px outer matchet ikke toggle-stilen
   som ble innført sammen med Kjønn-toggle-kopien. */
.qte-utilbar--boxed .qte-util{height:32px;padding:0 10px;border-radius:7px;background:rgba(var(--qte-spd-ink,15,23,42),.07);border:1px solid rgba(var(--qte-spd-ink,15,23,42),.14);box-sizing:border-box;}
/* A-/A+ (font-wrapper + indre knapper) — kopi 1:1 av Kjønn-toggle (.qte-voice
   + .qte-voice-btn): 32px pill m/ to 24×24 indre sirkler. Ingen 'is-active'-
   state siden A-/A+ er action-knapper, ikke toggle. Boks-variant flipper
   bare ytre border-radius til 7px. Gjelder BÅDE Sirkel og Boks-stiler. */
.qte-utilbar--pill .qte-util-font,
.qte-utilbar--boxed .qte-util-font{
  width:auto !important; height:32px; padding:0 4px;
  border-radius:99px; gap:2px;
  background:rgba(var(--qte-spd-ink,15,23,42),.07) !important;
  border:1px solid rgba(var(--qte-spd-ink,15,23,42),.14) !important;
  display:inline-flex; align-items:center; box-sizing:border-box;
}
.qte-utilbar--boxed .qte-util-font{border-radius:7px;}
.qte-utilbar--pill .qte-util-font .qte-util-fontbtn,
.qte-utilbar--boxed .qte-util-font .qte-util-fontbtn{
  width:24px; height:24px; padding:0; border-radius:50%;
  background:transparent; border:none;
  display:inline-flex; align-items:center; justify-content:center;
  color:rgba(var(--qte-spd-ink,15,23,42),.6);
}
/* Hover: 8% bg + 65% border på pill/boxed varianter; minimal forblir flat */
.qte-utilbar--pill .qte-util:hover,.qte-utilbar--boxed .qte-util:hover{color:var(--qte-accent,#2F6697);background:color-mix(in srgb, var(--qte-accent,#2F6697) 8%, transparent);border-color:color-mix(in srgb, var(--qte-accent,#2F6697) 65%, transparent);filter:drop-shadow(0 0 6px color-mix(in srgb, var(--qte-accent,#2F6697) 55%, transparent));}
.qte-utilbar--minimal .qte-util:hover{color:var(--qte-accent,#2F6697);background:color-mix(in srgb, var(--qte-accent,#2F6697) 10%, transparent);}
.qte-util.is-copied{color:var(--qte-accent,#2F6697);}
/* Share venstrejustert (rett etter A-/A+) per design-feedback 2026-06-12 —
   slipper pirk-justering pga bredde-variasjoner i utility-baren. Q-Text
   tar høyrejusteringen på player-raden i stedet. */
.qte-util-share{margin-left:0;}
.qte-util-font{padding:0;gap:0;}
.qte-util-fontbtn{
  all:unset;cursor:pointer;font-size:12px;font-weight:700;line-height:1;
  color:rgba(var(--qte-spd-ink,15,23,42),.6);padding:4px 7px;border-radius:6px;border:1px solid transparent;
  transition:color .15s,background .15s,border-color .15s,filter .15s;
}
.qte-utilbar--pill .qte-util-fontbtn:hover,.qte-utilbar--boxed .qte-util-fontbtn:hover{color:var(--qte-accent,#2F6697);background:color-mix(in srgb, var(--qte-accent,#2F6697) 8%, transparent);border-color:color-mix(in srgb, var(--qte-accent,#2F6697) 65%, transparent);filter:drop-shadow(0 0 6px color-mix(in srgb, var(--qte-accent,#2F6697) 55%, transparent));}
.qte-utilbar--minimal .qte-util-fontbtn:hover{color:var(--qte-accent,#2F6697);background:color-mix(in srgb, var(--qte-accent,#2F6697) 10%, transparent);}
.qte-utilbar-inline .qte-util-lbl{display:none;}            /* BAR: kun ikoner */
/* Share-knappen beholder margin-left:auto også i bar-layout, slik at den
   alltid plasseres helt til høyre. På mobile-wrap havner den da rett
   under download (samme høyre-kolonne). Gjelder alle 3 stiler. */
/* Inline (bar-layout) padding KUN for minimal-stil. Pill/boxed-stiler har
   sine egne 30×30 / 32px-padding-overrides og skal IKKE ned-skaleres her. */
.qte-utilbar-inline.qte-utilbar--minimal .qte-util{padding:4px 5px;}

/* ─── v2.5 Translation Modal (Premium Addon) — mobile-fullscreen, desktop-overlay ─── */
/* Felles base + 3 stiler: pill (Sirkel, ikon-only), boxed (Boks, ikon+tekst rect), minimal (ikon+tekst transparent) */
.qte-tx-trigger{
  all:unset;cursor:pointer;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;gap:5px;
  font-family:inherit;font-size:11px;font-weight:600;letter-spacing:.02em;
  color:rgba(var(--qte-spd-ink,15,23,42),.5);   /* matcher download/util ikon-opasitet */
  transition:color .15s,border-color .15s,background-color .15s,filter .15s,transform .12s;
}
.qte-tx-trigger svg{width:14px;height:14px;display:block;}
.qte-tx-trigger:active{transform:scale(.96);}
/* Sirkel — ikon-only sirkel, matcher download (30×30) */
.qte-tx-trigger--pill{width:30px;height:30px;border-radius:50%;
  background:rgba(var(--qte-spd-ink,15,23,42),.07);border:1px solid rgba(var(--qte-spd-ink,15,23,42),.14);}
.qte-tx-trigger--pill svg{width:15px;height:15px;}
/* Boks — rounded rectangle med ikon + tekst */
.qte-tx-trigger--boxed{height:24px;padding:0 9px;border-radius:7px;
  background:rgba(var(--qte-spd-ink,15,23,42),.07);border:1px solid rgba(var(--qte-spd-ink,15,23,42),.14);}
/* Hover: felles 8% bg + 65% border på pill/boxed; minimal forblir flat */
.qte-tx-trigger--pill:hover,.qte-tx-trigger--boxed:hover{color:var(--qte-accent,#2F6697);background:color-mix(in srgb, var(--qte-accent,#2F6697) 8%, transparent);border-color:color-mix(in srgb, var(--qte-accent,#2F6697) 65%, transparent);filter:drop-shadow(0 0 6px color-mix(in srgb, var(--qte-accent,#2F6697) 55%, transparent));}
.qte-tx-trigger--minimal:hover{color:var(--qte-accent,#2F6697);}
/* Minimal — ikon + tekst, ingen kant/bakgrunn */
.qte-tx-trigger--minimal{height:24px;padding:0 4px;border-radius:0;background:transparent;border:none;}
/* Modal-tittel-ikon: book SVG istedenfor 📖 */
.qte-tx-title-flag svg{width:18px;height:18px;display:block;}

.qte-tx-modal{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:flex-end;justify-content:center;font-family:'DM Sans',-apple-system,system-ui,sans-serif;}
.qte-tx-modal[hidden]{display:none !important;}
.qte-tx-modal *,.qte-tx-modal *::before,.qte-tx-modal *::after{box-sizing:border-box;}
.qte-tx-backdrop{position:absolute;inset:0;background:rgba(0,0,0,.46);backdrop-filter:blur(8px) saturate(120%);-webkit-backdrop-filter:blur(8px) saturate(120%);cursor:default;}
/* v2.6.8 — modal-redesign: --qte-tx-bg (body) og --qte-tx-chrome (top+footer) gir
   subtil én-nyanse-step, klarere visuell hierarki. Inspirert av qtale.no front-end. */
.qte-tx-dialog{position:relative;z-index:1;width:100%;height:100vh;height:100dvh;background:var(--qte-tx-bg,#ffffff);color:#1a1a1a;border-top:3px solid var(--qte-accent,#e85124);display:flex;flex-direction:column;animation:qte-tx-slideup .26s cubic-bezier(.22,1,.36,1);--qte-tx-bg:#ffffff;--qte-tx-chrome:#f6f7f9;--qte-tx-line:rgba(15,23,42,.08);--qte-accent:var(--qte-accent-l,#e85124);}
/* v2.7.4 — accent auto-kontrast: lyst tema bruker kundens accent (--qte-accent-l);
   mørkt tema bruker en lysnet variant (--qte-accent-d) hvis accenten er for mørk mot
   mørk bg. Begge settes inline pr. modal-åpning fra cfg (orange = uendret, mørk blå = lysnet). */
.qte-tx-dialog[data-theme="dark"]{--qte-tx-bg:#0f0f1a;--qte-tx-chrome:#171724;--qte-tx-line:rgba(255,255,255,.07);color:#e0e0e0;--qte-accent:var(--qte-accent-d,var(--qte-accent-l,#e85124));}
@media (prefers-color-scheme: dark){.qte-tx-dialog:not([data-theme="light"]){--qte-tx-bg:#0f0f1a;--qte-tx-chrome:#171724;--qte-tx-line:rgba(255,255,255,.07);color:#e0e0e0;--qte-accent:var(--qte-accent-d,var(--qte-accent-l,#e85124));} .qte-tx-backdrop{background:rgba(0,0,0,.7);}}
@keyframes qte-tx-slideup{from{transform:translateY(100%);}to{transform:translateY(0);}}
@keyframes qte-tx-fade{from{opacity:0;transform:scale(.96);}to{opacity:1;transform:scale(1);}}
@media (min-width:768px){
  .qte-tx-modal{align-items:center;}
  .qte-tx-backdrop{cursor:pointer;}
  /* v2.7 — desktop: tynn accent-ring (følger 22px-radius via box-shadow, ingen layout-shift)
     + deep drop-shadow + subtil accent-ambient-glow. Speiler spillerens design-accent. */
  .qte-tx-dialog{width:min(80vw,920px);height:min(88vh,820px);border-radius:22px;overflow:hidden;border-top:none;box-shadow:0 0 0 2px color-mix(in srgb, var(--qte-accent,#e85124) 62%, transparent),0 30px 90px rgba(0,0,0,.48),0 0 54px -8px color-mix(in srgb, var(--qte-accent,#e85124) 28%, transparent);animation:qte-tx-fade .22s ease-out;}
}
.qte-tx-header{position:sticky;top:0;display:flex;align-items:center;gap:11px;padding:13px 18px;background:var(--qte-tx-chrome);border-bottom:1px solid var(--qte-tx-line);z-index:2;}
/* v2.7 — venstre brand-cluster: Q-Text wordmark (kanonisk orange Q-logo fra qtale.no
   + "Text" i samme font som "Tale" i original-logo: Inter 800, letter-spacing -.02em) + tier-badge */
.qte-tx-brand{display:flex;align-items:center;gap:9px;flex-shrink:0;min-width:0;}
.qte-tx-wordmark{display:inline-flex;align-items:center;gap:3px;flex-shrink:0;}
.qte-tx-wordmark svg{width:23px;height:23px;flex-shrink:0;display:block;}
.qte-tx-wm-text{font-family:'Inter',-apple-system,system-ui,sans-serif;font-weight:800;font-size:17px;letter-spacing:-.02em;line-height:1;color:#0f172a;}
.qte-tx-dialog[data-theme="dark"] .qte-tx-wm-text{color:#f1f5f9;}
/* tynn vertikal skille mellom brand-cluster og språk-tittel */
.qte-tx-sep{width:1px;height:20px;background:var(--qte-tx-line);flex-shrink:0;}
.qte-tx-title{margin:0;font-size:15px;font-weight:600;display:flex;align-items:center;gap:8px;min-width:0;}
.qte-tx-title-flag{display:inline-flex;flex-shrink:0;opacity:.85;}
.qte-tx-title-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;}
/* v2.7.1 — modalen er IKKE shadow-DOM-isolert; kundens tema kan ha global h2{color} som lekker
   inn på .qte-tx-title (et <h2>) → bok+språk ble mørk på mørkt tema. Tving farge (book-SVG = currentColor følger). */
.qte-tx-dialog .qte-tx-title,.qte-tx-dialog .qte-tx-title-name{color:#1a1a1a !important;}
.qte-tx-dialog[data-theme="dark"] .qte-tx-title,.qte-tx-dialog[data-theme="dark"] .qte-tx-title-name{color:#f1f5f9 !important;}
@media(prefers-color-scheme:dark){.qte-tx-dialog:not([data-theme="light"]) .qte-tx-title,.qte-tx-dialog:not([data-theme="light"]) .qte-tx-title-name{color:#f1f5f9 !important;}}
/* v2.7 — "nice" tier-badge: per-tier ikon (Access=star, Pro=zap, Enterprise=crown) +
   label i tonet gradient-pille. Q-Text-wordmark eier brandingen; badge viser KUN pakken. */
.qte-tx-tier-badge{display:inline-flex;align-items:center;gap:5px;padding:3px 9px 3px 7px;border-radius:99px;font-size:9.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;line-height:1;flex-shrink:0;white-space:nowrap;border:1px solid transparent;}
.qte-tx-tier-badge svg{width:12px;height:12px;flex-shrink:0;}
.qte-tx-tier-badge[data-tier="access"]    {color:#059669;background:linear-gradient(135deg,rgba(16,185,129,.16),rgba(16,185,129,.05));border-color:rgba(16,185,129,.32);}
.qte-tx-tier-badge[data-tier="pro"]       {color:#2563eb;background:linear-gradient(135deg,rgba(59,130,246,.18),rgba(59,130,246,.06));border-color:rgba(59,130,246,.36);}
.qte-tx-tier-badge[data-tier="enterprise"]{color:#9333ea;background:linear-gradient(135deg,rgba(168,85,247,.20),rgba(168,85,247,.07));border-color:rgba(168,85,247,.40);box-shadow:0 2px 10px rgba(168,85,247,.20);}
.qte-tx-dialog[data-theme="dark"] .qte-tx-tier-badge[data-tier="access"]    {color:#34d399;border-color:rgba(52,211,153,.40);}
.qte-tx-dialog[data-theme="dark"] .qte-tx-tier-badge[data-tier="pro"]       {color:#60a5fa;border-color:rgba(96,165,250,.42);}
.qte-tx-dialog[data-theme="dark"] .qte-tx-tier-badge[data-tier="enterprise"]{color:#c084fc;border-color:rgba(192,132,252,.46);}
@media (prefers-color-scheme:dark){
  .qte-tx-dialog:not([data-theme="light"]) .qte-tx-wm-text{color:#f1f5f9;}
  .qte-tx-dialog:not([data-theme="light"]) .qte-tx-tier-badge[data-tier="access"]    {color:#34d399;border-color:rgba(52,211,153,.40);}
  .qte-tx-dialog:not([data-theme="light"]) .qte-tx-tier-badge[data-tier="pro"]       {color:#60a5fa;border-color:rgba(96,165,250,.42);}
  .qte-tx-dialog:not([data-theme="light"]) .qte-tx-tier-badge[data-tier="enterprise"]{color:#c084fc;border-color:rgba(192,132,252,.46);}
}
.qte-tx-flags{display:flex;gap:4px;flex-wrap:wrap;margin-left:auto;}
/* v2.7.2 — MOBIL: maks lese-plass → ÉN rad i top-bar (v18-stil). Tier-badge droppes
   (ikke behov/plass på mobil), footer-credit (© … AI SERVICE BY QTALE.NO) + Print skjules.
   Q-Text + bok+språk + flagg + lukk på én linje; PDF/Copy/Del/skrift/tema beholdes i footer. */
@media(max-width:767px){
  .qte-tx-brand .qte-tx-tier-badge{display:none;}
  .qte-tx-sep{display:none;}
  .qte-tx-title{display:none;}            /* bok+språk redundant på mobil — aktiv (ringet) flagg viser språket */
  .qte-tx-credit{display:none;}
  .qte-tx-tool[data-tx-action="print"]{display:none;}
}
.qte-tx-flagbtn{width:32px;height:32px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:transparent;border:1px solid transparent;font-size:18px;cursor:pointer;transition:.15s;color:inherit;padding:0;}
.qte-tx-flagbtn:hover{background:color-mix(in srgb, #e85124 8%, transparent);border-color:#e85124;}
.qte-tx-flagbtn[aria-current="true"]{border-color:var(--qte-accent,#e85124);background:color-mix(in srgb, var(--qte-accent,#e85124) 12%, transparent);}
.qte-tx-flagbtn img,.qte-tx-flagbtn svg{width:18px;height:13px;border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,.10);}
.qte-tx-close{width:34px;height:34px;border-radius:50%;background:transparent;border:1px solid rgba(127,127,127,.22);font-size:22px;line-height:1;cursor:pointer;color:inherit;display:inline-flex;align-items:center;justify-content:center;padding:0;flex-shrink:0;transition:.15s;}
.qte-tx-close:hover{border-color:#e85124;color:#e85124;}
.qte-tx-content{flex:1;overflow-y:auto;padding:28px 26px 32px;font-size:var(--qte-tx-fs,17px);line-height:1.68;-webkit-overflow-scrolling:touch;}
@media (min-width:768px){
  .qte-tx-content{padding:32px 44px 36px;}
}
.qte-tx-text p{margin:0 0 1em;}
.qte-tx-text h1,.qte-tx-text h2,.qte-tx-text h3{font-weight:700;line-height:1.3;margin:1.2em 0 .6em;}
.qte-tx-text h1{font-size:1.4em;} .qte-tx-text h2{font-size:1.2em;} .qte-tx-text h3{font-size:1.05em;}
/* v2.7.6 — lenkefarge: ren blå på lyst, #99CCFF på mørkt (lesbar på dark, mobil + desktop). */
.qte-tx-text a{color:#2563eb;text-decoration:underline;text-underline-offset:2px;}
.qte-tx-dialog[data-theme="dark"] .qte-tx-text a{color:#99CCFF;}
@media (prefers-color-scheme: dark){.qte-tx-dialog:not([data-theme="light"]) .qte-tx-text a{color:#99CCFF;}}
/* v2.6.9 — credit-header (tittel + permalink + linje) før artikkel og credit-footer
   (linje + forfatter + dato) etter artikkel. Juridisk nødvendig kilde-attribusjon. */
.qte-tx-credit-header{margin:0 0 1.6em;padding:0 0 1.1em;border-bottom:1px solid var(--qte-tx-line,rgba(127,127,127,.18));}
.qte-tx-credit-title{font-size:1.5em;font-weight:800;line-height:1.22;margin:0 0 .35em;color:inherit;letter-spacing:-.01em;}
.qte-tx-credit-source{display:block;font-size:.78em;color:inherit;opacity:.55;text-decoration:none;font-family:'JetBrains Mono','SF Mono',Consolas,monospace;word-break:break-all;transition:opacity .15s,color .15s;}
.qte-tx-credit-source:hover{opacity:.95;color:var(--qte-accent,#e85124);}
.qte-tx-credit-footer{margin:1.8em 0 0;padding:1.1em 0 0;border-top:1px solid var(--qte-tx-line,rgba(127,127,127,.18));font-size:.85em;line-height:1.55;}
.qte-tx-credit-author{font-weight:700;color:inherit;}
.qte-tx-credit-role{opacity:.7;font-style:italic;margin:.1em 0 .35em;}
.qte-tx-credit-date{opacity:.55;font-family:'JetBrains Mono','SF Mono',Consolas,monospace;font-size:.86em;letter-spacing:.02em;}
.qte-tx-loading{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:48px 16px;gap:14px;opacity:.7;}
.qte-tx-loading[hidden]{display:none;} /* class-spesifisitet overrider [hidden]-default — explisitt null'er ut display:flex */
.qte-tx-loading svg{width:36px;height:36px;animation:qte-tx-spin 1s linear infinite;}
.qte-tx-loading-label{font-size:13px;font-weight:500;}
@keyframes qte-tx-spin{to{transform:rotate(360deg);}}
.qte-tx-footer{position:sticky;bottom:0;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;background:var(--qte-tx-chrome);border-top:1px solid var(--qte-tx-line);z-index:2;flex-wrap:wrap;}
/* v2.7.3 — mobil-gester: «til toppen»-FAB + snapback-transition for drag-ned-for-å-lukke. */
.qte-tx-totop{position:absolute;right:16px;bottom:72px;width:42px;height:42px;border-radius:50%;border:none;display:none;align-items:center;justify-content:center;cursor:pointer;z-index:4;background:var(--qte-accent,#e85124);color:#fff;box-shadow:0 4px 16px rgba(0,0,0,.32);opacity:0;transform:translateY(8px);transition:opacity .2s ease,transform .2s ease;-webkit-tap-highlight-color:transparent;}
.qte-tx-totop svg{width:20px;height:20px;display:block;}
.qte-tx-totop.is-visible{opacity:.96;transform:translateY(0);}
@media(max-width:767px){.qte-tx-totop{display:flex;}}
.qte-tx-dialog.qte-tx-snapback{transition:transform .26s cubic-bezier(.22,1,.36,1);}
/* v2.6.8 — diskret credit-merke i footer (venstre). Liten cool monospace,
   nedtonet til 50% opacity, klikkbar lenke til qtale.no. */
/* v2.6.13 — credit-merke ALL CAPS m/Q-Tale orange på hover uavhengig av kundens
   accent. Det er VÅRT brand — kundens accent skal ikke vinne over Q-Tale-identiteten
   på vår signatur. Letter-spacing bumpet for å lese ALL CAPS optisk balansert. */
.qte-tx-credit{font-family:'JetBrains Mono','SF Mono',Consolas,monospace;font-size:10.5px;font-weight:500;letter-spacing:.1em;text-transform:uppercase;opacity:.5;color:inherit;text-decoration:none;transition:opacity .15s,color .15s;white-space:nowrap;flex-shrink:0;}
.qte-tx-credit:hover{opacity:.95;color:#e85124;}
.qte-tx-credit b{font-weight:700;letter-spacing:.12em;}
.qte-tx-tools{display:flex;gap:6px;flex-wrap:wrap;align-items:center;}
/* v2.6.11 — default ikon-farge bruker NÅ player-accent (samme system som spilleren),
   ikke modal text-color. Matcher accent_dark fra player-config. Fallback til Q-Tale orange. */
.qte-tx-tool{width:36px;height:36px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:transparent;border:1px solid rgba(127,127,127,.22);font-size:13px;font-weight:700;cursor:pointer;color:var(--qte-accent,#e85124);transition:.15s;padding:0;}
/* v2.7.5 — hover = ALLTID Q-Text orange (#e85124), uavhengig av kundens accent + tema.
   Trygt: orange er lesbar på både lyst og mørkt, og det er Q-Text sin egen farge. */
.qte-tx-tool:hover{color:#e85124;border-color:#e85124;background:color-mix(in srgb, #e85124 8%, transparent);filter:drop-shadow(0 0 6px color-mix(in srgb, #e85124 35%, transparent));}
.qte-tx-tool:active{transform:scale(.92);}
.qte-tx-tool svg{width:16px;height:16px;}
.qte-tx-tool.is-primary{background:var(--qte-accent,#e85124);border-color:var(--qte-accent,#e85124);color:#fff;}
/* v2.5.1 — flash-overlay (bevarer SVG, viser ✓ midlertidig) */
.qte-tx-tool.qte-tx-tool-ok{color:#22c55e !important;border-color:#22c55e !important;position:relative;}
.qte-tx-tool.qte-tx-tool-ok svg{opacity:0;}
.qte-tx-tool.qte-tx-tool-ok::after{content:attr(data-flash);position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;color:#22c55e;}
.qte-tx-tool.is-primary:hover{filter:brightness(1.08) drop-shadow(0 0 8px color-mix(in srgb, var(--qte-accent,#e85124) 45%, transparent));}
/* v2.6.8 — header/footer border + tool/close border arvet via --qte-tx-line varianter.
   Tool og close trenger fortsatt litt sterkere border for separasjon mot chrome-bg. */
.qte-tx-dialog[data-theme="dark"] .qte-tx-tool,
.qte-tx-dialog[data-theme="dark"] .qte-tx-close{border-color:rgba(255,255,255,.14);}
/* v2.7.6 — mørkt tema: ALLE verktøy-ikoner default NØYTRAL hvit (trygt uansett kundens accent);
   FAB «til toppen» beholder accent (egen regel). Hover = Q-Text orange (farge + border). */
.qte-tx-dialog[data-theme="dark"] .qte-tx-tool{color:rgba(255,255,255,.82);}
.qte-tx-dialog[data-theme="dark"] .qte-tx-tool:hover,
.qte-tx-dialog[data-theme="dark"] .qte-tx-close:hover{color:#e85124;border-color:#e85124;}
@media (prefers-color-scheme: dark){
  .qte-tx-dialog:not([data-theme="light"]) .qte-tx-tool,
  .qte-tx-dialog:not([data-theme="light"]) .qte-tx-close{border-color:rgba(255,255,255,.14);}
  .qte-tx-dialog:not([data-theme="light"]) .qte-tx-tool{color:rgba(255,255,255,.82);}
  .qte-tx-dialog:not([data-theme="light"]) .qte-tx-tool:hover,
  .qte-tx-dialog:not([data-theme="light"]) .qte-tx-close:hover{color:#e85124;border-color:#e85124;}
}
/* v2.5 Fase 4 — Progress-bar (PDF-gen overlay) */
.qte-tx-progress{position:absolute;left:0;right:0;top:0;height:3px;background:rgba(127,127,127,.12);overflow:hidden;z-index:5;pointer-events:none;opacity:0;transition:opacity .18s ease;}
.qte-tx-progress.is-on{opacity:1;}
.qte-tx-progress-fill{position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(90deg,var(--qte-accent,#e85124),color-mix(in srgb, var(--qte-accent,#e85124) 65%, white));transition:width .25s cubic-bezier(.22,1,.36,1);box-shadow:0 0 8px color-mix(in srgb, var(--qte-accent,#e85124) 55%, transparent);}
.qte-tx-progress.is-indeterminate .qte-tx-progress-fill{width:30% !important;animation:qte-tx-pi 1.1s linear infinite;}
@keyframes qte-tx-pi{0%{transform:translateX(-100%);}100%{transform:translateX(380%);}}
.qte-tx-toast{position:absolute;left:50%;top:14px;transform:translateX(-50%);padding:8px 14px;background:rgba(15,15,26,.92);color:#fff;border-radius:99px;font-size:12px;font-weight:600;letter-spacing:.02em;z-index:6;pointer-events:none;opacity:0;transition:opacity .18s ease;}
.qte-tx-toast.is-on{opacity:1;}
.qte-tx-toast[data-kind="error"]{background:#b91c1c;}
.qte-tx-toast[data-kind="ok"]{background:#15803d;}

/* v2.9.1 — utility-bar-Print: ren artikkel skrives ut fra samme side (ingen ny fane). */
#qte-print-root{display:none;}
@media print{
  html.qte-printing body > *:not(#qte-print-root){display:none !important;}
  html.qte-printing, html.qte-printing body{background:#fff !important;margin:0 !important;padding:0 !important;}
  html.qte-printing #qte-print-root{display:block !important;color:#15171a;font-family:Georgia,"Times New Roman",serif;line-height:1.62;font-size:12pt;}
  #qte-print-root *{box-sizing:border-box;}
  #qte-print-root .qt-head{border-bottom:2px solid var(--qt-accent,#2F6697);padding-bottom:14px;margin-bottom:26px;}
  #qte-print-root .qt-title{font-size:1.85rem;line-height:1.2;margin:0 0 8px;font-weight:700;color:#15171a;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;}
  #qte-print-root .qt-src{font-size:.8rem;color:#5b6470;word-break:break-all;font-family:-apple-system,Segoe UI,Roboto,sans-serif;}
  #qte-print-root .qt-body{font-size:1.02rem;}
  #qte-print-root .qt-body h1,#qte-print-root .qt-body h2,#qte-print-root .qt-body h3{font-family:-apple-system,Segoe UI,Roboto,sans-serif;line-height:1.25;}
  #qte-print-root .qt-body img{max-width:100%;height:auto;}
  #qte-print-root a{color:#15171a;text-decoration:none;}
  #qte-print-root .qt-foot{margin-top:34px;padding-top:16px;border-top:1px solid #d9dde2;font-family:-apple-system,Segoe UI,Roboto,sans-serif;font-size:.82rem;color:#5b6470;}
  #qte-print-root .qt-author{font-weight:600;color:#2a2f36;}
  #qte-print-root .qt-brand{margin-top:10px;font-size:.72rem;color:#8a929c;text-transform:uppercase;letter-spacing:.05em;}
}

@media print{
  /* Isoler KUN når Q-Text-modalen er åpen (body.qte-tx-open). Uten gating ble
     ALL window.print() (f.eks. utility-bar-Print med modal LUKKET) blank fordi
     hele siden ble skjult. Visibility-mønster → virker uansett DOM-nesting
     (body-barn på WP eller nestet i embed-div på statisk side). */
  body.qte-tx-open *{visibility:hidden !important;}
  body.qte-tx-open .qte-tx-modal,body.qte-tx-open .qte-tx-modal *{visibility:visible !important;}
  body.qte-tx-open .qte-tx-modal,body.qte-tx-open .qte-tx-dialog{position:absolute !important;left:0 !important;top:0 !important;width:100% !important;height:auto !important;box-shadow:none !important;animation:none !important;background:#fff !important;}
  body.qte-tx-open .qte-tx-backdrop,body.qte-tx-open .qte-tx-header,body.qte-tx-open .qte-tx-footer,body.qte-tx-open .qte-tx-progress,body.qte-tx-open .qte-tx-toast{display:none !important;}
  body.qte-tx-open .qte-tx-content{padding:0 !important;overflow:visible !important;color:#000 !important;background:#fff !important;}
}
`;

  // ────────────────────────────────────────────────────────────────
  // Localized labels — shown above the sub-line. Updates on lang-switch.
  // ────────────────────────────────────────────────────────────────
  const LABEL_I18N = {
    no: { main: 'Opplest artikkel',       sub: 'Velg språk og stemme' },
    sv: { main: 'Uppläst artikel',         sub: 'Välj språk och röst' },
    da: { main: 'Oplæst artikel',          sub: 'Vælg sprog og stemme' },
    fi: { main: 'Luettu artikkeli',        sub: 'Valitse kieli ja ääni' },
    en: { main: 'Read article',            sub: 'Choose language and voice' },
    de: { main: 'Vorgelesener Artikel',    sub: 'Sprache und Stimme wählen' },
    fr: { main: 'Article lu',              sub: 'Choisissez la langue et la voix' },
    es: { main: 'Artículo leído',          sub: 'Elija idioma y voz' },
    it: { main: 'Articolo letto',          sub: 'Scegli lingua e voce' },
    nl: { main: 'Voorgelezen artikel',     sub: 'Kies taal en stem' },
    pl: { main: 'Przeczytany artykuł',     sub: 'Wybierz język i głos' },
    pt: { main: 'Artigo lido',             sub: 'Escolha idioma e voz' },
    is: { main: 'Lesin grein',             sub: 'Veldu tungumál og rödd' },
    fo: { main: 'Lisin grein',             sub: 'Vel mál og rødd' },
    se: { main: 'Lohkojuvvon artihkal',    sub: 'Vállje giela ja jiena' },
  };

  // Language metadata (endonyms + ISO for flag-icons CDN)
  const LANG_META = {
    no:{name:'Norsk',iso:'no'},      se:{name:'Sámegiella',iso:'se'},
    sv:{name:'Svenska',iso:'se'},    da:{name:'Dansk',iso:'dk'},
    fi:{name:'Suomi',iso:'fi'},      en:{name:'English',iso:'gb'},
    de:{name:'Deutsch',iso:'de'},    fr:{name:'Français',iso:'fr'},
    es:{name:'Español',iso:'es'},    it:{name:'Italiano',iso:'it'},
    nl:{name:'Nederlands',iso:'nl'}, pl:{name:'Polski',iso:'pl'},
    pt:{name:'Português',iso:'pt'},  is:{name:'Íslenska',iso:'is'},
    fo:{name:'Føroyskt',iso:'fo'},   lt:{name:'Lietuvių',iso:'lt'},
    lv:{name:'Latviešu',iso:'lv'},   uk:{name:'Українська',iso:'ua'},
    ro:{name:'Română',iso:'ro'},     cs:{name:'Čeština',iso:'cz'},
    sk:{name:'Slovenčina',iso:'sk'}, sl:{name:'Slovenščina',iso:'si'},
    hu:{name:'Magyar',iso:'hu'},     bg:{name:'Български',iso:'bg'},
    tr:{name:'Türkçe',iso:'tr'},     el:{name:'Ελληνικά',iso:'gr'},
    'pt-br':{name:'Português (BR)',iso:'br'},
    et:{name:'Eesti',iso:'ee'},
    ru:{name:'Русский',iso:'ru'},
    hr:{name:'Hrvatski',iso:'hr'},
    bs:{name:'Bosanski',iso:'ba'},
    sq:{name:'Shqip',iso:'al'},
    mk:{name:'Македонски',iso:'mk'},
    mt:{name:'Malti',iso:'mt'},
    ga:{name:'Gaeilge',iso:'ie'},
    cy:{name:'Cymraeg',iso:'gb-wls'},
    ca:{name:'Català',iso:'es-ct'},
    ka:{name:'ქართული',iso:'ge'},
    hy:{name:'Հայերեն',iso:'am'},
    az:{name:'Azərbaycan',iso:'az'},
    kk:{name:'Қазақ',iso:'kz'},
    uz:{name:'Oʻzbek',iso:'uz'},
    mn:{name:'Монгол',iso:'mn'},
    ar:{name:'العربية',iso:'sa'},
    fa:{name:'فارسی',iso:'ir'},
    he:{name:'עברית',iso:'il'},
    ur:{name:'اردو',iso:'pk'},
    ps:{name:'پښتو',iso:'af'},
    so:{name:'Soomaali',iso:'so'},
    am:{name:'አማርኛ',iso:'et'},
    sw:{name:'Kiswahili',iso:'ke'},
    af:{name:'Afrikaans',iso:'za'},
    hi:{name:'हिन्दी',iso:'in'},
    bn:{name:'বাংলা',iso:'bd'},
    ne:{name:'नेपाली',iso:'np'},
    si:{name:'සිංහල',iso:'lk'},
    vi:{name:'Tiếng Việt',iso:'vn'},
    th:{name:'ไทย',iso:'th'},
    fil:{name:'Filipino',iso:'ph'},
    id:{name:'Bahasa Indonesia',iso:'id'},
    ms:{name:'Bahasa Melayu',iso:'my'},
    km:{name:'ខ្មែរ',iso:'kh'},
    lo:{name:'ລາວ',iso:'la'},
    my:{name:'မြန်မာ',iso:'mm'},
    zh:{name:'中文',iso:'cn'},
    ja:{name:'日本語',iso:'jp'},
    ko:{name:'한국어',iso:'kr'},
  };

  const ENGINE_SHORT = { azure:'Azure', voxtral:'Voxtral', kokoro:'Kokoro', piper:'Piper' };
  const ENGINE_ORDER = ['azure','voxtral','kokoro','piper'];

  // Sami flag — culturally precise, inline SVG
  const SAMI_FLAG_SVG =
    '<svg viewBox="0 0 20 14" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none">'
    + '<rect width="20" height="14" fill="#003F87"/>'
    + '<rect x="10" width="10" height="14" fill="#C8202F"/>'
    + '<circle cx="10" cy="7" r="4.2" fill="#FFCD00"/>'
    + '<path d="M10 2.8 A 4.2 4.2 0 0 1 10 11.2 Z" fill="#C8202F"/>'
    + '</svg>';

  function flagHTML(langCode){
    if (langCode === 'se') return SAMI_FLAG_SVG;
    const m = LANG_META[langCode];
    if (!m) return '';
    return `<img src="${FLAG_BASE}${m.iso}.svg" alt="${m.name}" loading="lazy">`;
  }

  // ────────────────────────────────────────────────────────────────
  // Glyphs — play-symbol per design.play_type (matches designer glyphFor)
  // ────────────────────────────────────────────────────────────────
  const Q_SVG =
    '<svg viewBox="0 0 100 100" fill="none" aria-hidden="true">'
    + '<g transform="translate(50 50) rotate(150)">'
    + '<path d="M 22 -38 A 44 44 0 1 1 -22 -38" stroke="currentColor" stroke-width="13" fill="none" stroke-linecap="round"/>'
    + '<line x1="0" y1="-20" x2="0" y2="-58" stroke="currentColor" stroke-width="13" stroke-linecap="round"/>'
    + '</g></svg>';
  const PAUSE_GLYPH =
    '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">'
    + '<rect x="3.5" y="2.5" width="3" height="11" rx="1"/><rect x="9.5" y="2.5" width="3" height="11" rx="1"/></svg>';

  function glyphFor(type){
    if (type === 'chevron')      return '›';
    if (type === 'chevron-bold') return '❯';
    if (type === 'q')            return Q_SVG;
    return '▶'; // triangle (default)
  }

  const GENDER_SVG = {
    male:  '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="14" r="5"/><line x1="19" y1="5" x2="13.6" y2="10.4"/><polyline points="14 5 19 5 19 10"/></svg>',
    female:'<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="5"/><line x1="12" y1="14" x2="12" y2="22"/><line x1="9" y1="19" x2="15" y2="19"/></svg>',
  };
  const CHEV_SVG = '<svg viewBox="0 0 16 16" width="10" height="10" class="qte-chev" aria-hidden="true"><path d="M3 6l5 5 5-5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const DOWNLOAD_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
  // Utility-bar icons (CARD-addon) — currentColor, accent-style via CSS
  const PRINT_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>';
  const PDFFILE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>';
  const SHARE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.6" y1="13.5" x2="15.4" y2="17.5"/><line x1="15.4" y1="6.5" x2="8.6" y2="10.5"/></svg>';
  // v2.5.1 — Book/Les SVG (open book) — erstatter 📖 emoji (system-policy: kun SVG i UI)
  const BOOK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4h6a3 3 0 0 1 3 3v13a2.5 2.5 0 0 0-2.5-2.5H2z"/><path d="M22 4h-6a3 3 0 0 0-3 3v13a2.5 2.5 0 0 1 2.5-2.5H22z"/></svg>';
  // v2.7 — Q-Text wordmark: kanonisk qtale.no-logo Q (orange #e85124, rotert 150°) — IKKE currentColor,
  // Q-en eier sin brand-farge. "Text" rendres som tekst i Inter 800 (samme som "Tale" i original-logo).
  const QWORD_SVG = '<svg viewBox="0 0 100 100" aria-hidden="true"><g transform="translate(50 50) rotate(150)"><path d="M 22 -38 A 44 44 0 1 1 -22 -38" stroke="#e85124" stroke-width="13" fill="none" stroke-linecap="round"/><line x1="0" y1="-20" x2="0" y2="-58" stroke="#e85124" stroke-width="13" stroke-linecap="round"/></g></svg>';
  // v2.7 — tier-ikoner (fill:currentColor → arver tier-fargen): Access=star, Pro=zap, Enterprise=crown
  const TIER_STAR_SVG  = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.4l2.7 6.5 7 .5-5.4 4.5 1.7 6.8L12 17.4 5.9 21.2l1.7-6.8L2.3 9.4l7-.5z"/></svg>';
  const TIER_ZAP_SVG   = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2L4 14h6l-1 8 9-12h-6z"/></svg>';
  const TIER_CROWN_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 7l4.2 3.6L12 4l4.8 6.6L21 7l-1.6 11.5H4.6z"/></svg>';
  // v2.5.1 — Modal-toolbar SVG-er (erstatter 📋 📄 🖨 ↗ 🌓 emoji — system-policy: kun SVG i UI)
  const COPY_SVG  = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const THEME_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3v18" fill="currentColor"/><path d="M12 3a9 9 0 0 1 0 18" fill="currentColor" stroke="none"/></svg>';
  // Plugin kan overstyre via window.QTE_TX_I18N for kunde-lokalisering uten å laste større bundle.
  // v2.6.12 — tooltip nevner NÅ Q-Tools (skrift/print/PDF/kopier/del/tema) som er med
   // i samme modal. Selger feature-bredden på hover, ikke bare "Les"-aspektet.
  const TX_I18N = (typeof window !== 'undefined' && window.QTE_TX_I18N) || { les: 'Les', aria: 'Q-Text: Les oversatt artikkel + Q-Tools' };

  // ────────────────────────────────────────────────────────────────
  // Helpers
  // ────────────────────────────────────────────────────────────────
  function formatTime(s){
    if (!isFinite(s) || s < 0) return '0:00';
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  function escapeHtml(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  }

  // shape → border-radius (matches designer shapeToRadius)
  function shapeToRadius(shape, size){
    if (shape === 'square') return '0';
    if (shape === 'r-sm')   return '8px';
    if (shape === 'r-md')   return '12px';
    if (shape === 'r-max')  return Math.round((size || 56) / 2) + 'px';
    return '12px';
  }

  // Luminance-based label colours (matches designer lines 410-422)
  function colorsForBg(hex){
    let r = 13, g = 17, b = 23;
    if (/^#?[0-9a-fA-F]{6}$/.test(hex || '')){
      const h = hex.replace('#','');
      r = parseInt(h.slice(0,2),16); g = parseInt(h.slice(2,4),16); b = parseInt(h.slice(4,6),16);
    }
    const lum = (0.299*r + 0.587*g + 0.114*b) / 255;
    const light = lum > 0.6;
    return {
      main:  light ? 'rgba(15,23,42,.92)' : 'rgba(255,255,255,.95)',
      sub:   light ? 'rgba(15,23,42,.55)' : 'rgba(255,255,255,.55)',
      time:  light ? 'rgba(15,23,42,.55)' : 'rgba(255,255,255,.55)',
      timeBg:light ? 'rgba(15,23,42,.06)' : 'rgba(255,255,255,.10)',
      light,
    };
  }

  function injectCSS(){
    if (document.getElementById('qte-css')) return;
    const style = document.createElement('style');
    style.id = 'qte-css';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  // ────────────────────────────────────────────────────────────────
  // Player class
  // ────────────────────────────────────────────────────────────────
  // Lazy shared AudioContext (created on first play — autoplay policy).
  let SHARED_CTX = null;
  function getAudioCtx(){
    try {
      if (SHARED_CTX) return SHARED_CTX;
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      SHARED_CTX = new C();
      return SHARED_CTX;
    } catch(_){ return null; }
  }

  function QtaleEmbedPlayer(root){
    this.root  = root;
    this.audio = new Audio();
    this.audio.crossOrigin = 'anonymous';   // required for the Web Audio analyser (audio is served CORS *)
    this.audio.preload = 'none';   // nothing is fetched until the reader presses play
    // Cross-browser pitch preservation when playbackRate != 1 (Spotify-like)
    this.audio.preservesPitch = true;
    this.audio.mozPreservesPitch = true;
    this.audio.webkitPreservesPitch = true;
    this._analyser = null; this._analyserData = null; this._rafId = null;

    let cfg = {};
    try { cfg = JSON.parse(root.dataset.config || '{}'); } catch(_) { cfg = {}; }
    // v2.8 — Per-enhet override (3 nivåer): rå config = desktop-base + device-diffs.
    // _resolveCfg() fletter riktig device-config etter viewport; kalles på nytt ved
    // bryte-punkt-kryssing (re-render-lytter nederst i konstruktøren).
    this._rawCfg = cfg;
    this.cfg = this._resolveCfg();

    // Source language + active langs (source always first)
    this.sourceLang = (root.dataset.sourceLang || cfg.source_language || 'no').toLowerCase();
    const langs = (cfg.translate_on !== false && cfg.translate_langs && cfg.translate_langs.length)
                ? cfg.translate_langs : [this.sourceLang];
    this.langs = [this.sourceLang].concat(langs.filter(l => l !== this.sourceLang));

    // Voice/gender selection — set BEFORE building the audio map (the map's
    // shape depends on usesGender). Fixes the v2.1.x ordering bug where the
    // gendered data-audio-<lang>-male/-female attrs were never read at init.
    this.usesGender   = (cfg.voice_gender === 'picker');
    this.currentLang  = this.sourceLang;
    this.currentVoice = this.usesGender ? 'male' : (cfg.voice_gender || 'female');

    // Playback-speed control (speed_control: 'slider' | 'toggle' | off). Remembers
    // the reader's chosen rate per origin (localStorage), like Spotify.
    this._speedSteps = [0.75, 0.85, 1, 1.1, 1.25];   // toggle-hakk (user 2026-05-28: maks 1.25×)
    this.speedMode = (cfg.speed_control === 'slider' || cfg.speed_control === 'toggle') ? cfg.speed_control : 'off';
    let _savedRate = 1;
    try { _savedRate = parseFloat(localStorage.getItem('qte-speed')) || 1; } catch(_){}
    this.playRate = Math.min(1.25, Math.max(0.75, _savedRate));   // spekter 0.75–1.25× (user 2026-05-28)
    if (this.speedMode === 'toggle') {   // snap til nærmeste hakk (rydder gammel localStorage 1.5/2×)
      const _st = this._speedSteps;
      let _i = _st.indexOf(this.playRate);
      if (_i === -1) _i = _st.reduce((b, s, idx) => Math.abs(s - this.playRate) < Math.abs(_st[b] - this.playRate) ? idx : b, 0);
      this.playRate = _st[_i];
    }
    this.audio.playbackRate = this.playRate;

    // Volume control (volume_control: 'slider' | 'toggle' | 'mute' | off). audio.volume
    // is a no-op on iOS (hardware-only) but audio.muted works everywhere. localStorage-persisted.
    this._volSteps = [1, 0.66, 0.33];   // toggle cycles 100/66/33 %
    this.muteOn  = !!cfg.mute || cfg.volume_control === 'mute';   // egen mute-knapp (migrasjon fra gammel mute-modus)
    this.volMode = (cfg.volume_control === 'slider' || cfg.volume_control === 'toggle') ? cfg.volume_control : 'off';
    let _savedVol = 1, _savedMuted = false;
    try { var _v = parseFloat(localStorage.getItem('qte-volume')); if (!isNaN(_v)) _savedVol = _v;
          _savedMuted = localStorage.getItem('qte-muted') === '1'; } catch(_){}
    this.volume = Math.min(1, Math.max(0, _savedVol));
    this.muted  = this.muteOn ? !!_savedMuted : false;   // kan ikke være dempet uten mute-knapp
    this.audio.volume = this.volume;
    this.audio.muted  = this.muted;

    // Build audio URL map (single: lang→url; gendered: lang→{male,female})
    this.audioByLang = {};
    this.langs.forEach(l => {
      if (this.usesGender){
        const male   = root.getAttribute('data-audio-' + l + '-male');
        const female = root.getAttribute('data-audio-' + l + '-female');
        if (male || female) this.audioByLang[l] = { male, female };
      } else {
        const url = root.getAttribute('data-audio-' + l);
        if (url) this.audioByLang[l] = url;
      }
    });

    this.pollUrl = root.dataset.pollUrl || '';

    this._creditOn = !!(cfg.credit || String(cfg.tts_tier || '').toLowerCase() === 'free');
    this._render();
    this._bindAudio();
    this._fitLayout();          // v2.9 — Bar som ikke får plass i beholderen → kompakt Card (synkront, før paint)
    this._observeContainer();
    this._maybeCredit();

    const srcUrl = this._currentUrl();
    if (srcUrl){
      this.audio.src = srcUrl;
    }
    // v2.9.3: no warm-up on hover/touch/focus. The audio host is contacted only when the
    // reader presses play (or download); the duration appears once playback starts.
    // v2.4: do NOT poll/generate on load. TTS is triggered only when a reader
    // actually clicks play/download (or switches lang/voice) — see _bindControls.
    // This means page renders + cache-preload crawlers (e.g. WP Rocket Preload)
    // never trigger generation; only real listens do. Uncached articles simply
    // show a normal play button until pressed.

    // v2.8 — Re-render + re-merge ved kryssing av ENHETS-brytepunktene (≤480 + ≤1024):
    // fanger live rotasjon OG designer-iframe-resize. Re-fletter riktig device-config
    // (mobil/tablet/desktop) fra rå data-config, så Auto-Card + per-enhet-override slår
    // inn/ut korrekt. _render re-binder UI selv; audio-bindinger (på this.audio) består.
    // Selv-rydder begge lyttere når spilleren er fjernet fra DOM (designer re-mount).
    try {
      if (window.matchMedia) {
        const _self = this;
        const _mqls = [ window.matchMedia('(max-width: 480px)'),
                        window.matchMedia('(max-width: 1024px)') ];
        const _detach = function(){
          _mqls.forEach(function(mq){
            if (mq.removeEventListener) mq.removeEventListener('change', _onBp);
            else if (mq.removeListener) mq.removeListener(_onBp);
          });
        };
        const _onBp = function(){
          if (!_self.root || !_self.root.isConnected) { _detach(); return; }
          _self._rerender(true);                                 // re-flett device-config for ny viewport
          _self._fitLayout();
        };
        _mqls.forEach(function(mq){
          if (mq.addEventListener) mq.addEventListener('change', _onBp);
          else if (mq.addListener) mq.addListener(_onBp);
        });
      }
    } catch(_){}
  }

  // v2.8 — Bestem hvilken enhet vi rendrer for. Designer-preview kan TVINGE enhet via
  // data-preview-device (frikoblet fra iframe-bredde — så desktop-preview ≠ tablet-merge).
  // Live: utled fra viewport. Brytepunkt: Mobil ≤480 · Nettbrett 481–1024 · Skjerm >1024.
  QtaleEmbedPlayer.prototype._device = function(){ return this._dev || 'desktop'; };
  QtaleEmbedPlayer.prototype._maybeCredit = function(){
    if (this._creditOn || this._creditChecked) return;
    if (String(ASSETS.credit_lookup) === '0' || !API_BASE) return;   // v2.9.1: the plugin already told us the plan (cfg.tts_tier) — no lookup
    let slug = '';
    const scan = (u) => { const m = typeof u === 'string' && u.match(/\/audio\/([a-z0-9-]+)\//i); if (m && !slug) slug = m[1].toLowerCase(); };
    Object.keys(this.audioByLang || {}).forEach(l => {
      const e = this.audioByLang[l];
      if (typeof e === 'string') scan(e); else if (e) Object.keys(e).forEach(g => scan(e[g]));
    });
    if (!slug) return;
    this._creditChecked = true;
    if (!CREDIT_CACHE[slug]){
      CREDIT_CACHE[slug] = fetch(API_BASE + '/api/public/credit/' + encodeURIComponent(slug), { credentials: 'omit' })
        .then(r => r.ok ? r.json() : null).then(j => !!(j && j.credit)).catch(() => false);
    }
    CREDIT_CACHE[slug].then(on => {
      if (!on || this._creditOn) return;
      this._creditOn = true;
      if (!this.root.querySelector('.qte-credit')) this.root.insertAdjacentHTML('beforeend', CREDIT_HTML);
    });
  };

  // v2.9 — data-layout="auto|bar|card" på host-elementet (kunden styrer selv; default auto).
  QtaleEmbedPlayer.prototype._layoutMode = function(){
    const v = ((this.root && this.root.getAttribute('data-layout')) || 'auto').toLowerCase();
    return (v === 'bar' || v === 'card') ? v : 'auto';
  };

  // v2.9 — Re-render som bevarer avspillingstilstand (brytepunkt, container-tilpasning).
  QtaleEmbedPlayer.prototype._rerender = function(remerge){
    if (remerge) this.cfg = this._resolveCfg();
    const wasPlaying = !this.audio.paused;
    this._render();
    if (this._els) {
      if (wasPlaying) {                                          // gjenopprett spille-visning etter DOM-rebuild
        if (this._els.glyph) this._els.glyph.innerHTML = PAUSE_GLYPH;
        this.root.classList.add('is-playing');
      }
      if (this._els.dur && isFinite(this.audio.duration)) this._els.dur.textContent = formatTime(this.audio.duration);
    }
  };

  // v2.9 — Container-tilpasning (gravsteinbutikken 4.11.2026): layout velges etter BEHOLDERENS
  // bredde, ikke bare skjermbredden. En Bar er ~640 px med verktøylinje; på nettbrett, telefon på
  // tvers (481–1024 px) og i smale spalter stakk den ut av innholdet. Måles synkront rett etter
  // render (før paint → ingen blink): Bar bredere enn forelderen → kompakt Card (.qte-compact).
  // ResizeObserver på forelderen går tilbake til Bar når det blir plass. Aldri mens den spiller —
  // byttet utsettes til pause/ended. ≤480-regelen (mobil) gjelder i tillegg som før.
  // Skrus av med data-layout="bar|card" og i designer-preview (data-preview-device).
  QtaleEmbedPlayer.prototype._fitLayout = function(){
    const root = this.root, parent = root && root.parentElement;
    if (!parent || !root.isConnected) return;
    if (this._layoutMode() !== 'auto' || root.hasAttribute('data-preview-device')) return;
    if (this._dev === 'mobile' || (this.cfg && this.cfg.layout === 'card')) { this._fitCard = false; return; }
    if (!this.audio.paused) { this._fitPending = true; return; }
    this._fitPending = false;
    let avail = parent.clientWidth;
    try {
      const cs = getComputedStyle(parent);
      avail -= (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    } catch(_){}
    if (!(avail > 0)) return;
    const measure = () => root.offsetWidth;                      // Bar: min-width:max-content → innholdsbredden
    if (!this._fitCard) {
      const need = measure();
      if (need > avail + 1) { this._fitCard = true; this._fitNeed = need; this._rerender(false); }
    } else if (avail >= (this._fitNeed || 0)) {
      this._fitCard = false; this._rerender(false);              // prøv Bar igjen …
      const need = measure();
      if (need > avail + 1) { this._fitCard = true; this._fitNeed = need; this._rerender(false); }  // … fikk ikke plass likevel
    }
  };

  QtaleEmbedPlayer.prototype._observeContainer = function(){
    const self = this; let raf = null;
    const tick = function(){
      if (!self.root || !self.root.isConnected) { try { if (self._ro) self._ro.disconnect(); } catch(_){} return; }
      if (raf) return;
      raf = requestAnimationFrame(function(){ raf = null; self._fitLayout(); });
    };
    try {
      if (typeof ResizeObserver === 'function' && this.root.parentElement) {
        this._ro = new ResizeObserver(tick);
        this._ro.observe(this.root.parentElement);
      } else {
        window.addEventListener('resize', tick);
      }
    } catch(_){}
  };

  QtaleEmbedPlayer.prototype._resolveCfg = function(){
    const raw = this._rawCfg || {};
    let dev = (this.root && this.root.getAttribute('data-preview-device')) || '';
    if (!dev) {
      try {
        if (window.matchMedia && window.matchMedia('(max-width: 480px)').matches) dev = 'mobile';
        else if (window.matchMedia && window.matchMedia('(min-width: 481px) and (max-width: 1024px)').matches) dev = 'tablet';
        else dev = 'desktop';
      } catch(_) { dev = 'desktop'; }
    }
    this._dev = dev;
    // v2.6.24 — Per-enhet width/height ALLTID applisert hvis lagret i tablet_config/mobile_config
    // (uavhengig av tablet_override/mobile_override). Resten av sub-cfg KUN ved override=true.
    // Dette lar designeren ha 3 forskjellige bredder/høyder uten å aktivere «Egen design» for
    // alt det andre. Hvis override er på, smeltes alt sammen som før.
    const sub = (dev === 'tablet') ? raw.tablet_config : (dev === 'mobile') ? raw.mobile_config : null;
    const override = (dev === 'tablet') ? raw.tablet_override : (dev === 'mobile') ? raw.mobile_override : false;
    if (sub && typeof sub === 'object') {
      if (override) return Object.assign({}, raw, sub);
      // Ikke override: trekk kun ut dims (width/height) fra sub
      const dimsOnly = {};
      if (sub.width  != null) dimsOnly.width  = sub.width;
      if (sub.height != null) dimsOnly.height = sub.height;
      return Object.assign({}, raw, dimsOnly);
    }
    return Object.assign({}, raw);
  };

  // Audio URL for the current lang+voice
  QtaleEmbedPlayer.prototype._currentUrl = function(){
    const entry = this.audioByLang[this.currentLang];
    if (!entry) return null;
    if (typeof entry === 'string') return entry;
    // Picker: return ONLY the requested gender. No cross-gender fallback — else
    // "Male" silently plays the Female voice when male audio isn't ready yet.
    // null → the player polls + requests THIS gender (shows "Genererer").
    return entry[this.currentVoice] || null;
  };

  // Render the player markup into `this.root` — fully config-driven.
  QtaleEmbedPlayer.prototype._render = function(){
    const cfg = this.cfg;
    const playFg = cfg.play_fg || '#FFFFFF';
    // Bg-luminans → tema-bevisste nøytraler + hvilken aksent (dark/light) som gjelder.
    const C = colorsForBg(cfg.bg_color1 || (cfg.bg_mode === 'gradient' ? cfg.bg_color1 : '#FFFFFF'));
    // ÉN gjennomgående aksent driver play-bg, kjønn-aktiv, timer, hover speed/volum/nedlasting.
    // Migrasjon: gamle design uten accent_* faller tilbake til play_bg.
    const accent = C.light
      ? (cfg.accent_light || cfg.play_bg || '#E85124')
      : (cfg.accent_dark  || cfg.play_bg || '#FF6B35');
    const playBg = accent;
    let layout = (cfg.layout === 'card') ? 'card' : 'bar';
    // v2.8 — Mobil Auto = ALLTID Card: på mobil-enhet uten egen mobilversjon (Auto) rendres
    // en Bar som en EKTE Card (ikke 2-rads-wrap). «Egen design» (mobile_override) → kunden
    // styrer mobil-layouten selv. Bruker this._dev (data-preview-device i designer, ellers
    // viewport) så det matcher den rendrede enheten, ikke iframe-bredden.
    if (layout === 'bar' && !cfg.mobile_override && this._dev === 'mobile') {
      layout = 'card';
    }
    // v2.9 — data-layout="auto|bar|card" på host-elementet lar kunden styre layouten selv.
    // Auto: en Bar som ikke får plass i beholderen (målt i _fitLayout) rendres som kompakt Card.
    const mode = this._layoutMode();
    if (mode === 'card') layout = 'card';
    else if (mode === 'bar') layout = 'bar';
    else if (layout === 'bar' && this._fitCard) layout = 'card';
    const compact = (this._dev === 'mobile') || (mode === 'auto' && !!this._fitCard);
    const utilOn = !!cfg.utilbar;                                     // utility-bar addon
    const synthOn = !!cfg.synth_on && !(utilOn && layout === 'bar');  // BAR+utility: synth ofres for plass
    const synthCol = cfg.synth_color || '#00E5FF';
    const showTimer = cfg.timer_on !== false;     // default ON (back-compat)

    // Container styling from design config
    this.root.className = `qte layout-${layout}${compact ? ' qte-compact' : ''}${cfg.shadow ? ' qte-shadow' : ''}${utilOn && layout === 'card' ? ' qte-has-utilbar' : ''}`;
    const st = this.root.style;
    st.setProperty('--qte-accent', accent);      // speed gauge/slider
    st.setProperty('--qte-vol-accent', accent);  // volume slider/icon
    st.setProperty('--qte-voice-bg', accent);    // kjønn aktiv-bg
    st.setProperty('--qte-voice-ic', playFg);    // kjønn aktiv-ikon = symbolfarge (play_fg)
    st.setProperty('--qte-gen-dot', synthOn ? synthCol : accent);  // genererings-dots = synth-farge (fallback accent når synth av)
    if (cfg.width)  st.maxWidth = parseInt(cfg.width, 10) + 'px';
    // Mobil-cap: spilleren aldri bredere enn 448 på mobil, men respekterer en mindre valgt
    // bredde (egen mobil-design). min(cfg.width, 448) — erstatter gammel CSS !important-cap.
    if (compact) st.maxWidth = Math.min(parseInt(cfg.width, 10) || 448, 448) + 'px';
    if (cfg.width)  st.width    = '100%';
    if (cfg.height) {                                    // høyde-grenser per layout
      let _h = parseInt(cfg.height, 10);
      if (layout === 'bar')  _h = Math.min(_h, 100);     // BAR maks 100px
      if (layout === 'card') _h = Math.max(_h, 150);     // CARD min 150px
      st.height = _h + 'px';
    }
    st.borderRadius = shapeToRadius(cfg.shape, cfg.height);
    st.background = (cfg.bg_mode === 'gradient')
      ? `linear-gradient(${cfg.bg_angle || 180}deg, ${cfg.bg_color1 || '#0D1117'}, ${cfg.bg_color2 || '#1F2937'})`
      : (cfg.bg_color1 || '#FFFFFF');
    st.border = (Number(cfg.border_w) > 0)
      ? `${cfg.border_w}px solid ${cfg.border_color || '#E5E7EB'}`
      : 'none';
    st.boxShadow = cfg.shadow ? '0 14px 36px -8px rgba(0,0,0,.6),0 4px 12px rgba(0,0,0,.4)' : 'none';

    const nowColor = accent;   // timer "now" = aksent
    st.setProperty('--qte-spd-ink', C.light ? '15,23,42' : '237,242,247');  // nøytral ink følger bg-luminans

    // Play glyph
    const isQ = cfg.play_type === 'q';
    this._playGlyphHTML = glyphFor(cfg.play_type);
    const glyphClass = isQ ? 'qte-glyph q-glyph' : 'qte-glyph';
    const playShape = (cfg.play_shape === 'square') ? 'square' : 'circle';

    // Voice pill
    let voicePill = '';
    if (cfg.voice_show_on){
      const _vStyle = (cfg.voice_style === 'minimal' || cfg.voice_style === 'boxed') ? cfg.voice_style : 'pill';
      if (this.usesGender){
        voicePill = `<div class="qte-voice qte-voice--${_vStyle}" role="group">`
          + `<button type="button" class="qte-voice-btn ${this.currentVoice==='male'?'is-active':''}" data-gender="male" title="Mann">${GENDER_SVG.male}</button>`
          + `<span class="qte-voice-divider"></span>`
          + `<button type="button" class="qte-voice-btn ${this.currentVoice==='female'?'is-active':''}" data-gender="female" title="Kvinne">${GENDER_SVG.female}</button>`
          + `</div>`;
      } else {
        const g = (cfg.voice_gender === 'male') ? 'male' : 'female';
        voicePill = `<div class="qte-voice qte-voice--${_vStyle} single"><button type="button" class="qte-voice-btn is-active" disabled>${GENDER_SVG[g]}</button></div>`;
      }
    }

    // Language control — Auto (pair for 2, list for 3+) or Dropdown språkvalg
    // (Tor-stil 6-kol flagg-grid m/ Flagg/ABC-toggle) når cfg.lang_dropdown_on
    let langWrap = '';
    if (cfg.lang_dropdown_on && this.langs.length >= 2){
      // Tor-stil: én knapp m/ flagg + chev, grid-panelet bygges av _renderLangPanel
      langWrap = `<div class="qte-lang-wrap">`
        + `<button type="button" class="qte-lang qte-lang--grid" aria-haspopup="true" aria-expanded="false" title="${this.langs.length} språk">`
        +   `<span class="qte-lang-flag">${flagHTML(this.currentLang)}</span>${CHEV_SVG}`
        + `</button><div class="qte-langpanel qte-langpanel--grid" role="menu" hidden></div></div>`;
    } else if (this.langs.length === 2){
      const [l1, l2] = this.langs;
      const act = (l) => l === this.currentLang ? 'is-active' : '';
      langWrap = `<div class="qte-lang-pair">`
        + `<button type="button" class="qte-lang-flagbtn ${act(l1)}" data-lang="${l1}" title="${(LANG_META[l1]||{name:l1}).name}"><span class="qte-lang-flag">${flagHTML(l1)}</span></button>`
        + `<button type="button" class="qte-lang-flagbtn ${act(l2)}" data-lang="${l2}" title="${(LANG_META[l2]||{name:l2}).name}"><span class="qte-lang-flag">${flagHTML(l2)}</span></button>`
        + `</div>`;
    } else if (this.langs.length > 2){
      langWrap = `<div class="qte-lang-wrap">`
        + `<button type="button" class="qte-lang" aria-haspopup="true" aria-expanded="false" title="${this.langs.length} språk">`
        +   `<span class="qte-lang-flag">${flagHTML(this.currentLang)}</span>`
        +   `<span class="qte-lang-count">${this.langs.length}</span>${CHEV_SVG}`
        + `</button><div class="qte-langpanel" role="menu" hidden></div></div>`;
    }

    // Engine chips
    let engineBadge = '';
    if (cfg.engine_badge_on){
      const allowed = (cfg.engines_allowed && cfg.engines_allowed.length) ? cfg.engines_allowed : ['azure'];
      const primary = (cfg.engine_primary && allowed.indexOf(cfg.engine_primary) !== -1) ? cfg.engine_primary : allowed[0];
      const chips = ENGINE_ORDER.filter(e => allowed.indexOf(e) !== -1).map(e =>
        `<span class="qte-engine-chip${e===primary?' is-primary':''}" title="${ENGINE_SHORT[e]}"><span class="qte-engine-dot"></span>${ENGINE_SHORT[e]}</span>`
      ).join('');
      engineBadge = `<div class="qte-engines">${chips}</div>`;
    }

    const downloadBtn = cfg.download_on
      ? (() => { const _dlSty = (cfg.download_style === 'minimal' || cfg.download_style === 'boxed') ? cfg.download_style : 'pill'; return `<button type="button" class="qte-download qte-download--${_dlSty}" aria-label="Last ned lyd" title="Last ned lyd">${DOWNLOAD_SVG}</button>`; })() : '';

    // v2.5 — Translation modal trigger (kun synlig hvis translate_on + flere språk tilgjengelig)
    const _txTriggerOn = cfg.tx_modal_on !== false && cfg.translate_on !== false
                         && Array.isArray(cfg.translate_langs) && cfg.translate_langs.length > 1;
    const _txStyle = (cfg.tx_modal_style === 'boxed' || cfg.tx_modal_style === 'minimal') ? cfg.tx_modal_style : 'pill';
    const _txLes = (TX_I18N && TX_I18N.les) || 'Les';
    const _txAria = (TX_I18N && TX_I18N.aria) || 'Q-Text: Les oversatt artikkel + Q-Tools';
    const lesBtn = _txTriggerOn
      ? `<button type="button" class="qte-tx-trigger qte-tx-trigger--${_txStyle}" aria-label="${escapeHtml(_txAria)}" title="${escapeHtml(_txAria)}">${BOOK_SVG}${_txStyle === 'pill' ? '' : `<span class="qte-tx-trigger-lbl">${escapeHtml(_txLes)}</span>`}</button>` : '';

    const ftextPill = (cfg.ftext_on && cfg.ftext)
      ? `<span class="qte-ftext">${escapeHtml(String(cfg.ftext).slice(0,8))}</span>` : '';

    const synthBars = synthOn
      ? `<div class="qte-synth" style="--bar:${synthCol}">${Array(15).fill('<span class="qte-synth-bar"></span>').join('')}</div>` : '';

    const _tStyle = (cfg.timer_style === 'minimal' || cfg.timer_style === 'boxed') ? cfg.timer_style : 'pill';
    const _tBd = C.light ? 'rgba(15,23,42,.14)' : 'rgba(237,242,247,.18)';
    const timeBlock = showTimer
      ? `<div class="qte-time qte-time--${_tStyle}" style="color:${C.time};background:${C.timeBg};border:1px solid ${_tBd};"><span class="qte-readout"><span class="qte-now" style="color:${nowColor};">0:00</span> / <span class="qte-dur">—:—</span></span><span class="qte-gen" title="Genererer …"><i></i><i></i><i></i></span></div>` : '';

    const rateLabel = (r) => (parseFloat(Number(r).toFixed(2)) + '<span class="qte-speed-x">×</span>');
    let speedCtl = '';
    if (this.speedMode === 'toggle') {
      const tStyle = (cfg.speed_toggle_style === 'minimal' || cfg.speed_toggle_style === 'boxed') ? cfg.speed_toggle_style : 'pill';
      speedCtl = `<button type="button" class="qte-speed qte-speed-toggle qte-speed-toggle--${tStyle}" aria-label="Avspillingshastighet" title="Hastighet">${this._gaugeSVG(this.playRate)}<span class="qte-speed-num">${rateLabel(this.playRate)}</span></button>`;
    } else if (this.speedMode === 'slider') {
      speedCtl = `<div class="qte-speed qte-speed-slider">${this._gaugeSVG(this.playRate)}<input type="range" min="0.75" max="1.25" step="0.05" value="${this.playRate}" aria-label="Avspillingshastighet"><span class="qte-speed-val">${rateLabel(this.playRate)}</span></div>`;
    }

    const volPct = (v) => Math.round(v * 100) + '%';
    const _effMuted = this.muteOn && this.muted;   // dempet bare mulig når mute-knappen finnes
    const _volNow = _effMuted ? 0 : this.volume;
    const _muteActive = this.muteOn && this.muted;
    const _muteBtn = `<button type="button" class="qte-vol qte-vol-mute${_muteActive ? ' qte-vol-active' : ''}" aria-label="Demp lyd" title="Demp">${this._muteIcon()}</button>`;
    let volCtl = '';
    if (this.volMode === 'toggle') {
      const vStyle = (cfg.volume_toggle_style === 'minimal' || cfg.volume_toggle_style === 'boxed') ? cfg.volume_toggle_style : 'pill';
      volCtl = `<button type="button" class="qte-vol qte-vol-toggle qte-vol-toggle--${vStyle}" aria-label="Volum" title="Volum">${this._volIcon(this.volume, _effMuted)}<span class="qte-vol-num">${volPct(_volNow)}</span></button>`
        + (this.muteOn ? _muteBtn : '');
    } else if (this.volMode === 'slider') {
      const slIcon = this.muteOn
        ? `<button type="button" class="qte-vol-mutebtn${_muteActive ? ' qte-vol-active' : ''}" aria-label="Demp lyd" title="Demp">${this._muteIcon()}</button>`
        : `<span class="qte-vol-mutebtn qte-vol-static">${this._volIcon(this.volume, _effMuted)}</span>`;
      volCtl = `<div class="qte-vol qte-vol-slider">${slIcon}<input type="range" min="0" max="1" step="0.02" value="${_volNow}" aria-label="Volum"><span class="qte-vol-val">${volPct(_volNow)}</span></div>`;
    } else if (this.muteOn) {
      volCtl = _muteBtn;
    }

    const lbl = LABEL_I18N[this.currentLang] || LABEL_I18N.en;
    // Custom heading/subheader override (labels_on): static branding text, with optional per-line colour
    const customMain = (cfg.labels_on && cfg.header_text)    ? escapeHtml(String(cfg.header_text))    : null;
    const customSub  = (cfg.labels_on && cfg.subheader_text) ? escapeHtml(String(cfg.subheader_text)) : null;
    // Fast/standard-tekst fjernet (user 2026-05-28): tekst på spilleren KUN fra Egendefinert tittel.
    const mainText  = customMain || '';
    const subText   = customSub  || '';
    const mainColor = (cfg.labels_on && cfg.header_color    && cfg.header_color    !== 'auto') ? cfg.header_color    : C.main;
    const subColor  = (cfg.labels_on && cfg.subheader_color && cfg.subheader_color !== 'auto') ? cfg.subheader_color : C.sub;
    const labelMainHTML = mainText ? `<div class="qte-body-row"><div class="qte-label-main" style="color:${mainColor};">${mainText}</div></div>` : '';
    const labelSubHTML  = subText  ? `<div class="qte-label-sub" style="color:${subColor};">${subText}</div>` : '';
    // Body rendres kun hvis det finnes tekst (egendefinert tittel) eller ftext — ellers ingen tom gap.
    const bodyHTML = (mainText || subText || ftextPill)
      ? `<div class="qte-body">${ftextPill}${labelMainHTML}${labelSubHTML}</div>` : '';

    // Utility-bar (CARD: full-bredde bunn · BAR: inline lengst til høyre). Ikoner = accent-stil.
    // 2026-06-11: bug-fix 1 — utilbar_style-klassen ble aldri lagt på, så alle 3 stiler
    // (Sirkel/Boks/Minimal) falt tilbake til base uten hover-effekt (CSS-en har bare
    // selectors for .qte-utilbar--pill/--boxed/--minimal). Cfg-verdier: pill|boxed|minimal.
    // 2026-06-11: bug-fix 2 — individuelle toggles (utilbar_print/_pdf/_font/_share) ble
    // ignorert. Alle 4 knapper rendret uansett cfg-flagg. Default ON hvis udefinert
    // (tidligere designs har ikke per-knapp-flags; ikke break legacy).
    let utilbar = '';
    if (utilOn) {
      const _ubSty = (cfg.utilbar_style === 'pill' || cfg.utilbar_style === 'boxed') ? cfg.utilbar_style : 'minimal';
      // Default true: legacy-configs uten per-knapp-flags skal vise alle 4 (uendret oppførsel).
      const _showPrint = cfg.utilbar_print !== false;
      const _showPdf   = cfg.utilbar_pdf   !== false;
      const _showFont  = cfg.utilbar_font  !== false;
      const _showShare = cfg.utilbar_share !== false;
      const _btns = [];
      if (_showPrint) _btns.push(`<button type="button" class="qte-util qte-util-print" title="Skriv ut">${PRINT_SVG}<span class="qte-util-lbl">Print</span></button>`);
      if (_showPdf)   _btns.push(`<button type="button" class="qte-util qte-util-pdf" title="Last ned som PDF">${PDFFILE_SVG}<span class="qte-util-lbl">PDF</span></button>`);
      if (_showFont)  _btns.push(`<span class="qte-util qte-util-font"><button type="button" class="qte-util-fontbtn" data-fontdir="-" title="Mindre skrift" aria-label="Mindre skrift">A&minus;</button><button type="button" class="qte-util-fontbtn" data-fontdir="+" title="Større skrift" aria-label="Større skrift">A+</button></span>`);
      if (_showShare) _btns.push(`<button type="button" class="qte-util qte-util-share" title="Del / kopier lenke">${SHARE_SVG}<span class="qte-util-lbl">Del</span></button>`);
      if (_btns.length) {
        utilbar = `<div class="qte-utilbar qte-utilbar--${_ubSty}${layout === 'bar' ? ' qte-utilbar-inline' : ''}">${_btns.join('')}</div>`;
      }
    }

    this.root.innerHTML = `
      <button class="qte-play ${playShape}" type="button" aria-label="Play" style="background:${playBg};color:${playFg};"><span class="${glyphClass}">${this._playGlyphHTML}</span></button>
      ${voicePill}
      ${bodyHTML}
      ${synthBars}
      ${timeBlock}
      ${speedCtl}
      ${volCtl}
      ${langWrap}
      ${lesBtn}
      ${downloadBtn}
      ${engineBadge}
      ${utilbar}
      ${this._creditOn ? CREDIT_HTML : ''}
    `;

    this._els = {
      play:      this.root.querySelector('.qte-play'),
      glyph:     this.root.querySelector('.qte-glyph'),
      now:       this.root.querySelector('.qte-now'),
      dur:       this.root.querySelector('.qte-dur'),
      lang:      this.root.querySelector('.qte-lang'),
      panel:     this.root.querySelector('.qte-langpanel'),
      labelMain: this.root.querySelector('.qte-label-main'),
      labelSub:  this.root.querySelector('.qte-label-sub'),
      voiceBtns: this.root.querySelectorAll('.qte-voice-btn[data-gender]'),
      download:  this.root.querySelector('.qte-download'),
      txTrigger: this.root.querySelector('.qte-tx-trigger'),
      utilPrint: this.root.querySelector('.qte-util-print'),
      utilPdf:   this.root.querySelector('.qte-util-pdf'),
      utilShare: this.root.querySelector('.qte-util-share'),
      utilFontBtns: this.root.querySelectorAll('.qte-util-fontbtn'),
      synthBars: Array.from(this.root.querySelectorAll('.qte-synth-bar')),
      speedToggle: this.root.querySelector('.qte-speed-toggle'),
      speedNum:    this.root.querySelector('.qte-speed-toggle .qte-speed-num'),
      speedSlider: this.root.querySelector('.qte-speed-slider input'),
      speedVal:    this.root.querySelector('.qte-speed-val'),
      speedNeedle: this.root.querySelector('.qte-gauge-needle'),
      volToggle:   this.root.querySelector('.qte-vol-toggle'),
      volMute:     this.root.querySelector('.qte-vol-mute'),
      volMuteBtn:  this.root.querySelector('.qte-vol-mutebtn'),
      volSlider:   this.root.querySelector('.qte-vol-slider input'),
      volNum:      this.root.querySelector('.qte-vol-num'),
      volVal:      this.root.querySelector('.qte-vol-val'),
      volIcon:     this.root.querySelector('.qte-vol .qte-vol-svg'),
    };

    this._bindUI();
    if (this._els.panel) this._renderLangPanel();
    this.root.querySelectorAll('.qte-lang-flagbtn').forEach(b => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setLang(b.dataset.lang);
        this.root.querySelectorAll('.qte-lang-flagbtn').forEach(x =>
          x.classList.toggle('is-active', x.dataset.lang === this.currentLang));
      });
    });
  };

  QtaleEmbedPlayer.prototype._updateLabels = function(){
    // Tekst på spilleren er nå KUN egendefinert tittel (statisk branding) — ingen
    // fast/standard-tekst å oppdatere ved språkbytte. Bevisst no-op.
  };

  QtaleEmbedPlayer.prototype._renderLangPanel = function(){
    const panel = this._els.panel;
    if (!panel) return;
    // Dropdown språkvalg (Tor-stil): 6-kol flagg-grid m/ Flagg/ABC-toggle
    if (panel.classList.contains('qte-langpanel--grid')){
      this._renderLangGrid(panel);
      return;
    }
    panel.innerHTML = this.langs.map((code, i) => {
      const meta = LANG_META[code] || { name: code.toUpperCase() };
      const isSource = (i === 0);
      const isActive = (code === this.currentLang);
      const isPending = !this.audioByLang[code];
      let cls = 'qte-langitem';
      if (isSource)  cls += ' is-source';
      if (isActive)  cls += ' is-active';
      if (isPending) cls += ' is-pending';
      const tag = isSource
        ? '<span class="qte-langitem-tag">kilde</span>'
        : (isPending ? '<span class="qte-langitem-spin"></span>' : '');
      return `<button type="button" class="${cls}" data-lang="${code}" ${isPending ? 'disabled' : ''}>`
        + `<span class="qte-langitem-flag">${flagHTML(code)}</span>`
        + `<span class="qte-langitem-name">${meta.name}</span>${tag}</button>`;
    }).join('');
    panel.querySelectorAll('.qte-langitem').forEach(item => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        if (item.disabled) return;
        this.setLang(item.dataset.lang);
        this._closeLangPanel();
      });
    });
  };

  // Tor-stil Dropdown språkvalg: 6-kol flagg-grid + Flagg/ABC-toggle.
  // Speilet fra qtale-player.js sin _openLangGrid (showcase /player-studio),
  // portet inn i embed-player slik at hver lagret design kan velge stil
  // via cfg.lang_dropdown_on. Mode persisteres på instansen (this._langGridMode).
  QtaleEmbedPlayer.prototype._renderLangGrid = function(panel){
    const self = this;
    const langs = this.langs;
    const cur = this.currentLang;
    if (!this._langGridMode) this._langGridMode = 'flags';
    panel.innerHTML = ''
      + '<div class="qte-lgrid-toggle" role="tablist">'
      +   `<button type="button" class="qte-lgt-btn${this._langGridMode==='flags'?' is-active':''}" data-mode="flags" role="tab">Flagg</button>`
      +   `<button type="button" class="qte-lgt-btn${this._langGridMode==='abc'?' is-active':''}" data-mode="abc" role="tab">ABC</button>`
      + '</div>'
      + '<div class="qte-lgrid"></div>';
    const grid = panel.querySelector('.qte-lgrid');

    const paintGrid = (mode) => {
      grid.innerHTML = '';
      langs.forEach((code, i) => {
        const meta = LANG_META[code] || { name: code.toUpperCase() };
        const isSource = (i === 0);
        const isActive = (code === cur);
        const isPending = !self.audioByLang[code];
        let cls = 'qte-lgrid-item';
        if (isSource)  cls += ' is-source';
        if (isActive)  cls += ' is-active';
        if (isPending) cls += ' is-pending';
        const inner = mode === 'flags'
          ? `<span class="qte-lgrid-flag">${flagHTML(code)}</span>`
          : `<span class="qte-lgrid-abc">${(meta.abc || code).toUpperCase().slice(0,3)}</span>`;
        grid.insertAdjacentHTML('beforeend',
          `<button type="button" class="${cls}" data-lang="${code}" title="${meta.name}"${isPending?' disabled':''}>${inner}</button>`);
      });
      grid.querySelectorAll('.qte-lgrid-item').forEach(item => {
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          if (item.disabled) return;
          self.setLang(item.dataset.lang);
          self._closeLangPanel();
        });
      });
    };
    paintGrid(this._langGridMode);

    panel.querySelectorAll('.qte-lgt-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const mode = btn.dataset.mode;
        if (self._langGridMode === mode) return;
        self._langGridMode = mode;
        panel.querySelectorAll('.qte-lgt-btn').forEach(b => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        paintGrid(mode);
      });
    });
  };

  QtaleEmbedPlayer.prototype._bindUI = function(){
    const els = this._els;
    els.play.addEventListener('click', () => {
      if (!this.audio.paused){ this.audio.pause(); return; }
      const url = this._currentUrl();
      if (url){
        if (this.audio.src !== url){ this.audio.src = url; this.audio.load(); }
        this.audio.play().catch(()=>{});
      } else if (this.pollUrl){
        // v2.4: generate on demand the first time a reader presses play.
        this.root.classList.add('is-loading');
        this._resumeAfterPoll = true;
        this._startPoll();
      }
    });
    if (els.lang){
      els.lang.addEventListener('click', (e) => {
        e.stopPropagation();
        if (els.panel.hidden) this._openLangPanel();
        else this._closeLangPanel();
      });
    }
    els.voiceBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const newGender = btn.dataset.gender;
        if (newGender === this.currentVoice) return;
        this.currentVoice = newGender;
        this.root.querySelectorAll('.qte-voice-btn').forEach(b => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        const url = this._currentUrl();
        if (url){
          const wasPlaying = !this.audio.paused;
          this.audio.src = url;
          this.audio.load();
          if (wasPlaying) this.audio.play().catch(()=>{});
        } else if (this.pollUrl){
          this.root.classList.add('is-loading');
          this._startPoll();
        }
      });
    });

    if (els.download){
      els.download.addEventListener('click', (e) => {
        e.stopPropagation();
        if (els.download.classList.contains('is-busy')) return;
        const url = this._currentUrl();
        if (url){
          this._doDownload(url);
        } else if (this.pollUrl){
          // v2.4: audio not generated yet → generate on demand, then download
          // when ready (mirrors the play-click path).
          els.download.classList.add('is-busy');
          this.root.classList.add('is-loading');
          this._downloadAfterPoll = true;
          this._startPoll();
        }
      });
    }

    // Playback speed — toggle cycles the step list (Spotify-style); slider is continuous.
    if (els.speedToggle){
      els.speedToggle.addEventListener('click', () => {
        const steps = this._speedSteps;
        let i = steps.indexOf(this.playRate);
        if (i === -1){   // came from a slider rate → snap to nearest step, then advance
          i = steps.reduce((best, s, idx) => Math.abs(s - this.playRate) < Math.abs(steps[best] - this.playRate) ? idx : best, 0);
        }
        this._applyRate(steps[(i + 1) % steps.length]);
        els.speedToggle.classList.add('bump');
        setTimeout(() => { if (els.speedToggle) els.speedToggle.classList.remove('bump'); }, 160);
      });
    }
    if (els.speedSlider){
      els.speedSlider.addEventListener('input', () => this._applyRate(parseFloat(els.speedSlider.value)));
    }
    // Initialise gauge needle + slider fill from the restored rate
    if (this.speedMode !== 'off') this._applyRate(this.playRate);

    // Volume — toggle cycles 100/66/33; slider continuous; mute buttons toggle muted.
    if (els.volToggle){
      els.volToggle.addEventListener('click', () => {
        if (this.muted){ this._applyVolume(this.volume, false); }
        else {
          const steps = this._volSteps;
          let i = steps.indexOf(this.volume);
          if (i === -1) i = steps.reduce((best, s, idx) => Math.abs(s - this.volume) < Math.abs(steps[best] - this.volume) ? idx : best, 0);
          this._applyVolume(steps[(i + 1) % steps.length], false);
        }
        els.volToggle.classList.add('bump');
        setTimeout(() => { if (els.volToggle) els.volToggle.classList.remove('bump'); }, 160);
      });
    }
    if (els.volSlider){
      els.volSlider.addEventListener('input', () => this._applyVolume(parseFloat(els.volSlider.value), false));
    }
    if (els.volMuteBtn && els.volMuteBtn.tagName === 'BUTTON'){   // slider-ikon = mute kun når mute er på (ellers statisk span)
      els.volMuteBtn.addEventListener('click', (e) => { e.stopPropagation(); this._applyVolume(this.volume, !this.muted); });
    }
    if (els.volMute){      // standalone mute button
      els.volMute.addEventListener('click', () => {
        this._applyVolume(this.volume, !this.muted);
        els.volMute.classList.add('bump');
        setTimeout(() => { if (els.volMute) els.volMute.classList.remove('bump'); }, 160);
      });
    }
    if (this.volMode !== 'off' || this.muteOn) this._applyVolume(this.volume, this.muted);

    // Utility-bar — Print / PDF / Skriftstørrelse / Del
    // v1.02 (2026-06-17): Print + PDF opererer nå på REN artikkel (samme innhold
    // som Q-Text-modalen), ikke hele siden. Print → printervennlig frittstående
    // dokument; PDF → branded /api/pdf-html. Gjelder BÅDE WP og Connect.
    if (els.utilPrint) els.utilPrint.addEventListener('click', () => this._utilPrint());
    if (els.utilPdf)   els.utilPdf.addEventListener('click', () => this._utilPdf());
    if (els.utilShare) els.utilShare.addEventListener('click', () => this._share());
    if (els.utilFontBtns) els.utilFontBtns.forEach(b =>
      b.addEventListener('click', () => this._adjustFont(b.dataset.fontdir)));
    // v2.5 — Translation modal trigger
    if (els.txTrigger){
      els.txTrigger.addEventListener('click', () => this._showTxModal());
    }
  };

  // Skaler artikkel-tekst (utility-bar). Container fra data-content-sel, ellers heuristikk.
  QtaleEmbedPlayer.prototype._adjustFont = function(dir){
    const sel = this.root.dataset.contentSel;
    const el = (sel && document.querySelector(sel))
      || this.root.closest('article')
      || document.querySelector('article, .entry-content, .post-content, .article-body, main');
    if (!el) return;
    let scale = parseFloat(el.dataset.qteFontScale || '1') || 1;
    scale = Math.min(1.6, Math.max(0.85, scale + (dir === '+' ? 0.1 : -0.1)));
    el.dataset.qteFontScale = scale;
    // Bruk CSS zoom — skalerer hele innholdsblokken uansett om barna (avsnitt/
    // overskrifter) har absolutte px-størrelser. font-size:% arver IKKE ned til
    // px-barn, så A−/A+ var «død» på sider med px-basert tema-CSS (kayellingsen.no).
    // Fallback til font-size for eldre nettlesere uten zoom-støtte.
    if ('zoom' in el.style) {
      el.style.zoom = String(scale);
      el.style.fontSize = '';
    } else {
      el.style.fontSize = (scale * 100) + '%';
    }
    try { localStorage.setItem('qte-fontscale', String(scale)); } catch(_){}
  };

  // ── v1.02 Q-Tools: ren artikkel for Print + PDF (WP + Connect) ─────────────
  // Henter SAMME rene artikkel-HTML som Q-Text-modalen bruker. Prioritet:
  //   1) localStorage-cache (modalen kan ha lagret den)  2) data-tx-url (Connect/WP)
  //   3) data-content-sel DOM-skrape  4) heuristisk DOM-skrape. Returnerer
  //   Promise<{bodyHtml, meta}|null> (null = ingen ren kilde → kaller faller tilbake).
  QtaleEmbedPlayer.prototype._collectArticleHTML = function(lang){
    const self = this;
    lang = lang || this.sourceLang || 'no';
    const postId = this.root.getAttribute('data-post-id') || '0';
    const txUrl  = this.root.getAttribute('data-tx-url') || '';
    const key    = 'qte-tx5-' + postId + '-' + lang;
    try {
      const cached = localStorage.getItem(key);
      if (cached && cached.length > 3){
        let meta = null;
        try { const ms = localStorage.getItem(key + '-meta'); meta = ms ? JSON.parse(ms) : null; } catch(_){}
        return Promise.resolve({ bodyHtml: cached, meta: meta });
      }
    } catch(_){}
    if (txUrl){
      const url = txUrl.replace('__LANG__', encodeURIComponent(lang));
      return fetch(url, { credentials: 'omit', headers: { 'Accept': 'application/json' } })
        .then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)))
        .then(data => {
          const text   = (data && typeof data.text === 'string') ? data.text : '';
          const format = (data && data.format) || 'plain';
          const meta   = (data && data.meta) || null;
          if (!text) return self._scrapeArticleHTML();
          const bodyHtml = (format === 'html' || /^\s*<(h[1-6]|p|ul|ol|blockquote)\b/i.test(text))
            ? text : self._txTextToHTML(text);
          try {
            localStorage.setItem(key, bodyHtml);
            if (meta) localStorage.setItem(key + '-meta', JSON.stringify(meta));
          } catch(_){}
          return { bodyHtml: bodyHtml, meta: meta };
        })
        .catch(() => self._scrapeArticleHTML());
    }
    return Promise.resolve(self._scrapeArticleHTML());
  };

  // DOM-skrape fallback: data-content-sel || heuristikk. Kloner + stripper player/script.
  QtaleEmbedPlayer.prototype._scrapeArticleHTML = function(){
    const sel = this.root.dataset.contentSel;
    const el = (sel && document.querySelector(sel))
      || this.root.closest('article')
      || document.querySelector('article, .entry-content, .post-content, .article-body, main');
    if (!el) return null;
    let clone;
    try { clone = el.cloneNode(true); } catch(_){ return null; }
    try {
      clone.querySelectorAll('.qte, [data-qtale-embed], [data-qtale-deferred], script, style, noscript, iframe')
        .forEach(n => n.remove());
    } catch(_){}
    const html = (clone.innerHTML || '').trim();
    return html ? { bodyHtml: html, meta: { title: document.title || '' } } : null;
  };

  // Bygg printervennlig artikkel-node (ren artikkel + branded topp/bunn). v2.9.1: en vanlig
  // DOM-node som skrives ut fra SAMME side via @media print — ikke et eget dokument i ny fane.
  QtaleEmbedPlayer.prototype._buildPrintNode = function(bodyHtml, meta){
    meta = meta || {};
    const esc = (s) => this._txEscape(String(s == null ? '' : s));
    const title     = meta.title || document.title || 'Artikkel';
    const permalink = meta.permalink || this.root.dataset.permalink || location.href;
    const author    = meta.author_name || meta.author || '';
    const role      = meta.author_title || meta.role || '';
    const date      = meta.published_human || meta.date || '';
    const brand     = (this.root.dataset.pdfBrand || QBRAND);
    const lang      = this._txCurrentLang || this.sourceLang || 'no';
    const accent    = (this.cfg && (this.cfg.tx_accent_light || this.cfg.accent_dark || this.cfg.accent)) || '#2F6697';   // print = lys bakgrunn
    const headSrc = permalink
      ? '<div class="qt-src"><a href="' + esc(permalink) + '">' + esc(permalink) + '</a></div>' : '';
    const foot = '<div class="qt-foot">'
      + (author ? '<div class="qt-author">' + esc(author) + '</div>' : '')
      + (role ? '<div>' + esc(role) + '</div>' : '')
      + (date ? '<div>Publisert ' + esc(date) + '</div>' : '')
      + '<div class="qt-brand">' + esc(brand) + '</div></div>';
    const node = document.createElement('div');
    node.id = 'qte-print-root';
    node.setAttribute('lang', lang);
    node.setAttribute('aria-hidden', 'true');
    if (/^#[0-9a-f]{3,8}$/i.test(String(accent))) node.style.setProperty('--qt-accent', accent);
    node.innerHTML = '<div class="qt-wrap">'
      + '<div class="qt-head"><h1 class="qt-title">' + esc(title) + '</h1>' + headSrc + '</div>'
      + '<div class="qt-body">' + bodyHtml + '</div>' + foot + '</div>';
    return node;
  };

  // Q-Tools Print → skriv ut ren artikkel fra samme side: noden legges i <body>, alt annet
  // skjules i @media print (html.qte-printing), og noden fjernes igjen etter utskrift.
  QtaleEmbedPlayer.prototype._utilPrint = function(){
    const self = this;
    const lang = this.sourceLang || 'no';
    this._collectArticleHTML(lang).then(res => {
      if (!res || !res.bodyHtml){
        try { window.print(); } catch(_){}   // fallback: vanlig sideutskrift
        return;
      }
      const old = document.getElementById('qte-print-root');
      if (old) old.remove();
      const node = self._buildPrintNode(res.bodyHtml, res.meta);
      const html = document.documentElement;
      let cleaned = false;
      const cleanup = function(){
        if (cleaned) return;
        cleaned = true;
        window.removeEventListener('afterprint', cleanup);
        html.classList.remove('qte-printing');
        node.remove();
      };
      document.body.appendChild(node);
      html.classList.add('qte-printing');
      window.addEventListener('afterprint', cleanup);
      setTimeout(function(){
        try { window.print(); } catch(_){ cleanup(); }
      }, 60);
    }).catch(() => {
      try { window.print(); } catch(_){}
    });
  };

  // Q-Tools PDF → branded ren-artikkel-PDF via /api/pdf-html (WP + Connect).
  QtaleEmbedPlayer.prototype._utilPdf = function(){
    const self = this;
    const lang = this.sourceLang || 'no';
    const ep   = this.root.dataset.pdfHtmlEndpoint || (QHOME ? QHOME + '/api/pdf-html' : '');
    const win  = window.open('', '_blank');   // åpne SYNKRONT
    const showPdf = (blob) => {
      const pdfBlob = blob.type === 'application/pdf' ? blob : blob.slice(0, blob.size, 'application/pdf');
      const obj = URL.createObjectURL(pdfBlob);
      if (win) win.location.href = obj; else window.open(obj, '_blank');
      setTimeout(() => URL.revokeObjectURL(obj), 60000);
    };
    const closeWin = () => { if (win){ try { win.close(); } catch(_){} } };
    // v2.9.5 — WordPress: nettstedets egen server bygger PDF-en (data-article-pdf-url).
    // Nettleseren snakker kun med nettstedet den allerede er på.
    const local = this.root.dataset.articlePdfUrl || '';
    if (local){
      fetch(local, { credentials: 'same-origin' })
        .then(r => r.ok ? r.blob() : Promise.reject(new Error('HTTP ' + r.status)))
        .then(showPdf).catch(closeWin);
      return;
    }
    if (!ep && !self.root.dataset.pdfEndpoint){ closeWin(); try { window.print(); } catch(_){} return; }
    this._collectArticleHTML(lang).then(res => {
      if (!res || !res.bodyHtml){
        // fallback: gammel hel-side-PDF (kun hvis vi ikke fant ren artikkel)
        const u = (self.root.dataset.pdfEndpoint || (QHOME + '/api/pdf'))
          + '?url=' + encodeURIComponent(self.root.dataset.permalink || location.href)
          + '&brand=' + encodeURIComponent(self.root.dataset.pdfBrand || QBRAND);
        if (win) win.location.href = u; else window.open(u, '_blank');
        return;
      }
      const meta = res.meta || {};
      const payload = {
        title:           meta.title || document.title || 'Q-Tale',
        body_html:       res.bodyHtml,
        brand:           self.root.dataset.pdfBrand || QBRAND,
        audio:           (self._currentUrl && self._currentUrl()) || '',
        lang:            lang,
        source_url:      self.root.dataset.permalink || location.href,
        author_name:     meta.author_name || meta.author || '',
        author_title:    meta.author_title || meta.role || '',
        published_human: meta.published_human || meta.date || '',
        qtext_tier:      (self.cfg && self.cfg.qtext_tier) || ''
      };
      fetch(ep, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
        .then(r => r.ok ? r.blob() : Promise.reject(new Error('HTTP ' + r.status)))
        .then(blob => {
          const pdfBlob = blob.type === 'application/pdf' ? blob : blob.slice(0, blob.size, 'application/pdf');
          const obj = URL.createObjectURL(pdfBlob);
          if (win) win.location.href = obj; else window.open(obj, '_blank');
          setTimeout(() => URL.revokeObjectURL(obj), 60000);
        })
        .catch(() => { if (win){ try { win.close(); } catch(_){} } });
    }).catch(() => { if (win){ try { win.close(); } catch(_){} } });
  };

  // Del — native share-ark (mobil) → fallback kopier permalink.
  QtaleEmbedPlayer.prototype._share = function(){
    const url = this.root.dataset.permalink || location.href;
    const title = (this.cfg.header_text) || document.title || '';
    const btn = this._els.utilShare;
    if (navigator.share){ navigator.share({ title, url }).catch(()=>{}); return; }
    const done = () => { if (btn){ const o = btn.innerHTML; btn.classList.add('is-copied'); setTimeout(()=>{ btn.classList.remove('is-copied'); }, 1400); } };
    if (navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(url).then(done).catch(()=>{}); }
  };

  // Speedometer gauge SVG — needle points by rate (0.5×→left, 1.25×→up, 2×→right).
  // Needle is a static up-line rotated via CSS transform (cross-browser, springy).
  // Nål-vinkel. TOGGLE: fordelt per HAKK — 1× rett opp (0°), ±1 hakk = ±45°, ±2 hakk (maks) = ±90° (horisontal).
  // SLIDER: kontinuerlig — 1× rett opp, slider-ytterpunkt (0.5×/2×) = ±90°.
  QtaleEmbedPlayer.prototype._needleAngle = function(rate){
    if (this.speedMode === 'toggle') {
      const st = this._speedSteps;
      let i = st.indexOf(rate);
      if (i === -1) i = st.reduce((b, s, idx) => Math.abs(s - rate) < Math.abs(st[b] - rate) ? idx : b, 0);
      return (i - (st.length - 1) / 2) * 45;
    }
    const r = Math.min(1.25, Math.max(0.75, Number(rate)));   // slider symmetrisk: 0.75→-90, 1→0, 1.25→+90
    return (r - 1) / 0.25 * 90;
  };

  QtaleEmbedPlayer.prototype._gaugeSVG = function(rate){
    const ang = this._needleAngle(rate).toFixed(1);
    return `<svg class="qte-gauge" viewBox="0 0 22 16" width="20" height="14" aria-hidden="true">`
      + `<path d="M3 13 A8 8 0 0 1 19 13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity=".55"/>`
      + `<line class="qte-gauge-needle" x1="11" y1="13" x2="11" y2="5" stroke="var(--qte-accent,#2F6697)" stroke-width="1.7" stroke-linecap="round" style="transform:rotate(${ang}deg)"/>`
      + `<circle cx="11" cy="13" r="1.7" fill="var(--qte-accent,#2F6697)"/>`
      + `</svg>`;
  };

  // Apply a playback rate: clamp, set on audio (pitch preserved), update the
  // control label, and remember it per origin (localStorage), Spotify-style.
  QtaleEmbedPlayer.prototype._applyRate = function(rate){
    rate = Math.min(1.25, Math.max(0.75, Number(rate) || 1));
    this.playRate = rate;
    this.audio.playbackRate = rate;
    this.audio.preservesPitch = true; this.audio.mozPreservesPitch = true; this.audio.webkitPreservesPitch = true;
    const els = this._els;
    const lbl = parseFloat(rate.toFixed(2)) + '<span class="qte-speed-x">×</span>';
    const t = Math.min(1, Math.max(0, (rate - 0.75) / 0.5));   // slider-fill for 0.75–1.25
    if (els.speedNum) els.speedNum.innerHTML = lbl;
    if (els.speedVal) els.speedVal.innerHTML = lbl;
    if (els.speedSlider){
      if (parseFloat(els.speedSlider.value) !== rate) els.speedSlider.value = rate;
      const pct = (t * 100).toFixed(1);
      els.speedSlider.style.background =
        `linear-gradient(90deg, var(--qte-accent,#2F6697) ${pct}%, rgba(var(--qte-spd-ink,15,23,42),.16) ${pct}%)`;
    }
    if (els.speedNeedle){ els.speedNeedle.style.transform = 'rotate(' + this._needleAngle(rate).toFixed(1) + 'deg)'; }
    try { localStorage.setItem('qte-speed', String(rate)); } catch(_){}
  };

  // Speaker SVG — dynamic sound-waves by level (0/1/2), accent-coloured; X when muted.
  QtaleEmbedPlayer.prototype._volIcon = function(vol, muted){
    const lvl = muted ? 0 : Math.min(1, Math.max(0, Number(vol)));
    const acc = 'var(--qte-vol-accent,#2F6697)';
    let waves = '';
    if (muted){
      waves = `<line x1="16" y1="9.5" x2="21" y2="14.5" stroke="${acc}" stroke-width="1.7" stroke-linecap="round"/>`
            + `<line x1="21" y1="9.5" x2="16" y2="14.5" stroke="${acc}" stroke-width="1.7" stroke-linecap="round"/>`;
    } else {
      if (lvl > 0.04) waves += `<path d="M15.5 9.5 a4 4 0 0 1 0 5" fill="none" stroke="${acc}" stroke-width="1.6" stroke-linecap="round"/>`;
      if (lvl > 0.5)  waves += `<path d="M18 7.5 a7.5 7.5 0 0 1 0 9" fill="none" stroke="${acc}" stroke-width="1.6" stroke-linecap="round"/>`;
    }
    return `<svg class="qte-vol-svg" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">`
      + `<path d="M4 9 H7.5 L12 5.5 V18.5 L7.5 15 H4 Z" fill="currentColor"/>`
      + waves + `</svg>`;
  };

  // Dedikert mute-glyph: høyttaler + X, ALT i currentColor (farge styres av idle/hover/active-state).
  QtaleEmbedPlayer.prototype._muteIcon = function(){
    return `<svg class="qte-vol-svg" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">`
      + `<path d="M4 9 H7.5 L12 5.5 V18.5 L7.5 15 H4 Z" fill="currentColor"/>`
      + `<line x1="16" y1="9.5" x2="21" y2="14.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>`
      + `<line x1="21" y1="9.5" x2="16" y2="14.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>`
      + `</svg>`;
  };

  // Apply volume + mute: set on audio (volume is a no-op on iOS, muted works),
  // update label/slider-fill/icon, remember per origin (localStorage).
  QtaleEmbedPlayer.prototype._applyVolume = function(vol, muted){
    vol = Math.min(1, Math.max(0, Number(vol)));
    if (isNaN(vol)) vol = this.volume;
    this.volume = vol;
    this.muted = !!muted;
    this.audio.volume = vol;
    this.audio.muted = this.muted;
    const els = this._els;
    const shown = this.muted ? 0 : vol;
    const pct = Math.round(shown * 100) + '%';
    if (els.volNum) els.volNum.textContent = pct;
    if (els.volVal) els.volVal.textContent = pct;
    if (els.volSlider){
      if (parseFloat(els.volSlider.value) !== shown) els.volSlider.value = shown;
      const p = (shown * 100).toFixed(1);
      els.volSlider.style.background =
        `linear-gradient(90deg, var(--qte-vol-accent,#2F6697) ${p}%, rgba(var(--qte-spd-ink,15,23,42),.16) ${p}%)`;
    }
    const lvlIcon = this._volIcon(vol, this.muted);   // nivå-ikoner (toggle + statisk slider-ikon) følger volum/mute
    this.root.querySelectorAll('.qte-vol-toggle > .qte-vol-svg, span.qte-vol-mutebtn > .qte-vol-svg').forEach((el) => { el.outerHTML = lvlIcon; });
    // Mute-kontroller beholder høyttaler-X-glyphen; farge via active-klasse (alt i fargevalg når dempet).
    this.root.querySelectorAll('.qte-vol-mute, button.qte-vol-mutebtn').forEach((btn) => btn.classList.toggle('qte-vol-active', this.muted));
    try { localStorage.setItem('qte-volume', String(vol)); localStorage.setItem('qte-muted', this.muted ? '1' : '0'); } catch(_){}
  };

  // Fetch the mp3 and trigger a browser download (CORS → blob; else new tab).
  QtaleEmbedPlayer.prototype._doDownload = function(url){
    const els = this._els;
    if (els.download) els.download.classList.add('is-busy');
    const fname = 'qtale-' + this.currentLang + (this.usesGender ? '-' + this.currentVoice : '') + '.mp3';
    fetch(url, { mode: 'cors' })
      .then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.blob(); })
      .then(blob => {
        const obj = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = obj; a.download = fname;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(obj), 5000);
      })
      .catch(() => { window.open(url, '_blank', 'noopener'); })
      .finally(() => { if (els.download) els.download.classList.remove('is-busy'); });
  };

  QtaleEmbedPlayer.prototype._openLangPanel = function(){
    this._els.panel.hidden = false;
    this._els.lang.classList.add('is-open');
    this._els.lang.setAttribute('aria-expanded', 'true');
    const close = (e) => { if (!this.root.contains(e.target)) this._closeLangPanel(); };
    setTimeout(() => document.addEventListener('click', close, { once: true }), 0);
    const esc = (e) => { if (e.key === 'Escape'){ this._closeLangPanel(); document.removeEventListener('keydown', esc); } };
    document.addEventListener('keydown', esc);
  };

  QtaleEmbedPlayer.prototype._closeLangPanel = function(){
    if (!this._els.panel) return;
    this._els.panel.hidden = true;
    this._els.lang.classList.remove('is-open');
    this._els.lang.setAttribute('aria-expanded', 'false');
  };

  // Real audio-reactive synth — lazy AnalyserNode on the playing audio.
  QtaleEmbedPlayer.prototype._ensureAnalyser = function(){
    if (this._analyser) return this._analyser;
    const ctx = getAudioCtx();
    if (!ctx) return null;
    try {
      if (ctx.state === 'suspended') ctx.resume();
      const src = ctx.createMediaElementSource(this.audio);  // routes element → graph
      const an  = ctx.createAnalyser();
      an.fftSize = 64; an.smoothingTimeConstant = 0.72;
      this._analyser = an;
      this._analyserData = new Uint8Array(an.frequencyBinCount);
      src.connect(an); an.connect(ctx.destination);
    } catch(_){ return null; }
    return this._analyser;
  };
  QtaleEmbedPlayer.prototype._spectrum = function(){
    if (this.audio.paused){ this._rafId = null; return; }
    const an = this._analyser, d = this._analyserData, bars = this._els.synthBars;
    if (an && d && bars && bars.length){
      an.getByteFrequencyData(d);
      const bmax = Math.max(1, Math.floor(d.length * 0.75));  // top quarter usually silent
      for (let i = 0; i < bars.length; i++){
        const v = d[Math.floor(i * bmax / bars.length)] / 255;   // 0..1
        bars[i].style.height = Math.max(3, Math.round(4 + v * 20)) + 'px';
      }
    }
    this._rafId = requestAnimationFrame(() => this._spectrum());
  };
  QtaleEmbedPlayer.prototype._resetSynth = function(){
    const bars = this._els && this._els.synthBars;
    if (bars) bars.forEach(b => { b.style.height = ''; });  // back to CSS idle animation
  };

  QtaleEmbedPlayer.prototype._bindAudio = function(){
    // v2.9 — IKKE fang this._els her: _render() bytter elementene (brytepunkt/container-fit),
    // og lytterne må alltid treffe de levende.
    const a = this.audio;
    a.addEventListener('play',  () => {
      if (this._els.glyph) this._els.glyph.innerHTML = PAUSE_GLYPH;
      this._els.play.setAttribute('aria-label','Pause'); this.root.classList.add('is-playing');
      this._ensureAnalyser();
      if (!this._rafId) this._rafId = requestAnimationFrame(() => this._spectrum());
    });
    a.addEventListener('pause', () => {
      if (this._els.glyph) this._els.glyph.innerHTML = this._playGlyphHTML;
      this._els.play.setAttribute('aria-label','Play'); this.root.classList.remove('is-playing');
      if (this._rafId){ cancelAnimationFrame(this._rafId); this._rafId = null; }
      this._resetSynth();
      if (this._fitPending) this._fitLayout();                   // v2.9 — utsatt container-tilpasning
    });
    a.addEventListener('ended', () => {
      this.root.classList.remove('is-playing'); if (this._els.glyph) this._els.glyph.innerHTML = this._playGlyphHTML;
      if (this._rafId){ cancelAnimationFrame(this._rafId); this._rafId = null; }
      this._resetSynth();
      if (this._fitPending) this._fitLayout();
    });
    a.addEventListener('loadedmetadata', () => { if (this._els.dur) this._els.dur.textContent = formatTime(a.duration); a.playbackRate = this.playRate; a.preservesPitch = true; });
    a.addEventListener('timeupdate', () => { if (this._els.now) this._els.now.textContent = formatTime(a.currentTime); });
    a.addEventListener('error', () => { this.root.classList.remove('is-loading'); });
  };

  // Switch active language
  QtaleEmbedPlayer.prototype.setLang = function(lang){
    if (lang === this.currentLang) return;
    this.currentLang = lang;
    if (this._els.lang){
      const flag = this._els.lang.querySelector('.qte-lang-flag');
      if (flag) flag.innerHTML = flagHTML(lang);
    }
    this._updateLabels();
    this._renderLangPanel();
    const url = this._currentUrl();
    if (url){
      const wasPlaying = !this.audio.paused;
      this.audio.src = url;
      this.audio.load();
      if (wasPlaying) this.audio.play().catch(()=>{});
    } else if (this.pollUrl){
      this.root.classList.add('is-loading');
      this._startPoll();
    }
  };

  // Poll server for audio URLs of langs not yet ready
  QtaleEmbedPlayer.prototype._startPoll = function(){
    if (this._polling) return;
    this._polling = true;
    let tries = 0;
    const tick = async () => {
      tries++;
      if (tries > 30){ this._polling = false; this.root.classList.remove('is-loading'); return; }
      try {
        // Tell the server which lang+voice the visitor needs right now → lazy
        // on-demand generation (the server only generates this combo if missing).
        const _sep = this.pollUrl.indexOf('?') >= 0 ? '&' : '?';
        const _pu = this.pollUrl + _sep + 'lang=' + encodeURIComponent(this.currentLang)
                  + '&gender=' + encodeURIComponent(this.currentVoice)
                  + '&source=' + encodeURIComponent(this.sourceLang);
        const r = await fetch(_pu, { credentials: 'omit' });
        if (r.ok){
          const j = await r.json();
          if (j && j.audio_urls){
            Object.keys(j.audio_urls).forEach(lang => {
              if (!j.audio_urls[lang]) return;
              const incoming = j.audio_urls[lang];
              const existing = this.audioByLang[lang];
              if (typeof incoming === 'string'){
                if (!existing || typeof existing !== 'string') this.audioByLang[lang] = incoming;
              } else if (typeof incoming === 'object'){
                if (!existing || typeof existing !== 'object') this.audioByLang[lang] = {};
                Object.keys(incoming).forEach(g => {
                  if (incoming[g] && !this.audioByLang[lang][g]) this.audioByLang[lang][g] = incoming[g];
                });
              }
            });
            if (this._els.panel) this._renderLangPanel();
            this._maybeCredit();
            const url = this._currentUrl();
            if (url){
              // Load the freshly-ready URL whenever it differs from what's loaded.
              // (Was `if (!this.audio.src)` — that kept the SOURCE-language audio
              // loaded when a translation arrived via poll, so switching to e.g.
              // English kept playing Norwegian. Compare and replace.)
              if (this.audio.src !== url){
                const wasPlaying = !this.audio.paused || this._resumeAfterPoll;
                this.audio.src = url;
                this.audio.load();
                if (wasPlaying) this.audio.play().catch(function(){});
              }
              this._resumeAfterPoll = false;
              this.root.classList.remove('is-loading');
              this._polling = false;   // current lang+voice ready → stop (lazy on-demand)
              if (this._downloadAfterPoll){ this._downloadAfterPoll = false; this._doDownload(url); }
              return;
            }
          }
        }
      } catch(_){}
      setTimeout(tick, 2000);
    };
    setTimeout(tick, 1500);
  };

  // ────────────────────────────────────────────────────────────────
  // v2.5 — Translation Modal (Premium Addon)
  // ────────────────────────────────────────────────────────────────
  // Mobile (<768): fullscreen slide-up. Desktop (≥768): centered overlay w/ backdrop blur.
  // Theme: prefers-color-scheme + data-theme override + footer-toggle.
  // Cache: localStorage per (post-id × lang) — permanent.
  // A11y: role=dialog, focus-trap, ESC, backdrop-close (desktop only).
  // ────────────────────────────────────────────────────────────────
  const TX_LANG_NAMES = { no:'Norsk', nb:'Norsk', nn:'Nynorsk', en:'English', sv:'Svenska', da:'Dansk',
    fi:'Suomi', de:'Deutsch', fr:'Français', es:'Español', it:'Italiano', nl:'Nederlands',
    pl:'Polski', pt:'Português', lv:'Latviešu', lt:'Lietuvių', is:'Íslenska', fo:'Føroyskt', se:'Sámegiella',
    uk:'Українська', ro:'Română', cs:'Čeština', sk:'Slovenčina', sl:'Slovenščina', hu:'Magyar', bg:'Български',
    tr:'Türkçe', el:'Ελληνικά', 'pt-br':'Português (BR)',
    et:'Eesti', ru:'Русский', hr:'Hrvatski', bs:'Bosanski', sq:'Shqip', mk:'Македонски', mt:'Malti', ga:'Gaeilge', cy:'Cymraeg', ca:'Català', ka:'ქართული', hy:'Հայերեն', az:'Azərbaycan', kk:'Қазақ', uz:'Oʻzbek', mn:'Монгол', ar:'العربية', fa:'فارسی', he:'עברית', ur:'اردو', ps:'پښتو', so:'Soomaali', am:'አማርኛ', sw:'Kiswahili', af:'Afrikaans', hi:'हिन्दी', bn:'বাংলা', ne:'नेपाली', si:'සිංහල', vi:'Tiếng Việt', th:'ไทย', fil:'Filipino', id:'Bahasa Indonesia', ms:'Bahasa Melayu', km:'ខ្មែរ', lo:'ລາວ', my:'မြန်မာ', zh:'中文', ja:'日本語', ko:'한국어' };
  // v2.7 — modal UI-tooltips følger VALGT oversettelses-språk (ikke sidens språk).
  // Default-visning EN → engelske tooltips; bytt til Norsk → norske. Fallback: en, så no.
  const TX_UI_I18N = {
    no: { close:'Lukk', choose_lang:'Velg språk', tools:'Verktøy', font_minus:'Mindre skrift', font_plus:'Større skrift', print:'Skriv ut', pdf:'PDF', copy:'Kopier tekst', share:'Del', theme:'Bytt tema', theme_title:'Bytt mellom lyst og mørkt tema', loading:'Henter oversettelse …', link_copied:'✓ Lenke kopiert' },
    en: { close:'Close', choose_lang:'Choose language', tools:'Tools', font_minus:'Smaller text', font_plus:'Larger text', print:'Print', pdf:'PDF', copy:'Copy text', share:'Share', theme:'Switch theme', theme_title:'Switch between light and dark theme', loading:'Fetching translation …', link_copied:'✓ Link copied' },
    sv: { close:'Stäng', choose_lang:'Välj språk', tools:'Verktyg', font_minus:'Mindre text', font_plus:'Större text', print:'Skriv ut', pdf:'PDF', copy:'Kopiera text', share:'Dela', theme:'Byt tema', theme_title:'Växla mellan ljust och mörkt tema', loading:'Hämtar översättning …', link_copied:'✓ Länk kopierad' },
    da: { close:'Luk', choose_lang:'Vælg sprog', tools:'Værktøjer', font_minus:'Mindre tekst', font_plus:'Større tekst', print:'Udskriv', pdf:'PDF', copy:'Kopiér tekst', share:'Del', theme:'Skift tema', theme_title:'Skift mellem lyst og mørkt tema', loading:'Henter oversættelse …', link_copied:'✓ Link kopieret' },
    de: { close:'Schließen', choose_lang:'Sprache wählen', tools:'Werkzeuge', font_minus:'Kleinere Schrift', font_plus:'Größere Schrift', print:'Drucken', pdf:'PDF', copy:'Text kopieren', share:'Teilen', theme:'Thema wechseln', theme_title:'Zwischen hellem und dunklem Thema wechseln', loading:'Übersetzung wird geladen …', link_copied:'✓ Link kopiert' },
    fr: { close:'Fermer', choose_lang:'Choisir la langue', tools:'Outils', font_minus:'Texte plus petit', font_plus:'Texte plus grand', print:'Imprimer', pdf:'PDF', copy:'Copier le texte', share:'Partager', theme:'Changer de thème', theme_title:'Basculer entre thème clair et sombre', loading:'Chargement de la traduction …', link_copied:'✓ Lien copié' },
    es: { close:'Cerrar', choose_lang:'Elegir idioma', tools:'Herramientas', font_minus:'Texto más pequeño', font_plus:'Texto más grande', print:'Imprimir', pdf:'PDF', copy:'Copiar texto', share:'Compartir', theme:'Cambiar tema', theme_title:'Alternar entre tema claro y oscuro', loading:'Cargando traducción …', link_copied:'✓ Enlace copiado' },
    it: { close:'Chiudi', choose_lang:'Scegli lingua', tools:'Strumenti', font_minus:'Testo più piccolo', font_plus:'Testo più grande', print:'Stampa', pdf:'PDF', copy:'Copia testo', share:'Condividi', theme:'Cambia tema', theme_title:'Alterna tra tema chiaro e scuro', loading:'Caricamento traduzione …', link_copied:'✓ Link copiato' },
    nl: { close:'Sluiten', choose_lang:'Taal kiezen', tools:'Hulpmiddelen', font_minus:'Kleinere tekst', font_plus:'Grotere tekst', print:'Afdrukken', pdf:'PDF', copy:'Tekst kopiëren', share:'Delen', theme:'Thema wisselen', theme_title:'Schakel tussen licht en donker thema', loading:'Vertaling laden …', link_copied:'✓ Link gekopieerd' },
    pl: { close:'Zamknij', choose_lang:'Wybierz język', tools:'Narzędzia', font_minus:'Mniejszy tekst', font_plus:'Większy tekst', print:'Drukuj', pdf:'PDF', copy:'Kopiuj tekst', share:'Udostępnij', theme:'Zmień motyw', theme_title:'Przełącz między jasnym a ciemnym motywem', loading:'Ładowanie tłumaczenia …', link_copied:'✓ Link skopiowany' },
    pt: { close:'Fechar', choose_lang:'Escolher idioma', tools:'Ferramentas', font_minus:'Texto menor', font_plus:'Texto maior', print:'Imprimir', pdf:'PDF', copy:'Copiar texto', share:'Partilhar', theme:'Mudar tema', theme_title:'Alternar entre tema claro e escuro', loading:'A carregar tradução …', link_copied:'✓ Link copiado' },
    fi: { close:'Sulje', choose_lang:'Valitse kieli', tools:'Työkalut', font_minus:'Pienempi teksti', font_plus:'Suurempi teksti', print:'Tulosta', pdf:'PDF', copy:'Kopioi teksti', share:'Jaa', theme:'Vaihda teema', theme_title:'Vaihda vaalean ja tumman teeman välillä', loading:'Ladataan käännöstä …', link_copied:'✓ Linkki kopioitu' }
  };
  function txUiStrings(lang){
    const norm = (lang === 'nb' || lang === 'nn') ? 'no' : String(lang || 'no').toLowerCase();
    return TX_UI_I18N[norm] || TX_UI_I18N.en;
  }
  const TX_LANG_ISO = { no:'no', nb:'no', nn:'no', en:'gb', sv:'se', da:'dk', fi:'fi', de:'de', fr:'fr',
    es:'es', it:'it', nl:'nl', pl:'pl', pt:'pt', is:'is', fo:'fo', lv:'lv', lt:'lt', se:'no', uk:'ua', ro:'ro',
    cs:'cz', sk:'sk', sl:'si', hu:'hu', bg:'bg', tr:'tr', el:'gr', 'pt-br':'br',
    et:'ee', ru:'ru', hr:'hr', bs:'ba', sq:'al', mk:'mk', mt:'mt', ga:'ie', cy:'gb-wls', ca:'es-ct', ka:'ge', hy:'am', az:'az', kk:'kz', uz:'uz', mn:'mn', ar:'sa', fa:'ir', he:'il', ur:'pk', ps:'af', so:'so', am:'et', sw:'ke', af:'za', hi:'in', bn:'bd', ne:'np', si:'lk', vi:'vn', th:'th', fil:'ph', id:'id', ms:'my', km:'kh', lo:'la', my:'mm', zh:'cn', ja:'jp', ko:'kr' };
  // 2026-10-28 — høyre-til-venstre-språk i Q-Text-modalen (arabisk, persisk, hebraisk, urdu, pashto)
  const TX_RTL = new Set(['ar','fa','he','ur','ps']);
  function _txFlagImg(lang){
    const iso = TX_LANG_ISO[lang] || lang;
    return `<img src="${FLAG_BASE}${iso}.svg" alt="" loading="lazy">`;
  }
  function _txFlagEmoji(lang){
    const map = { no:'🇳🇴', en:'🇬🇧', sv:'🇸🇪', da:'🇩🇰', fi:'🇫🇮', de:'🇩🇪', fr:'🇫🇷', es:'🇪🇸',
      it:'🇮🇹', nl:'🇳🇱', pl:'🇵🇱', pt:'🇵🇹', is:'🇮🇸', fo:'🇫🇴', se:'🇸🇪' };
    return map[lang] || '🏳️';
  }

  QtaleEmbedPlayer.prototype._ensureTxModal = function(){
    if (this._txModal) return this._txModal;
    const wrap = document.createElement('div');
    wrap.className = 'qte-tx-modal';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-labelledby', 'qte-tx-title-' + this._uid());
    wrap.setAttribute('aria-describedby', 'qte-tx-content-' + this._uid());
    wrap.hidden = true;
    wrap.innerHTML = `
      <div class="qte-tx-backdrop" data-tx-close></div>
      <div class="qte-tx-dialog" role="document">
        <div class="qte-tx-progress" role="progressbar" aria-hidden="true"><div class="qte-tx-progress-fill"></div></div>
        <div class="qte-tx-toast" role="status" aria-live="polite"></div>
        <header class="qte-tx-header">
          <div class="qte-tx-brand">
            <span class="qte-tx-wordmark" aria-label="Q-Text">${QWORD_SVG}<span class="qte-tx-wm-text">Text</span></span>
            <span class="qte-tx-tier-badge" hidden></span>
          </div>
          <span class="qte-tx-sep" aria-hidden="true"></span>
          <h2 class="qte-tx-title" id="qte-tx-title-${this._uid()}">
            <span class="qte-tx-title-flag" aria-hidden="true">${BOOK_SVG}</span>
            <span class="qte-tx-title-name">Oversatt versjon</span>
          </h2>
          <div class="qte-tx-flags" role="group" aria-label="Velg språk"></div>
          <button type="button" class="qte-tx-close" data-tx-close aria-label="Lukk">×</button>
        </header>
        <main class="qte-tx-content" id="qte-tx-content-${this._uid()}" tabindex="0">
          <div class="qte-tx-loading" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke-opacity=".22"/><path d="M12 2 A10 10 0 0 1 22 12"/></svg><span class="qte-tx-loading-label">Henter oversettelse …</span></div>
          <article class="qte-tx-text"></article>
        </main>
        <footer class="qte-tx-footer">
          <div class="qte-tx-tools" role="group" aria-label="Verktøy">
            <button type="button" class="qte-tx-tool" data-tx-action="font-minus" aria-label="Mindre skrift" title="Mindre skrift">A−</button>
            <button type="button" class="qte-tx-tool" data-tx-action="font-plus" aria-label="Større skrift" title="Større skrift">A+</button>
            <button type="button" class="qte-tx-tool" data-tx-action="print" aria-label="Print" title="Print">${PRINT_SVG}</button>
            <button type="button" class="qte-tx-tool" data-tx-action="pdf" aria-label="PDF" title="PDF">${PDFFILE_SVG}</button>
            <button type="button" class="qte-tx-tool" data-tx-action="copy" aria-label="Kopier tekst" title="Kopier tekst">${COPY_SVG}</button>
            <button type="button" class="qte-tx-tool" data-tx-action="share" aria-label="Del" title="Del">${SHARE_SVG}</button>
          </div>
          ${QHOME
            ? `<a class="qte-tx-credit" href="${QHOME}" target="_blank" rel="noopener noreferrer" title="Q-Tale AI Service">© ${new Date().getFullYear()} · AI Service by <b>Qtale.no</b></a>`
            : `<span class="qte-tx-credit" title="Q-Tale AI Service">© ${new Date().getFullYear()} · AI Service by <b>Q-Tale</b></span>`}
          <button type="button" class="qte-tx-tool" data-tx-action="theme" aria-label="Bytt tema" title="Bytt mellom lyst og mørkt tema">${THEME_SVG}</button>
        </footer>
        <button type="button" class="qte-tx-totop" aria-label="Til toppen" title="Til toppen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg></button>
      </div>`;
    document.body.appendChild(wrap);
    this._txModal = wrap;
    this._txDialog = wrap.querySelector('.qte-tx-dialog');
    this._txScroll = wrap.querySelector('.qte-tx-content');
    this._txContent = wrap.querySelector('.qte-tx-text');
    this._txLoading = wrap.querySelector('.qte-tx-loading');
    this._txFlagsRow = wrap.querySelector('.qte-tx-flags');
    this._txTitleFlag = wrap.querySelector('.qte-tx-title-flag');
    this._txTitleName = wrap.querySelector('.qte-tx-title-name');
    this._txProgress  = wrap.querySelector('.qte-tx-progress');
    this._txProgressFill = wrap.querySelector('.qte-tx-progress-fill');
    this._txToast     = wrap.querySelector('.qte-tx-toast');
    this._wireTxModal();
    this._wireTxMobileGestures();
    // Init font-size from localStorage
    try {
      const fs = parseInt(localStorage.getItem('qte-tx-fs') || '17', 10);
      this._txDialog.style.setProperty('--qte-tx-fs', Math.max(13, Math.min(24, fs)) + 'px');
    } catch(_){}
    // Init theme from localStorage
    try {
      const t = localStorage.getItem('qte-tx-theme');
      if (t === 'light' || t === 'dark') this._txDialog.setAttribute('data-theme', t);
    } catch(_){}
    return wrap;
  };

  QtaleEmbedPlayer.prototype._uid = function(){
    if (!this.__uid) this.__uid = 'qte' + Math.random().toString(36).slice(2, 8);
    return this.__uid;
  };

  QtaleEmbedPlayer.prototype._wireTxModal = function(){
    const wrap = this._txModal;
    const self = this;
    wrap.querySelectorAll('[data-tx-close]').forEach(el => {
      el.addEventListener('click', e => {
        // Backdrop close only on desktop (≥768)
        if (el.classList.contains('qte-tx-backdrop') && window.innerWidth < 768) return;
        self._hideTxModal();
      });
    });
    wrap.querySelectorAll('[data-tx-action]').forEach(btn => {
      btn.addEventListener('click', () => self._txAction(btn.dataset.txAction));
    });
    // ESC + focus-trap on document
    self._txKeyHandler = (e) => {
      if (wrap.hidden) return;
      if (e.key === 'Escape'){ e.preventDefault(); self._hideTxModal(); return; }
      if (e.key === 'Tab'){
        const focusables = wrap.querySelectorAll('button, [tabindex="0"]');
        if (!focusables.length) return;
        const first = focusables[0], last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
      }
    };
  };

  // v2.7.3 — mobil-gester (kun <768px): (1) drag modal NED for å lukke (native sheet-dismiss),
  // (2) «til toppen»-FAB som dukker opp når artikkelen er scrollet ned. Begge no-ops på desktop.
  QtaleEmbedPlayer.prototype._wireTxMobileGestures = function(){
    const self = this;
    const dialog = this._txDialog;
    const scroll = this._txScroll;
    const totop  = this._txModal.querySelector('.qte-tx-totop');
    if (!dialog || !scroll) return;
    const isMobile = () => (window.innerWidth || document.documentElement.clientWidth) < 768;

    // (2) til-toppen-FAB — vises når scrollet > 500px
    if (totop){
      scroll.addEventListener('scroll', () => {
        totop.classList.toggle('is-visible', isMobile() && scroll.scrollTop > 500);
      }, { passive: true });
      totop.addEventListener('click', () => {
        try { scroll.scrollTo({ top: 0, behavior: 'smooth' }); } catch(_){ scroll.scrollTop = 0; }
      });
    }

    // (1) drag-ned-for-å-lukke — kun når innholdet er på toppen (ellers = vanlig scroll)
    let startY = 0, curY = 0, dragging = false, active = false;
    dialog.addEventListener('touchstart', (e) => {
      if (!isMobile() || scroll.scrollTop > 0 || e.touches.length !== 1) { active = false; return; }
      active = true; dragging = false;
      startY = curY = e.touches[0].clientY;
      dialog.classList.remove('qte-tx-snapback');
    }, { passive: true });
    dialog.addEventListener('touchmove', (e) => {
      if (!active) return;
      curY = e.touches[0].clientY;
      const dy = curY - startY;
      if (dy > 4 && scroll.scrollTop <= 0){
        dragging = true;
        dialog.style.transform = 'translateY(' + dy + 'px)';
        if (e.cancelable) e.preventDefault();   // hindre scroll mens vi drar
      }
    }, { passive: false });
    const onEnd = () => {
      if (!active){ return; }
      active = false;
      if (!dragging){ return; }
      const dy = curY - startY;
      if (dy > 120){
        self._hideTxModal();
        dialog.style.transform = '';            // reset for neste åpning
      } else {
        dialog.classList.add('qte-tx-snapback');
        dialog.style.transform = '';
        setTimeout(() => dialog.classList.remove('qte-tx-snapback'), 280);
      }
      dragging = false;
    };
    dialog.addEventListener('touchend', onEnd);
    dialog.addEventListener('touchcancel', onEnd);
  };

  // v2.7.4 — accent-kontrast-helpere. Mørk modal-bg = #0f0f1a. Hvis kundens accent har
  // for lav kontrast mot den (WCAG non-text < 3:1), lysnes den (miks mot hvit) til den er
  // lesbar. Orange (#e85124) passerer → uendret; mørk blå (#2F6697) feiler → lysnes.
  function _qteHexRgb(h){ h=String(h||'').replace('#',''); if(h.length===3) h=h.split('').map(function(c){return c+c;}).join(''); var n=parseInt(h,16); return [ (n>>16)&255, (n>>8)&255, n&255 ]; }
  function _qteRgbHex(r){ return '#'+r.map(function(v){ v=Math.max(0,Math.min(255,Math.round(v))); return ('0'+v.toString(16)).slice(-2); }).join(''); }
  function _qteLum(r){ var a=r.map(function(v){ v/=255; return v<=0.03928? v/12.92 : Math.pow((v+0.055)/1.055,2.4); }); return 0.2126*a[0]+0.7152*a[1]+0.0722*a[2]; }
  function _qteContrast(l1,l2){ var hi=Math.max(l1,l2), lo=Math.min(l1,l2); return (hi+0.05)/(lo+0.05); }
  function _qteDarkSafeAccent(hex){
    try {
      var rgb=_qteHexRgb(hex), bg=_qteLum([15,15,26]);            // #0f0f1a
      if (_qteContrast(_qteLum(rgb), bg) >= 4.5) return hex;       // allerede lesbar
      for (var t=0.15; t<=0.85; t+=0.1){
        var mix=rgb.map(function(v){ return v+(255-v)*t; });
        if (_qteContrast(_qteLum(mix), bg) >= 4.5) return _qteRgbHex(mix);
      }
      return '#dfe7ef';                                            // fallback: lys nøytral
    } catch(_){ return hex; }
  }

  QtaleEmbedPlayer.prototype._showTxModal = function(lang){
    this._ensureTxModal();
    const wrap = this._txModal;
    // Default lang = sourceLang (kilden) — leser skal se artikkelen på SITT språk
    // først, og bytte til oversatt språk eksplisitt. (Tvilling-CC connect-feedback
    // 2026-06-13: tidligere var default første ikke-kilde, som ga sv for norske
    // lesere på en sv|no-side — uventet.) Override via data-tx-default-lang.
    if (!lang){
      const ovr = this.root.getAttribute('data-tx-default-lang');
      if (ovr && (this.langs || []).indexOf(ovr) !== -1) {
        lang = ovr;
      } else {
        lang = this.sourceLang || (this.langs && this.langs[0]) || 'en';
      }
    }
    this._txCurrentLang = lang;
    this._renderTxFlags(lang);
    // v2.7 — render tier-badge umiddelbart fra config (meta.qtext_tier overstyrer ved body-load)
    this._renderTierBadge((this.cfg && this.cfg.qtext_tier) || '');
    // v2.7.3 — nullstill ev. drag-transform + scroll/FAB fra forrige åpning
    if (this._txDialog){ this._txDialog.classList.remove('qte-tx-snapback'); this._txDialog.style.transform = ''; }
    if (this._txScroll){ this._txScroll.scrollTop = 0; }
    const _tt = this._txModal && this._txModal.querySelector('.qte-tx-totop'); if (_tt) _tt.classList.remove('is-visible');
    this._previousFocus = document.activeElement;
    // v2.6.11 — injecter player-accent som CSS-var på modal-dialog så ikoner +
    // hover-states + progress-bar + credit-lenker speiler spillerens design
    // i stedet for hardkodet Q-Tale orange. Fallback til orange hvis cfg mangler.
    const accent = (this.cfg && (this.cfg.accent_dark || this.cfg.accent_light)) || '#e85124';
    if (this._txDialog){
      // v2.7.4 — lyst tema bruker accenten direkte; mørkt tema bruker kontrast-trygg variant.
      // 2026-10-28 — egen modal-aksent fra Player Design (tx_accent_light/_dark) går foran;
      // tom/udefinert = som før (spillerens aksent). Nils: gul spiller-aksent ga for lite kontrast i lys modal.
      const txL = (this.cfg && this.cfg.tx_accent_light) || accent;
      const txD = (this.cfg && this.cfg.tx_accent_dark)  || _qteDarkSafeAccent(accent);
      this._txDialog.style.setProperty('--qte-accent-l', txL);
      this._txDialog.style.setProperty('--qte-accent-d', txD);
    }
    wrap.hidden = false;
    document.addEventListener('keydown', this._txKeyHandler);
    document.body.style.overflow = 'hidden';
    document.body.classList.add('qte-tx-open');   // gater @media print: kun isoler modal når den er åpen
    // Focus close-button initially
    setTimeout(() => { const c = wrap.querySelector('.qte-tx-close'); if (c) c.focus(); }, 50);
    this._loadTxText(lang);
  };

  QtaleEmbedPlayer.prototype._hideTxModal = function(){
    if (!this._txModal) return;
    this._txModal.hidden = true;
    document.removeEventListener('keydown', this._txKeyHandler);
    document.body.style.overflow = '';
    document.body.classList.remove('qte-tx-open');
    if (this._previousFocus && typeof this._previousFocus.focus === 'function') {
      try { this._previousFocus.focus(); } catch(_){}
    }
  };

  QtaleEmbedPlayer.prototype._renderTxFlags = function(currentLang){
    const langs = this.langs || [];
    this._txFlagsRow.innerHTML = langs.map(code => {
      const isCurrent = code === currentLang;
      const name = TX_LANG_NAMES[code] || code.toUpperCase();
      return `<button type="button" class="qte-tx-flagbtn" data-lang="${code}" aria-current="${isCurrent}" aria-label="${name}" title="${name}">${_txFlagImg(code)}</button>`;
    }).join('');
    this._txFlagsRow.querySelectorAll('.qte-tx-flagbtn').forEach(btn => {
      btn.addEventListener('click', () => {
        const lang = btn.dataset.lang;
        if (lang === this._txCurrentLang) return;
        this._txCurrentLang = lang;
        this._renderTxFlags(lang);
        this._loadTxText(lang);
      });
    });
    // Update title — beholder book-SVG (ingen emoji) + setter språknavn
    // (Tidligere ble title-flag overskrevet med språk-emoji — fjernet per system-policy.)
    this._txTitleFlag.innerHTML = BOOK_SVG;
    this._txTitleName.textContent = TX_LANG_NAMES[currentLang] || currentLang.toUpperCase();
    // v2.7 — alle modal-tooltips følger valgt språk
    this._applyTxUiLang(currentLang);
  };

  // v2.7 — sett aria-label/title på alle modal-kontroller til valgt oversettelses-språk.
  // Kalt fra _renderTxFlags (åpning + språkbytte). Default-visning EN → engelske tooltips.
  QtaleEmbedPlayer.prototype._applyTxUiLang = function(lang){
    if (!this._txModal) return;
    const t = txUiStrings(lang);
    this._txUi = t;
    const m = this._txModal;
    const setBoth = (sel, label) => { const el = m.querySelector(sel); if (el && label){ el.setAttribute('aria-label', label); el.setAttribute('title', label); } };
    const setAria = (sel, label) => { const el = m.querySelector(sel); if (el && label) el.setAttribute('aria-label', label); };
    setAria('.qte-tx-flags', t.choose_lang);
    setAria('.qte-tx-close', t.close);
    setAria('.qte-tx-tools', t.tools);
    setBoth('[data-tx-action="font-minus"]', t.font_minus);
    setBoth('[data-tx-action="font-plus"]', t.font_plus);
    setBoth('[data-tx-action="print"]', t.print);
    setBoth('[data-tx-action="pdf"]', t.pdf);
    setBoth('[data-tx-action="copy"]', t.copy);
    setBoth('[data-tx-action="share"]', t.share);
    const themeBtn = m.querySelector('[data-tx-action="theme"]');
    if (themeBtn){ themeBtn.setAttribute('aria-label', t.theme); themeBtn.setAttribute('title', t.theme_title || t.theme); }
    const ll = m.querySelector('.qte-tx-loading-label');
    if (ll) ll.textContent = t.loading;
  };

  QtaleEmbedPlayer.prototype._loadTxText = function(lang){
    const postId  = this.root.getAttribute('data-post-id') || '0';
    const txUrl   = this.root.getAttribute('data-tx-url') || '';
    // v2.6.9 — bumpet cache-prefix til `qte-tx3` så eldre cache (uten credit-meta) forkastes.
    // Lagrer body separat fra meta så credit-header/footer alltid bygges on-render fra
    // ferskeste meta-info (forfatter kan ha oppdatert biografien siden cache ble lagret).
    const cacheKey = `qte-tx5-${postId}-${lang}`;
    const metaKey  = cacheKey + '-meta';
    try {
      const cachedBody = localStorage.getItem(cacheKey);
      const cachedMetaStr = localStorage.getItem(metaKey);
      if (cachedBody){
        let cachedMeta = null;
        try { cachedMeta = cachedMetaStr ? JSON.parse(cachedMetaStr) : null; } catch(_){}
        this._renderTxBody(this._buildArticleHTML(cachedBody, cachedMeta));
        return;
      }
    } catch(_){}
    // Show loading spinner
    this._txLoading.hidden = false;
    this._txContent.innerHTML = '';
    if (txUrl){
      const url = txUrl.replace('__LANG__', encodeURIComponent(lang));
      fetch(url, { credentials: 'omit', headers: { 'Accept': 'application/json' } })
        .then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)))
        .then(data => {
          this._txLoading.hidden = true;
          const text   = (data && typeof data.text === 'string') ? data.text : '';
          const format = (data && data.format) || 'plain';
          const meta   = (data && data.meta) || null;
          if (text){
            // Server v2.6.7+ returnerer strukturert HTML (h1/p/ul/strong/lenker bevart).
            // Eldre serverversjoner returnerer flat tekst → wrap i <p> som før.
            const bodyHtml = (format === 'html' || /^\s*<(h[1-6]|p|ul|ol|blockquote)\b/i.test(text))
              ? text
              : this._txTextToHTML(text);
            // v2.6.9 — wrap article med credit-header (tittel + permalink) og credit-footer
            // (forfatter + rolle + dato) hvis server sendte meta. Juridisk nødvendig for
            // redaksjonelt innhold (kilde-attribusjon + forfatter-credits).
            // Lagre body + meta SEPARAT i localStorage så credit-wrap bygges ferskt ved
            // hver render (bio/dato kan endre seg uten å invalidere body-oversettelsen).
            try {
              localStorage.setItem(cacheKey, bodyHtml);
              if (meta) localStorage.setItem(metaKey, JSON.stringify(meta));
            } catch(_){}
            this._renderTxBody(this._buildArticleHTML(bodyHtml, meta));
          } else {
            this._renderTxBody('<p style="opacity:.6;"><em>Ingen tekst returnert fra backend.</em></p>');
          }
        })
        .catch(err => {
          this._txLoading.hidden = true;
          this._renderTxBody(`<p style="opacity:.6;"><em>Klarte ikke å hente oversettelse: ${this._txEscape(String(err.message || err))}.</em></p>`);
        });
      return;
    }
    // Fallback (test-side u/plugin): les fra DOM via data-content-sel.
    // Tvilling-CC connect-feedback 2026-06-13: tidligere skrapet vi
    // `.entry-content, article` auto + viste «⚠️ Standalone-modus» til
    // sluttbruker. Det er WP-sentrisk og treffer feil element på non-WP-sider.
    // Nå krever vi EKSPLISITT data-content-sel; ellers ingen skraping.
    const contentSel = this.root.getAttribute('data-content-sel');
    let sourceText = '';
    if (contentSel){
      const articleEl = document.querySelector(contentSel);
      sourceText = articleEl ? (articleEl.innerText || articleEl.textContent || '').trim() : '';
    } else {
      try { console.warn('[qtale] Q-Text åpnet uten data-tx-url eller data-content-sel — viser tom modal. Sett data-tx-url (Connect/WP-mønster) eller data-content-sel (manuell selektor) for å aktivere oversettelse.'); } catch(_){}
    }
    setTimeout(() => {
      this._txLoading.hidden = true;
      if (sourceText){
        // Ren visning — ingen synlig dev-advarsel (logges kun til konsoll over).
        this._renderTxBody(this._txTextToHTML(sourceText));
      } else {
        this._renderTxBody('<p style="opacity:.6;"><em>Innholdet er ikke tilgjengelig akkurat nå.</em></p>');
      }
    }, 200);
  };

  // Tekst → enkel HTML (paragrafer + linjeskift, escaped)
  QtaleEmbedPlayer.prototype._txTextToHTML = function(text){
    const esc = this._txEscape(text).trim();
    if (!esc) return '';
    return '<p>' + esc.replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>') + '</p>';
  };

  QtaleEmbedPlayer.prototype._renderTxBody = function(html){
    this._txLoading.hidden = true;
    this._txContent.innerHTML = html;
    try {
      const _l = this._txCurrentLang || this.sourceLang || '';
      this._txContent.setAttribute('dir', TX_RTL.has(_l) ? 'rtl' : 'ltr');
      if (_l) this._txContent.setAttribute('lang', _l);
    } catch(_){}
  };

  QtaleEmbedPlayer.prototype._txEscape = function(s){
    return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
  };

  // v2.6.17 — Q-Text tier-badge i modal-header. SVG-ikon per tier (star/zap/trophy).
  QtaleEmbedPlayer.prototype._renderTierBadge = function(tier){
    if (!this._txModal) return;
    const badge = this._txModal.querySelector('.qte-tx-tier-badge');
    if (!badge) return;
    const t = (tier || '').toLowerCase();
    if (t !== 'access' && t !== 'pro' && t !== 'enterprise'){
      badge.hidden = true;
      return;
    }
    // v2.7 — "nice" badge: per-tier ikon (Access=star, Pro=zap, Enterprise=crown) + label.
    // Q-Text-wordmark eier brandingen i venstre cluster; badge viser KUN pakken (ikke "Q-Text" igjen).
    const TIER_ICON  = { access: TIER_STAR_SVG, pro: TIER_ZAP_SVG, enterprise: TIER_CROWN_SVG };
    const TIER_LABEL = { access: 'Access', pro: 'Pro', enterprise: 'Enterprise' };
    badge.setAttribute('data-tier', t);
    badge.innerHTML = TIER_ICON[t] + '<span>' + TIER_LABEL[t] + '</span>';
    badge.hidden = false;
  };

  // v2.6.9 — pakk artikkel-body i credit-header + credit-footer. Header har post-tittel
  // + permalink (klikkbar) + separator. Footer har separator + forfatter-navn + rolle
  // + publiserings-tidspunkt. Juridisk nødvendig for redaksjonelt innhold.
  QtaleEmbedPlayer.prototype._buildArticleHTML = function(bodyHtml, meta){
    if (!meta || (!meta.title && !meta.author_name && !meta.permalink)) return bodyHtml;
    // v2.6.17 — render tier-badge i header (utenfor body) når meta.qtext_tier finnes
    this._renderTierBadge(meta.qtext_tier || (this.cfg && this.cfg.qtext_tier) || '');
    const esc = (s) => this._txEscape(String(s || ''));
    // v2.6.14 — bruk oversatt tittel hvis tilgjengelig, fall til original
    const displayTitle = meta.title_translated || meta.title || '';
    let header = '';
    if (displayTitle || meta.permalink){
      header = '<div class="qte-tx-credit-header">'
             + (displayTitle ? '<h1 class="qte-tx-credit-title">' + esc(displayTitle) + '</h1>' : '')
             + (meta.permalink ? '<a class="qte-tx-credit-source" href="' + esc(meta.permalink) + '" target="_blank" rel="noopener noreferrer">' + esc(meta.permalink) + '</a>' : '')
             + '</div>';
    }
    let footer = '';
    if (meta.author_name || meta.published_human){
      footer = '<div class="qte-tx-credit-footer">'
             + (meta.author_name ? '<div class="qte-tx-credit-author">' + esc(meta.author_name) + '</div>' : '')
             + (meta.author_title ? '<div class="qte-tx-credit-role">' + esc(meta.author_title) + '</div>' : '')
             + (meta.published_human ? '<div class="qte-tx-credit-date">Publisert ' + esc(meta.published_human) + '</div>' : '')
             + '</div>';
    }
    return header + bodyHtml + footer;
  };

  QtaleEmbedPlayer.prototype._txAction = function(action){
    const self = this;
    if (action === 'font-minus' || action === 'font-plus'){
      const cur = parseInt(getComputedStyle(this._txDialog).getPropertyValue('--qte-tx-fs') || '17', 10) || 17;
      const next = Math.max(13, Math.min(24, cur + (action === 'font-plus' ? 1 : -1)));
      this._txDialog.style.setProperty('--qte-tx-fs', next + 'px');
      try { localStorage.setItem('qte-tx-fs', String(next)); } catch(_){}
    }
    else if (action === 'print'){
      try { window.print(); } catch(_){}
    }
    else if (action === 'pdf'){
      this._txGeneratePdf();
    }
    else if (action === 'copy'){
      const text = this._txContent.innerText || this._txContent.textContent || '';
      if (navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(text).then(() => self._txFlashTool('copy', '✓')).catch(()=>{});
      }
    }
    else if (action === 'share'){
      const title = document.title || 'Q-Tale oversatt artikkel';
      const text  = (this._txContent.innerText || '').slice(0, 280);
      const url   = location.href;
      if (navigator.share){
        navigator.share({ title, text, url }).catch(()=>{});
      } else {
        try { navigator.clipboard.writeText(url); self._txFlashTool('share', (self._txUi && self._txUi.link_copied) || '✓ Lenke kopiert'); } catch(_){}
      }
    }
    else if (action === 'theme'){
      const cur = this._txDialog.getAttribute('data-theme');
      const next = cur === 'dark' ? 'light' : (cur === 'light' ? '' : 'dark');
      if (next) this._txDialog.setAttribute('data-theme', next);
      else this._txDialog.removeAttribute('data-theme');
      try { localStorage.setItem('qte-tx-theme', next || ''); } catch(_){}
    }
  };

  QtaleEmbedPlayer.prototype._txFlashTool = function(action, label){
    const btn = this._txModal.querySelector(`[data-tx-action="${action}"]`);
    if (!btn) return;
    // v2.5.1 — bevarer SVG innhold; legger til 'is-ok' klasse + ✓-overlay via ::after-data
    btn.classList.add('qte-tx-tool-ok');
    btn.setAttribute('data-flash', label || '✓');
    setTimeout(() => { btn.classList.remove('qte-tx-tool-ok'); btn.removeAttribute('data-flash'); }, 1200);
  };

  // ── v2.5 Fase 4 — Progress-bar / toast / PDF-eksport av oversatt tekst ─────────
  QtaleEmbedPlayer.prototype._txProgressShow = function(percentOrNull){
    if (!this._txProgress) return;
    this._txProgress.classList.add('is-on');
    if (percentOrNull == null){
      this._txProgress.classList.add('is-indeterminate');
      this._txProgressFill.style.width = '';
    } else {
      this._txProgress.classList.remove('is-indeterminate');
      this._txProgressFill.style.width = Math.max(0, Math.min(100, percentOrNull)) + '%';
    }
  };
  QtaleEmbedPlayer.prototype._txProgressHide = function(){
    if (!this._txProgress) return;
    this._txProgress.classList.remove('is-on', 'is-indeterminate');
    this._txProgressFill.style.width = '0';
  };
  QtaleEmbedPlayer.prototype._txToastShow = function(msg, kind){
    if (!this._txToast) return;
    this._txToast.textContent = msg;
    this._txToast.setAttribute('data-kind', kind || '');
    this._txToast.classList.add('is-on');
    clearTimeout(this._txToastTimer);
    this._txToastTimer = setTimeout(() => this._txToast.classList.remove('is-on'), 2400);
  };

  QtaleEmbedPlayer.prototype._txGeneratePdf = function(){
    const self = this;
    const lang = this._txCurrentLang || (this.cfg && this.cfg.translate_langs && this.cfg.translate_langs[0]) || 'no';
    const tpl  = this.root.dataset.txPdfUrl || '';
    const btn = this._txModal.querySelector('[data-tx-action="pdf"]');
    if (btn) btn.disabled = true;

    // Progress: faste etapper (henter tekst → bygger PDF → laster ned)
    this._txProgressShow(8);
    let ticker = 8;
    const t1 = setInterval(() => {
      ticker = Math.min(70, ticker + 4);
      self._txProgressShow(ticker);
    }, 600);

    // PDF-kilde — to moduser:
    //   WP:      data-tx-pdf-url = plugin-server-endepunkt (GET ferdig branded PDF).
    //   non-WP:  POST modalens oversatte innhold (fra cache) til qtale /api/pdf-html
    //            → branded artikkel-PDF (egen typografi, ingen nettsted-chrome).
    let fetchPromise;
    if (tpl){
      const url = tpl.replace('__LANG__', encodeURIComponent(lang));
      fetchPromise = fetch(url, { credentials: 'same-origin' });
    } else {
      const ep = this.root.dataset.pdfHtmlEndpoint || (QHOME ? QHOME + '/api/pdf-html' : '');
      const postId = this.root.getAttribute('data-post-id') || '0';
      const cacheKey = 'qte-tx5-' + postId + '-' + lang;
      let body = '', meta = {};
      try {
        body = localStorage.getItem(cacheKey) || '';
        const ms = localStorage.getItem(cacheKey + '-meta');
        meta = ms ? (JSON.parse(ms) || {}) : {};
      } catch(_){}
      if (!body && this._txContent) body = this._txContent.innerHTML || '';
      if (!body || body.length < 4){
        clearInterval(t1); this._txProgressHide();
        this._txToastShow('Åpne oversettelsen først', 'error');
        if (btn) btn.disabled = false;
        return;
      }
      const payload = {
        title:           (meta && meta.title) || document.title || 'Q-Tale',
        body_html:       body,
        brand:           this.root.dataset.pdfBrand || QBRAND,
        audio:           (this._currentUrl && this._currentUrl()) || '',
        lang:            lang,
        source_url:      this.root.dataset.permalink || location.href,
        author_name:     (meta && meta.author) || '',
        author_title:    (meta && meta.role) || '',
        published_human: (meta && meta.date) || '',
        qtext_tier:      (this.cfg && this.cfg.qtext_tier) || ''
      };
      fetchPromise = fetch(ep, { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    }

    // Åpne PDF i ny fane (browser viser i innebygd viewer m/ zoom/print/save).
    // Fetch som blob, lag object-URL, åpne i ny fane. Object-URL revokes etter 60s.
    fetchPromise
      .then(r => {
        clearInterval(t1);
        self._txProgressShow(85);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.blob();
      })
      .then(blob => {
        self._txProgressShow(100);
        // Tving inline-disposition uavhengig av server-header
        const pdfBlob = blob.type === 'application/pdf' ? blob : blob.slice(0, blob.size, 'application/pdf');
        const obj = URL.createObjectURL(pdfBlob);
        // 2026-06-13: bug-fanget av tvilling-CC — noopener på blob:-URL severer
        // koblingen den nye fanen trenger for å lese blobben (blob-URLer er
        // bundet til opphavs-konteksten), resultat blank fane. Blob er same-
        // origin → noopener er unødvendig her.
        const win = window.open(obj, '_blank');
        if (!win) {
          // Popup blokkert (sjelden ved user-initiert klikk, men fallback): bytt fane via link
          const a = document.createElement('a');
          a.href = obj; a.target = '_blank';
          // INGEN rel="noopener noreferrer" — samme grunn som over.
          document.body.appendChild(a); a.click(); a.remove();
        }
        setTimeout(() => URL.revokeObjectURL(obj), 60000);
        self._txToastShow('PDF åpnet i ny fane', 'ok');
        setTimeout(() => self._txProgressHide(), 500);
      })
      .catch(err => {
        clearInterval(t1);
        self._txProgressHide();
        self._txToastShow('PDF feilet — prøv igjen', 'error');
        try { console.error('qtale tx-pdf', err); } catch(_){}
      })
      .finally(() => {
        if (btn) btn.disabled = false;
      });
  };

  // ────────────────────────────────────────────────────────────────
  // Auto-init
  // ────────────────────────────────────────────────────────────────
  const INSTANCES = new WeakSet();

  function initAll(root){
    injectCSS();
    const scope = root || document;
    scope.querySelectorAll('[data-qtale-embed]').forEach(el => {
      if (INSTANCES.has(el)) return;
      INSTANCES.add(el);
      try { new QtaleEmbedPlayer(el); }
      catch(e){ if (console && console.error) console.error('Q-Tale embed-player init failed:', e); }
    });
  }

  function boot(){
    initAll();
    if (typeof MutationObserver === 'function'){
      const mo = new MutationObserver(muts => {
        muts.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) initAll(n); }));
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  global.QtaleEmbedPlayer = {
    init: (el) => { injectCSS(); if (!INSTANCES.has(el)){ INSTANCES.add(el); new QtaleEmbedPlayer(el); } },
    initAll: initAll,
  };
})(window);
