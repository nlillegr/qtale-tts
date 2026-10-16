# WordPress.org Plugin Submission Checklist

## Status 2026-10-16 (v2.9.0 — svar på review av 15.10)
Review R q-tale-tts/nlillegr/9Jun26/T2 15Oct26/4.3 (mail 16.10) listet 6 punkter. Alle rettet i 2.9.0:
- [x] Guideline 5 trialware: ALL lokal gating fjernet (allowed_designs/tier_designs, PICKER_TIERS, dual_player/translation_modal/utility_pack-flagg, «Aktive addons»-kort). Produktforskjeller håndheves nå KUN server-side: portal `_public_design_view()` fjerner `tx_modal_on`/`utilbar_print`/`utilbar_pdf` fra public design-config når eieren mangler Q-Text/Q-Tools.
- [x] 404-URL: readme peker på /personvern + /betingelser (200). Marketing har også /privacy + /terms som alias.
- [x] wp_enqueue: alle `<style>`/`<script>` → `wp_register_*( handle, false )` + `wp_add_inline_*` (settings: `qtale-tts-admin`, metabox: `qtale-tts-post-meta`, print-CSS: `qtale-tts-print` media=print, poll-script: inline på `qtale-player`).
- [x] Remote files: jsdelivr-fallback fjernet i begge spiller-JS; flagg utledes fra `document.currentScript` (plugin: assets/flags, qtale.no: /static/flags — kopiert dit).
- [x] REST: `/status/{job_id}` svarer kun for jobber siden selv sendte (transient `qtale_tts_job_`/`qtale_tts_jobdone_`), ellers 404.
- [x] Text domain `q-tale-tts` overalt; hovedfil omdøpt `q-tale-tts.php`; ZIP-mappe `q-tale-tts/` (Plugin Check utleder slug fra mappenavn — må bygges slik!).
- [x] Bonus-feil funnet i test: `validate_callback => 'is_numeric'` = ArgumentCountError på PHP 8 (alle public ruter unntatt /status ga 500 i 2.8.0). Nå `validate_numeric_arg()`.
- [x] Plugin Check 2.1.0 (WP 7.1, alle flagg): kun 2 low-severity-advarsler om `apply_filters('the_content')` (bevisst). WP_DEBUG: ingen notiser. Settings-JS, metabox, front-end, REST testet i nettleser.
- [ ] Last opp `q-tale-tts-2.9.0.zip` i den åpne saken (kommentar: scratchpad `comment.txt`-tekst, kopi i readme-changelog) + Nils svarer på review-mailen (utkast `/home/qtale.no/claude-md/wporg_svar_review_2026-10-16.md`).
- [ ] Etter godkjenning: SVN trunk + `/assets/` (banner/icon/screenshots). iNyheter: wp.org-versjonen er ny basename (`q-tale-tts/q-tale-tts.php`) → installer den, deaktiver gammel `qtale-tts` (samme options-nøkkel, innstillinger følger med).

Build: `zip` som i `.github/workflows/build-zip.yml` (tag `v2.9.0` → GitHub Release), eller kopi i `/home/qtale.no/claude-md/q-tale-tts-2.9.0.zip`.

---

## Status 2026-10-12 (v2.8.0 — klar for ny innsending)
Juni-innsendingen (v2.6.26, slug `q-tale-tts`) passerte automatisk skanning men ble aldri godkjent av review-teamet.
Egen gjennomgang mot review-reglene fant tre stoppere, alle fikset i 2.8.0:
- [x] B1 Spiller-JS lastet fra qtale.no (forbudt) → nå pakket i `assets/js/` + flagg i `assets/flags/` (kjør `scripts/sync_wp_plugin_assets.sh` før hver release)
- [x] B2 Åpent REST-endepunkt kunne lese opp upubliserte/passordbeskyttede innlegg → `is_post_publicly_viewable` + design-binding
- [x] B3 `auto_generate` ikke respektert + External services-seksjon stemte ikke → fikset + readme skrevet om
- [x] API-nøkkel i kildekoden på innstillingssiden / creds fra nettleser → admin-ajax server-side (`qtale_tts_cs_*`, nonce `qtale_tts_cloud_storage`)
- [x] Backfill-feature (død kode) fjernet, `qtt_` → `qtale_tts_`, uninstall komplett, emoji → dashicons
- [x] readme: engelsk, Tested up to 7.1, Stable tag 2.8.0, changelog kortet ned (historikk i CHANGELOG-history.md)
- [x] Plugin Check 2.1.0 (WP 7.1.3, lokal install) — 0 feil, 0 advarsler (`--include-experimental --include-low-severity-*`)
- [x] Standard stemme tom → serveren velger etter pakke (Azure Finn feilet på gratis/Nanna)
- [x] `Contributors:` = `nlillegr` (bekreftet = kontoen som eier innsendingen)
- [x] Juni-saken var fortsatt åpen («Being Reviewed — waiting on action from you», review-mail 09.06 kom aldri fram). 2.8.0 lastet opp 2026-10-12 via «Upload updated plugin» på /plugins/developers/add/ med kommentar (fiksliste + be om punktene på nytt)
- [ ] Vent på svar fra plugins@wordpress.org (sjekk spam). Status kan leses innlogget på https://wordpress.org/plugins/developers/add/
- [ ] Screenshots + banner/icon i SVN `/assets/` etter godkjenning

