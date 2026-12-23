/**
 * Q-Tale Player — portable embed for customer sites.
 *
 *   Served from qtale.no/static and bundled with the Q-Tale WordPress plugin.
 *   <div data-qtale-player
 *        data-style="odin"           (odin | tor — default: odin)
 *        data-theme="auto"           (auto | dark | light — default: auto)
 *        data-audio-url="https://..."(optional initial audio)
 *        data-lang="no-finn"         (initial voice id OR lang code like "NO")
 *        data-voices='[...]'         (JSON array — see VOICES format below)
 *        data-remember="true"        (persist voice+lang choice in localStorage)
 *        data-remember-key="qtale"   (localStorage key prefix — default "qtale")
 *        data-on-language-change="cb"(global fn name — fires on lang switch)
 *        data-on-voice-change="cb"   (global fn name — fires on voice switch)
 *   ></div>
 *
 * VOICES format (each entry = one voice):
 *   {
 *     key:       "no-finn",         // unique voice id
 *     lang:      "NO",              // language code (uppercase 2-letter or "SAMI")
 *     iso:       "no",              // ISO 3166-1 for flag-icons (or "sami")
 *     code:      "NO",              // ABC fallback shown in ABC-mode of lang grid
 *     langLabel: "Norsk",           // optional, used by host page
 *     name:      "Finn",            // voice display name
 *     gender:    "f" | "m" | "n",
 *     engine:    "azure" | "giellalt" | "piper" | "kokoro" | "meta_mms" | "meta",
 *     backendId: "nb-NO-FinnNeural",
 *   }
 *
 * Lang grid dedupes by `lang`. Voice dropdown filters voices to current lang.
 * Engine pills: Odin shows current; Tor shows all engines available for current lang
 * (clickable to switch voice to first one matching).
 *
 * Auto-initializes on DOMContentLoaded + on MutationObserver insertions.
 * Public API: QtalePlayer.init(el), QtalePlayer.initAll(root), QtalePlayer.create(el, opts)
 * Instance API: setVoice(key), setLang(code), setAudioUrl(url), play(), pause(),
 *               setTranslating(bool), currentVoice(), currentLang()
 */
