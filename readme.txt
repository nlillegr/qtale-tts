=== Q-Tale TTS ===
Contributors: nlillegr
Tags: text-to-speech, tts, accessibility, audio, podcast
Requires at least: 5.8
Tested up to: 7.1
Requires PHP: 7.4
Stable tag: 2.9.5
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Add a listen-to-this-article audio player to your posts. Nordic and Sámi voices, 25+ languages, optional translation. Free plan available.

== Description ==

Q-Tale TTS lets you turn the text in your WordPress posts into spoken audio that visitors can listen to while reading. Insert the `[qtale]` shortcode in a post, or enable auto-generation, and the plugin requests synthesized speech from the Q-Tale TTS service and embeds an audio player on the page.

Built and operated by **Nils Otto Lillegrein** (ActiveWEB AS & qtale.no, Norwegian organisation number 982 259 428, based in Hyggen, Norway). Support and questions: **mail@qtale.no**. The plugin is designed for Norwegian publishers, accessibility-focused websites, and editors who need professional-quality narration without managing text-to-speech infrastructure themselves.

**Key features**

* 13 built-in player designs plus your own designs from the Q-Tale Player Studio
* Reader utility bar (print, PDF, font size, share), optional translation modal and Dual Player layout
* 25+ languages — Norwegian Bokmål, Sámi (via Giellalt/Divvun) and 23 other European languages
* Per-device player sizing (separate desktop / tablet / mobile dimensions)
* Server-side audio caching — generated MP3s are cached so identical text is never re-billed
* Optional auto-generation on post publish (with cost controls per-post and per-day)
* Optional Cloud Storage offload — push older MP3 files to your own FTP, SFTP, Amazon S3 (EU regions), Wasabi, Cloudflare R2, or Backblaze B2 backend
* Light / dark / auto theming
* Logged-in-only mode for membership sites
* Custom post type support