Build: `zip` som i `.github/workflows/build-zip.yml` (tag `v2.8.0` → GitHub Release), eller kopi i `/home/qtale.no/claude-md/qtale-tts-2.8.0.zip`.

---


## Status
- [x] Plugin meets WP.org slug rules: `qtale-tts` (lowercase, alphanumeric, hyphens only)
- [x] Stable tag in readme.txt matches `Version:` header (currently 2.6.25)
- [x] GPL-compatible license (GPLv2-or-later)
- [x] External services disclosure section added to readme.txt
- [x] No remote-loaded code (only audio files / static assets)
- [x] No third-party tracking
- [x] LICENSE file in repo root
- [ ] **Tested up to** bumped to current WP (we currently say 6.7 — verify on a 6.7 install before submission)
- [ ] Screenshots in `/assets/` directory (referenced as `screenshot-1.png` etc.)
- [ ] Plugin banner + icon for WP.org listing (`/assets/banner-1544x500.png`, `/assets/icon-256x256.png`)
- [ ] Optional: `assets/screenshot-*.png` for the screenshot gallery on plugin page

## Submission Process

### Step 1: Create WordPress.org account
- Go to https://login.wordpress.org/register
- Username: `qtale` (or `activeweb` if `qtale` is taken)
- Use **nilsotto@activeweb.no** email

### Step 2: Submit plugin for review
- Go to https://wordpress.org/plugins/developers/add/
- Upload ZIP of plugin (build via GitHub Actions tag, or manual `zip -r`)
- Fill out form (plugin name, description, contributors)
- Note: WordPress.org expects the plugin folder inside the ZIP to be `qtale-tts/`
  (no nesting). Verify with `unzip -l qtale-tts-2.6.25.zip | head`.

### Step 3: Wait for review (7-14 days)
- Initial automated checks happen within ~24h
- Manual review by WP.org plugin team takes 5-14 days typically
- Watch the email `nilsotto@activeweb.no` for review comments
- Common feedback to address:
  - Sanitize all `$_GET`/`$_POST`/`$_REQUEST` input
  - Escape all output via `esc_html()`, `esc_attr()`, `esc_url()`
  - Use `wp_remote_get/post` (we do via cURL → may need to switch)
  - No fwrite/file_put_contents on user-controlled paths
  - No bundled minified libraries without source

### Step 4: Approval → SVN access
- Approval email contains SVN URL: `https://plugins.svn.wordpress.org/qtale-tts/`
- WP.org uses SVN (not git!) — you'll have a separate workflow for SVN releases:
  ```
  svn co https://plugins.svn.wordpress.org/qtale-tts/ wp-qtale-svn
  cd wp-qtale-svn
  # Copy plugin files to trunk/
  cp -r ../qtale-tts/* trunk/
  # Tag the release
  svn cp trunk tags/2.6.25
  svn ci -m "Release 2.6.25"
  ```

### Step 5: Setup `/assets/` for plugin page
- `banner-772x250.png` (low-res) + `banner-1544x500.png` (Retina)
- `icon-128x128.png` + `icon-256x256.png` (Retina)
- `screenshot-1.png` ... `screenshot-N.png` (referenced in readme.txt)
- These go in SVN's `/assets/` directory, NOT in the plugin ZIP

## Potential review blockers (address pre-submission)

1. **External API requirement** — WP.org has accepted plugins that REQUIRE a paid
   service (e.g., Akismet, Jetpack, Algolia), but the External Services disclosure
   must be crystal clear. We've added it. ✓
2. **API key field stored in plain text** — we store API key in WP options.
   This is fine per WP.org rules (it's user-provided credentials), but maybe
   add `update_option`-encryption for extra polish.
3. **Cloud Storage credentials** — these are sent to api.qtale.no for encrypted
   storage. Disclosed in External services section. ✓

## Branding/positioning for WP.org listing

- **Title:** Q-Tale TTS — Norwegian Premium Text-to-Speech for WordPress
- **Tagline:** Embed AI-generated audio narration with 25+ languages, Sámi support, and your own cloud storage
- **Tags:** text-to-speech, tts, accessibility, audio, podcast, voice, narration, norsk, ai, samisk
- **Selling point #1:** Only WP plugin with Sámi (Giellalt) TTS voices
- **Selling point #2:** Cloud Storage offload to YOUR own FTP/S3 (rare for TTS plugins)
- **Selling point #3:** GDPR-friendly (Norwegian/EU hosting, no US transfer)

## Post-submission marketing

- Soft launch: GitHub stars + tweets from @activeweb
- Hard launch: WordPress.org listing live → press release to:
  - WordPress.org Plugin Directory (automatic via submission)
  - Norwegian WP community (FB groups)
  - Accessibility community (a11y matters)
  - Local press for Sámi-support angle (NRK Sápmi, ITavisen)