(function(global){
  'use strict';

  // Flag icons ship next to this script (/static/flags/ on qtale.no, assets/flags/ in the
  // WordPress plugin where QTALE_EMBED_ASSETS.flags points at them). No CDN.
  const _SELF = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? String(document.currentScript.src) : '';
  const _SELF_DIR = _SELF ? _SELF.replace(/[?#].*$/, '').replace(/\/[^/]*$/, '') : '';
  const LOCAL_FLAGS = (_SELF_DIR ? _SELF_DIR.replace(/\/js$/, '') : '/static') + '/flags';

  // ─────────────────────────────────────────────────────────────────
  // CSS — wholesale port from app.qtale.no/player (Odin + Tor only)
  // ─────────────────────────────────────────────────────────────────
  const CSS = `
@keyframes qp-drop{from{opacity:0;transform:translateY(-4px);}to{opacity:1;transform:translateY(0);}}
@keyframes qp-translate-pulse{0%,100%{opacity:.4;}50%{opacity:1;}}

/* ═════ ODIN — Premium Pill (vidar) — DARK ═════ */
.qtv2{display:flex;align-items:center;gap:10px;height:62px;max-width:640px;width:100%;padding:0 16px;border-radius:99px;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.08);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-sizing:border-box;position:relative;}
.qtv2 *{box-sizing:border-box;}
.qtv2.vidar{flex-wrap:wrap;row-gap:6px;height:auto;padding:10px 16px;min-height:62px;}
.qtv2-play{all:unset;cursor:pointer;flex-shrink:0;width:40px;height:40px;border-radius:50%;background:rgba(232,81,36,.12);border:1px solid rgba(232,81,36,.3);display:flex;align-items:center;justify-content:center;transition:transform .15s,box-shadow .15s,background .15s;color:#fff;}
.qtv2-play:hover{transform:scale(1.08);background:rgba(232,81,36,.22);box-shadow:0 0 18px rgba(232,81,36,.35);}
.qtv2-voice-wrap{position:relative;flex-shrink:0;}
.qtv2-voice-btn{all:unset;cursor:pointer;display:flex;align-items:center;gap:6px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);border-radius:99px;padding:5px 10px 5px 8px;transition:border-color .15s,background .15s;}
.qtv2-voice-btn:hover{border-color:rgba(232,81,36,.5);background:rgba(232,81,36,.08);}
.qtv2-vname{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:13px;color:#fff;white-space:nowrap;}
.qtv2-gender{font-size:11px;color:rgba(255,255,255,.45);display:inline-flex;align-items:center;}
.qtv2-chev{color:rgba(255,255,255,.5);transition:transform .2s;flex-shrink:0;}
.qtv2-chev.open{transform:rotate(180deg);}
.qtv2-wave{display:flex;align-items:center;gap:2px;flex:1;height:28px;cursor:pointer;min-width:0;}
.qtv2-bar{flex:1;border-radius:2px;background:rgba(255,255,255,.1);min-width:2px;transition:background .12s;}
.qtv2-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(255,255,255,.4);white-space:nowrap;flex-shrink:0;}
.qtv2-now{color:rgba(255,255,255,.78);font-weight:700;}
.qtv2-dl{all:unset;cursor:pointer;flex-shrink:0;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.4);transition:color .15s,background .15s;}
.qtv2-dl:hover{color:#fff;background:rgba(255,255,255,.08);}

/* ═════ ODIN — Premium Pill — LIGHT ═════ */
.qt2l{display:flex;align-items:center;gap:10px;height:62px;max-width:640px;width:100%;padding:0 16px;border-radius:99px;background:rgba(255,255,255,.72);border:1px solid rgba(0,0,0,.06);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 1px 2px rgba(0,0,0,.04),0 8px 32px rgba(0,0,0,.06),inset 0 1px 0 rgba(255,255,255,.8);box-sizing:border-box;position:relative;}
.qt2l *{box-sizing:border-box;}
.qt2l.vidar{flex-wrap:wrap;row-gap:6px;height:auto;padding:10px 16px;min-height:62px;}
.qt2l-play{all:unset;cursor:pointer;flex-shrink:0;width:40px;height:40px;border-radius:50%;background:rgba(232,81,36,.08);border:1px solid rgba(232,81,36,.18);display:flex;align-items:center;justify-content:center;transition:transform .15s,box-shadow .15s,background .15s;color:#1a1a2e;}
.qt2l-play:hover{transform:scale(1.08);background:rgba(232,81,36,.15);box-shadow:0 0 18px rgba(232,81,36,.25);}
.qt2l-voice-wrap{position:relative;flex-shrink:0;}
.qt2l-voice-btn{all:unset;cursor:pointer;display:flex;align-items:center;gap:6px;background:rgba(0,0,0,.04);border:1px solid rgba(0,0,0,.08);border-radius:99px;padding:5px 10px 5px 8px;transition:border-color .15s,background .15s;}
.qt2l-voice-btn:hover{border-color:rgba(232,81,36,.4);background:rgba(232,81,36,.06);}
.qt2l-vname{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:13px;color:#1a1a2e;white-space:nowrap;}
.qt2l-gender{font-size:11px;color:rgba(0,0,0,.4);display:inline-flex;align-items:center;}
.qt2l-chev{color:rgba(0,0,0,.45);transition:transform .2s;flex-shrink:0;}
.qt2l-chev.open{transform:rotate(180deg);}
.qt2l-wave{display:flex;align-items:center;gap:2px;flex:1;height:28px;cursor:pointer;min-width:0;}
.qt2l-bar{flex:1;border-radius:2px;background:rgba(0,0,0,.08);min-width:2px;transition:background .12s;}
.qt2l-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(0,0,0,.35);white-space:nowrap;flex-shrink:0;}
.qt2l-now{color:rgba(0,0,0,.6);font-weight:700;}
.qt2l-dl{all:unset;cursor:pointer;flex-shrink:0;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(0,0,0,.35);transition:color .15s,background .15s;}
.qt2l-dl:hover{color:#E85124;background:rgba(232,81,36,.08);}

/* ═════ TOR — Premium Square (baldr) ═════ */
.qsq1{width:260px;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:16px;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);display:flex;flex-direction:column;gap:14px;box-sizing:border-box;position:relative;}
.qsq1 *{box-sizing:border-box;}
.qsq1.baldr{width:100%;max-width:340px;}
.qsq1.baldr .qsq1-header{flex-wrap:wrap;row-gap:8px;}
.qsq1.baldr .qp-engines{flex-basis:100%;justify-content:flex-end;}
.qsq1-header{display:flex;align-items:center;gap:10px;}
.qsq1-info{flex:1;min-width:0;}
.qsq1-name{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:800;font-size:15px;color:#fff;display:block;}
.qsq1-wave{display:flex;align-items:center;gap:2px;height:40px;cursor:pointer;}
.qsq1-bar{flex:1;border-radius:2px;background:rgba(255,255,255,.08);min-width:2px;transition:background .12s;}
.qsq1-controls{display:flex;align-items:center;gap:10px;}
.qsq1-play{all:unset;cursor:pointer;flex-shrink:0;width:38px;height:38px;border-radius:50%;background:rgba(232,81,36,.12);border:1px solid rgba(232,81,36,.3);display:flex;align-items:center;justify-content:center;transition:transform .15s,box-shadow .15s,background .15s;color:#fff;}
.qsq1-play:hover{transform:scale(1.08);background:rgba(232,81,36,.22);box-shadow:0 0 18px rgba(232,81,36,.35);}
.qsq1-time{flex:1;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(255,255,255,.35);}
.qsq1-now{color:rgba(255,255,255,.78);font-weight:700;}
.qsq1-dl{all:unset;cursor:pointer;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.4);}
.qsq1-dl:hover{color:#fff;background:rgba(255,255,255,.08);}

/* Dark players (qtv2 Odin, qsq1 Tor) on LIGHT host page — boost contrast */
:root[data-theme="day"] .qtv2,
:root[data-theme="day"] .qsq1{
  background:rgba(11,14,23,.92);
  border-color:rgba(11,14,23,.30);
  box-shadow:0 6px 18px rgba(11,14,23,.18);
}
/* Light players (qt2l Odin, qsq1l Tor) on DARK host page — boost opacity */
:root:not([data-theme="day"]) .qt2l,
:root:not([data-theme="day"]) .qsq1l{
  background:rgba(255,255,255,.96);
  border-color:rgba(255,255,255,.18);
  box-shadow:0 6px 22px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.85);
}

.qsq1l{width:260px;background:rgba(255,255,255,.72);border:1px solid rgba(0,0,0,.06);border-radius:16px;padding:16px;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 1px 2px rgba(0,0,0,.04),0 8px 32px rgba(0,0,0,.06),inset 0 1px 0 rgba(255,255,255,.8);display:flex;flex-direction:column;gap:14px;box-sizing:border-box;position:relative;}
.qsq1l *{box-sizing:border-box;}
.qsq1l.baldr{width:100%;max-width:340px;}
.qsq1l.baldr .qsq1l-header{flex-wrap:wrap;row-gap:8px;}
.qsq1l.baldr .qp-engines{flex-basis:100%;justify-content:flex-end;}
.qsq1l-header{display:flex;align-items:center;gap:10px;}
.qsq1l-info{flex:1;min-width:0;}
.qsq1l-name{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:800;font-size:15px;color:#1a1a2e;display:block;}
.qsq1l-wave{display:flex;align-items:center;gap:2px;height:40px;cursor:pointer;}
.qsq1l-bar{flex:1;border-radius:2px;background:rgba(0,0,0,.07);min-width:2px;transition:background .12s;}
.qsq1l-controls{display:flex;align-items:center;gap:10px;}
.qsq1l-play{all:unset;cursor:pointer;flex-shrink:0;width:38px;height:38px;border-radius:50%;background:rgba(232,81,36,.08);border:1px solid rgba(232,81,36,.18);display:flex;align-items:center;justify-content:center;transition:transform .15s,box-shadow .15s,background .15s;color:#1a1a2e;}
.qsq1l-play:hover{transform:scale(1.08);background:rgba(232,81,36,.15);box-shadow:0 0 18px rgba(232,81,36,.25);}
.qsq1l-time{flex:1;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(0,0,0,.35);}
.qsq1l-now{color:rgba(0,0,0,.78);font-weight:700;}
.qsq1l-dl{all:unset;cursor:pointer;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(0,0,0,.3);}
.qsq1l-dl:hover{color:#E85124;background:rgba(232,81,36,.08);}

/* ═════ ENGINE BADGES ═════ */
.qp-engines{display:flex;gap:4px;flex-shrink:0;}
.qp-eng-btn{all:unset;font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-size:7.5px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;padding:3px 7px;border-radius:999px;line-height:1;cursor:pointer;border:1px solid transparent;opacity:.55;transition:opacity .12s,background .12s;}
.qp-eng-btn.active{opacity:1;}
.qp-eng-btn.disabled{opacity:.25;cursor:not-allowed;}
.qp-eng-btn.single{cursor:default;opacity:.9;}
.qp-eng-azure-d   {background:rgba(167,139,250,.14);color:#c4b5fd;border-color:rgba(167,139,250,.4);}
.qp-eng-kokoro-d  {background:rgba(56,189,248,.12);color:#7dd3fc;border-color:rgba(56,189,248,.4);}
.qp-eng-piper-d   {background:rgba(34,197,94,.12);color:#4ade80;border-color:rgba(34,197,94,.4);}
.qp-eng-giellalt-d{background:rgba(251,191,36,.14);color:#fbbf24;border-color:rgba(251,191,36,.4);}
.qp-eng-meta-d, .qp-eng-meta_mms-d{background:rgba(244,114,182,.14);color:#f9a8d4;border-color:rgba(244,114,182,.4);}
.qp-eng-azure-l   {background:rgba(109,40,217,.08);color:#7c3aed;border-color:rgba(109,40,217,.2);}
.qp-eng-kokoro-l  {background:rgba(14,165,233,.08);color:#0284c7;border-color:rgba(14,165,233,.22);}
.qp-eng-piper-l   {background:rgba(22,163,74,.08);color:#16a34a;border-color:rgba(22,163,74,.22);}
.qp-eng-giellalt-l{background:rgba(180,130,0,.08);color:#a16207;border-color:rgba(180,130,0,.22);}
.qp-eng-meta-l, .qp-eng-meta_mms-l{background:rgba(219,39,119,.08);color:#be185d;border-color:rgba(219,39,119,.22);}

/* ═════ LANG-DROPDOWN (6-col flag grid + Flags/ABC toggle) ═════ */
.qp-lang-dropdown{position:fixed;width:300px;padding:8px;border-radius:14px;z-index:100000;animation:qp-drop .15s ease-out;}
.qp-lang-dropdown-d{background:rgba(13,17,23,.97);border:1px solid rgba(255,255,255,.10);backdrop-filter:blur(20px);box-shadow:0 16px 48px rgba(0,0,0,.7);}
.qp-lang-dropdown-l{background:rgba(255,255,255,.97);border:1px solid rgba(0,0,0,.08);backdrop-filter:blur(20px);box-shadow:0 16px 48px rgba(0,0,0,.15),0 2px 6px rgba(0,0,0,.06);}
.qp-lang-toggle{display:flex;gap:4px;margin-bottom:8px;padding:2px;border-radius:8px;}
.qp-lang-toggle-d{background:rgba(255,255,255,.04);}
.qp-lang-toggle-l{background:rgba(0,0,0,.03);}
.qp-lt-btn{all:unset;cursor:pointer;flex:1;padding:5px 8px;border-radius:6px;font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:4px;transition:all .15s;}
.qp-lt-btn-d{color:rgba(255,255,255,.4);}
.qp-lt-btn-d:hover:not(.active){background:rgba(255,255,255,.06);color:rgba(255,255,255,.7);}
.qp-lt-btn-d.active{background:rgba(232,81,36,.18);color:#ff6b3d;}
.qp-lt-btn-l{color:rgba(0,0,0,.4);}
.qp-lt-btn-l:hover:not(.active){background:rgba(0,0,0,.04);color:rgba(0,0,0,.65);}
.qp-lt-btn-l.active{background:rgba(232,81,36,.12);color:#E85124;}
.qp-lang-grid{display:grid;grid-template-columns:repeat(6,1fr);gap:3px;overflow:visible;padding:2px;max-height:280px;overflow-y:auto;}
.qp-lang-item{all:unset;cursor:pointer;display:flex;align-items:center;justify-content:center;height:36px;border-radius:8px;font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:800;font-size:11px;transition:background .12s,transform .12s;}
.qp-lang-item-d{color:rgba(255,255,255,.65);}
.qp-lang-item-d:hover{background:rgba(255,255,255,.08);transform:scale(1.06);}
.qp-lang-item-d.active{background:rgba(232,81,36,.22);box-shadow:inset 0 0 0 1px rgba(232,81,36,.5);}
.qp-lang-item-l{color:rgba(0,0,0,.6);}
.qp-lang-item-l:hover{background:rgba(0,0,0,.05);transform:scale(1.06);}
.qp-lang-item-l.active{background:rgba(232,81,36,.12);box-shadow:inset 0 0 0 1px rgba(232,81,36,.4);}
.qp-lang-item .fi{border-radius:3px;flex-shrink:0;}

/* ═════ VOICE-DROPDOWN (compact list) ═════ */
.qp-voice-dropdown{position:fixed;min-width:240px;padding:6px;border-radius:12px;z-index:100000;animation:qp-drop .15s ease-out;max-height:300px;overflow-y:auto;}
.qp-voice-dropdown-d{background:rgba(13,17,23,.97);border:1px solid rgba(255,255,255,.10);box-shadow:0 12px 40px rgba(0,0,0,.6);}
.qp-voice-dropdown-l{background:rgba(255,255,255,.97);border:1px solid rgba(0,0,0,.08);box-shadow:0 12px 40px rgba(0,0,0,.12);}
.qp-voice-item{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:10px;width:100%;padding:10px 14px;border-radius:8px;font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:600;font-size:14px;}
.qp-voice-item-d{color:#fff;}.qp-voice-item-d:hover{background:rgba(255,255,255,.06);}.qp-voice-item-d.active{background:rgba(232,81,36,.15);color:#ff6b3d;}
.qp-voice-item-l{color:#1a1a2e;}.qp-voice-item-l:hover{background:rgba(0,0,0,.04);}.qp-voice-item-l.active{background:rgba(232,81,36,.1);color:#E85124;}
.qp-vi-gender{margin-left:auto;font-size:11px;opacity:.5;}
.qp-vi-engine{font-size:9px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;opacity:.55;padding:2px 6px;border-radius:99px;background:rgba(127,127,127,.15);}

/* ═════════════════════════════════════════════════════════════════
   SHOWCASE DESIGNS — 11 simple variants (visual-only — play standard MP3)
   ═════════════════════════════════════════════════════════════════ */

/* ── BRAGI · Minimal-1 (pill) ── */
.qtale-player{display:flex;align-items:center;gap:12px;height:56px;max-width:480px;width:100%;padding:0 14px;border-radius:99px;background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.08);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-sizing:border-box;}
.qtale-player *{box-sizing:border-box;}
.qtale-play-btn{all:unset;cursor:pointer;flex-shrink:0;width:36px;height:36px;border-radius:50%;background:rgba(232,81,36,.12);border:1px solid rgba(232,81,36,.3);display:flex;align-items:center;justify-content:center;transition:transform .15s,box-shadow .15s,background .15s;color:#fff;}
.qtale-play-btn:hover{transform:scale(1.08);background:rgba(232,81,36,.22);box-shadow:0 0 16px rgba(232,81,36,.3);}
.qtale-voice{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:13px;color:#fff;white-space:nowrap;}
.qtale-flag{font-size:16px;line-height:1;display:inline-flex;align-items:center;}
.qtale-waveform{display:flex;align-items:center;gap:2px;flex:1;height:20px;min-width:0;cursor:pointer;}
.qtale-bar{flex:1;border-radius:2px;min-width:2px;background:rgba(255,255,255,.1);transition:background .12s;}
.qtale-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(255,255,255,.4);white-space:nowrap;}
.qtale-now{color:rgba(255,255,255,.78);font-weight:700;}
.qtale-dl{all:unset;cursor:pointer;flex-shrink:0;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.4);transition:color .15s,background .15s;}
.qtale-dl:hover{color:#fff;background:rgba(255,255,255,.08);}

.qt1l{display:flex;align-items:center;gap:12px;height:56px;max-width:480px;width:100%;padding:0 14px;border-radius:99px;background:rgba(255,255,255,.72);border:1px solid rgba(0,0,0,.06);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 1px 2px rgba(0,0,0,.04),0 8px 32px rgba(0,0,0,.06),inset 0 1px 0 rgba(255,255,255,.8);box-sizing:border-box;}
.qt1l *{box-sizing:border-box;}
.qt1l-play{all:unset;cursor:pointer;flex-shrink:0;width:36px;height:36px;border-radius:50%;background:rgba(232,81,36,.08);border:1px solid rgba(232,81,36,.18);display:flex;align-items:center;justify-content:center;transition:transform .15s,box-shadow .15s,background .15s;color:#1a1a2e;}
.qt1l-play:hover{transform:scale(1.08);background:rgba(232,81,36,.15);box-shadow:0 0 18px rgba(232,81,36,.2);}
.qt1l-voice{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:13px;color:#1a1a2e;white-space:nowrap;}
.qt1l-flag{font-size:16px;line-height:1;display:inline-flex;align-items:center;}
.qt1l-wave{display:flex;align-items:center;gap:2px;flex:1;height:20px;min-width:0;cursor:pointer;}
.qt1l-bar{flex:1;border-radius:2px;min-width:2px;background:rgba(0,0,0,.08);transition:background .12s;}
.qt1l-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(0,0,0,.3);white-space:nowrap;}
.qt1l-now{color:rgba(0,0,0,.6);font-weight:700;}
.qt1l-dl{all:unset;cursor:pointer;flex-shrink:0;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(0,0,0,.25);transition:color .15s,background .15s;}
.qt1l-dl:hover{color:#E85124;background:rgba(232,81,36,.08);}

/* ── LODUR · Mark variant (pill, slightly different proportions) ── */
.qpm-d{display:flex;align-items:center;gap:12px;height:56px;max-width:500px;width:100%;padding:0 14px;border-radius:99px;background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.08);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-sizing:border-box;}
.qpm-d *{box-sizing:border-box;}
.qpm-d-play{all:unset;cursor:pointer;flex-shrink:0;width:38px;height:38px;border-radius:50%;background:rgba(232,81,36,.12);border:1px solid rgba(232,81,36,.25);display:flex;align-items:center;justify-content:center;transition:transform .15s,box-shadow .15s,background .15s;color:#fff;}
.qpm-d-play:hover{transform:scale(1.08);background:rgba(232,81,36,.2);box-shadow:0 0 16px rgba(232,81,36,.3);}
.qpm-d-voice{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:13px;color:#fff;white-space:nowrap;}
.qpm-d-flag{font-size:16px;line-height:1;display:inline-flex;align-items:center;}
.qpm-d-wave{display:flex;align-items:center;gap:2px;flex:1;height:20px;min-width:0;cursor:pointer;}
.qpm-d-bar{flex:1;border-radius:2px;min-width:2px;background:rgba(255,255,255,.1);transition:background .12s;}
.qpm-d-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(255,255,255,.4);white-space:nowrap;}
.qpm-d-now{color:rgba(255,255,255,.78);font-weight:700;}
.qpm-d-dl{all:unset;cursor:pointer;flex-shrink:0;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.4);transition:color .15s,background .15s;}
.qpm-d-dl:hover{color:#fff;background:rgba(255,255,255,.08);}
.qpm-d-badge{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-size:8px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;padding:3px 8px;border-radius:999px;background:rgba(34,197,94,.12);color:#4ade80;border:1px solid rgba(34,197,94,.4);flex-shrink:0;line-height:1;}

.qpm-l{display:flex;align-items:center;gap:12px;height:56px;max-width:500px;width:100%;padding:0 14px;border-radius:99px;background:rgba(255,255,255,.72);border:1px solid rgba(0,0,0,.06);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 1px 2px rgba(0,0,0,.04),0 8px 32px rgba(0,0,0,.06),inset 0 1px 0 rgba(255,255,255,.8);box-sizing:border-box;}
.qpm-l *{box-sizing:border-box;}
.qpm-l-play{all:unset;cursor:pointer;flex-shrink:0;width:38px;height:38px;border-radius:50%;background:rgba(232,81,36,.08);border:1px solid rgba(232,81,36,.15);display:flex;align-items:center;justify-content:center;transition:transform .15s,box-shadow .15s,background .15s;color:#1a1a2e;}
.qpm-l-play:hover{transform:scale(1.08);background:rgba(232,81,36,.14);box-shadow:0 0 16px rgba(232,81,36,.2);}
.qpm-l-voice{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:13px;color:#1a1a2e;white-space:nowrap;}
.qpm-l-flag{font-size:16px;line-height:1;display:inline-flex;align-items:center;}
.qpm-l-wave{display:flex;align-items:center;gap:2px;flex:1;height:20px;min-width:0;cursor:pointer;}
.qpm-l-bar{flex:1;border-radius:2px;min-width:2px;background:rgba(0,0,0,.08);transition:background .12s;}
.qpm-l-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(0,0,0,.3);white-space:nowrap;}
.qpm-l-now{color:rgba(0,0,0,.6);font-weight:700;}
.qpm-l-dl{all:unset;cursor:pointer;flex-shrink:0;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(0,0,0,.25);transition:color .15s,background .15s;}
.qpm-l-dl:hover{color:#E85124;background:rgba(232,81,36,.08);}
.qpm-l-badge{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-size:8px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;padding:3px 8px;border-radius:999px;background:rgba(22,163,74,.08);color:#16a34a;border:1px solid rgba(22,163,74,.25);flex-shrink:0;line-height:1;}

/* ── FRIGG · Full Logo (pill with wordmark) ── */
.qpl-d{display:flex;align-items:center;gap:12px;height:60px;max-width:560px;width:100%;padding:0 16px;border-radius:99px;background:rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.08);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-sizing:border-box;}
.qpl-d *{box-sizing:border-box;}
.qpl-d-logo{display:flex;align-items:center;gap:8px;flex-shrink:0;}
.qpl-d-wordmark{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-size:16px;line-height:1;color:#fff;}
.qpl-d-wordmark strong{font-weight:800;}
.qpl-d-wordmark span{font-weight:600;font-size:14px;color:#60a5fa;margin-left:3px;}
.qpl-d-divider{width:1px;height:28px;background:rgba(255,255,255,.1);flex-shrink:0;}
.qpl-d-play{all:unset;cursor:pointer;flex-shrink:0;width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,#E85124,#ff6b3d);display:flex;align-items:center;justify-content:center;transition:transform .15s,box-shadow .15s;color:#fff;}
.qpl-d-play:hover{transform:scale(1.08);box-shadow:0 0 16px rgba(232,81,36,.4);}
.qpl-d-voice{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:13px;color:#fff;white-space:nowrap;}
.qpl-d-flag{font-size:16px;line-height:1;display:inline-flex;align-items:center;}
.qpl-d-wave{display:flex;align-items:center;gap:2px;flex:1;height:20px;min-width:0;cursor:pointer;}
.qpl-d-bar{flex:1;border-radius:2px;min-width:2px;background:rgba(255,255,255,.1);transition:background .12s;}
.qpl-d-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(255,255,255,.4);white-space:nowrap;}
.qpl-d-now{color:rgba(255,255,255,.78);font-weight:700;}
.qpl-d-dl{all:unset;cursor:pointer;flex-shrink:0;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.4);transition:color .15s,background .15s;}
.qpl-d-dl:hover{color:#fff;background:rgba(255,255,255,.08);}

.qpl-l{display:flex;align-items:center;gap:12px;height:60px;max-width:560px;width:100%;padding:0 16px;border-radius:99px;background:rgba(255,255,255,.72);border:1px solid rgba(0,0,0,.06);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 1px 2px rgba(0,0,0,.04),0 8px 32px rgba(0,0,0,.06),inset 0 1px 0 rgba(255,255,255,.8);box-sizing:border-box;}
.qpl-l *{box-sizing:border-box;}
.qpl-l-logo{display:flex;align-items:center;gap:8px;flex-shrink:0;}
.qpl-l-wordmark{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-size:16px;line-height:1;color:#1a1a2e;}
.qpl-l-wordmark strong{font-weight:800;}
.qpl-l-wordmark span{font-weight:600;font-size:14px;color:#3b82f6;margin-left:3px;}
.qpl-l-divider{width:1px;height:28px;background:rgba(0,0,0,.08);flex-shrink:0;}
.qpl-l-play{all:unset;cursor:pointer;flex-shrink:0;width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,#E85124,#ff6b3d);display:flex;align-items:center;justify-content:center;box-shadow:0 3px 12px rgba(232,81,36,.3);color:#fff;transition:transform .15s,box-shadow .15s;}
.qpl-l-play:hover{transform:scale(1.08);box-shadow:0 0 20px rgba(232,81,36,.4);}
.qpl-l-voice{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:13px;color:#1a1a2e;white-space:nowrap;}
.qpl-l-flag{font-size:16px;line-height:1;display:inline-flex;align-items:center;}
.qpl-l-wave{display:flex;align-items:center;gap:2px;flex:1;height:20px;min-width:0;cursor:pointer;}
.qpl-l-bar{flex:1;border-radius:2px;min-width:2px;background:rgba(0,0,0,.08);transition:background .12s;}
.qpl-l-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(0,0,0,.3);white-space:nowrap;}
.qpl-l-now{color:rgba(0,0,0,.6);font-weight:700;}
.qpl-l-dl{all:unset;cursor:pointer;flex-shrink:0;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(0,0,0,.25);transition:color .15s,background .15s;}
.qpl-l-dl:hover{color:#E85124;background:rgba(232,81,36,.08);}

/* ── FRØYA · Square-2 (square card with rich header) ── */
.qsq2{width:100%;max-width:340px;background:rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.08);border-radius:18px;padding:18px;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);display:flex;flex-direction:column;gap:14px;box-sizing:border-box;}
.qsq2 *{box-sizing:border-box;}
.qsq2-header{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.qsq2-voice{display:flex;align-items:center;gap:6px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);border-radius:99px;padding:6px 12px 6px 8px;}
.qsq2-flag{font-size:18px;line-height:1;display:inline-flex;align-items:center;}
.qsq2-vname{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:14px;color:#fff;}
.qsq2-engine{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-size:8px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;padding:3px 8px;border-radius:999px;background:rgba(167,139,250,.14);color:#c4b5fd;border:1px solid rgba(167,139,250,.45);line-height:1;}
.qsq2-wave{display:flex;align-items:center;gap:2px;height:48px;cursor:pointer;}
.qsq2-bar{flex:1;border-radius:2px;min-width:2px;background:rgba(255,255,255,.08);transition:background .12s;}
.qsq2-controls{display:flex;align-items:center;gap:12px;}
.qsq2-play{all:unset;cursor:pointer;flex-shrink:0;width:44px;height:44px;border-radius:50%;background:rgba(232,81,36,.12);border:1px solid rgba(232,81,36,.3);display:flex;align-items:center;justify-content:center;color:#fff;transition:transform .15s,box-shadow .15s,background .15s;}
.qsq2-play:hover{transform:scale(1.08);background:rgba(232,81,36,.22);box-shadow:0 0 22px rgba(232,81,36,.35);}
.qsq2-time-wrap{flex:1;min-width:0;}
.qsq2-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(255,255,255,.35);display:block;margin-bottom:6px;}
.qsq2-now{color:rgba(255,255,255,.78);font-weight:700;}
.qsq2-progress{height:3px;background:rgba(255,255,255,.08);border-radius:99px;overflow:hidden;}
.qsq2-progress-fill{height:100%;width:0%;background:linear-gradient(90deg,#E85124,#ff6b3d);border-radius:99px;transition:width .1s linear;}
.qsq2-dl{all:unset;cursor:pointer;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.4);}
.qsq2-dl:hover{color:#fff;background:rgba(255,255,255,.08);}

.qsq2l{width:100%;max-width:340px;background:rgba(255,255,255,.85);border:1px solid rgba(0,0,0,.06);border-radius:18px;padding:18px;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 1px 2px rgba(0,0,0,.04),0 8px 32px rgba(0,0,0,.06),inset 0 1px 0 rgba(255,255,255,.8);display:flex;flex-direction:column;gap:14px;box-sizing:border-box;}
.qsq2l *{box-sizing:border-box;}
.qsq2l-header{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.qsq2l-voice{display:flex;align-items:center;gap:6px;background:rgba(0,0,0,.04);border:1px solid rgba(0,0,0,.08);border-radius:99px;padding:6px 12px 6px 8px;}
.qsq2l-flag{font-size:18px;line-height:1;display:inline-flex;align-items:center;}
.qsq2l-vname{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:14px;color:#1a1a2e;}
.qsq2l-engine{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-size:8px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;padding:3px 8px;border-radius:999px;background:rgba(109,40,217,.08);color:#7c3aed;border:1px solid rgba(109,40,217,.2);line-height:1;}
.qsq2l-wave{display:flex;align-items:center;gap:2px;height:48px;cursor:pointer;}
.qsq2l-bar{flex:1;border-radius:2px;min-width:2px;background:rgba(0,0,0,.07);transition:background .12s;}
.qsq2l-controls{display:flex;align-items:center;gap:12px;}
.qsq2l-play{all:unset;cursor:pointer;flex-shrink:0;width:44px;height:44px;border-radius:50%;background:rgba(232,81,36,.08);border:1px solid rgba(232,81,36,.18);display:flex;align-items:center;justify-content:center;color:#1a1a2e;transition:transform .15s,box-shadow .15s,background .15s;}
.qsq2l-play:hover{transform:scale(1.08);background:rgba(232,81,36,.15);box-shadow:0 0 22px rgba(232,81,36,.25);}
.qsq2l-time-wrap{flex:1;min-width:0;}
.qsq2l-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(0,0,0,.35);display:block;margin-bottom:6px;}
.qsq2l-now{color:rgba(0,0,0,.6);font-weight:700;}
.qsq2l-progress{height:3px;background:rgba(0,0,0,.06);border-radius:99px;overflow:hidden;}
.qsq2l-progress-fill{height:100%;width:0%;background:linear-gradient(90deg,#E85124,#ff6b3d);border-radius:99px;transition:width .1s linear;}
.qsq2l-dl{all:unset;cursor:pointer;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(0,0,0,.3);}
.qsq2l-dl:hover{color:#E85124;background:rgba(232,81,36,.08);}

/* ── IDUNN · Super-Minimal hover-expand ── */
.qsm-wrap-d{display:inline-flex;align-items:center;gap:6px;height:44px;padding:0 10px;border-radius:99px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.07);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);transition:box-shadow .3s;box-sizing:border-box;max-width:100%;}
.qsm-wrap-d *{box-sizing:border-box;}
.qsm-wrap-d:hover{box-shadow:0 0 24px rgba(232,81,36,.12);}
.qsm-play-d{all:unset;cursor:pointer;flex-shrink:0;width:30px;height:30px;border-radius:50%;background:rgba(232,81,36,.12);border:1px solid rgba(232,81,36,.3);display:flex;align-items:center;justify-content:center;transition:transform .15s,box-shadow .15s,background .15s;color:#fff;}
.qsm-play-d:hover{transform:scale(1.1);background:rgba(232,81,36,.22);box-shadow:0 0 14px rgba(232,81,36,.3);}
.qsm-voice-wrap{position:relative;flex-shrink:0;}
.qsm-voice-btn-d{all:unset;cursor:pointer;display:flex;align-items:center;gap:4px;background:transparent;border:none;padding:4px 6px;border-radius:6px;}
.qsm-voice-btn-d:hover{background:rgba(255,255,255,.06);}
.qsm-chev-d{color:rgba(255,255,255,.3);transition:transform .2s;flex-shrink:0;}
.qsm-chev-d.open{transform:rotate(180deg);}
.qsm-vname-d{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:12px;color:#fff;white-space:nowrap;padding:0 4px;}
.qsm-slide-d{display:flex;align-items:center;gap:8px;max-width:0;opacity:0;overflow:hidden;transition:max-width .4s cubic-bezier(.4,0,.2,1),opacity .3s ease,padding .3s ease;padding-left:0;}
.qsm-wrap-d:hover .qsm-slide-d{max-width:420px;opacity:1;padding-left:6px;}
.qsm-badge-d{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-size:6.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;padding:2.5px 6px;border-radius:999px;line-height:1;background:rgba(167,139,250,.18);color:#c4b5fd;border:1px solid rgba(167,139,250,.4);white-space:nowrap;flex-shrink:0;}
.qsm-wave-d{display:flex;align-items:center;gap:1.5px;width:140px;height:20px;cursor:pointer;flex-shrink:0;}
.qsm-bar-d{flex:1;min-width:1.5px;border-radius:1.5px;background:rgba(255,255,255,.1);transition:background .12s;}
.qsm-time-d{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:9px;color:rgba(255,255,255,.25);white-space:nowrap;flex-shrink:0;}
.qsm-now-d{color:rgba(255,255,255,.6);font-weight:700;}
.qsm-dl-d{all:unset;cursor:pointer;flex-shrink:0;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.25);}
.qsm-dl-d:hover{color:#fff;background:rgba(255,255,255,.08);}

.qsm-wrap-l{display:inline-flex;align-items:center;gap:6px;height:44px;padding:0 10px;border-radius:99px;background:rgba(255,255,255,.85);border:1px solid rgba(0,0,0,.06);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 1px 2px rgba(0,0,0,.03),0 4px 16px rgba(0,0,0,.04),inset 0 1px 0 rgba(255,255,255,.9);transition:box-shadow .3s;box-sizing:border-box;max-width:100%;}
.qsm-wrap-l *{box-sizing:border-box;}
.qsm-wrap-l:hover{box-shadow:0 1px 2px rgba(0,0,0,.03),0 8px 28px rgba(0,0,0,.08),inset 0 1px 0 rgba(255,255,255,.9);}
.qsm-play-l{all:unset;cursor:pointer;flex-shrink:0;width:30px;height:30px;border-radius:50%;background:rgba(232,81,36,.08);border:1px solid rgba(232,81,36,.15);display:flex;align-items:center;justify-content:center;transition:transform .15s,box-shadow .15s,background .15s;color:#1a1a2e;}
.qsm-play-l:hover{transform:scale(1.1);background:rgba(232,81,36,.15);box-shadow:0 0 14px rgba(232,81,36,.15);}
.qsm-voice-btn-l{all:unset;cursor:pointer;display:flex;align-items:center;gap:4px;background:transparent;border:none;padding:4px 6px;border-radius:6px;}
.qsm-voice-btn-l:hover{background:rgba(0,0,0,.04);}
.qsm-chev-l{color:rgba(0,0,0,.3);transition:transform .2s;flex-shrink:0;}
.qsm-chev-l.open{transform:rotate(180deg);}
.qsm-vname-l{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:12px;color:#1a1a2e;white-space:nowrap;padding:0 4px;}
.qsm-slide-l{display:flex;align-items:center;gap:8px;max-width:0;opacity:0;overflow:hidden;transition:max-width .4s cubic-bezier(.4,0,.2,1),opacity .3s ease,padding .3s ease;padding-left:0;}
.qsm-wrap-l:hover .qsm-slide-l{max-width:420px;opacity:1;padding-left:6px;}
.qsm-badge-l{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-size:6.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;padding:2.5px 6px;border-radius:999px;line-height:1;background:rgba(109,40,217,.08);color:#7c3aed;border:1px solid rgba(109,40,217,.18);white-space:nowrap;flex-shrink:0;}
.qsm-wave-l{display:flex;align-items:center;gap:1.5px;width:140px;height:20px;cursor:pointer;flex-shrink:0;}
.qsm-bar-l{flex:1;min-width:1.5px;border-radius:1.5px;background:rgba(0,0,0,.08);transition:background .12s;}
.qsm-time-l{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:9px;color:rgba(0,0,0,.25);white-space:nowrap;flex-shrink:0;}
.qsm-now-l{color:rgba(0,0,0,.55);font-weight:700;}
.qsm-dl-l{all:unset;cursor:pointer;flex-shrink:0;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(0,0,0,.25);}
.qsm-dl-l:hover{color:#E85124;background:rgba(232,81,36,.08);}

/* ── BEAIVI · Sami Pill (trilingual visual) ── */
.qsp-d{display:flex;align-items:center;gap:10px;height:64px;max-width:680px;width:100%;padding:0 16px;border-radius:99px;background:rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.07);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-sizing:border-box;}
.qsp-d *{box-sizing:border-box;}
.qsp-d-play{all:unset;cursor:pointer;flex-shrink:0;width:40px;height:40px;border-radius:50%;background:rgba(232,81,36,.12);border:1px solid rgba(232,81,36,.28);display:flex;align-items:center;justify-content:center;color:#fff;transition:transform .15s,box-shadow .15s,background .15s;}
.qsp-d-play:hover{transform:scale(1.08);background:rgba(232,81,36,.22);box-shadow:0 0 18px rgba(232,81,36,.35);}
.qsp-d-tabs{display:flex;gap:3px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:3px;flex-shrink:0;}
.qsp-d-tab{display:flex;align-items:center;justify-content:center;gap:6px;padding:5px 8px;min-height:28px;border-radius:7px;background:transparent;color:rgba(255,255,255,.55);font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:11px;letter-spacing:.04em;border:none;cursor:pointer;}
.qsp-d-tab.active{background:linear-gradient(135deg,rgba(232,81,36,.22),rgba(232,81,36,.14));color:#ff9e73;box-shadow:0 0 0 1px rgba(232,81,36,.55),0 0 14px rgba(232,81,36,.22);}
.qsp-d-voice{display:flex;align-items:center;gap:5px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);border-radius:99px;padding:5px 10px;flex-shrink:0;}
.qsp-d-vname{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:13px;color:#fff;white-space:nowrap;}
.qsp-d-wave{display:flex;align-items:center;gap:2px;flex:1;height:28px;min-width:0;cursor:pointer;}
.qsp-d-bar{flex:1;border-radius:2px;min-width:2px;background:rgba(255,255,255,.1);transition:background .12s;}
.qsp-d-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(255,255,255,.3);white-space:nowrap;flex-shrink:0;}
.qsp-d-now{color:rgba(255,255,255,.78);font-weight:700;}
.qsp-d-dl{all:unset;cursor:pointer;flex-shrink:0;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.3);}
.qsp-d-dl:hover{color:#fff;background:rgba(255,255,255,.08);}

.qsp-l{display:flex;align-items:center;gap:10px;height:64px;max-width:680px;width:100%;padding:0 16px;border-radius:99px;background:rgba(255,255,255,.85);border:1px solid rgba(0,0,0,.06);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 1px 2px rgba(0,0,0,.04),0 8px 32px rgba(0,0,0,.06),inset 0 1px 0 rgba(255,255,255,.8);box-sizing:border-box;}
.qsp-l *{box-sizing:border-box;}
.qsp-l-play{all:unset;cursor:pointer;flex-shrink:0;width:40px;height:40px;border-radius:50%;background:rgba(232,81,36,.08);border:1px solid rgba(232,81,36,.15);display:flex;align-items:center;justify-content:center;color:#1a1a2e;transition:transform .15s,box-shadow .15s,background .15s;}
.qsp-l-play:hover{transform:scale(1.08);background:rgba(232,81,36,.15);box-shadow:0 0 18px rgba(232,81,36,.2);}
.qsp-l-tabs{display:flex;gap:3px;background:rgba(0,0,0,.035);border:1px solid rgba(0,0,0,.1);border-radius:12px;padding:3px;flex-shrink:0;}
.qsp-l-tab{display:flex;align-items:center;justify-content:center;gap:6px;padding:5px 8px;min-height:28px;border-radius:7px;background:transparent;color:rgba(0,0,0,.55);font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:11px;letter-spacing:.04em;border:none;cursor:pointer;}
.qsp-l-tab.active{background:linear-gradient(135deg,rgba(232,81,36,.15),rgba(232,81,36,.07));color:#E85124;box-shadow:0 0 0 1px rgba(232,81,36,.4),0 0 14px rgba(232,81,36,.12);}
.qsp-l-voice{display:flex;align-items:center;gap:5px;background:rgba(0,0,0,.04);border:1px solid rgba(0,0,0,.08);border-radius:99px;padding:5px 10px;flex-shrink:0;}
.qsp-l-vname{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:13px;color:#1a1a2e;white-space:nowrap;}
.qsp-l-wave{display:flex;align-items:center;gap:2px;flex:1;height:28px;min-width:0;cursor:pointer;}
.qsp-l-bar{flex:1;border-radius:2px;min-width:2px;background:rgba(0,0,0,.08);transition:background .12s;}
.qsp-l-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(0,0,0,.3);white-space:nowrap;flex-shrink:0;}
.qsp-l-now{color:rgba(0,0,0,.6);font-weight:700;}
.qsp-l-dl{all:unset;cursor:pointer;flex-shrink:0;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(0,0,0,.3);}
.qsp-l-dl:hover{color:#E85124;background:rgba(232,81,36,.08);}

/* ── RAEDIE · Sami Square (pentalingual card) ── */
.qsc-d{width:100%;max-width:340px;background:rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.07);border-radius:20px;padding:18px;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);display:flex;flex-direction:column;gap:14px;box-sizing:border-box;}
.qsc-d *{box-sizing:border-box;}
.qsc-d-tabs{display:flex;gap:4px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:4px;}
.qsc-d-tab{flex:1;display:flex;align-items:center;justify-content:center;gap:4px;height:32px;border-radius:8px;background:transparent;color:rgba(255,255,255,.55);font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:10px;letter-spacing:.06em;border:none;cursor:pointer;}
.qsc-d-tab.active{background:rgba(232,81,36,.18);color:#ff9e73;box-shadow:0 0 0 1px rgba(232,81,36,.45);}
.qsc-d-row{display:flex;align-items:center;justify-content:space-between;gap:8px;}
.qsc-d-vinfo{flex:1;min-width:0;}
.qsc-d-vname{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:800;font-size:16px;color:#fff;display:block;}
.qsc-d-vlang{display:block;font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:rgba(255,255,255,.4);margin-top:2px;}
.qsc-d-wave{display:flex;align-items:center;gap:2px;height:54px;padding:5px 10px;border-radius:10px;background:rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.1);cursor:pointer;}
.qsc-d-bar{flex:1;border-radius:2px;min-width:2px;background:rgba(255,255,255,.1);transition:background .12s;}
.qsc-d-controls{display:flex;align-items:center;gap:10px;}
.qsc-d-play{all:unset;cursor:pointer;flex-shrink:0;width:42px;height:42px;border-radius:50%;background:rgba(232,81,36,.12);border:1px solid rgba(232,81,36,.3);display:flex;align-items:center;justify-content:center;color:#fff;transition:transform .15s,box-shadow .15s,background .15s;}
.qsc-d-play:hover{transform:scale(1.08);background:rgba(232,81,36,.22);box-shadow:0 0 22px rgba(232,81,36,.35);}
.qsc-d-time{flex:1;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(255,255,255,.35);}
.qsc-d-now{color:rgba(255,255,255,.78);font-weight:700;}
.qsc-d-dl{all:unset;cursor:pointer;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.4);}
.qsc-d-dl:hover{color:#fff;background:rgba(255,255,255,.08);}

.qsc-l{width:100%;max-width:340px;background:rgba(255,255,255,.85);border:1px solid rgba(0,0,0,.06);border-radius:20px;padding:18px;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 1px 2px rgba(0,0,0,.04),0 8px 32px rgba(0,0,0,.06),inset 0 1px 0 rgba(255,255,255,.8);display:flex;flex-direction:column;gap:14px;box-sizing:border-box;}
.qsc-l *{box-sizing:border-box;}
.qsc-l-tabs{display:flex;gap:4px;padding:0;}
.qsc-l-tab{flex:1;display:flex;align-items:center;justify-content:center;gap:4px;height:32px;border-radius:8px;background:transparent;color:rgba(0,0,0,.55);font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:700;font-size:10px;letter-spacing:.06em;border:none;cursor:pointer;}
.qsc-l-tab.active{background:rgba(232,81,36,.1);color:#E85124;box-shadow:0 0 0 1px rgba(232,81,36,.3);}
.qsc-l-row{display:flex;align-items:center;justify-content:space-between;gap:8px;}
.qsc-l-vinfo{flex:1;min-width:0;}
.qsc-l-vname{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:800;font-size:16px;color:#1a1a2e;display:block;}
.qsc-l-vlang{display:block;font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:rgba(0,0,0,.4);margin-top:2px;}
.qsc-l-wave{display:flex;align-items:center;gap:2px;height:54px;padding:5px 10px;border-radius:10px;background:rgba(0,0,0,.02);border:1px solid rgba(0,0,0,.1);cursor:pointer;}
.qsc-l-bar{flex:1;border-radius:2px;min-width:2px;background:rgba(0,0,0,.07);transition:background .12s;}
.qsc-l-controls{display:flex;align-items:center;gap:10px;}
.qsc-l-play{all:unset;cursor:pointer;flex-shrink:0;width:42px;height:42px;border-radius:50%;background:rgba(232,81,36,.08);border:1px solid rgba(232,81,36,.18);display:flex;align-items:center;justify-content:center;color:#1a1a2e;transition:transform .15s,box-shadow .15s,background .15s;}
.qsc-l-play:hover{transform:scale(1.08);background:rgba(232,81,36,.15);box-shadow:0 0 22px rgba(232,81,36,.25);}
.qsc-l-time{flex:1;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:rgba(0,0,0,.35);}
.qsc-l-now{color:rgba(0,0,0,.6);font-weight:700;}
.qsc-l-dl{all:unset;cursor:pointer;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:rgba(0,0,0,.35);}
.qsc-l-dl:hover{color:#E85124;background:rgba(232,81,36,.08);}

/* ── HEIMDALL · Live VU bars (CSS keyframe animation when .playing) ── */
@keyframes qh-vu{0%,100%{transform:scaleY(.55);}50%{transform:scaleY(1.05);}}
.qh-d,.qh-l{display:flex;align-items:center;gap:14px;height:72px;max-width:620px;width:100%;padding:0 18px;border-radius:16px;position:relative;overflow:hidden;box-sizing:border-box;}
.qh-d *,.qh-l *{box-sizing:border-box;}
.qh-d{background:linear-gradient(135deg,#0b0e17 0%,#111827 100%);border:1px solid rgba(255,255,255,.08);box-shadow:0 6px 24px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.04);}
.qh-l{background:linear-gradient(135deg,#fff,#faf4ee);border:1px solid rgba(0,0,0,.06);box-shadow:0 6px 24px rgba(0,0,0,.06),inset 0 1px 0 rgba(255,255,255,.8);}
.qh-d::before,.qh-l::before{content:'';position:absolute;top:0;left:0;right:0;height:2px;background:linear-gradient(90deg,transparent,#E85124 30%,#ff6b3d 50%,#E85124 70%,transparent);opacity:.4;}
.qh-d.playing::before,.qh-l.playing::before{opacity:1;}
.qh-voice{display:flex;align-items:center;gap:8px;flex-shrink:0;padding:6px 12px;border-radius:99px;}
.qh-d .qh-voice{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);}
.qh-l .qh-voice{background:rgba(0,0,0,.03);border:1px solid rgba(0,0,0,.06);}
.qh-vname{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:800;font-size:13px;letter-spacing:-.01em;white-space:nowrap;}
.qh-d .qh-vname{color:#fff;}.qh-l .qh-vname{color:#0b0e17;}
.qh-play{all:unset;cursor:pointer;flex-shrink:0;width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;transition:transform .15s,box-shadow .2s,background .15s;}
.qh-d .qh-play{background:rgba(232,81,36,.14);border:1px solid rgba(232,81,36,.32);color:#fff;}
.qh-d .qh-play:hover{background:rgba(232,81,36,.24);box-shadow:0 0 22px rgba(232,81,36,.45);transform:scale(1.06);}
.qh-l .qh-play{background:rgba(232,81,36,.09);border:1px solid rgba(232,81,36,.2);color:#0b0e17;}
.qh-l .qh-play:hover{background:rgba(232,81,36,.16);box-shadow:0 0 22px rgba(232,81,36,.28);transform:scale(1.06);}
.qh-wave{display:flex;align-items:center;gap:3px;flex:1;height:42px;min-width:0;cursor:pointer;}
.qh-bar{flex:1;min-width:2px;border-radius:3px;transform-origin:center;transition:background .12s;}
.qh-d.playing .qh-bar,.qh-l.playing .qh-bar{animation:qh-vu 1.1s ease-in-out infinite;}
.qh-d.playing .qh-bar:nth-child(4n),.qh-l.playing .qh-bar:nth-child(4n){animation-delay:-.1s;animation-duration:.9s;}
.qh-d.playing .qh-bar:nth-child(4n+1),.qh-l.playing .qh-bar:nth-child(4n+1){animation-delay:-.3s;animation-duration:1.2s;}
.qh-d.playing .qh-bar:nth-child(4n+2),.qh-l.playing .qh-bar:nth-child(4n+2){animation-delay:-.2s;animation-duration:1.0s;}
.qh-d.playing .qh-bar:nth-child(4n+3),.qh-l.playing .qh-bar:nth-child(4n+3){animation-delay:-.4s;animation-duration:1.3s;}
.qh-meta{display:flex;flex-direction:column;align-items:flex-end;gap:3px;flex-shrink:0;}
.qh-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;letter-spacing:-.02em;}
.qh-d .qh-time{color:rgba(255,255,255,.45);}.qh-l .qh-time{color:rgba(0,0,0,.4);}
.qh-now{font-weight:700;}
.qh-d .qh-now{color:#fff;}.qh-l .qh-now{color:#0b0e17;}
.qh-badge{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-size:8px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;padding:2.5px 7px;border-radius:999px;line-height:1;background:linear-gradient(135deg,rgba(251,191,36,.18),rgba(232,81,36,.18));color:#fbbf24;border:1px solid rgba(251,191,36,.4);}
.qh-l .qh-badge{background:linear-gradient(135deg,rgba(217,119,6,.1),rgba(232,81,36,.1));color:#b45309;border:1px solid rgba(217,119,6,.25);}
.qh-dl{all:unset;cursor:pointer;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;}
.qh-d .qh-dl{color:rgba(255,255,255,.4);}.qh-d .qh-dl:hover{color:#fff;background:rgba(255,255,255,.08);}
.qh-l .qh-dl{color:rgba(0,0,0,.3);}.qh-l .qh-dl:hover{color:#E85124;background:rgba(232,81,36,.08);}

/* ── SAGA · Editorial card (hero text + rail progress) ── */
.qsa-d,.qsa-l{width:100%;max-width:300px;padding:20px 22px;border-radius:18px;display:flex;flex-direction:column;gap:14px;position:relative;box-sizing:border-box;}
.qsa-d *,.qsa-l *{box-sizing:border-box;}
.qsa-d{background:radial-gradient(120% 80% at 0% 0%,rgba(232,81,36,.12),transparent 60%),linear-gradient(180deg,#0b0e17,#111827);border:1px solid rgba(255,255,255,.08);}
.qsa-l{background:radial-gradient(120% 80% at 0% 0%,rgba(232,81,36,.08),transparent 60%),linear-gradient(180deg,#fff,#faf4ee);border:1px solid rgba(0,0,0,.06);}
.qsa-top{display:flex;align-items:center;justify-content:space-between;gap:8px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:9px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;}
.qsa-d .qsa-top{color:rgba(255,255,255,.35);}
.qsa-l .qsa-top{color:rgba(0,0,0,.4);}
.qsa-top-l{display:flex;align-items:center;gap:6px;}
.qsa-badge{padding:2px 7px;border-radius:4px;line-height:1;font-size:8.5px;font-weight:800;}
.qsa-d .qsa-badge{background:rgba(232,81,36,.16);color:#ff8a5c;border:1px solid rgba(232,81,36,.35);}
.qsa-l .qsa-badge{background:rgba(232,81,36,.1);color:#c2410c;border:1px solid rgba(232,81,36,.22);}
.qsa-hero{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:800;font-size:24px;line-height:1.05;letter-spacing:-.02em;}
.qsa-d .qsa-hero{color:#fff;}.qsa-l .qsa-hero{color:#0b0e17;}
.qsa-hero .qsa-sub{display:block;font-family:'Inter',ui-sans-serif,system-ui,sans-serif;font-weight:500;font-size:10px;letter-spacing:.06em;text-transform:uppercase;margin-top:6px;}
.qsa-d .qsa-hero .qsa-sub{color:rgba(255,255,255,.4);}
.qsa-l .qsa-hero .qsa-sub{color:rgba(0,0,0,.45);}
.qsa-controls{display:flex;align-items:center;gap:12px;}
.qsa-play{all:unset;cursor:pointer;width:38px;height:38px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;transition:transform .15s,box-shadow .2s,background .15s;}
.qsa-d .qsa-play{background:rgba(232,81,36,.14);border:1px solid rgba(232,81,36,.32);color:#fff;}
.qsa-d .qsa-play:hover{background:rgba(232,81,36,.24);box-shadow:0 0 20px rgba(232,81,36,.4);transform:scale(1.06);}
.qsa-l .qsa-play{background:rgba(232,81,36,.09);border:1px solid rgba(232,81,36,.2);color:#0b0e17;}
.qsa-l .qsa-play:hover{background:rgba(232,81,36,.16);box-shadow:0 0 20px rgba(232,81,36,.25);transform:scale(1.06);}
.qsa-track{flex:1;display:flex;flex-direction:column;gap:4px;min-width:0;cursor:pointer;}
.qsa-rail{height:1px;border-radius:99px;position:relative;overflow:hidden;}
.qsa-d .qsa-rail{background:rgba(255,255,255,.1);}.qsa-l .qsa-rail{background:rgba(0,0,0,.08);}
.qsa-fill{position:absolute;left:0;top:0;bottom:0;width:0%;background:linear-gradient(90deg,#E85124,#ff6b3d);box-shadow:0 0 8px rgba(232,81,36,.5);transition:width .1s linear;}
.qsa-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;letter-spacing:-.02em;display:flex;justify-content:space-between;}
.qsa-d .qsa-time{color:rgba(255,255,255,.4);}.qsa-l .qsa-time{color:rgba(0,0,0,.4);}
.qsa-now{font-weight:700;}
.qsa-d .qsa-now{color:#fff;}.qsa-l .qsa-now{color:#0b0e17;}
.qsa-dl{all:unset;cursor:pointer;width:28px;height:28px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;}
.qsa-d .qsa-dl{color:rgba(255,255,255,.4);}.qsa-d .qsa-dl:hover{color:#fff;background:rgba(255,255,255,.08);}
.qsa-l .qsa-dl{color:rgba(0,0,0,.3);}.qsa-l .qsa-dl:hover{color:#E85124;background:rgba(232,81,36,.08);}

/* ── BALDR · Minimal-2 (re-uses qtv2/qt2l base — no .vidar wrap) ── */
.qtv2.minimal2, .qt2l.minimal2{height:62px;flex-wrap:nowrap;}

/* ── NJORD · Square-1 (re-uses qsq1/qsq1l base — no .baldr wrap) ── */
.qsq1.njord, .qsq1l.njord{width:100%;max-width:280px;}
.qsq1.njord .qsq1-header, .qsq1l.njord .qsq1l-header{flex-wrap:nowrap;}

/* translating overlay */
.qp.translating::after{content:'translating…';position:absolute;top:6px;left:10px;z-index:6;font-family:ui-monospace,monospace;font-size:9px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#fbbf24;animation:qp-translate-pulse 1.2s ease-in-out infinite;pointer-events:none;}
`.trim();

  function injectCSS(){
    if (!document.getElementById('qtale-player-css')){
      const s = document.createElement('style');
      s.id = 'qtale-player-css';
      s.textContent = CSS;
      document.head.appendChild(s);
    }
    if (!document.getElementById('qtale-flag-icons-css')){
      const fl = document.createElement('link');
      fl.id = 'qtale-flag-icons-css';
      fl.rel = 'stylesheet';
      const _fb = (global.QTALE_EMBED_ASSETS && global.QTALE_EMBED_ASSETS.flags) ? String(global.QTALE_EMBED_ASSETS.flags) : LOCAL_FLAGS;
      fl.href = _fb.replace(/\/+$/, '') + '/flag-icons.css';
      document.head.appendChild(fl);
    }
  }

  // ─────────────────────────── Flag + SVG helpers ────────────────────
  function flagSVG(iso, size){
    if (!iso) return '';
    iso = iso.toLowerCase();
    const h = Math.round(size * 0.75);
    if (iso === 'sami' || iso === 'smi'){
      return `<svg width="${size}" height="${h}" viewBox="0 0 40 30" style="border-radius:2px;display:inline-block;vertical-align:middle;box-shadow:0 0 0 1px rgba(0,0,0,.08);">
        <rect width="40" height="30" fill="#003580"/>
        <rect x="0" y="0" width="14" height="30" fill="#D4262C"/>
        <rect x="14" y="0" width="4" height="30" fill="#FFCE00"/>
        <rect x="18" y="0" width="4" height="30" fill="#35A541"/>
        <circle cx="18" cy="15" r="6.5" fill="#003580" stroke="#D4262C" stroke-width="2.4"/></svg>`;
    }
    return `<span class="fi fi-${iso}" style="width:${size}px;height:${h}px;background-size:cover;background-position:center;border-radius:2px;display:inline-block;vertical-align:middle;box-shadow:0 0 0 1px rgba(0,0,0,.08);"></span>`;
  }

  const SVG = {
    play:    '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    pause:   '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>',
    chev:    (cls) => `<svg class="${cls}" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`,
    dl:      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    qmark:   '<svg viewBox="0 0 100 100" width="20" height="20" aria-hidden="true"><g transform="translate(50 50) rotate(150)"><path d="M 22 -38 A 44 44 0 1 1 -22 -38" stroke="#e85124" stroke-width="13" fill="none" stroke-linecap="round"/><line x1="0" y1="-20" x2="0" y2="-58" stroke="#e85124" stroke-width="13" stroke-linecap="round"/></g></svg>',
    female:  '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="5"/><line x1="12" y1="14" x2="12" y2="22"/><line x1="9" y1="19" x2="15" y2="19"/></svg>',
    male:    '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="14" r="5"/><line x1="14" y1="10" x2="20" y2="4"/><polyline points="14 4 20 4 20 10"/></svg>',
    neutral: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/></svg>',
  };
  function genderIcon(g){ return g === 'f' ? SVG.female : g === 'm' ? SVG.male : SVG.neutral; }

  const BAR_PATTERN_32 = Array.from({length: 32}, (_, i) =>
    0.18 + 0.82 * Math.abs(Math.sin(i * 0.45 + 1.2) * Math.cos(i * 0.32)));
  const BAR_PATTERN_24 = Array.from({length: 24}, (_, i) =>
    0.20 + 0.80 * Math.abs(Math.sin(i * 0.50 + 0.8) * Math.cos(i * 0.35)));

  function resolveTheme(req){
    if (req === 'dark' || req === 'light') return req;
    const htmlTheme = document.documentElement.getAttribute('data-theme');
    if (htmlTheme === 'day') return 'light';
    if (htmlTheme === 'night') return 'dark';
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) return 'light';
    return 'dark';
  }

  // Close any open Q-Tale dropdowns
  function closeAllDropdowns(){
    document.querySelectorAll('.qp-lang-dropdown, .qp-voice-dropdown').forEach(d => d.remove());
    document.querySelectorAll('.qtv2-chev.open, .qt2l-chev.open').forEach(c => c.classList.remove('open'));
  }
  document.addEventListener('click', closeAllDropdowns);

  // ─────────────────────── Shared state across all players ───────────────
  // Registry so playing one player pauses the others (portal /player parity).
  const ALL_PLAYERS = [];
  // Lazy shared AudioContext — created on first user interaction.
  let SHARED_CTX = null;
  function getAudioCtx(){
    if (SHARED_CTX) return SHARED_CTX;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      SHARED_CTX = new Ctx();
    } catch(e){ console.warn('qtale: AudioContext failed', e); return null; }
    return SHARED_CTX;
  }

  // ─────────────────────────── Player class ──────────────────────────
  function QtalePlayer(root, opts){
    this.root  = root;
    this.opts  = opts || {};
    this.style = (opts.style || root.dataset.style || 'odin').toLowerCase();
    this.theme = resolveTheme(opts.theme || root.dataset.theme || 'auto');
    this.audio = new Audio();
    this.audio.crossOrigin = 'anonymous';   // needed for Web Audio analyser
    // preload='auto' so the browser loads enough data to fire 'loadeddata' /
    // 'canplay' without us calling play() first. With 'metadata' the audio
    // stalls at readyState=1 and our wait-for-ready callers would time out.
    this.audio.preload = 'auto';
    // Analyser nodes — created lazily on first play() because audio elements
    // can only be connected to one MediaElementSource for their lifetime.
    this._analyser = null;
    this._analyserData = null;
    this._rafId = null;
    this.voices = opts.voices || null;

    // localStorage remember: opt-in. Persists voice + lang across visits.
    this._rememberOn = (opts.remember === true)
                    || (root.dataset.remember && root.dataset.remember.toLowerCase() === 'true');
    this._rememberKey = opts.rememberKey || root.dataset.rememberKey || 'qtale';

    // Resolve initial selection — priority (highest first):
    //   1. Saved voice from localStorage (if remember enabled + voice still in catalog)
    //   2. data-lang attribute (voice id or lang code; voice id wins)
    //   3. First voice in catalog
    const initLang = opts.lang || root.dataset.lang || '';
    this.currentKey = null;
    if (this.voices && this.voices.length){
      let pick = null;
      if (this._rememberOn){
        try {
          const savedVoice = localStorage.getItem(this._rememberKey + '_voice');
          if (savedVoice){
            pick = this.voices.find(v => v.key === savedVoice) || null;
          }
          if (!pick){
            const savedLang = localStorage.getItem(this._rememberKey + '_lang');
            if (savedLang){
              pick = this.voices.find(v =>
                v.lang && v.lang.toLowerCase() === savedLang.toLowerCase()) || null;
            }
          }
        } catch(_) { /* localStorage blocked / private mode — silent fallback */ }
      }
      if (!pick && initLang){
        const byKey  = this.voices.find(v => v.key === initLang);
        const byLang = this.voices.find(v =>
          v.lang && (v.lang === initLang || v.lang.toLowerCase() === initLang.toLowerCase()));
        const byLegacy = this.voices.find(v => v.key && v.key.toLowerCase() === initLang.toLowerCase());
        pick = byKey || byLang || byLegacy;
      }
      this.currentKey = pick ? pick.key : this.voices[0].key;
    }

    this._render();
    // Pre-load audio.src so the Q-button plays immediately. Priority:
    //   1) explicit data-audio-url / opts.audioUrl
    //   2) audioUrl on the currently-selected voice (catalog-provided)
    const initUrl = opts.audioUrl
                 || root.dataset.audioUrl
                 || (this._currentVoice() && this._currentVoice().audioUrl);
    if (initUrl){
      this.setAudioUrl(initUrl);
    }
    ALL_PLAYERS.push(this);
  }

  // ── Voice / language introspection helpers ──
  QtalePlayer.prototype._currentVoice = function(){
    if (!this.voices) return null;
    return this.voices.find(v => v.key === this.currentKey) || this.voices[0];
  };
  QtalePlayer.prototype._currentLang = function(){
    const v = this._currentVoice();
    return v ? (v.lang || v.key) : null;
  };
  // Distinct languages in voice list, in catalog order.
  QtalePlayer.prototype._uniqueLangs = function(){
    if (!this.voices) return [];
    const seen = new Set(), out = [];
    this.voices.forEach(v => {
      const code = v.lang || v.key;
      if (!seen.has(code)){
        seen.add(code);
        out.push({
          code,
          iso:  v.iso  || (v.lang ? v.lang.toLowerCase() : ''),
          abc:  v.code || code,
          name: v.langLabel || v.label || code,
        });
      }
    });
    return out;
  };
  QtalePlayer.prototype._voicesInLang = function(lang){
    if (!this.voices) return [];
    return this.voices.filter(v => (v.lang || v.key) === lang);
  };
  QtalePlayer.prototype._enginesInLang = function(lang){
    const set = new Set(), out = [];
    this._voicesInLang(lang).forEach(v => {
      if (v.engine && !set.has(v.engine)){ set.add(v.engine); out.push(v.engine); }
    });
    return out;
  };

  QtalePlayer.prototype._render = function(){
    const root = this.root;
    root.innerHTML = '';
    root.classList.remove(
      'qtv2','qt2l','qsq1','qsq1l','vidar','baldr','minimal2','njord','qp',
      'qtale-player','qt1l','qpm-d','qpm-l','qpl-d','qpl-l','qsq2','qsq2l',
      'qsm-wrap-d','qsm-wrap-l','qsp-d','qsp-l','qsc-d','qsc-l','qh-d','qh-l',
      'qsa-d','qsa-l'
    );
    root.classList.add('qp');

    const dispatch = {
      'odin':     '_renderPill',
      'tor':      '_renderSquare',
      'bragi':    '_renderBragi',
      'lodur':    '_renderLodur',
      'frigg':    '_renderFrigg',
      'baldr':    '_renderBaldr',
      'njord':    '_renderNjord',
      'froya':    '_renderFroya',
      'idunn':    '_renderIdunn',
      'beaivi':   '_renderBeaivi',
      'raedie':   '_renderRaedie',
      'heimdall': '_renderHeimdall',
      'saga':     '_renderSaga',
    };
    const method = dispatch[this.style] || '_renderPill';
    this[method]();
  };

  // ───────── Helpers shared by pill + square ─────────
  QtalePlayer.prototype._buildLangBtn = function(ns){
    const wrap = document.createElement('div');
    wrap.className = ns + '-voice-wrap';
    const btn = document.createElement('button');
    btn.className = ns + '-voice-btn';
    btn.type = 'button';
    const cur = this._currentVoice();
    btn.innerHTML = `${cur ? flagSVG(cur.iso, 16) : ''}${SVG.chev(ns + '-chev')}`;
    wrap.appendChild(btn);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      this._openLangGrid(btn);
    });
    return { wrap, btn };
  };

  QtalePlayer.prototype._buildVoiceBtn = function(ns){
    const wrap = document.createElement('div');
    wrap.className = ns + '-voice-wrap';
    const btn = document.createElement('button');
    btn.className = ns + '-voice-btn';
    btn.type = 'button';
    const cur = this._currentVoice();
    const nameSpan = document.createElement('span');
    nameSpan.className = ns + '-vname';
    nameSpan.textContent = cur ? cur.name : '';
    const genderSpan = document.createElement('span');
    genderSpan.className = ns + '-gender';
    genderSpan.innerHTML = cur ? genderIcon(cur.gender) : '';
    btn.appendChild(nameSpan);
    btn.appendChild(genderSpan);
    btn.insertAdjacentHTML('beforeend', SVG.chev(ns + '-chev'));
    wrap.appendChild(btn);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      this._openVoiceList(btn);
    });
    return { wrap, btn, nameSpan, genderSpan };
  };

  QtalePlayer.prototype._buildEngineBadge = function(){
    const box = document.createElement('div');
    box.className = 'qp-engines';
    this._renderEngineBadges(box);
    return box;
  };

  QtalePlayer.prototype._renderEngineBadges = function(box){
    if (!box) return;
    box.innerHTML = '';
    const cur = this._currentVoice();
    if (!cur || !cur.engine) return;
    const themeSfx = this.theme === 'dark' ? 'd' : 'l';
    // Both Odin and Tor show only the active voice's engine badge.
    const b = document.createElement('span');
    b.className = `qp-eng-btn qp-eng-${cur.engine}-${themeSfx} active single`;
    b.textContent = cur.engine.replace('_', ' ');
    box.appendChild(b);
  };

  QtalePlayer.prototype._buildWave = function(ns, count){
    const wave = document.createElement('div');
    wave.className = ns + '-wave';
    const pattern = count === 24 ? BAR_PATTERN_24 : BAR_PATTERN_32;
    const maxH = count === 24 ? 36 : 26;
    const bars = [];
    for (let i = 0; i < count; i++){
      const b = document.createElement('div');
      b.className = ns + '-bar';
      b.style.height = Math.max(3, pattern[i] * maxH) + 'px';
      bars.push(b);
      wave.appendChild(b);
    }
    return { wave, bars };
  };

  // ───────── Odin: pill layout ─────────
  // Order (left → right): play · lang · voice · engine · wave · time · download
  QtalePlayer.prototype._renderPill = function(){
    const ns = this.theme === 'dark' ? 'qtv2' : 'qt2l';
    this.ns = ns;
    this.root.classList.add(ns, 'vidar');

    const playBtn = document.createElement('button');
    playBtn.className = ns + '-play';
    playBtn.type = 'button';
    playBtn.innerHTML = SVG.qmark;
    this.root.appendChild(playBtn);

    const lang = this._buildLangBtn(ns);
    this.root.appendChild(lang.wrap);

    const voice = this._buildVoiceBtn(ns);
    this.root.appendChild(voice.wrap);

    const engines = this._buildEngineBadge();
    this.root.appendChild(engines);

    const { wave, bars } = this._buildWave(ns, 32);
    this.root.appendChild(wave);

    const time = document.createElement('span');
    time.className = ns + '-time';
    const now = document.createElement('span'); now.className = ns + '-now'; now.textContent = '0:00';
    const dur = document.createElement('span'); dur.textContent = '0:00';
    time.appendChild(now); time.appendChild(document.createTextNode(' / ')); time.appendChild(dur);
    this.root.appendChild(time);

    const dl = document.createElement('a');
    dl.className = ns + '-dl';
    dl.setAttribute('download',''); dl.setAttribute('title','Last ned MP3');
    dl.innerHTML = SVG.dl;
    this.root.appendChild(dl);

    this._wire({ playBtn, voiceNameSpan: voice.nameSpan, voiceGenderSpan: voice.genderSpan, langBtn: lang.btn, enginesBox: engines, wave, bars, now, dur, dl });
  };

  // ───────── Tor: square card layout ─────────
  QtalePlayer.prototype._renderSquare = function(){
    const ns  = this.theme === 'dark' ? 'qsq1' : 'qsq1l';
    const vns = this.theme === 'dark' ? 'qtv2' : 'qt2l';   // shared voice/lang button styles
    this.ns = ns; this.vns = vns;
    this.root.classList.add(ns, 'baldr');

    const header = document.createElement('div');
    header.className = ns + '-header';

    const lang = this._buildLangBtn(vns);
    lang.wrap.style.marginRight = 'auto';
    header.appendChild(lang.wrap);

    const voice = this._buildVoiceBtn(vns);
    header.appendChild(voice.wrap);

    const engines = this._buildEngineBadge();
    header.appendChild(engines);
    this.root.appendChild(header);

    const { wave, bars } = this._buildWave(ns, 24);
    this.root.appendChild(wave);

    const controls = document.createElement('div');
    controls.className = ns + '-controls';

    const playBtn = document.createElement('button');
    playBtn.className = ns + '-play';
    playBtn.type = 'button';
    playBtn.innerHTML = SVG.qmark;
    controls.appendChild(playBtn);

    const time = document.createElement('span');
    time.className = ns + '-time';
    const now = document.createElement('span'); now.className = ns + '-now'; now.textContent = '0:00';
    const dur = document.createElement('span'); dur.textContent = '0:00';
    time.appendChild(now); time.appendChild(document.createTextNode(' / ')); time.appendChild(dur);
    controls.appendChild(time);

    const dl = document.createElement('a');
    dl.className = ns + '-dl';
    dl.setAttribute('download',''); dl.setAttribute('title','Last ned MP3');
    dl.innerHTML = SVG.dl;
    controls.appendChild(dl);
    this.root.appendChild(controls);

    this._wire({ playBtn, voiceNameSpan: voice.nameSpan, voiceGenderSpan: voice.genderSpan, langBtn: lang.btn, enginesBox: engines, wave, bars, now, dur, dl, squareBars: true });
  };

  // ─────────────────────── Simple showcase helpers ─────────────────────
  // Element factory used by the 11 visual-showcase renderers.
  function el(tag, cls, html){
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  QtalePlayer.prototype._simpleWave = function(waveCls, barCls, count, maxH){
    const wave = el('div', waveCls);
    const pat  = count === 24 ? BAR_PATTERN_24 : BAR_PATTERN_32;
    const bars = [];
    for (let i = 0; i < count; i++){
      const b = el('div', barCls);
      b.style.height = Math.max(3, pat[i % pat.length] * maxH) + 'px';
      bars.push(b); wave.appendChild(b);
    }
    return { wave, bars };
  };
  QtalePlayer.prototype._simpleTime = function(timeCls, nowCls){
    const time = el('span', timeCls);
    const now  = el('span', nowCls, '0:00');
    const dur  = el('span', null, '0:00');
    time.appendChild(now);
    time.appendChild(document.createTextNode(' / '));
    time.appendChild(dur);
    return { time, now, dur };
  };
  QtalePlayer.prototype._simpleDl = function(cls){
    const a = el('a', cls, SVG.dl);
    a.setAttribute('download',''); a.setAttribute('title','Last ned MP3');
    return a;
  };
  QtalePlayer.prototype._simplePlay = function(cls){
    const b = el('button', cls, SVG.qmark);
    b.type = 'button';
    return b;
  };
  // Make a static voice element clickable — opens voice-list dropdown.
  QtalePlayer.prototype._activateVoiceBtn = function(btn){
    if (!this.voices || this.voices.length < 2) return;
    btn.style.cursor = 'pointer';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      this._openVoiceList(btn);
    });
  };

  // ───────── BRAGI · Minimal-1 ─────────
  QtalePlayer.prototype._renderBragi = function(){
    const isD = this.theme === 'dark';
    const cur = this._currentVoice();
    this.root.classList.add(isD ? 'qtale-player' : 'qt1l');
    this.ns = isD ? 'qtale-player' : 'qt1l';

    const playBtn = this._simplePlay(isD ? 'qtale-play-btn' : 'qt1l-play');
    this.root.appendChild(playBtn);
    this.root.appendChild(el('span', isD ? 'qtale-flag' : 'qt1l-flag', cur ? flagSVG(cur.iso, 16) : ''));
    this.root.appendChild(el('span', isD ? 'qtale-voice' : 'qt1l-voice', cur ? cur.name : 'Finn'));
    const w = this._simpleWave(isD ? 'qtale-waveform' : 'qt1l-wave', isD ? 'qtale-bar' : 'qt1l-bar', 24, 18);
    this.root.appendChild(w.wave);
    const t = this._simpleTime(isD ? 'qtale-time' : 'qt1l-time', isD ? 'qtale-now' : 'qt1l-now');
    this.root.appendChild(t.time);
    const dl = this._simpleDl(isD ? 'qtale-dl' : 'qt1l-dl');
    this.root.appendChild(dl);

    this._wire({ playBtn, wave: w.wave, bars: w.bars, now: t.now, dur: t.dur, dl, maxH: 18 });
  };

  // ───────── LODUR · Mark ─────────
  QtalePlayer.prototype._renderLodur = function(){
    const isD = this.theme === 'dark';
    const cur = this._currentVoice();
    const pre = isD ? 'qpm-d' : 'qpm-l';
    this.root.classList.add(pre);
    this.ns = pre;

    const playBtn = this._simplePlay(pre + '-play');
    this.root.appendChild(playBtn);
    this.root.appendChild(el('span', pre + '-flag', cur ? flagSVG(cur.iso, 16) : ''));
    this.root.appendChild(el('span', pre + '-voice', cur ? cur.name : 'Finn'));
    if (cur && cur.engine){
      this.root.appendChild(el('span', pre + '-badge', cur.engine.replace('_',' ')));
    }
    const w = this._simpleWave(pre + '-wave', pre + '-bar', 24, 18);
    this.root.appendChild(w.wave);
    const t = this._simpleTime(pre + '-time', pre + '-now');
    this.root.appendChild(t.time);
    const dl = this._simpleDl(pre + '-dl');
    this.root.appendChild(dl);

    this._wire({ playBtn, wave: w.wave, bars: w.bars, now: t.now, dur: t.dur, dl, maxH: 18 });
  };

  // ───────── FRIGG · Full Logo ─────────
  QtalePlayer.prototype._renderFrigg = function(){
    const isD = this.theme === 'dark';
    const cur = this._currentVoice();
    const pre = isD ? 'qpl-d' : 'qpl-l';
    this.root.classList.add(pre);
    this.ns = pre;

    const logo = el('div', pre + '-logo');
    logo.innerHTML = `<span class="${pre}-wordmark"><strong>Q-Tale</strong><span>player</span></span>`;
    this.root.appendChild(logo);
    this.root.appendChild(el('div', pre + '-divider'));
    // Frigg uses a normal play-arrow icon (matches original), not the Q-mark.
    const playBtn = el('button', pre + '-play', SVG.play);
    playBtn.type = 'button';
    this.root.appendChild(playBtn);
    this.root.appendChild(el('span', pre + '-flag', cur ? flagSVG(cur.iso, 16) : ''));
    this.root.appendChild(el('span', pre + '-voice', cur ? cur.name : 'Finn'));
    const w = this._simpleWave(pre + '-wave', pre + '-bar', 24, 18);
    this.root.appendChild(w.wave);
    const t = this._simpleTime(pre + '-time', pre + '-now');
    this.root.appendChild(t.time);
    const dl = this._simpleDl(pre + '-dl');
    this.root.appendChild(dl);

    this._wire({ playBtn, wave: w.wave, bars: w.bars, now: t.now, dur: t.dur, dl, maxH: 18 });
  };

  // ───────── BALDR · Minimal-2 (qtv2/qt2l base, no .vidar wrap) ─────────
  QtalePlayer.prototype._renderBaldr = function(){
    const isD = this.theme === 'dark';
    const ns = isD ? 'qtv2' : 'qt2l';
    this.ns = ns;
    this.root.classList.add(ns, 'minimal2');
    const cur = this._currentVoice();

    const playBtn = this._simplePlay(ns + '-play');
    this.root.appendChild(playBtn);

    const voiceWrap = el('div', ns + '-voice-wrap');
    const voiceBtn  = el('button', ns + '-voice-btn');
    voiceBtn.type = 'button';
    const flagSpan   = el('span', null, cur ? flagSVG(cur.iso, 16) : '');
    const nameSpan   = el('span', ns + '-vname', cur ? cur.name : 'Finn');
    const genderSpan = el('span', ns + '-gender', cur ? genderIcon(cur.gender) : '');
    voiceBtn.appendChild(flagSpan);
    voiceBtn.appendChild(nameSpan);
    voiceBtn.appendChild(genderSpan);
    voiceBtn.insertAdjacentHTML('beforeend', SVG.chev(ns + '-chev'));
    voiceWrap.appendChild(voiceBtn);
    this.root.appendChild(voiceWrap);
    this._activateVoiceBtn(voiceBtn);

    const engines = el('div', 'qp-engines');
    if (cur && cur.engine){
      const tSfx = isD ? 'd' : 'l';
      engines.appendChild(el('span', `qp-eng-btn qp-eng-${cur.engine}-${tSfx} active single`, cur.engine.replace('_',' ')));
    }
    this.root.appendChild(engines);

    const w = this._simpleWave(ns + '-wave', ns + '-bar', 32, 26);
    this.root.appendChild(w.wave);
    const t = this._simpleTime(ns + '-time', ns + '-now');
    this.root.appendChild(t.time);
    const dl = this._simpleDl(ns + '-dl');
    this.root.appendChild(dl);

    this._wire({ playBtn, wave: w.wave, bars: w.bars, now: t.now, dur: t.dur, dl, maxH: 26,
                 voiceNameSpan: nameSpan, voiceGenderSpan: genderSpan,
                 voiceFlagSpan: flagSpan, voiceFlagSize: 16,
                 enginesBox: engines });
  };

  // ───────── NJORD · Square-1 (qsq1/qsq1l base, no .baldr wrap) ─────────
  QtalePlayer.prototype._renderNjord = function(){
    const isD = this.theme === 'dark';
    const ns = isD ? 'qsq1' : 'qsq1l';
    this.ns = ns;
    this.root.classList.add(ns, 'njord');
    const cur = this._currentVoice();

    const header = el('div', ns + '-header');
    header.appendChild(el('span', ns + '-flag', cur ? flagSVG(cur.iso, 22) : ''));
    const info = el('div', ns + '-info');
    info.appendChild(el('span', ns + '-name', cur ? cur.name : 'Finn'));
    info.appendChild(el('span', ns + '-sub', cur ? (cur.langLabel || cur.lang || 'NO') : 'NO'));
    header.appendChild(info);
    if (cur && cur.engine){
      header.appendChild(el('span', ns + '-badge', cur.engine.replace('_',' ')));
    }
    this.root.appendChild(header);

    const w = this._simpleWave(ns + '-wave', ns + '-bar', 24, 36);
    this.root.appendChild(w.wave);

    const controls = el('div', ns + '-controls');
    const playBtn = this._simplePlay(ns + '-play');
    controls.appendChild(playBtn);
    const t = this._simpleTime(ns + '-time', ns + '-now');
    controls.appendChild(t.time);
    const dl = this._simpleDl(ns + '-dl');
    controls.appendChild(dl);
    this.root.appendChild(controls);

    this._wire({ playBtn, wave: w.wave, bars: w.bars, now: t.now, dur: t.dur, dl, maxH: 36 });
  };

  // ───────── FRØYA · Square-2 (rich header + rail) ─────────
  QtalePlayer.prototype._renderFroya = function(){
    const isD = this.theme === 'dark';
    const ns = isD ? 'qsq2' : 'qsq2l';
    this.ns = ns;
    this.root.classList.add(ns);
    const cur = this._currentVoice();

    const header = el('div', ns + '-header');
    const voiceBox = el('div', ns + '-voice');
    const flagSpan = el('span', ns + '-flag', cur ? flagSVG(cur.iso, 18) : '');
    const nameSpan = el('span', ns + '-vname', cur ? cur.name : 'Finn');
    voiceBox.appendChild(flagSpan);
    voiceBox.appendChild(nameSpan);
    voiceBox.insertAdjacentHTML('beforeend', SVG.chev(ns + '-chev'));
    header.appendChild(voiceBox);
    this._activateVoiceBtn(voiceBox);
    const engineSpan = (cur && cur.engine)
      ? el('span', ns + '-engine', cur.engine.replace('_',' '))
      : null;
    if (engineSpan) header.appendChild(engineSpan);
    this.root.appendChild(header);

    const w = this._simpleWave(ns + '-wave', ns + '-bar', 32, 42);
    this.root.appendChild(w.wave);

    const controls = el('div', ns + '-controls');
    const playBtn = this._simplePlay(ns + '-play');
    controls.appendChild(playBtn);

    const tWrap  = el('div', ns + '-time-wrap');
    const tBlock = el('span', ns + '-time');
    const now    = el('span', ns + '-now', '0:00');
    const dur    = el('span', null, '0:00');
    tBlock.appendChild(now);
    tBlock.appendChild(document.createTextNode(' / '));
    tBlock.appendChild(dur);
    tWrap.appendChild(tBlock);
    const progress = el('div', ns + '-progress');
    const fill     = el('div', ns + '-progress-fill');
    progress.appendChild(fill);
    tWrap.appendChild(progress);
    controls.appendChild(tWrap);

    const dl = this._simpleDl(ns + '-dl');
    controls.appendChild(dl);
    this.root.appendChild(controls);

    this._wire({ playBtn, wave: w.wave, bars: w.bars, now, dur, dl, fillEl: fill, maxH: 42,
                 voiceNameSpan: nameSpan, voiceFlagSpan: flagSpan, voiceFlagSize: 18 });
  };

  // ───────── IDUNN · Super-Minimal hover-expand ─────────
  QtalePlayer.prototype._renderIdunn = function(){
    const isD = this.theme === 'dark';
    const sfx = isD ? '-d' : '-l';
    const pre = `qsm-wrap${sfx}`;
    this.ns = pre;
    this.root.classList.add(pre);
    const cur = this._currentVoice();

    const playBtn = this._simplePlay(`qsm-play${sfx}`);
    this.root.appendChild(playBtn);

    const voiceWrap = el('div', `qsm-voice-wrap`);
    const voiceBtn  = el('button', `qsm-voice-btn${sfx}`);
    voiceBtn.type = 'button';
    const nameSpan  = el('span', `qsm-vname${sfx}`, cur ? cur.name : 'Finn');
    voiceBtn.appendChild(nameSpan);
    voiceBtn.insertAdjacentHTML('beforeend', SVG.chev(`qsm-chev${sfx}`));
    voiceWrap.appendChild(voiceBtn);
    this.root.appendChild(voiceWrap);
    this._activateVoiceBtn(voiceBtn);

    const slide = el('div', `qsm-slide${sfx}`);
    if (cur && cur.engine){
      slide.appendChild(el('span', `qsm-badge${sfx}`, cur.engine.replace('_',' ')));
    }
    const w = this._simpleWave(`qsm-wave${sfx}`, `qsm-bar${sfx}`, 32, 18);
    slide.appendChild(w.wave);
    const t = this._simpleTime(`qsm-time${sfx}`, `qsm-now${sfx}`);
    slide.appendChild(t.time);
    const dl = this._simpleDl(`qsm-dl${sfx}`);
    slide.appendChild(dl);
    this.root.appendChild(slide);

    this._wire({ playBtn, wave: w.wave, bars: w.bars, now: t.now, dur: t.dur, dl, maxH: 18,
                 voiceNameSpan: nameSpan });
  };

  // ───────── BEAIVI · Sami Pill (trilingual tabs, visual) ─────────
  QtalePlayer.prototype._renderBeaivi = function(){
    const isD = this.theme === 'dark';
    const sfx = isD ? '-d' : '-l';
    const ns  = `qsp${sfx}`;
    this.ns = ns;
    this.root.classList.add(ns);
    const cur = this._currentVoice();

    const playBtn = this._simplePlay(`qsp${sfx}-play`);
    this.root.appendChild(playBtn);

    const tabs = el('div', `qsp${sfx}-tabs`);
    const tabEls = [];
    [['NO','Bokmål'], ['SAMI','Sámi'], ['SAMI','Julev']].forEach(([langCode, label]) => {
      const b = el('button', `qsp${sfx}-tab`, label);
      b.type = 'button';
      b.dataset.lang = langCode;
      tabEls.push(b);
      tabs.appendChild(b);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._currentLang() !== langCode) this.setLang(langCode);
        tabEls.forEach(t => t.classList.toggle('active', t === b));
      });
    });
    // Set initial active tab based on current lang
    const curLang0 = this._currentLang();
    const activeIdx = tabEls.findIndex(t => t.dataset.lang === curLang0);
    (tabEls[activeIdx >= 0 ? activeIdx : 0]).classList.add('active');
    this.root.appendChild(tabs);

    const voice = el('div', `qsp${sfx}-voice`);
    const flagSpan = el('span', null, cur ? flagSVG(cur.iso, 16) : '');
    const nameSpan = el('span', `qsp${sfx}-vname`, cur ? cur.name : 'Finn');
    voice.appendChild(flagSpan);
    voice.appendChild(nameSpan);
    voice.insertAdjacentHTML('beforeend', SVG.chev(`qsp${sfx}-chev`));
    this.root.appendChild(voice);
    this._activateVoiceBtn(voice);

    const w = this._simpleWave(`qsp${sfx}-wave`, `qsp${sfx}-bar`, 32, 26);
    this.root.appendChild(w.wave);
    const t = this._simpleTime(`qsp${sfx}-time`, `qsp${sfx}-now`);
    this.root.appendChild(t.time);
    const dl = this._simpleDl(`qsp${sfx}-dl`);
    this.root.appendChild(dl);

    this._wire({ playBtn, wave: w.wave, bars: w.bars, now: t.now, dur: t.dur, dl, maxH: 26,
                 voiceNameSpan: nameSpan, voiceFlagSpan: flagSpan, voiceFlagSize: 16 });
  };

  // ───────── RAEDIE · Sami Square (pentalingual card) ─────────
  QtalePlayer.prototype._renderRaedie = function(){
    const isD = this.theme === 'dark';
    const sfx = isD ? '-d' : '-l';
    const ns  = `qsc${sfx}`;
    this.ns = ns;
    this.root.classList.add(ns);
    const cur = this._currentVoice();

    const tabs = el('div', `qsc${sfx}-tabs`);
    const tabEls = [];
    // [langCode, isoForFlag, displayCode]
    [['NO','no','NO'], ['SE','se','SE'], ['FI','fi','FI'], ['SAMI','smi','SMI'], ['IS','is','IS']].forEach(([langCode, iso, code]) => {
      const b = el('button', `qsc${sfx}-tab`);
      b.type = 'button';
      b.dataset.lang = langCode;
      b.appendChild(el('span', null, flagSVG(iso, 14)));
      b.appendChild(el('span', null, code));
      tabEls.push(b);
      tabs.appendChild(b);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._currentLang() !== langCode) this.setLang(langCode);
        tabEls.forEach(t => t.classList.toggle('active', t === b));
      });
    });
    const curLang0 = this._currentLang();
    const activeIdx = tabEls.findIndex(t => t.dataset.lang === curLang0);
    (tabEls[activeIdx >= 0 ? activeIdx : 0]).classList.add('active');
    this.root.appendChild(tabs);

    const row = el('div', `qsc${sfx}-row`);
    const vinfo = el('button', `qsc${sfx}-vinfo`);
    vinfo.type = 'button';
    vinfo.style.cssText = 'all:unset;cursor:pointer;flex:1;min-width:0;display:block;';
    const nameSpan = el('span', `qsc${sfx}-vname`, cur ? cur.name : 'Finn');
    const langSpan = el('span', `qsc${sfx}-vlang`, cur ? (cur.langLabel || cur.lang || 'Norsk') : 'Norsk');
    vinfo.appendChild(nameSpan);
    vinfo.appendChild(langSpan);
    row.appendChild(vinfo);
    this.root.appendChild(row);
    this._activateVoiceBtn(vinfo);

    const w = this._simpleWave(`qsc${sfx}-wave`, `qsc${sfx}-bar`, 32, 44);
    this.root.appendChild(w.wave);

    const controls = el('div', `qsc${sfx}-controls`);
    const playBtn = this._simplePlay(`qsc${sfx}-play`);
    controls.appendChild(playBtn);
    const t = this._simpleTime(`qsc${sfx}-time`, `qsc${sfx}-now`);
    controls.appendChild(t.time);
    const dl = this._simpleDl(`qsc${sfx}-dl`);
    controls.appendChild(dl);
    this.root.appendChild(controls);

    // After lang change via tab, update active tab class to reflect new lang
    this._raedieTabs = tabEls;
    this._wire({ playBtn, wave: w.wave, bars: w.bars, now: t.now, dur: t.dur, dl, maxH: 44,
                 voiceNameSpan: nameSpan, voiceLangSpan: langSpan });
  };

  // ───────── HEIMDALL · Live VU (CSS keyframe bars when .playing) ─────────
  QtalePlayer.prototype._renderHeimdall = function(){
    const isD = this.theme === 'dark';
    const ns = isD ? 'qh-d' : 'qh-l';
    this.ns = ns;
    this.root.classList.add(ns);
    const cur = this._currentVoice();

    const voice = el('div', 'qh-voice');
    voice.appendChild(el('span', null, cur ? flagSVG(cur.iso, 16) : ''));
    voice.appendChild(el('span', 'qh-vname', cur ? cur.name : 'Finn'));
    this.root.appendChild(voice);

    const playBtn = this._simplePlay('qh-play');
    this.root.appendChild(playBtn);

    const wave = el('div', 'qh-wave');
    const ON_GRADIENT = isD
      ? 'linear-gradient(180deg,#ff6b3d,#E85124)'
      : 'linear-gradient(180deg,#E85124,#ff6b3d)';
    for (let i = 0; i < 28; i++){
      const b = el('div', 'qh-bar');
      const h = 18 + Math.abs(Math.sin(i * 0.6 + 1.2)) * 18; // 18-36px
      b.style.height = h + 'px';
      b.style.background = ON_GRADIENT;
      wave.appendChild(b);
    }
    this.root.appendChild(wave);

    const meta = el('div', 'qh-meta');
    if (cur && cur.engine){
      meta.appendChild(el('span', 'qh-badge', cur.engine.replace('_',' ')));
    }
    const t = this._simpleTime('qh-time', 'qh-now');
    meta.appendChild(t.time);
    this.root.appendChild(meta);

    const dl = this._simpleDl('qh-dl');
    this.root.appendChild(dl);

    // Heimdall: bars animated via CSS on .playing → skip JS bar coloring.
    this._wire({ playBtn, wave, bars: [], now: t.now, dur: t.dur, dl });
  };

  // ───────── SAGA · Editorial (rail-fill progress) ─────────
  QtalePlayer.prototype._renderSaga = function(){
    const isD = this.theme === 'dark';
    const ns = isD ? 'qsa-d' : 'qsa-l';
    this.ns = ns;
    this.root.classList.add(ns);
    const cur = this._currentVoice();

    const top = el('div', 'qsa-top');
    const topLeft = el('div', 'qsa-top-l');
    topLeft.appendChild(el('span', null, cur ? flagSVG(cur.iso, 14) : ''));
    topLeft.appendChild(el('span', null, cur ? (cur.langLabel || cur.lang || 'NO') : 'NO'));
    top.appendChild(topLeft);
    top.appendChild(el('span', 'qsa-badge', cur && cur.engine ? cur.engine.replace('_',' ') : 'azure'));
    this.root.appendChild(top);

    const hero = el('div', 'qsa-hero');
    hero.innerHTML = `${(cur && cur.name) || 'Finn'}<span class="qsa-sub">${(cur && cur.langLabel) || 'Norsk'}</span>`;
    this.root.appendChild(hero);

    const controls = el('div', 'qsa-controls');
    const playBtn = this._simplePlay('qsa-play');
    controls.appendChild(playBtn);

    const track = el('div', 'qsa-track');
    const rail  = el('div', 'qsa-rail');
    const fill  = el('div', 'qsa-fill');
    rail.appendChild(fill);
    track.appendChild(rail);
    const time = el('div', 'qsa-time');
    const now  = el('span', 'qsa-now', '0:00');
    const dur  = el('span', null, '0:00');
    time.appendChild(now);
    time.appendChild(dur);
    track.appendChild(time);
    controls.appendChild(track);

    const dl = this._simpleDl('qsa-dl');
    controls.appendChild(dl);
    this.root.appendChild(controls);

    this._wire({ playBtn, wave: track, bars: [], now, dur, dl, fillEl: fill });
  };

  QtalePlayer.prototype._wire = function(parts){
    const isDark = this.theme === 'dark';
    const ON_GRADIENT = isDark
      ? 'linear-gradient(180deg,#ff6b3d,#E85124)'
      : 'linear-gradient(180deg,#E85124,#ff6b3d)';
    const OFF_COLOR = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)';

    // Static sine-pattern heights (used when paused). Re-applied on pause/ended.
    const barCount = parts.bars.length;
    const pattern  = barCount === 24 ? BAR_PATTERN_24 : BAR_PATTERN_32;
    const maxH     = parts.maxH || (barCount === 24 ? 36 : 26);
    const STATIC_HEIGHTS = pattern.map(p => Math.max(3, p * maxH));
    const restoreStaticBars = () => {
      parts.bars.forEach((b, i) => { b.style.height = STATIC_HEIGHTS[i] + 'px'; });
    };

    // Progress (colors bars + updates rail-fill if present).
    const renderBars = (p) => {
      if (parts.fillEl) parts.fillEl.style.width = (Math.max(0, Math.min(1, p)) * 100) + '%';
      parts.bars.forEach((b, i) => {
        b.style.background = (i / barCount) <= p ? ON_GRADIENT : OFF_COLOR;
      });
    };
    renderBars(0);

    // Lazy Web Audio analyser — only created once per audio element. Must be
    // set up AFTER first user gesture (browsers block AudioContext otherwise).
    const ensureAnalyser = () => {
      if (this._analyser) return this._analyser;
      const ctx = getAudioCtx();
      if (!ctx) return null;
      try {
        if (ctx.state === 'suspended') ctx.resume();
        const src = ctx.createMediaElementSource(this.audio);
        const an  = ctx.createAnalyser();
        an.fftSize = 128;
        an.smoothingTimeConstant = 0.72;
        this._analyser = an;
        this._analyserData = new Uint8Array(an.frequencyBinCount);
        src.connect(an);
        an.connect(ctx.destination);
      } catch(e){ console.warn('qtale: analyser setup failed', e); return null; }
      return this._analyser;
    };

    const spectrumLoop = () => {
      if (this.audio.paused){ this._rafId = null; return; }
      const an = this._analyser;
      if (an && this._analyserData){
        an.getByteFrequencyData(this._analyserData);
        // Use lower 75% of frequency buckets — top quarter is usually silent.
        const bucketMax = Math.floor(this._analyserData.length * 0.75);
        for (let i = 0; i < parts.bars.length; i++){
          const idx = Math.floor(i * bucketMax / parts.bars.length);
          const v   = this._analyserData[idx] / 255;        // 0..1
          const base = STATIC_HEIGHTS[i] * 0.35;            // idle floor 35%
          const h    = base + (STATIC_HEIGHTS[i] - base) * v;
          parts.bars[i].style.height = Math.max(3, h) + 'px';
        }
      }
      this._rafId = requestAnimationFrame(spectrumLoop);
    };

    parts.playBtn.addEventListener('click', (e) => {
      // Custom play handler — host page can override Q-button click via
      // opts.onPlay or data-on-play="globalFnName". If the handler returns
      // false, the default toggle is suppressed.
      if (typeof this.opts.onPlay === 'function'){
        if (this.opts.onPlay(this, e) === false) return;
      }
      const handler = this.root.dataset.onPlay;
      if (handler && typeof window[handler] === 'function'){
        if (window[handler](this, e) === false) return;
      }
      if (handler || typeof this.opts.onPlay === 'function') return;
      // Default: toggle play/pause if audio is loaded.
      if (!this.audio.src) return;
      if (this.audio.paused) this.audio.play(); else this.audio.pause();
    });
    parts.wave.addEventListener('click', (e) => {
      if (!this.audio.duration) return;
      const r = parts.wave.getBoundingClientRect();
      this.audio.currentTime = ((e.clientX - r.left) / r.width) * this.audio.duration;
    });

    const fmt = (s) => `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
    const togglePlayIcon = (playing) => {
      parts.playBtn.innerHTML = playing ? SVG.pause : SVG.qmark;
    };
    this.audio.addEventListener('play',  () => {
      togglePlayIcon(true);
      this.root.classList.add('playing');
      // Single-player policy — pause every other player.
      ALL_PLAYERS.forEach(p => { if (p !== this && !p.audio.paused) p.audio.pause(); });
      ensureAnalyser();
      if (!this._rafId) this._rafId = requestAnimationFrame(spectrumLoop);
    });
    this.audio.addEventListener('pause', () => {
      togglePlayIcon(false);
      this.root.classList.remove('playing');
      if (this._rafId){ cancelAnimationFrame(this._rafId); this._rafId = null; }
      restoreStaticBars();
    });
    this.audio.addEventListener('ended', () => {
      togglePlayIcon(false);
      this.root.classList.remove('playing');
      if (this._rafId){ cancelAnimationFrame(this._rafId); this._rafId = null; }
      renderBars(0);
      restoreStaticBars();
      parts.now.textContent = '0:00';
    });
    this.audio.addEventListener('loadedmetadata', () => { parts.dur.textContent = fmt(this.audio.duration || 0); });
    this.audio.addEventListener('timeupdate', () => {
      parts.now.textContent = fmt(this.audio.currentTime || 0);
      renderBars(this.audio.duration ? this.audio.currentTime / this.audio.duration : 0);
    });

    this._parts = parts;
  };

  // ─────────────────────── Dropdowns (lang grid + voice list) ─────────
  QtalePlayer.prototype._openLangGrid = function(anchor){
    const langs = this._uniqueLangs();
    if (langs.length < 2) return;
    closeAllDropdowns();
    const themeSfx = this.theme === 'dark' ? 'd' : 'l';
    const dd = document.createElement('div');
    dd.className = `qp-lang-dropdown qp-lang-dropdown-${themeSfx}`;
    // Flags/ABC toggle
    const toggle = document.createElement('div');
    toggle.className = `qp-lang-toggle qp-lang-toggle-${themeSfx}`;
    const flagsBtn = document.createElement('button');
    const abcBtn   = document.createElement('button');
    flagsBtn.className = `qp-lt-btn qp-lt-btn-${themeSfx} active`;
    abcBtn.className   = `qp-lt-btn qp-lt-btn-${themeSfx}`;
    flagsBtn.type = abcBtn.type = 'button';
    flagsBtn.innerHTML = `${flagSVG('eu', 12)} Flags`;
    abcBtn.textContent = 'ABC';
    toggle.appendChild(flagsBtn);
    toggle.appendChild(abcBtn);
    dd.appendChild(toggle);

    const grid = document.createElement('div');
    grid.className = 'qp-lang-grid';
    dd.appendChild(grid);

    const curLang = this._currentLang();
    const renderGrid = (mode) => {
      grid.innerHTML = '';
      langs.forEach(L => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = `qp-lang-item qp-lang-item-${themeSfx}` + (L.code === curLang ? ' active' : '');
        item.title = L.name;
        item.innerHTML = mode === 'flags' ? flagSVG(L.iso, 22) : (L.abc || L.code);
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          this._selectLang(L.code);
          closeAllDropdowns();
        });
        grid.appendChild(item);
      });
    };
    renderGrid('flags');
    flagsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      flagsBtn.classList.add('active'); abcBtn.classList.remove('active');
      renderGrid('flags');
    });
    abcBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      abcBtn.classList.add('active'); flagsBtn.classList.remove('active');
      renderGrid('abc');
    });

    document.body.appendChild(dd);
    const place = () => {
      const r = anchor.getBoundingClientRect();
      dd.style.left = Math.min(r.left, window.innerWidth - 308) + 'px';
      dd.style.top  = (r.bottom + 6) + 'px';
    };
    place();
    anchor.querySelector('.qtv2-chev, .qt2l-chev')?.classList.add('open');
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    dd.addEventListener('click', (e) => e.stopPropagation());
  };

  QtalePlayer.prototype._openVoiceList = function(anchor){
    if (!this.voices) return;
    closeAllDropdowns();
    const themeSfx = this.theme === 'dark' ? 'd' : 'l';
    const dd = document.createElement('div');
    dd.className = `qp-voice-dropdown qp-voice-dropdown-${themeSfx}`;
    // Filter to voices in current language
    const lang = this._currentLang();
    const voicesInLang = this._voicesInLang(lang);
    const list = voicesInLang.length ? voicesInLang : this.voices;

    list.forEach(v => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = `qp-voice-item qp-voice-item-${themeSfx}` + (v.key === this.currentKey ? ' active' : '');
      item.innerHTML = `${flagSVG(v.iso, 14)}<span>${v.name}</span>` +
                       `<span class="qp-vi-engine">${(v.engine || '').replace('_', ' ')}</span>` +
                       `<span class="qp-vi-gender">${genderIcon(v.gender)}</span>`;
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        this._selectVoice(v.key);
        closeAllDropdowns();
      });
      dd.appendChild(item);
    });
    document.body.appendChild(dd);
    const place = () => {
      const r = anchor.getBoundingClientRect();
      dd.style.left = Math.min(r.left, window.innerWidth - 260) + 'px';
      dd.style.top  = (r.bottom + 6) + 'px';
    };
    place();
    anchor.querySelector('.qtv2-chev, .qt2l-chev')?.classList.add('open');
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    dd.addEventListener('click', (e) => e.stopPropagation());
  };

  // Pick the default voice for a given language (first in catalog order).
  QtalePlayer.prototype._defaultVoiceForLang = function(lang){
    return this._voicesInLang(lang)[0] || null;
  };

  // Switch active voice (also updates lang silently when it changes).
  QtalePlayer.prototype._selectVoice = function(key){
    const v = this.voices.find(x => x.key === key);
    if (!v || key === this.currentKey) return;
    const prevLang = this._currentLang();
    this.currentKey = key;
    const newLang = this._currentLang();

    // Update language flag in lang button
    const langBtn = this._parts.langBtn;
    if (langBtn){
      const ns = this.ns === 'qsq1' || this.ns === 'qsq1l' ? this.vns : this.ns;
      langBtn.innerHTML = `${flagSVG(v.iso, 16)}${SVG.chev(ns + '-chev')}`;
    }
    if (this._parts.voiceNameSpan)   this._parts.voiceNameSpan.textContent = v.name || '';
    if (this._parts.voiceGenderSpan) this._parts.voiceGenderSpan.innerHTML  = genderIcon(v.gender);
    if (this._parts.voiceFlagSpan){
      const size = this._parts.voiceFlagSize || 16;
      this._parts.voiceFlagSpan.innerHTML = v.iso ? flagSVG(v.iso, size) : '';
    }
    if (this._parts.voiceLangSpan){
      this._parts.voiceLangSpan.textContent = v.langLabel || v.lang || '';
    }
    // Re-render engine badges (may have new available engines for new lang)
    this._renderEngineBadges(this._parts.enginesBox);
    // Swap audio sample to the new voice's pre-recorded MP3 (mirrors portal
    // urlFor() behaviour — Q-click now plays the new voice immediately).
    if (v.audioUrl && (!this.audio.src || this.audio.src !== v.audioUrl)){
      this.setAudioUrl(v.audioUrl);
    }

    // Fire callbacks (skip when in silent mode)
    if (this._silent) return;
    this._fireVoiceChange(v);
    if (newLang !== prevLang) this._fireLanguageChange(newLang, v);
  };

  QtalePlayer.prototype._selectLang = function(langCode){
    if (langCode === this._currentLang()) return;
    const v = this._defaultVoiceForLang(langCode);
    if (!v) return;
    this._selectVoice(v.key);
  };

  QtalePlayer.prototype._fireVoiceChange = function(v){
    if (this._rememberOn){
      try { localStorage.setItem(this._rememberKey + '_voice', v.key); } catch(_) {}
    }
    if (typeof this.opts.onVoiceChange === 'function') this.opts.onVoiceChange(v.key, v, this);
    const handler = this.root.dataset.onVoiceChange;
    if (handler && typeof window[handler] === 'function') window[handler](v.key, v, this);
  };
  QtalePlayer.prototype._fireLanguageChange = function(langCode, v){
    if (this._rememberOn){
      try { localStorage.setItem(this._rememberKey + '_lang', langCode); } catch(_) {}
    }
    if (typeof this.opts.onLanguageChange === 'function') this.opts.onLanguageChange(langCode, v, this);
    const handler = this.root.dataset.onLanguageChange;
    if (handler && typeof window[handler] === 'function') window[handler](langCode, v, this);
  };

  // ─────────────────────────── Public API ─────────────────────────────
  QtalePlayer.prototype.setAudioUrl = function(url){
    // If the URL is already loaded, just reset playback position. Avoids the
    // synthetic MEDIA_ERR_SRC_NOT_SUPPORTED (code 4) that a
    // removeAttribute('src') + load() cycle fires during rapid voice/lang
    // swaps when the destination URL is the one already loaded.
    if (this.audio.src === url){
      try { this.audio.currentTime = 0; } catch(_){}
      if (this._parts && this._parts.dl) this._parts.dl.setAttribute('href', url);
      return;
    }
    try { this.audio.pause(); } catch(_){}
    this.audio.src = url;
    try { this.audio.load(); } catch(_){}
    if (this._parts && this._parts.dl) this._parts.dl.setAttribute('href', url);
  };
  QtalePlayer.prototype.play   = function(){ return this.audio.play(); };
  QtalePlayer.prototype.pause  = function(){ return this.audio.pause(); };

  /** Silently switch to a specific voice (no callback fired). */
  QtalePlayer.prototype.setVoice = function(key){
    if (!this.voices) return;
    if (key === this.currentKey) return;
    this._silent = true;
    try { this._selectVoice(key); }
    finally { this._silent = false; }
  };
  /** Silently switch language (picks default voice for that lang). */
  QtalePlayer.prototype.setLang = function(langCode){
    if (!this.voices) return;
    if (langCode === this._currentLang()) return;
    const v = this._defaultVoiceForLang(langCode);
    if (!v) return;
    this._silent = true;
    try { this._selectVoice(v.key); }
    finally { this._silent = false; }
  };
  /** Legacy: accepts voice key OR lang code. Silent. */
  QtalePlayer.prototype.setLanguage = function(keyOrLang){
    if (!this.voices) return;
    if (this.voices.some(v => v.key === keyOrLang)) return this.setVoice(keyOrLang);
    if (this._uniqueLangs().some(L => L.code === keyOrLang)) return this.setLang(keyOrLang);
    // Try case-insensitive lang match
    const ci = this._uniqueLangs().find(L => L.code.toLowerCase() === String(keyOrLang).toLowerCase());
    if (ci) return this.setLang(ci.code);
  };
  QtalePlayer.prototype.setTranslating = function(on){
    this.root.classList.toggle('translating', !!on);
  };
  QtalePlayer.prototype.currentVoice = function(){ return this._currentVoice(); };
  QtalePlayer.prototype.currentLang  = function(){ return this._currentLang(); };

  function initElement(el){
    if (el.__qtalePlayer) return el.__qtalePlayer;
    injectCSS();
    let voices = null;
    if (el.dataset.voices){
      try { voices = JSON.parse(el.dataset.voices); } catch(e){ console.warn('qtale: invalid voices JSON', e); }
    }
    const inst = new QtalePlayer(el, {
      style: el.dataset.style,
      theme: el.dataset.theme,
      audioUrl: el.dataset.audioUrl,
      lang: el.dataset.lang,
      voices,
    });
    el.__qtalePlayer = inst;
    return inst;
  }

  function initAll(root){
    (root || document).querySelectorAll('[data-qtale-player]:not(.qp)')
      .forEach(initElement);
  }

  global.QtalePlayer = {
    init: initElement,
    initAll: initAll,
    create: function(el, opts){ injectCSS(); el.__qtalePlayer = new QtalePlayer(el, opts || {}); return el.__qtalePlayer; },
    _cls: QtalePlayer,
  };

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', () => initAll());
  } else {
    initAll();
  }

  // Re-init when host page toggles data-theme on <html>
  const themeObs = new MutationObserver(() => {
    document.querySelectorAll('[data-qtale-player]').forEach(el => {
      const inst = el.__qtalePlayer;
      if (!inst) return;
      const want = resolveTheme(el.dataset.theme || 'auto');
      if (want !== inst.theme){
        const url = inst.audio.src, key = inst.currentKey;
        el.__qtalePlayer = null;
        const fresh = initElement(el);
        fresh.currentKey = key;
        fresh._render();
        if (url) fresh.setAudioUrl(url);
      }
    });
  });
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

})(window);