**A Q-Tale account is required.** This plugin is a WordPress integration for the Q-Tale TTS service operated by ActiveWEB AS. Create a free account (no card) at [qtale.no/signup/free](https://qtale.no/signup/free) or pick a paid plan at [qtale.no/priser](https://qtale.no/priser).

**Nothing in the plugin is locked.** Every player design, the per-post player picker, the Dual Player layout, the reader utility bar (print, PDF, font size, share) and the translation modal are available to every site. What differs between Q-Tale plans is the service itself: monthly character quota, which voices and translation engines the account can use, and audio retention.

**Why a paid service?** High-quality text-to-speech with multiple voices runs on compute that costs money per character. The Q-Tale service handles voice infrastructure (Piper, Kokoro, Azure Neural, Giellalt for Sámi), per-customer quota tracking, MP3 caching, and content delivery. This WordPress plugin is GPL and free; it talks to that service over a REST API using your account's API key.

**Open source.** The plugin source code is openly available on GitHub at [github.com/nlillegr/qtale-tts](https://github.com/nlillegr/qtale-tts) for review, audit, and contributions.

== Installation ==

1. Create a Q-Tale account at [qtale.no/signup/free](https://qtale.no/signup/free) (free plan, no card) or pick a paid plan at [qtale.no/priser](https://qtale.no/priser). Your API key is e-mailed to you.
2. Install the plugin from the WordPress plugin directory (Plugins → Add New → search "Q-Tale TTS") or upload the ZIP.
3. Activate it, open Settings → Q-Tale TTS and paste your API key.
4. Choose a player design, default voice and whether new posts should be narrated automatically.
5. Insert `[qtale]Welcome to my site[/qtale]` in a post, or enable Auto-generate to narrate new posts when they are published.

== Frequently Asked Questions ==

= Do I need a Q-Tale account? =

Yes. The plugin generates audio via the Q-Tale API (api.qtale.no). A free plan with no card is available at qtale.no/signup/free; paid plans add more characters, premium Nordic voices and remove the "Read by Q-Tale" link.

= Is my post content sent to Q-Tale's servers? =

Yes. To narrate a post, its text is sent to the Q-Tale API. To translate a post (Q-Text), the rendered post HTML, title, permalink and author name are sent so the translated article can be shown and exported as PDF. Nothing is sent for posts that do not use the player, and nothing is sent until you enable auto-generation or add the shortcode. See "External services" below for the full list.

= How do I see my character usage and remaining quota? =

Log in to app.qtale.no — the dashboard shows monthly character usage, remaining quota, and per-post cost breakdown.

= Can I use the plugin without sending data to an external server? =

No. Q-Tale generates audio in the cloud. Local generation is not currently available. If you require fully on-premise text-to-speech, this plugin is not the right fit.

= Does this plugin work with Gutenberg blocks? =

Yes. The `[qtale]` shortcode works in any block that renders shortcodes (Classic block, Shortcode block, reusable blocks, etc.).

= How do I change the default voice? =

Settings → Q-Tale TTS → Default voice. You can also pick voices per-post via the post editor metabox. The full voice list is at app.qtale.no/voices.

= Is the plugin source code available? =

Yes. The plugin is GPL-2.0-or-later and the full source code is on GitHub at [github.com/nlillegr/qtale-tts](https://github.com/nlillegr/qtale-tts). Issues and pull requests are welcome.

= Who do I contact for support? =

Email **mail@qtale.no** for support, billing questions, or feature requests. Q-Tale subscribers also have access to the support dashboard at app.qtale.no.

== Screenshots ==

1. Plugin settings page — pick player design, default voice, and behaviour.
2. Player design picker — all built-in designs plus your own Studio designs.
3. Auto-generation and per-post cost-limit settings.
4. Example embedded player in a published post.

== Privacy ==

* Post text, and for translation the rendered post HTML with title, permalink and author name, is sent to the Q-Tale API (see External services).
* All JavaScript and CSS used by the player is bundled in this plugin. Nothing is loaded from third-party CDNs.
* MP3 files are stored on Q-Tale's servers in Norway/EU and served from qtale.no, or offloaded to your own storage backend if you configure one.
* Your API key and any storage credentials are stored in your WordPress options table and only ever sent server-to-server from your site to the Q-Tale API; they are never printed in page source or sent from the visitor's browser.
* Players on the free plan show a small "Lest opp av Q-Tale" (Read by Q-Tale) link.
* You can delete generated files at any time from app.qtale.no. Privacy policy: [qtale.no/personvern](https://qtale.no/personvern). Terms of service: [qtale.no/betingelser](https://qtale.no/betingelser).

== External services ==

This plugin is a client for the Q-Tale text-to-speech service, operated by ActiveWEB AS (Norway, org. no. 982 259 428). A Q-Tale account (free or paid) is required. [Terms of Service](https://qtale.no/betingelser) · [Privacy Policy](https://qtale.no/personvern)

**api.qtale.no — Q-Tale API (server to server)**

* What is sent: the post text to narrate; for Q-Text translation the rendered post HTML, title, permalink and author name; the selected voice, language and player design; your API key (`X-API-Key` header); a content hash used for caching. If you configure Cloud Storage offload, the FTP/SFTP/S3 credentials you enter are sent once to be stored encrypted on your Q-Tale account.
* When: when a post with the player is published or first rendered (auto-generation, if enabled), when a visitor requests a translation or an additional language, when you test or save settings in the admin, and in a short polling call while audio is being generated.
* Why: to generate, cache and look up the MP3 audio and translations for your posts.
* Returned: audio URLs, job status, your plan and quota, voice and design lists, translated text.

**app.qtale.no — player designs (server to server)**

* What is sent: the public ID of a player design, no personal data. When: when a page with a design-driven player is rendered and the design is not cached locally. Why: to fetch the colours and layout of the player you designed in the Q-Tale dashboard.

**qtale.no — audio files and PDF export**

* Audio: visitors' browsers load the generated MP3 files from qtale.no (standard HTTP request: IP address and user agent, like any media file). Players on the free plan also make one request to `qtale.no/api/public/credit/` to decide whether to show the "Read by Q-Tale" link.
* PDF export (Q-Text, optional): when a visitor clicks "Download as PDF", the translated article (title, text, permalink, author name) is sent to `qtale.no/api/pdf-html` and a PDF is returned.

**Your own Cloud Storage backend (optional)**

* If you configure FTP, SFTP, Amazon S3, Wasabi, Cloudflare R2 or Backblaze B2 under Settings → Q-Tale TTS → Cloud Storage, Q-Tale's servers upload MP3 files older than the configured age to that backend once a day. This is your storage; the plugin only passes your credentials to Q-Tale.

== Changelog ==

= 2.9.5 =
* The PDF button now gets the PDF from your own site (the server builds it), so the reader's browser no longer contacts the Q-Tale service for it.
* The player configuration in the page no longer contains a service address, which caching plugins could turn into a DNS prefetch hint.

= 2.9.4 =
* Stored audio addresses on the Q-Tale host are looked up once more, so sites whose audio has moved to their own storage serve the new address without clearing any cache.

= 2.9.3 =
* The player no longer warms up audio metadata on hover, touch or keyboard focus. The audio host is contacted only when the reader presses play or download; the duration is shown once playback starts.

= 2.9.2 =
* Flag icons in the language switcher stay visible on themes that animate or lazy-fade content images (they could be rendered transparent and zero-height).

= 2.9.1 =
* A page view no longer makes any request to qtale.no: audio metadata (duration) is fetched when the reader first hovers, touches or focuses the player, and the plan lookup from the browser is gone (the plugin already knows the plan).
* Print (reader utility bar) prints the clean article from the same page. No pop-up window, no `document.write`, no generated script tag — patterns that some antivirus products flag heuristically.
* Clipboard actions use the asynchronous Clipboard API only.
* Player layout follows the width of its container (a Bar that does not fit becomes a compact Card), and 69 flag icons are bundled.

= 2.9.0 =
* Nothing is gated any more: all 13 player designs, the per-post player picker, Dual Player, the reader utility bar (print/PDF) and the translation modal are available to every site regardless of plan. Plan differences live in the Q-Tale service only (quota, voices, engines).
* All admin and front-end CSS/JavaScript is registered through the WordPress enqueue API (no inline style/script tags).
* Flag icons are always loaded from the plugin; the CDN fallback is gone.
* The job-status REST endpoint only answers for jobs this site submitted.
* Text domain changed to `q-tale-tts` (the plugin slug).

= 2.8.0 =
* All player JavaScript, CSS and flag icons are now bundled in the plugin (no third-party CDN requests).
* Public REST endpoints only serve published, non-password-protected posts and only the player design assigned to the post.
* "Auto-generate on publish" is now honoured for every publish path; nothing leaves your site unless you enable it.
* Storage credentials and the API key are handled server-side only; the API key is no longer printed in the admin page source.
* Free plan support: players on the free plan show a small "Read by Q-Tale" link.
* Uninstall removes all options, post meta, transients and scheduled events.
* Tested with WordPress 7.1.

= 2.7.3 =
* Settings page redesign: consistent help texts, field widths and dark-mode polish.

= 2.7.1 =
* Default voice Azure "Finn" (nb-NO). Player margin default 0/0/35/0. Clearer connection error messages for Cloud Storage.

= 2.7.0 =
* Defaults tuned after long-term production use: up to 15 000 characters per auto-generation, 7-day cache, multibyte-safe length checks.

= 2.6.25 =
* Cloud Storage offload: push older MP3 files to your own FTP, SFTP, Amazon S3 (EU), Wasabi, Cloudflare R2 or Backblaze B2.

Older releases: see CHANGELOG-history.md in the source repository.

== Upgrade Notice ==

= 2.9.0 =
All features are now available on every plan; the "Aktive addons" card is gone. No settings need to change.

= 2.8.0 =
Player scripts are now shipped inside the plugin. If you previously changed the "CDN URL" setting it is no longer used for scripts. Re-save your Cloud Storage settings once after updating.
