<?php
/**
 * Settings page (Settings → Q-Tale TTS).
 *
 * @package Qtale_TTS
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Qtale_TTS_Settings {

	public static function register() {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		add_action( 'admin_init', array( __CLASS__, 'init_fields' ) );
		add_action( 'wp_ajax_qtale_tts_test_key', array( __CLASS__, 'ajax_test_key' ) );
		add_action( 'wp_ajax_qtale_tts_refresh_designs', array( __CLASS__, 'ajax_refresh_designs' ) );
		add_action( 'wp_ajax_qtale_tts_flush_queue', array( __CLASS__, 'ajax_flush_queue' ) );
		// Cloud storage: server-side proxy so the API key and storage credentials never pass through the browser.
		add_action( 'wp_ajax_qtale_tts_cs_load', array( __CLASS__, 'ajax_cs_load' ) );
		add_action( 'wp_ajax_qtale_tts_cs_test', array( __CLASS__, 'ajax_cs_test' ) );
		add_action( 'wp_ajax_qtale_tts_cs_save', array( __CLASS__, 'ajax_cs_save' ) );
		add_action( 'wp_ajax_qtale_tts_cs_delete', array( __CLASS__, 'ajax_cs_delete' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue_admin_css' ) );
	}

	public static function enqueue_admin_css( $hook ) {
		if ( $hook !== 'settings_page_qtale-tts' ) {
			return;
		}
		wp_add_inline_style( 'common', self::admin_css() );
	}

	private static function admin_css() {
		return "
		.qtale-wrap{max-width:980px;margin:20px 0;font-family:-apple-system,BlinkMacSystemFont,'Inter',sans-serif;}
		/* WP admin notice — make readable against our hero/card background */
		.qtale-wrap .notice,
		.qtale-wrap .updated,
		.qtale-wrap .settings-error,
		.qtale-wrap div.error{
			background:#dcfce7 !important;border-left:4px solid #16a34a !important;
			color:#166534 !important;padding:10px 14px !important;margin:14px 0 18px !important;
			border-radius:6px !important;font-weight:600;
		}
		.qtale-wrap .notice-error,
		.qtale-wrap div.error{
			background:#fee2e2 !important;border-left-color:#dc2626 !important;color:#991b1b !important;
		}
		.qtale-wrap .notice p,
		.qtale-wrap .updated p{
			color:inherit !important;-webkit-text-fill-color:initial !important;margin:0 !important;
		}
		.qtale-hero{
			position:relative;padding:30px 32px;border-radius:18px;margin:0 0 24px;overflow:hidden;
			background:linear-gradient(135deg,#0d1117 0%,#1a1f2e 60%,#2a1e15 100%);
			border:1px solid rgba(232,81,36,.3);box-shadow:0 12px 40px rgba(0,0,0,.18);
			color:#fff;
		}
		.qtale-hero::before{
			content:'';position:absolute;top:0;left:0;right:0;height:3px;
			background:linear-gradient(90deg,#E85124 0%,#ff8a5c 30%,#c4b5fd 70%,#60a5fa 100%);
		}
		.qtale-hero h1{
			color:#fff !important;font-size:28px;font-weight:900;margin:0 0 6px;
			background:linear-gradient(135deg,#fff 55%,rgba(255,255,255,.55));
			-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
		}
		.qtale-hero p{color:rgba(255,255,255,.7);margin:0;font-size:14px;line-height:1.55;}
		.qtale-hero .qt-badge{
			display:inline-block;padding:4px 12px;border-radius:99px;
			background:rgba(232,81,36,.18);border:1px solid rgba(232,81,36,.5);
			color:#ff8a5c;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;
			margin-bottom:10px;
		}
		.qtale-tier-pill{
			display:inline-block;padding:3px 10px;border-radius:99px;
			background:rgba(96,165,250,.15);border:1px solid rgba(96,165,250,.4);
			color:#93c5fd;font-size:11px;font-weight:600;margin-left:8px;
		}
		/* Kortet (v2.7.3): tynn merkevare-stripe langs toppkanten gir sidene
		   identitet uten å ta plass, og løfter kortet fra «WP-grå boks» til noe
		   som ser bygget ut. Stripen ligger i ::before slik at border-radius
		   fortsatt klipper den pent. */
		.qtale-card{
			position:relative;overflow:hidden;
			background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:24px 28px;margin:0 0 20px;
			box-shadow:0 1px 3px rgba(15,23,42,.05),0 8px 24px -12px rgba(15,23,42,.10);
			transition:box-shadow .18s ease;
		}
		.qtale-card:hover{box-shadow:0 1px 3px rgba(15,23,42,.06),0 14px 34px -14px rgba(15,23,42,.16);}
		.qtale-card::before{
			content:'';position:absolute;top:0;left:0;right:0;height:3px;
			background:linear-gradient(90deg,#E85124,#ff8a5c 45%,#ffd0bd);
		}
		.qtale-card h2{
			margin:2px 0 18px;padding:0 0 14px;border-bottom:1px solid #f1f5f9;
			font-size:16px;font-weight:800;color:#0f172a;display:flex;align-items:center;gap:10px;
			letter-spacing:-.01em;
		}
		.qtale-card h2 .qt-dot{
			width:8px;height:8px;border-radius:50%;flex:none;
			background:linear-gradient(135deg,#E85124,#ff8a5c);box-shadow:0 0 0 4px rgba(232,81,36,.10);
		}
		/* ── Skjema-tabell (v2.7.3) ───────────────────────────────────────────
		   Utgangspunktet var ryddig, men tre ting gjorde det urolig å lese:
		   hjelpetekster som noen ganger sto under feltet og andre ganger til høyre,
		   feltbredder som spriket fra 80px til 25em uten felles kant, og en for smal
		   etikettkolonne der lange etiketter brakk i to. Her er alt tre rettet. */
		.qtale-wrap .form-table{border-collapse:separate;border-spacing:0;}
		.qtale-wrap .form-table th{
			font-weight:600;color:#334155;padding:18px 32px 18px 0;
			vertical-align:top;line-height:1.45;width:255px;
			border-bottom:1px solid #eef2f7;font-size:13px;
		}
		.qtale-wrap .form-table td{
			padding:16px 0 18px;vertical-align:top;
			border-bottom:1px solid #eef2f7;
		}
		.qtale-wrap .form-table tr:last-child th,
		.qtale-wrap .form-table tr:last-child td{border-bottom:none;}
		.qtale-wrap .form-table tr:hover th{color:#E85124;}
		.qtale-wrap .form-table tr:hover th,
		.qtale-wrap .form-table tr:hover td{background:#fffaf7;}

		/* Felles høyrekant: alle brede felt slutter på samme x uansett WP-ens
		   inline width. Uten dette ble kolonnen ujevn og rotete. */
		.qtale-wrap .form-table td input[type=text],
		.qtale-wrap .form-table td input[type=url],
		.qtale-wrap .form-table td input[type=password]{
			width:100% !important;max-width:400px;box-sizing:border-box;
		}
		/* Tallfelt: 80px var for trangt for «15000». Egen bredde, samme venstrekant. */
		.qtale-wrap .form-table td input[type=number]{
			width:112px !important;text-align:center;font-variant-numeric:tabular-nums;
			font-weight:600;color:#0f172a;
		}
		/* Knapp rett etter et felt (f.eks. «Test nøkkel») trenger luft, ellers
		   ser den ut som en del av input-en. */
		.qtale-wrap .form-table td input + .button,
		.qtale-wrap .form-table td input + button{margin-left:10px;}

		/* Hjelpetekst ALLTID under feltet — aldri til siden. Konsistens er det som
		   får en lang innstillingsliste til å føles rolig. */
		.qtale-wrap .description{
			display:block;margin:9px 0 0;max-width:60ch;
			font-size:12.5px;line-height:1.55;color:#64748b;
		}
		.qtale-wrap .description code{
			background:#f1f5f9;border-radius:4px;padding:1px 5px;font-size:12px;
		}
		/* Avanserte felt skal ikke rope like høyt som API-nøkkelen */
		.qtale-wrap .form-table tr:has(input[name*='_base']) th{
			font-weight:500;color:#64748b;
		}
		.qtale-wrap input[name*='_base'],
		.qtale-wrap input[name*='voice']{
			font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;
		}
		/* Checkbox-rader: teksten er selve innstillingen, ikke en etikett */
		.qtale-wrap .form-table td > label{
			display:inline-flex;align-items:center;gap:9px;
			color:#334155;line-height:1.5;
		}
		.qtale-wrap .form-table td > label > input[type=checkbox]{margin:0;}

		/* WP stabler tabellen under 783px — da forsvinner kolonneluften helt.
		   Vertikal luft i stedet, ellers limes etiketten rett oppå feltet. */
		@media screen and (max-width:782px){
			.qtale-wrap .form-table th{
				padding:16px 0 8px;width:auto;border-bottom:none;
			}
			.qtale-wrap .form-table td{padding:0 0 18px;}
			.qtale-wrap .form-table td input[type=text],
			.qtale-wrap .form-table td input[type=url],
			.qtale-wrap .form-table td input[type=password]{max-width:100%;}
		}
		.qtale-wrap input[type=text],
		.qtale-wrap input[type=url],
		.qtale-wrap input[type=password],
		.qtale-wrap input[type=number]{
			border:1px solid #cbd5e1;border-radius:8px;padding:7px 11px;
			transition:border-color .15s,box-shadow .15s;
		}
		.qtale-wrap select{
			-webkit-appearance:none;-moz-appearance:none;appearance:none;
			border:1px solid #cbd5e1;border-radius:8px;
			padding:8px 36px 8px 12px;
			background-color:#fff;
			background-image:url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8' fill='none'><path d='M1 1l5 5 5-5' stroke='%23E85124' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/></svg>\");
			background-repeat:no-repeat;
			background-position:right 12px center;
			background-size:11px;
			font-family:-apple-system,BlinkMacSystemFont,'Inter',sans-serif;font-size:13px;font-weight:500;color:#1e293b;
			cursor:pointer;min-width:240px;
			transition:border-color .15s, box-shadow .15s, background-color .15s;
		}
		.qtale-wrap select:hover{
			border-color:#E85124;background-color:#fff7f0;
		}
		.qtale-wrap input:focus,.qtale-wrap select:focus{
			border-color:#E85124;box-shadow:0 0 0 3px rgba(232,81,36,.12);outline:none;
			background-color:#fff;
		}
		.qtale-wrap .button-primary{
			background:linear-gradient(135deg,#E85124,#ff6b3d) !important;
			border-color:#c63d12 !important;text-shadow:none !important;
			box-shadow:0 2px 10px rgba(232,81,36,.25) !important;
			transition:transform .12s,box-shadow .12s;
		}
		.qtale-wrap .button-primary:hover{transform:translateY(-1px);box-shadow:0 4px 16px rgba(232,81,36,.35) !important;}
		#qtale-test-result{margin-left:12px;font-weight:600;}
		.qtale-shortcode-table{width:100%;border-collapse:collapse;}
		.qtale-shortcode-table th,.qtale-shortcode-table td{padding:8px 12px;text-align:left;border-bottom:1px solid #f1f5f9;font-size:13px;}
		.qtale-shortcode-table th{background:#f8fafc;color:#475569;font-weight:700;}
		.qtale-shortcode-table code{background:#fef3ec;color:#c63d12;padding:2px 6px;border-radius:4px;font-size:12px;}
		.qtale-checkboxes label{display:inline-flex;align-items:center;gap:6px;padding:5px 11px;margin:0 6px 6px 0;border:1px solid #e2e8f0;border-radius:99px;cursor:pointer;background:#f8fafc;font-size:13px;}
		.qtale-checkboxes input{margin:0;}
		.qtale-checkboxes label:hover{border-color:#E85124;background:#fff7f0;}
		/* 4-column padding grid (top/right/bottom/left) */
		.qtale-margin-grid{display:grid;grid-template-columns:repeat(4,minmax(70px,1fr));gap:10px;max-width:380px;}
		.qtale-margin-grid label{display:flex;flex-direction:column;gap:4px;font-size:11px;color:#64748b;font-weight:600;text-transform:uppercase;letter-spacing:.08em;}
		.qtale-margin-grid input{width:100%;text-align:center;}
		/* Dark mode — auto-switch when browser/OS prefers dark */
		@media (prefers-color-scheme: dark){
			.qtale-wrap .qtale-card{background:#0f172a;border-color:#1e293b;color:#cbd5e1;
				box-shadow:0 1px 3px rgba(0,0,0,.4);}
			.qtale-wrap .qtale-card:hover{box-shadow:0 1px 3px rgba(0,0,0,.5),0 14px 34px -14px rgba(0,0,0,.6);}
			.qtale-wrap .qtale-card h2{color:#f1f5f9;border-bottom-color:#1e293b;}
			.qtale-wrap .form-table th{color:#94a3b8;}
			.qtale-wrap .form-table td{color:#cbd5e1;}
			.qtale-wrap input[type=text],
			.qtale-wrap input[type=url],
			.qtale-wrap input[type=password],
			.qtale-wrap input[type=number]{background:#0b1220;border-color:#1e293b;color:#e2e8f0;}
			.qtale-wrap select{
				background-color:#0b1220;border-color:#1e293b;color:#e2e8f0;
			}
			.qtale-wrap select:hover{background-color:#1f1410;border-color:#ff8a5c;}
			.qtale-wrap select:focus{background-color:#0b1220;}
			.qtale-wrap .description{color:#94a3b8;}
			.qtale-wrap .form-table th,
			.qtale-wrap .form-table td{border-bottom-color:#1e293b;}
			.qtale-wrap .form-table tr:hover th,
			.qtale-wrap .form-table tr:hover td{background:rgba(232,81,36,.06);}
			.qtale-wrap .description code{background:#0b1220;color:#cbd5e1;}
			.qtale-checkboxes label{background:#0b1220;border-color:#1e293b;color:#cbd5e1;}
			.qtale-checkboxes label:hover{background:#1f1410;border-color:#E85124;}
			.qtale-shortcode-table th{background:#0b1220;color:#94a3b8;}
			.qtale-shortcode-table td{color:#cbd5e1;}
			.qtale-shortcode-table th,.qtale-shortcode-table td{border-bottom-color:#1e293b;}
			.qtale-shortcode-table code{background:rgba(232,81,36,.12);color:#ff8a5c;}
			.qtale-margin-grid label{color:#94a3b8;}
		}
";
	}

	public static function menu() {
		add_options_page(
			__( 'Q-Tale TTS', 'qtale-tts' ),
			__( 'Q-Tale TTS', 'qtale-tts' ),
			'manage_options',
			'qtale-tts',
			array( __CLASS__, 'render_page' )
		);
	}

	public static function init_fields() {
		register_setting(
			'qtale_tts',
			Qtale_TTS::OPTION_KEY,
			array(
				'sanitize_callback' => array( __CLASS__, 'sanitize' ),
			)
		);

		// Section 1: Tilkobling (connection)
		add_settings_section( 'qtale_tts_main', '', '__return_false', 'qtale-tts' );
		$conn_fields = array(
			'api_key'        => __( 'API-nøkkel', 'qtale-tts' ),
			'default_voice'  => __( 'Standard stemme-ID', 'qtale-tts' ),
			'cache_ttl_days' => __( 'Cache-levetid (dager)', 'qtale-tts' ),
			'api_base'       => __( 'API URL (avansert)', 'qtale-tts' ),
		);
		foreach ( $conn_fields as $key => $label ) {
			add_settings_field( $key, $label, array( __CLASS__, 'render_field' ), 'qtale-tts', 'qtale_tts_main', array( 'key' => $key ) );
		}

		// Section 2: Spiller (player look)
		add_settings_section( 'qtale_tts_player', '', '__return_false', 'qtale-tts' );
		$player_fields = array(
			'source_language'         => __( 'Kildespråk', 'qtale-tts' ),
			'default_design_public_id'=> __( 'Egen player (fra Studio)', 'qtale-tts' ),
			'default_design'          => __( 'Standard player designs', 'qtale-tts' ),
			'default_theme'           => __( 'Tema', 'qtale-tts' ),
		);
		foreach ( $player_fields as $key => $label ) {
			add_settings_field( $key, $label, array( __CLASS__, 'render_field' ), 'qtale-tts', 'qtale_tts_player', array( 'key' => $key ) );
		}

		// Section 3: Atferd (behaviour)
		add_settings_section( 'qtale_tts_behavior', '', '__return_false', 'qtale-tts' );
		$beh_fields = array(
			'auto_generate'    => __( 'Auto-generer ved publisering', 'qtale-tts' ),
			'placement'        => __( 'Plassering', 'qtale-tts' ),
			'placement_margin' => __( 'Player-marg (top/right/bottom/left)', 'qtale-tts' ),
			'post_types'       => __( 'Innholdstyper', 'qtale-tts' ),
			'min_chars_auto'   => __( 'Min. tegn for auto-generering', 'qtale-tts' ),
			'max_chars_auto'   => __( 'Maks. tegn per auto-generering', 'qtale-tts' ),
			'daily_limit'      => __( 'Daglig grense (0 = ubegrenset)', 'qtale-tts' ),
			'subscriber_only'  => __( 'Kun for innlogga brukere', 'qtale-tts' ),
		);
		foreach ( $beh_fields as $key => $label ) {
			add_settings_field( $key, $label, array( __CLASS__, 'render_field' ), 'qtale-tts', 'qtale_tts_behavior', array( 'key' => $key ) );
		}
	}

	public static function sanitize( $input ) {
		$out = Qtale_TTS::default_settings();
		if ( ! is_array( $input ) ) {
			return $out;
		}
		$out['api_key']        = isset( $input['api_key'] ) ? sanitize_text_field( $input['api_key'] ) : '';
		$out['api_base']       = isset( $input['api_base'] ) ? esc_url_raw( trim( $input['api_base'] ) ) : $out['api_base'];
		$out['cdn_base']       = isset( $input['cdn_base'] ) ? esc_url_raw( trim( $input['cdn_base'] ) ) : $out['cdn_base'];
		$out['default_voice']  = isset( $input['default_voice'] ) ? sanitize_text_field( $input['default_voice'] ) : '';
		$out['default_design'] = isset( $input['default_design'] ) && array_key_exists( $input['default_design'], Qtale_TTS::designs() )
			? $input['default_design']
			: $out['default_design'];
		$out['default_design_public_id'] = isset( $input['default_design_public_id'] )
			? sanitize_text_field( $input['default_design_public_id'] )
			: '';
		// Preserve fields that are set OUTSIDE the settings form (AJAX-refreshed, tier-gated, etc.)
		// CRITICAL: WP's register_setting auto-filters update_option through sanitize_callback,
		// so AJAX updates ALSO pass through here. Must accept fields from BOTH $input (AJAX writes)
		// AND $existing (preserving across form-saves).
		$existing = get_option( Qtale_TTS::OPTION_KEY, array() );
		if ( ! is_array( $existing ) ) $existing = array();
		// Helper: pick value from input first, then existing, then default
		$keep = function( $key, $default = '' ) use ( $input, $existing ) {
			if ( isset( $input[ $key ] ) )    return $input[ $key ];
			if ( isset( $existing[ $key ] ) ) return $existing[ $key ];
			return $default;
		};
		$out['allowed_designs'] = array_values( array_map( 'sanitize_key', (array) $keep( 'allowed_designs', array() ) ) );
		$out['tier_name']       = sanitize_text_field( (string) $keep( 'tier_name', '' ) );
		$app_base               = esc_url_raw( trim( (string) $keep( 'app_base', 'https://app.qtale.no' ) ) );
		$out['app_base']        = $app_base !== '' ? $app_base : 'https://app.qtale.no';
		// player_designs lives in OPTION_KEY_DESIGNS — sanitize() never touches it.
		$out['default_theme']  = isset( $input['default_theme'] ) && array_key_exists( $input['default_theme'], Qtale_TTS::themes() )
			? $input['default_theme']
			: $out['default_theme'];
		// Source language — tom = auto fra WP-locale; ellers en av 15 supported codes
		$valid_src = array( '', 'no','sv','da','fi','en','de','fr','es','it','nl','pl','pt','se','is','fo' );
		$out['source_language'] = isset( $input['source_language'] ) && in_array( $input['source_language'], $valid_src, true )
			? $input['source_language']
			: '';
		$out['cache_ttl_days'] = isset( $input['cache_ttl_days'] ) ? max( 1, min( 365, (int) $input['cache_ttl_days'] ) ) : $out['cache_ttl_days'];

		// Behaviour
		$out['auto_generate']   = ! empty( $input['auto_generate'] ) ? 1 : 0;
		$placements             = Qtale_TTS::placements();
		$out['placement']       = isset( $input['placement'] ) && array_key_exists( $input['placement'], $placements )
			? $input['placement']
			: 'manual';
		$valid_pts              = array_keys( Qtale_TTS::post_type_choices() );
		$out['post_types']      = isset( $input['post_types'] ) && is_array( $input['post_types'] )
			? array_values( array_intersect( $input['post_types'], $valid_pts ) )
			: array( 'post' );
		$out['min_chars_auto']  = isset( $input['min_chars_auto'] ) ? max( 0, min( 50000, (int) $input['min_chars_auto'] ) ) : 200;
		$out['max_chars_auto']  = isset( $input['max_chars_auto'] ) ? max( 100, min( 50000, (int) $input['max_chars_auto'] ) ) : 3000;
		$out['daily_limit']     = isset( $input['daily_limit'] ) ? max( 0, (int) $input['daily_limit'] ) : 0;
		$out['subscriber_only'] = ! empty( $input['subscriber_only'] ) ? 1 : 0;
		// Placement margins (px, 0-200)
		$out['placement_margin_top']    = isset( $input['placement_margin_top']    ) ? max( 0, min( 200, (int) $input['placement_margin_top']    ) ) : 12;
		$out['placement_margin_right']  = isset( $input['placement_margin_right']  ) ? max( 0, min( 200, (int) $input['placement_margin_right']  ) ) : 0;
		$out['placement_margin_bottom'] = isset( $input['placement_margin_bottom'] ) ? max( 0, min( 200, (int) $input['placement_margin_bottom'] ) ) : 18;
		$out['placement_margin_left']   = isset( $input['placement_margin_left']   ) ? max( 0, min( 200, (int) $input['placement_margin_left']   ) ) : 0;
		// Read-only tier/company fields (set by ajax_test_key / ajax_refresh_designs). Must read
		// $input first — their update_option() call passes through this callback too.
		$out['tier_key']     = sanitize_key( (string) $keep( 'tier_key', '' ) );
		$out['company_name'] = sanitize_text_field( (string) $keep( 'company_name', '' ) );
		$out['qtext_tier']   = sanitize_key( (string) $keep( 'qtext_tier', '' ) );
		// v2.4.3 Dual-Player Addon
		$out['dual_enabled']  = ! empty( $input['dual_enabled'] ) ? 1 : 0;
		$out['dual_slot1_id'] = isset( $input['dual_slot1_id'] ) ? sanitize_text_field( $input['dual_slot1_id'] ) : '';
		$out['dual_slot2_id'] = isset( $input['dual_slot2_id'] ) ? sanitize_text_field( $input['dual_slot2_id'] ) : '';
		$valid_layouts        = array( 'vertical', 'horizontal' );
		$out['dual_layout']   = isset( $input['dual_layout'] ) && in_array( $input['dual_layout'], $valid_layouts, true ) ? $input['dual_layout'] : 'vertical';
		$out['dual_gap']      = isset( $input['dual_gap'] ) ? max( 0, min( 64, (int) $input['dual_gap'] ) ) : 8;
		// Read-only addon flags — set by ajax_test_key / ajax_refresh_designs from /api/v1/me.
		// Must check $input BEFORE $existing: update_option() always runs through this
		// sanitize callback (register_setting auto-filter), so reading only $existing would
		// silently revert the AJAX write.
		$pick_flag = function( $key ) use ( $input, $existing ) {
			if ( array_key_exists( $key, $input ) )    return ! empty( $input[ $key ] ) ? 1 : 0;
			if ( array_key_exists( $key, $existing ) ) return ! empty( $existing[ $key ] ) ? 1 : 0;
			return 0;
		};
		$out['dual_player_addon']       = $pick_flag( 'dual_player_addon' );
		$out['translation_modal_addon'] = $pick_flag( 'translation_modal_addon' );
		$out['utility_pack_addon']      = $pick_flag( 'utility_pack_addon' );
		return $out;
	}

	public static function render_field( $args ) {
		$key      = $args['key'];
		$settings = Qtale_TTS::settings();
		$value    = isset( $settings[ $key ] ) ? $settings[ $key ] : '';
		$name     = sprintf( '%s[%s]', Qtale_TTS::OPTION_KEY, $key );
		switch ( $key ) {
			case 'api_key':
				printf(
					'<input type="password" id="qtale-api-key" name="%1$s" value="%2$s" class="regular-text" autocomplete="new-password" /> ' .
					'<button type="button" class="button" id="qtale-test-key">%3$s</button> <span id="qtale-test-result"></span>' .
					'<p class="description">%4$s</p>',
					esc_attr( $name ),
					esc_attr( $value ),
					esc_html__( 'Test nøkkel', 'qtale-tts' ),
					esc_html__( 'Finn nøkkelen din på app.qtale.no → API-keys.', 'qtale-tts' )
				);
				break;
			case 'default_voice':
				printf(
					'<input type="text" name="%1$s" value="%2$s" class="regular-text" placeholder="%3$s" /><p class="description">%4$s</p>',
					esc_attr( $name ),
					esc_attr( $value ),
					esc_attr__( 'kontoens standardstemme', 'qtale-tts' ),
					esc_html__( 'La feltet stå tomt for å bruke standardstemmen på Q-Tale-kontoen din (anbefalt — den passer pakken din). Stemme-ID-er finner du på app.qtale.no → Stemmer.', 'qtale-tts' )
				);
				break;
			case 'api_base':
			case 'cdn_base':
				printf(
					'<input type="url" name="%1$s" value="%2$s" class="regular-text" />',
					esc_attr( $name ),
					esc_attr( $value )
				);
				break;
			case 'default_design_public_id':
				$designs = isset( $settings['player_designs'] ) && is_array( $settings['player_designs'] )
					? $settings['player_designs'] : array();
				if ( empty( $designs ) ) {
					printf(
						'<em style="color:#64748b;">%s</em><p class="description">%s</p>',
						esc_html__( 'Ingen player-designs hentet ennå.', 'qtale-tts' ),
						esc_html__( 'Klikk «Refresh designs» nederst → designs du har lagret på app.qtale.no/player-designer dukker opp her.', 'qtale-tts' )
					);
				} else {
					echo '<select name="' . esc_attr( $name ) . '" style="min-width:300px;">';
					printf( '<option value="" %s>— %s —</option>',
						selected( $value, '', false ),
						esc_html__( 'Ikke valgt (bruk legacy [qtale])', 'qtale-tts' )
					);
					foreach ( $designs as $d ) {
						printf(
							'<option value="%1$s" %3$s>%2$s</option>',
							esc_attr( $d['public_id'] ),
							esc_html( sprintf( '%s — %s', $d['name'], $d['public_id'] ) ),
							selected( $value, $d['public_id'], false )
						);
					}
					echo '</select>';
					printf(
						'<p class="description">%s</p>',
						esc_html__( 'Velg en av dine Studio-designs — overstyrer «Spiller-design (legacy)» og bruker', 'qtale-tts' )
						. '<br>' . esc_html__( 'det nye embed-systemet med flerspråk-velger.', 'qtale-tts' )
					);
				}
				break;
			case 'default_design':
				echo '<select name="' . esc_attr( $name ) . '">';
				$allowed = Qtale_TTS::allowed_designs_map();
				foreach ( $allowed as $slug => $label ) {
					printf(
						'<option value="%1$s" %3$s>%2$s</option>',
						esc_attr( $slug ),
						esc_html( $label ),
						selected( $value, $slug, false )
					);
				}
				echo '</select>';
				if ( count( $allowed ) < count( Qtale_TTS::designs() ) ) {
					$tier = ( $settings['tier_name'] ? ' (' . $settings['tier_name'] . ')' : '' );
					printf(
						'<p class="description">%s</p>',
						esc_html( sprintf(
							/* translators: %s: tier name. */
							__( 'Disse designene er tilgjengelige i din pakke%s. Oppgrader for fler.', 'qtale-tts' ),
							$tier
						) )
					);
				}
				break;
			case 'default_theme':
				echo '<select name="' . esc_attr( $name ) . '">';
				foreach ( Qtale_TTS::themes() as $slug => $label ) {
					printf(
						'<option value="%1$s" %3$s>%2$s</option>',
						esc_attr( $slug ),
						esc_html( $label ),
						selected( $value, $slug, false )
					);
				}
				echo '</select>';
				break;
			case 'source_language':
				$auto = Qtale_TTS::auto_source_from_wp_locale();
				$langs = Qtale_TTS::supported_languages();
				echo '<select name="' . esc_attr( $name ) . '" style="min-width:240px;">';
				printf(
					'<option value="" %s>%s</option>',
					selected( $value, '', false ),
					esc_html( sprintf(
						/* translators: %s: detected locale */
						__( 'Auto fra WordPress (%s)', 'qtale-tts' ),
						$auto ? strtoupper( $auto ) : '—'
					) )
				);
				foreach ( $langs as $code => $label ) {
					printf(
						'<option value="%1$s" %3$s>%2$s</option>',
						esc_attr( $code ),
						esc_html( $label ),
						selected( $value, $code, false )
					);
				}
				echo '</select>';
				printf(
					'<p class="description">%s</p>',
					esc_html__( 'Språk på artiklene dine. Visitor-oversettelser bruker dette som start­punkt.', 'qtale-tts' )
					. '<br>' . esc_html__( 'Tomt = bruk WordPress-locale automatisk.', 'qtale-tts' )
				);
				break;
			case 'cache_ttl_days':
				printf(
					'<input type="number" min="1" max="365" name="%1$s" value="%2$d" class="small-text" /> ' .
					'<span class="description">%3$s</span>',
					esc_attr( $name ),
					(int) $value,
					esc_html__( 'Hvor lenge audio-URL-er bufres lokalt. Hold den LAVERE enn «Flytt filer eldre enn» i Cloud Storage — ellers kan en bufret URL peke på en fil som allerede er flyttet til arkivet, og leserne får 404.', 'qtale-tts' )
				);
				break;
			case 'auto_generate':
			case 'subscriber_only':
				printf(
					'<label><input type="checkbox" name="%1$s" value="1" %2$s /> %3$s</label>',
					esc_attr( $name ),
					checked( $value, 1, false ),
					$key === 'auto_generate'
						? esc_html__( 'Generer lyd automatisk når et innlegg publiseres', 'qtale-tts' )
						: esc_html__( 'Bare innlogga brukere kan høre lyden', 'qtale-tts' )
				);
				break;
			case 'placement':
				echo '<select name="' . esc_attr( $name ) . '">';
				foreach ( Qtale_TTS::placements() as $slug => $label ) {
					printf(
						'<option value="%1$s" %3$s>%2$s</option>',
						esc_attr( $slug ),
						esc_html( $label ),
						selected( $value, $slug, false )
					);
				}
				echo '</select>';
				break;
			case 'post_types':
				echo '<div class="qtale-checkboxes">';
				$picked = is_array( $value ) ? $value : array();
				foreach ( Qtale_TTS::post_type_choices() as $slug => $label ) {
					printf(
						'<label><input type="checkbox" name="%1$s[]" value="%2$s" %3$s /> %4$s</label>',
						esc_attr( $name ),
						esc_attr( $slug ),
						checked( in_array( $slug, $picked, true ), true, false ),
						esc_html( $label )
					);
				}
				echo '</div>';
				break;
			case 'min_chars_auto':
			case 'daily_limit':
				printf(
					'<input type="number" min="0" name="%1$s" value="%2$d" class="small-text" />',
					esc_attr( $name ),
					(int) $value
				);
				break;
			case 'max_chars_auto':
				// Egen case med hjelpetekst: uten den ser feltet ut som en kvote, ikke
				// som en saks. Gammel default (3000) kuttet artikler midt i en setning
				// uten at noen forsto hvorfor lyden stoppet for tidlig.
				printf(
					'<input type="number" min="100" max="50000" name="%1$s" value="%2$d" class="small-text" />'
					. '<p class="description">%3$s</p>',
					esc_attr( $name ),
					(int) $value,
					esc_html__( 'Lengre artikler KUTTES her — lyden stopper midt i teksten og «…» legges til. Sett den høyere enn din lengste artikkel. Maks 50 000.', 'qtale-tts' )
				);
				break;
			case 'placement_margin':
				$mt = (int) ( $settings['placement_margin_top']    ?? 12 );
				$mr = (int) ( $settings['placement_margin_right']  ?? 0  );
				$mb = (int) ( $settings['placement_margin_bottom'] ?? 18 );
				$ml = (int) ( $settings['placement_margin_left']   ?? 0  );
				$opt = Qtale_TTS::OPTION_KEY;
				printf(
					'<div class="qtale-margin-grid">'
					. '<label>top<input type="number" min="0" max="200" name="%1$s[placement_margin_top]" value="%2$d" /></label>'
					. '<label>right<input type="number" min="0" max="200" name="%1$s[placement_margin_right]" value="%3$d" /></label>'
					. '<label>bottom<input type="number" min="0" max="200" name="%1$s[placement_margin_bottom]" value="%4$d" /></label>'
					. '<label>left<input type="number" min="0" max="200" name="%1$s[placement_margin_left]" value="%5$d" /></label>'
					. '</div>'
					. '<p class="description">%6$s</p>',
					esc_attr( $opt ), absint( $mt ), absint( $mr ), absint( $mb ), absint( $ml ),
					esc_html__( 'Marg rundt auto-injisert spiller (px). Gjelder kun ved Auto-plassering over/under.', 'qtale-tts' )
				);
				break;
			default:
				printf(
					'<input type="text" name="%1$s" value="%2$s" class="regular-text" />',
					esc_attr( $name ),
					esc_attr( $value )
				);
		}
	}

	public static function render_page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$settings = Qtale_TTS::settings();
		$tier     = $settings['tier_name'];
		?>
		<div class="wrap qtale-wrap">
			<div class="qtale-hero">
				<span class="qt-badge"><?php esc_html_e( 'Q-Tale TTS', 'qtale-tts' ); ?></span>
				<h1>
					<?php esc_html_e( 'Profesjonell talesyntese for WordPress', 'qtale-tts' ); ?>
					<?php if ( $tier ) : ?>
						<span class="qtale-tier-pill"><?php echo esc_html( $tier ); ?></span>
					<?php endif; ?>
				</h1>
				<p>
					<?php esc_html_e( 'Norsk premium AI-tale + 25 språk. Bruk shortcode ', 'qtale-tts' ); ?>
					<code style="background:rgba(255,255,255,.12);padding:2px 8px;border-radius:6px;color:#ff8a5c;">[qtale]Tekst her[/qtale]</code>
					<?php esc_html_e( ' eller la pluginen generere automatisk når du publiserer.', 'qtale-tts' ); ?>
				</p>
			</div>

			<form action="options.php" method="post">
				<?php settings_fields( 'qtale_tts' ); ?>

				<div class="qtale-card">
					<h2><span class="qt-dot"></span><?php esc_html_e( 'Tilkobling', 'qtale-tts' ); ?></h2>
					<?php do_settings_fields( 'qtale-tts', 'qtale_tts_main' ); ?>
				</div>

				<?php // v2.6.3 — synlig addon-status. Viser hvilke premium-addons /api/v1/me
				// rapporterer som aktive. Speiler addons-feltet i Test-nøkkel-respons så admin
				// kan verifisere at addon-aktivering (Stripe-kjøp eller pilot-allowlist) har
				// propagert til pluginen. Klikk «Refresh» eller «Test nøkkel» for å re-syncen.
				$tx_active   = ! empty( $settings['translation_modal_addon'] );
				$util_active = ! empty( $settings['utility_pack_addon'] );
				$dual_active = ! empty( $settings['dual_player_addon'] );
				?>
				<div class="qtale-card" style="background:linear-gradient(135deg, rgba(232,81,36,.025), rgba(15,15,26,.02));">
					<h2 style="display:flex;align-items:center;gap:10px;">
						<span class="qt-dot"></span>
						<?php esc_html_e( 'Aktive addons', 'qtale-tts' ); ?>
					</h2>
					<div style="display:flex;flex-wrap:wrap;gap:10px;margin:0;">
						<?php
						$addon_pill = function( $label, $active ) {
							$bg = $active ? 'linear-gradient(135deg,rgba(16,185,129,.10),rgba(16,185,129,.04))' : 'rgba(148,163,184,.08)';
							$bd = $active ? 'rgba(16,185,129,.45)' : 'rgba(148,163,184,.35)';
							$col = $active ? '#047857' : '#64748b';
							$dot_bg = $active ? '#10b981' : '#94a3b8';
							$state = $active ? __( 'Aktiv', 'qtale-tts' ) : __( 'Inaktiv', 'qtale-tts' );
							printf(
								'<div style="display:inline-flex;align-items:center;gap:10px;padding:8px 14px;background:%s;border:1px solid %s;border-radius:99px;font-size:13px;color:%s;">'
									. '<span style="display:inline-block;width:8px;height:8px;border-radius:50%%;background:%s;%s"></span>'
									. '<strong style="font-weight:700;">%s</strong>'
									. '<span style="color:#94a3b8;font-size:11px;letter-spacing:.04em;text-transform:uppercase;">%s</span>'
									. '</div>',
								esc_attr( $bg ), esc_attr( $bd ), esc_attr( $col ),
								esc_attr( $dot_bg ),
								esc_attr( $active ? 'box-shadow:0 0 0 3px rgba(16,185,129,.18);animation:qt-pulse 2.4s ease-in-out infinite;' : '' ),
								esc_html( $label ),
								esc_html( $state )
							);
						};
						$addon_pill( __( 'Q-Text', 'qtale-tts' ), $tx_active );
						$addon_pill( __( 'Verktøy-pakke',     'qtale-tts' ), $util_active );
						$addon_pill( __( 'Dual Player',        'qtale-tts' ), $dual_active );
						?>
					</div>
					<p style="font-size:12px;color:#64748b;margin:14px 0 0;">
						<?php esc_html_e( 'Statusen leses fra /api/v1/me ved klikk på «Test nøkkel» eller «Refresh». Hvis et addon ble nylig aktivert på serveren men vises som inaktiv her, klikk en av knappene for å sync.', 'qtale-tts' ); ?>
					</p>
					<style>
						@keyframes qt-pulse {
							0%, 100% { box-shadow: 0 0 0 3px rgba(16,185,129,.18); }
							50%      { box-shadow: 0 0 0 5px rgba(16,185,129,.06); }
						}
					</style>
				</div>

				<?php
				$saved_designs = isset( $settings['player_designs'] ) && is_array( $settings['player_designs'] ) ? $settings['player_designs'] : array();
				$designs_fetched_at = isset( $settings['player_designs_fetched_at'] ) ? $settings['player_designs_fetched_at'] : '';
				$using_egen = ! empty( $settings['default_design_public_id'] );
				?>
				<div class="qtale-card">
					<h2><span class="qt-dot"></span><?php esc_html_e( 'Spiller', 'qtale-tts' ); ?></h2>

					<div style="display:flex;gap:0;padding:3px;background:#f1f5f9;border-radius:10px;margin:0 0 18px;border:1px solid #e2e8f0;">
						<label style="flex:1;text-align:center;padding:10px 14px;border-radius:8px;cursor:pointer;font-size:13px;font-weight:700;transition:all .15s;<?php echo esc_attr( $using_egen ? 'background:#fff;color:#E85124;box-shadow:0 1px 3px rgba(0,0,0,.08);' : 'color:#64748b;' ); ?>">
							<input type="radio" name="qtale_player_source" value="egen" <?php checked( $using_egen ); ?> style="display:none;">
							<span class="dashicons dashicons-art" style="font-size:16px;width:16px;height:16px;vertical-align:text-bottom;"></span> <?php esc_html_e( 'Egen player (fra Studio)', 'qtale-tts' ); ?>
						</label>
						<label style="flex:1;text-align:center;padding:10px 14px;border-radius:8px;cursor:pointer;font-size:13px;font-weight:700;transition:all .15s;<?php echo esc_attr( ! $using_egen ? 'background:#fff;color:#E85124;box-shadow:0 1px 3px rgba(0,0,0,.08);' : 'color:#64748b;' ); ?>">
							<input type="radio" name="qtale_player_source" value="standard" <?php checked( ! $using_egen ); ?> style="display:none;">
							<span class="dashicons dashicons-controls-play" style="font-size:16px;width:16px;height:16px;vertical-align:text-bottom;"></span> <?php esc_html_e( 'Standard player', 'qtale-tts' ); ?>
						</label>
					</div>

					<div id="qtale-egen-section" style="<?php echo esc_attr( $using_egen ? '' : 'display:none;' ); ?>">
						<div style="background:#fff7f0;border:1px solid #fed7aa;border-radius:8px;padding:14px 16px;margin:0 0 16px;">
							<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
								<strong style="font-size:13px;color:#9a3412;"><?php esc_html_e( 'Egne Player-designs', 'qtale-tts' ); ?></strong>
								<button type="button" class="button button-secondary" id="qtale-refresh-designs" style="margin:0;">
									<span class="dashicons dashicons-update" style="font-size:14px;width:14px;height:14px;vertical-align:text-bottom;"></span> <?php esc_html_e( 'Refresh', 'qtale-tts' ); ?>
								</button>
							</div>
							<?php if ( $designs_fetched_at ) : ?>
								<div style="font-size:11px;color:#9a3412;opacity:.7;margin-bottom:8px;">
									<?php
									/* translators: %s: timestamp */
									echo esc_html( sprintf( __( 'Sist hentet: %s UTC', 'qtale-tts' ), $designs_fetched_at ) );
									?>
								</div>
							<?php endif; ?>
							<div id="qtale-refresh-status" style="font-size:12px;font-weight:700;margin-bottom:8px;"></div>
							<div id="qtale-designs-list">
								<?php if ( empty( $saved_designs ) ) : ?>
									<div style="padding:14px;background:#fff;border:1px dashed #fed7aa;border-radius:6px;font-size:12px;color:#9a3412;text-align:center;">
										<?php esc_html_e( 'Ingen designs hentet ennå. Klikk Refresh for å hente fra app.qtale.no/player-designer.', 'qtale-tts' ); ?>
									</div>
								<?php else : ?>
									<table style="width:100%;font-size:12px;border-collapse:collapse;">
										<thead>
											<tr style="background:#fff;">
												<th style="text-align:left;padding:6px 9px;border-bottom:1px solid #fed7aa;"><?php esc_html_e( 'Navn', 'qtale-tts' ); ?></th>
												<th style="text-align:left;padding:6px 9px;border-bottom:1px solid #fed7aa;"><?php esc_html_e( 'Shortcode', 'qtale-tts' ); ?></th>
												<th style="text-align:left;padding:6px 9px;border-bottom:1px solid #fed7aa;"><?php esc_html_e( 'Sist endret', 'qtale-tts' ); ?></th>
											</tr>
										</thead>
										<tbody>
										<?php foreach ( $saved_designs as $d ) : ?>
											<tr>
												<td style="padding:6px 9px;border-bottom:1px solid #ffedd5;"><strong><?php echo esc_html( $d['name'] ); ?></strong></td>
												<td style="padding:6px 9px;border-bottom:1px solid #ffedd5;"><code data-copy="<?php echo esc_attr( $d['shortcode'] ); ?>" style="background:#0d1117;color:#86efac;padding:3px 7px;border-radius:4px;font-size:10px;cursor:pointer;" title="<?php esc_attr_e( 'Klikk for å kopiere', 'qtale-tts' ); ?>"><?php echo esc_html( $d['shortcode'] ); ?></code></td>
												<td style="padding:6px 9px;border-bottom:1px solid #ffedd5;color:#9a3412;opacity:.7;font-size:11px;"><?php echo esc_html( $d['updated_at'] ); ?></td>
											</tr>
										<?php endforeach; ?>
										</tbody>
									</table>
								<?php endif; ?>
							</div>
						</div>

						<table class="form-table"><tbody>
							<tr><th><?php esc_html_e( 'Kildespråk', 'qtale-tts' ); ?></th><td><?php self::render_field( array( 'key' => 'source_language' ) ); ?></td></tr>
							<tr><th><?php esc_html_e( 'Velg din player', 'qtale-tts' ); ?></th><td><?php self::render_field( array( 'key' => 'default_design_public_id' ) ); ?></td></tr>
						</tbody></table>
					</div>

					<div id="qtale-standard-section" style="<?php echo esc_attr( ! $using_egen ? '' : 'display:none;' ); ?>">
						<table class="form-table"><tbody>
							<tr><th><?php esc_html_e( 'Kildespråk', 'qtale-tts' ); ?></th><td><?php self::render_field( array( 'key' => 'source_language' ) ); ?></td></tr>
							<tr><th><?php esc_html_e( 'Player-design', 'qtale-tts' ); ?></th><td><?php self::render_field( array( 'key' => 'default_design' ) ); ?></td></tr>
							<tr><th><?php esc_html_e( 'Tema', 'qtale-tts' ); ?></th><td><?php self::render_field( array( 'key' => 'default_theme' ) ); ?></td></tr>
						</tbody></table>
					</div>

					<script>
					(function(){
						const radios = document.querySelectorAll('input[name="qtale_player_source"]');
						const egenSec = document.getElementById('qtale-egen-section');
						const stdSec  = document.getElementById('qtale-standard-section');
						const designSelect = document.querySelector('select[name="qtale_tts_settings[default_design_public_id]"]');
						radios.forEach(r => r.addEventListener('change', () => {
							const useEgen = r.value === 'egen' && r.checked;
							if (useEgen) {
								egenSec.style.display = '';
								stdSec.style.display = 'none';
								// Visual toggle background
								radios.forEach(rr => {
									rr.parentElement.style.background = rr.value === 'egen' ? '#fff' : 'transparent';
									rr.parentElement.style.color      = rr.value === 'egen' ? '#E85124' : '#64748b';
									rr.parentElement.style.boxShadow  = rr.value === 'egen' ? '0 1px 3px rgba(0,0,0,.08)' : 'none';
								});
							} else if (r.value === 'standard' && r.checked) {
								egenSec.style.display = 'none';
								stdSec.style.display = '';
								// Clear default_design_public_id when switching to standard
								if (designSelect) designSelect.value = '';
								radios.forEach(rr => {
									rr.parentElement.style.background = rr.value === 'standard' ? '#fff' : 'transparent';
									rr.parentElement.style.color      = rr.value === 'standard' ? '#E85124' : '#64748b';
									rr.parentElement.style.boxShadow  = rr.value === 'standard' ? '0 1px 3px rgba(0,0,0,.08)' : 'none';
								});
							}
						}));
					})();
					</script>
				</div>

				<div class="qtale-card">
					<h2><span class="qt-dot"></span><?php esc_html_e( 'Atferd & restriksjoner', 'qtale-tts' ); ?></h2>
					<?php do_settings_fields( 'qtale-tts', 'qtale_tts_behavior' ); ?>
				</div>

				<?php // v2.4.3 — Dual-Player Addon: 2 players (1 TTS + 1 utility-only) per artikkel.
				// Addon-gating: kun synlig hvis kunde har dual_player-addon (settes av /api/v1/me).
				$dual_addon_active = ! empty( $settings['dual_player_addon'] );
				if ( $dual_addon_active ) :
					$dual_designs = class_exists( 'Qtale_TTS_Post_Meta' ) ? Qtale_TTS_Post_Meta::fetch_custom_designs() : array();
					$dual_enabled = ! empty( $settings['dual_enabled'] ) ? 1 : 0;
					$dual_slot1   = isset( $settings['dual_slot1_id'] ) ? $settings['dual_slot1_id'] : '';
					$dual_slot2   = isset( $settings['dual_slot2_id'] ) ? $settings['dual_slot2_id'] : '';
					$dual_layout  = isset( $settings['dual_layout'] ) ? $settings['dual_layout'] : 'vertical';
					$dual_gap     = (int) ( isset( $settings['dual_gap'] ) ? $settings['dual_gap'] : 8 ); ?>
				<div class="qtale-card qtale-card-addon">
					<h2 style="display:flex;align-items:center;gap:10px;">
						<span class="qt-dot" style="background:linear-gradient(135deg,#A855F7,#EC4899);"></span>
						<?php esc_html_e( 'Dual Player', 'qtale-tts' ); ?>
						<span style="font-family:'Inter',sans-serif;font-size:10px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;padding:3px 9px;border-radius:99px;background:linear-gradient(135deg,#A855F7,#EC4899);color:#fff;box-shadow:0 2px 8px rgba(168,85,247,.35);"><span class="dashicons dashicons-star-filled" style="font-size:11px;width:11px;height:11px;vertical-align:text-bottom;"></span> <?php esc_html_e( 'Addon', 'qtale-tts' ); ?></span>
					</h2>
					<p style="font-size:13px;color:#475569;margin:0 0 14px;">
						<?php esc_html_e( 'Vis 2 playere på artiklene dine: én TTS-player (med play-knapp) + én utility-only player (kun Print/PDF/Skrift/Del). Validering håndhever at nøyaktig én av de to har play-knapp.', 'qtale-tts' ); ?>
					</p>
					<table class="form-table" role="presentation"><tbody>
						<tr><th><label for="qtale_dual_enabled"><?php esc_html_e( 'Aktiver dual-player', 'qtale-tts' ); ?></label></th>
							<td><label><input type="checkbox" id="qtale_dual_enabled" name="<?php echo esc_attr( Qtale_TTS::OPTION_KEY ); ?>[dual_enabled]" value="1" <?php checked( $dual_enabled, 1 ); ?>>
								<?php esc_html_e( 'Auto-inject begge playerne over/under artikkel-innholdet.', 'qtale-tts' ); ?></label></td></tr>
						<tr><th><label for="qtale_dual_slot1"><?php esc_html_e( 'Slot 1 (player)', 'qtale-tts' ); ?></label></th>
							<td><select id="qtale_dual_slot1" name="<?php echo esc_attr( Qtale_TTS::OPTION_KEY ); ?>[dual_slot1_id]" style="min-width:280px;">
								<option value=""><?php esc_html_e( '— Velg design —', 'qtale-tts' ); ?></option>
								<?php foreach ( $dual_designs as $d ) : $util = ( isset( $d['play_shape'] ) && $d['play_shape'] === 'none' ); ?>
									<option value="<?php echo esc_attr( $d['public_id'] ); ?>" <?php selected( $dual_slot1, $d['public_id'] ); ?>>
										<?php echo esc_html( $d['name'] ); ?> · <?php echo $util ? esc_html__( 'Utility', 'qtale-tts' ) : esc_html__( 'TTS', 'qtale-tts' ); ?>
									</option>
								<?php endforeach; ?>
							</select></td></tr>
						<tr><th><label for="qtale_dual_slot2"><?php esc_html_e( 'Slot 2 (player)', 'qtale-tts' ); ?></label></th>
							<td><select id="qtale_dual_slot2" name="<?php echo esc_attr( Qtale_TTS::OPTION_KEY ); ?>[dual_slot2_id]" style="min-width:280px;">
								<option value=""><?php esc_html_e( '— Velg design —', 'qtale-tts' ); ?></option>
								<?php foreach ( $dual_designs as $d ) : $util = ( isset( $d['play_shape'] ) && $d['play_shape'] === 'none' ); ?>
									<option value="<?php echo esc_attr( $d['public_id'] ); ?>" <?php selected( $dual_slot2, $d['public_id'] ); ?>>
										<?php echo esc_html( $d['name'] ); ?> · <?php echo $util ? esc_html__( 'Utility', 'qtale-tts' ) : esc_html__( 'TTS', 'qtale-tts' ); ?>
									</option>
								<?php endforeach; ?>
							</select>
							<p class="description" style="font-size:12px;color:#7c3aed;margin-top:6px;">
								<strong><span class="dashicons dashicons-warning" style="font-size:14px;width:14px;height:14px;vertical-align:text-bottom;"></span> <?php esc_html_e( 'Validering:', 'qtale-tts' ); ?></strong>
								<?php esc_html_e( 'Nøyaktig ÉN må være TTS (med play-knapp), den andre må være Utility-only (play_shape="Ingen" i Designeren). Ugyldig kombinasjon = fallback til single-player.', 'qtale-tts' ); ?>
							</p></td></tr>
						<tr><th><?php esc_html_e( 'Plassering', 'qtale-tts' ); ?></th>
							<td>
								<label style="margin-right:18px;"><input type="radio" name="<?php echo esc_attr( Qtale_TTS::OPTION_KEY ); ?>[dual_layout]" value="vertical" <?php checked( $dual_layout, 'vertical' ); ?>>
									<?php esc_html_e( 'Vertikal (stablet — over hverandre)', 'qtale-tts' ); ?></label>
								<label><input type="radio" name="<?php echo esc_attr( Qtale_TTS::OPTION_KEY ); ?>[dual_layout]" value="horizontal" <?php checked( $dual_layout, 'horizontal' ); ?>>
									<?php esc_html_e( 'Horisontal (etter hverandre — side om side)', 'qtale-tts' ); ?></label>
								<p class="description"><?php esc_html_e( 'Rekkefølge styres av Slot 1 → Slot 2. Bytt slot for å endre rekkefølge.', 'qtale-tts' ); ?></p></td></tr>
						<tr><th><label for="qtale_dual_gap"><?php esc_html_e( 'Mellomrom (gap)', 'qtale-tts' ); ?></label></th>
							<td><input type="number" id="qtale_dual_gap" name="<?php echo esc_attr( Qtale_TTS::OPTION_KEY ); ?>[dual_gap]" value="<?php echo esc_attr( $dual_gap ); ?>" min="0" max="64" step="1" style="width:80px;"> px
								<p class="description"><?php esc_html_e( 'Mellomrom mellom de to playerne (0–64 px).', 'qtale-tts' ); ?></p></td></tr>
					</tbody></table>
				</div>
				<style>
					.qtale-card-addon{
						position:relative;
						background:linear-gradient(135deg, rgba(168,85,247,.04), rgba(236,72,153,.02));
						border:1px solid rgba(168,85,247,.32);
						box-shadow:0 0 16px rgba(168,85,247,.08);
					}
					.qtale-card-addon::before{
						content:'';position:absolute;top:0;left:0;right:0;height:2px;
						background:linear-gradient(90deg,transparent 0,#A855F7 30%,#EC4899 50%,#A855F7 70%,transparent 100%);
					}
				</style>
				<?php endif; // /dual_addon_active ?>

				<?php submit_button( __( 'Lagre innstillinger', 'qtale-tts' ) ); ?>
			</form>

			<div class="qtale-card" id="qtale-queue-card">
				<h2><span class="qt-dot"></span><?php esc_html_e( 'Lyd-generering', 'qtale-tts' ); ?></h2>
				<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0;">
					<button type="button" class="button" id="qtale-flush-queue-btn"><?php esc_html_e( 'Stopp & tøm generering-kø', 'qtale-tts' ); ?></button>
					<span style="font-size:12px;color:#64748b;flex:1 1 240px;"><?php esc_html_e( 'Fjerner alle planlagte (kø-lagte) lyd-genereringer. Påvirker ikke nye artikler; de genereres ved publisering.', 'qtale-tts' ); ?></span>
					<span id="qtale-flush-queue-result" style="font-size:13px;font-weight:600;"></span>
				</div>
				<script>
				(function(){
					var btn = document.getElementById('qtale-flush-queue-btn');
					if (!btn) return;
					var out = document.getElementById('qtale-flush-queue-result');
					btn.addEventListener('click', function(){
						btn.disabled = true;
						var orig = btn.textContent;
						btn.textContent = '<?php echo esc_js( __( 'Tømmer …', 'qtale-tts' ) ); ?>';
						if (out) out.textContent = '';
						var fd = new FormData();
						fd.append('action', 'qtale_tts_flush_queue');
						fd.append('_wpnonce', '<?php echo esc_js( wp_create_nonce( 'qtale_tts_flush_queue' ) ); ?>');
						fetch(ajaxurl, { method: 'POST', credentials: 'same-origin', body: fd })
							.then(function(r){ return r.json(); })
							.then(function(j){
								btn.disabled = false; btn.textContent = orig;
								if (!out) return;
								if (j && j.success && j.data) { out.style.color = '#0a7f3a'; out.textContent = j.data.message; }
								else { out.style.color = '#b91c1c'; out.textContent = (j && j.data && j.data.message) ? j.data.message : '<?php echo esc_js( __( 'Feilet', 'qtale-tts' ) ); ?>'; }
							})
							.catch(function(e){ btn.disabled = false; btn.textContent = orig; if (out){ out.style.color = '#b91c1c'; out.textContent = e.message; } });
					});
				})();
				</script>
			</div>

			<div class="qtale-card">
				<h2><span class="qt-dot"></span><?php esc_html_e( 'Shortcode-attributter', 'qtale-tts' ); ?></h2>
				<table class="qtale-shortcode-table">
					<thead><tr><th><?php esc_html_e( 'Attributt', 'qtale-tts' ); ?></th><th><?php esc_html_e( 'Beskrivelse', 'qtale-tts' ); ?></th><th><?php esc_html_e( 'Standard', 'qtale-tts' ); ?></th></tr></thead>
					<tbody>
						<tr><td><code>design</code></td><td><?php esc_html_e( 'odin, tor, frigg, baldr, idunn, beaivi … (13 totalt — tilgjengelige avhenger av pakke)', 'qtale-tts' ); ?></td><td>odin</td></tr>
						<tr><td><code>voice</code></td><td><?php esc_html_e( 'Voice-ID fra Q-Tale (overstyrer standard)', 'qtale-tts' ); ?></td><td>—</td></tr>
						<tr><td><code>theme</code></td><td>auto / dark / light</td><td>auto</td></tr>
						<tr><td><code>speed</code></td><td>0.5–2.0</td><td>1.0</td></tr>
						<tr><td><code>text</code></td><td><?php esc_html_e( 'Tekst inline (alternativ til shortcode-innhold)', 'qtale-tts' ); ?></td><td>—</td></tr>
					</tbody>
				</table>
				<p style="margin:14px 0 0;font-size:12px;color:#64748b;">
					<?php esc_html_e( 'Trenger du flere designs eller stemmer? Oppgrader pakken på ', 'qtale-tts' ); ?>
					<a href="https://app.qtale.no/" target="_blank" rel="noopener">app.qtale.no</a>.
				</p>
			</div>
			<script>
			(function(){
				// ── Refresh designs button ──
				const rBtn = document.getElementById('qtale-refresh-designs');
				if (rBtn) {
					rBtn.addEventListener('click', async () => {
						const status = document.getElementById('qtale-refresh-status');
						const list   = document.getElementById('qtale-designs-list');
						rBtn.disabled = true;
						status.textContent = '<?php echo esc_js( __( 'Henter…', 'qtale-tts' ) ); ?>';
						status.style.color = '#64748b';
						try {
							const fd = new FormData();
							fd.append('action', 'qtale_tts_refresh_designs');
							fd.append('_wpnonce', '<?php echo esc_js( wp_create_nonce( 'qtale_tts_refresh_designs' ) ); ?>');
							const r = await fetch(ajaxurl, { method: 'POST', body: fd, credentials: 'same-origin' });
							const j = await r.json();
							if (j.success) {
								status.textContent = j.data.diag || (j.data.count + ' <?php echo esc_js( __( 'designs hentet', 'qtale-tts' ) ); ?>');
								status.style.color = (j.data.verify_count === j.data.count) ? '#0a7f3a' : '#dc2626';
								if (j.data.verify_count === j.data.count) {
									setTimeout(() => location.reload(), 1200);
								}
							} else {
								status.textContent = (j.data && j.data.message) ? j.data.message : '<?php echo esc_js( __( 'Feilet', 'qtale-tts' ) ); ?>';
								status.style.color = '#b40000';
							}
						} catch (e) {
							status.textContent = e.message;
							status.style.color = '#b40000';
						} finally {
							rBtn.disabled = false;
						}
					});
				}
				// ── Click shortcode → copy to clipboard ──
				document.querySelectorAll('[data-copy]').forEach(el => {
					el.addEventListener('click', async () => {
						const txt = el.getAttribute('data-copy');
						try { await navigator.clipboard.writeText(txt); } catch(e){
							const ta = document.createElement('textarea'); ta.value = txt;
							document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
						}
						const orig = el.style.background;
						el.style.background = '#22c55e';
						setTimeout(() => { el.style.background = orig; }, 400);
					});
				});
				// ── Test API key button ──
				const btn = document.getElementById('qtale-test-key');
				if (!btn) return;
				btn.addEventListener('click', async () => {
					const res = document.getElementById('qtale-test-result');
					res.textContent = '<?php echo esc_js( __( 'Tester…', 'qtale-tts' ) ); ?>';
					try {
						const fd = new FormData();
						fd.append('action', 'qtale_tts_test_key');
						fd.append('_wpnonce', '<?php echo esc_js( wp_create_nonce( 'qtale_tts_test_key' ) ); ?>');
						fd.append('key', document.getElementById('qtale-api-key').value);
						const r = await fetch(ajaxurl, { method: 'POST', body: fd, credentials: 'same-origin' });
						const j = await r.json();
						if (j.success) {
							const d = j.data;
							res.textContent = '';
							const strong = document.createElement('strong');
							strong.textContent = d.tier_label || '';
							const small = document.createElement('small');
							small.textContent = '<?php echo esc_js( __( 'Last siden på nytt for å se oppdatert design-utvalg.', 'qtale-tts' ) ); ?>';
							res.append(
								'<?php echo esc_js( __( 'Verifisert — ', 'qtale-tts' ) ); ?>',
								strong,
								' · ' + d.allowed_count + ' / ' + d.total_designs + '<?php echo esc_js( __( ' designs', 'qtale-tts' ) ); ?>'
									+ ' · ' + (d.voice_count || 0) + '<?php echo esc_js( __( ' stemmer', 'qtale-tts' ) ); ?>',
								document.createElement('br'),
								small
							);
							res.style.color = '#0a7f3a';
						} else {
							res.textContent = (j.data && j.data.message) ? j.data.message : '<?php echo esc_js( __( 'Feilet', 'qtale-tts' ) ); ?>';
							res.style.color = '#b40000';
						}
					} catch (e) {
						res.textContent = e.message;
						res.style.color = '#b40000';
					}
				});
			})();
			</script>

			<?php
			// Cloud storage: the customer configures their own FTP/S3 backend for cold-tier MP3s.
			// All API calls go through admin-ajax (qtale_tts_cs_*) so neither the API key nor the
			// storage credentials are ever exposed to, or sent from, the browser.
			$has_key = ! empty( $settings['api_key'] );
			?>
			<div class="qtale-card" style="margin-top:24px;">
				<h2><span class="qt-dot" style="background:#60a5fa;"></span><?php esc_html_e( 'Cloud Storage (offload eldre lyd-filer)', 'qtale-tts' ); ?></h2>
				<p style="font-size:13px;color:#475569;margin:0 0 14px 0;">
					<?php esc_html_e( 'Flytt eldre MP3-filer (norske stemmer Finn/Pernille) til din egen FTP eller Amazon S3-bucket. Frigjør Q-Tale-kvoten din, gir deg full kontroll over arkivet. Aktiveres automatisk daglig.', 'qtale-tts' ); ?>
				</p>
				<div id="qtale-cs-status" style="margin-bottom:12px;"></div>

				<table class="form-table" style="margin:0;">
					<tr>
						<th scope="row"><label for="qtale-cs-backend"><?php esc_html_e( 'Backend', 'qtale-tts' ); ?></label></th>
						<td>
							<select id="qtale-cs-backend" style="min-width:180px;">
								<option value=""><?php esc_html_e( '— deaktivert —', 'qtale-tts' ); ?></option>
								<option value="ftp"><?php esc_html_e( 'FTP', 'qtale-tts' ); ?></option>
								<option value="sftp"><?php esc_html_e( 'SFTP (SSH)', 'qtale-tts' ); ?></option>
								<option value="s3"><?php esc_html_e( 'Amazon S3', 'qtale-tts' ); ?></option>
								<option value="wasabi"><?php esc_html_e( 'Wasabi (S3-kompatibel)', 'qtale-tts' ); ?></option>
								<option value="r2"><?php esc_html_e( 'Cloudflare R2 (S3-kompatibel)', 'qtale-tts' ); ?></option>
								<option value="b2"><?php esc_html_e( 'Backblaze B2 (S3-kompatibel)', 'qtale-tts' ); ?></option>
							</select>
						</td>
					</tr>
					<tr>
						<th scope="row"><label for="qtale-cs-age"><?php esc_html_e( 'Flytt filer eldre enn (dager)', 'qtale-tts' ); ?></label></th>
						<td>
							<input type="number" id="qtale-cs-age" min="1" max="3650" value="30" style="width:90px;">
							<p class="description"><?php esc_html_e( 'Anbefalt: 30 dager. Nyere filer ligger fortsatt på Q-Tales infrastruktur.', 'qtale-tts' ); ?></p>
						</td>
					</tr>
					<tr>
						<th scope="row"><label for="qtale-cs-urlbase"><?php esc_html_e( 'Offentlig URL-base', 'qtale-tts' ); ?></label></th>
						<td>
							<input type="url" id="qtale-cs-urlbase" placeholder="https://dittsted.no/wp-content/uploads/qtale-mp3" style="width:520px;">
							<p class="description"><?php esc_html_e( 'Hvor leserne henter filene. F.eks. https://dittsted.no/wp-content/uploads/qtale-mp3', 'qtale-tts' ); ?><br><?php esc_html_e( 'for FTP til WP-uploads-mappen.', 'qtale-tts' ); ?></p>
						</td>
					</tr>
				</table>

				<div id="qtale-cs-form-ftp" class="qtale-cs-form" hidden style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px 18px;margin:14px 0;">
					<table class="form-table" style="margin:0;">
						<tr><th><label><?php esc_html_e( 'Server (host)', 'qtale-tts' ); ?></label></th><td><input type="text" data-cs-creds="host" placeholder="ftp.dittsted.no" style="width:340px;"></td></tr>
						<tr><th><label><?php esc_html_e( 'Port', 'qtale-tts' ); ?></label></th><td><input type="number" data-cs-creds="port" value="21" style="width:90px;"></td></tr>
						<tr><th><label><?php esc_html_e( 'Brukernavn', 'qtale-tts' ); ?></label></th><td><input type="text" data-cs-creds="user" placeholder="ftp@dittsted.no" style="width:340px;" autocomplete="off"></td></tr>
						<tr><th><label><?php esc_html_e( 'Passord', 'qtale-tts' ); ?></label></th><td><input type="password" data-cs-creds="pass" placeholder="••••••••" style="width:340px;" autocomplete="new-password"></td></tr>
						<tr><th><label><?php esc_html_e( 'Base-mappe (valgfri)', 'qtale-tts' ); ?></label></th><td><input type="text" data-cs-creds="base_dir" placeholder="" style="width:340px;"><p class="description"><?php esc_html_e( 'Tom = rotmappe. Eks: "audio" eller "wp-content/uploads/qtale-mp3"', 'qtale-tts' ); ?></p></td></tr>
					</table>
				</div>

				<div id="qtale-cs-form-sftp" class="qtale-cs-form" hidden style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px 18px;margin:14px 0;">
					<table class="form-table" style="margin:0;">
						<tr><th><label><?php esc_html_e( 'Server (host)', 'qtale-tts' ); ?></label></th><td><input type="text" data-cs-creds="host" placeholder="ssh.dittsted.no" style="width:340px;"></td></tr>
						<tr><th><label><?php esc_html_e( 'Port', 'qtale-tts' ); ?></label></th><td><input type="number" data-cs-creds="port" value="22" style="width:90px;"></td></tr>
						<tr><th><label><?php esc_html_e( 'Brukernavn', 'qtale-tts' ); ?></label></th><td><input type="text" data-cs-creds="user" style="width:340px;" autocomplete="off"></td></tr>
						<tr><th><label><?php esc_html_e( 'Passord', 'qtale-tts' ); ?></label></th><td><input type="password" data-cs-creds="pass" placeholder="•••••••• (tom hvis SSH-nøkkel)" style="width:340px;" autocomplete="new-password"></td></tr>
						<tr><th><label><?php esc_html_e( 'Base-mappe', 'qtale-tts' ); ?></label></th><td><input type="text" data-cs-creds="base_dir" placeholder="/home/user/audio" style="width:340px;"></td></tr>
					</table>
				</div>

				<div id="qtale-cs-form-s3" class="qtale-cs-form" hidden style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px 18px;margin:14px 0;">
					<table class="form-table" style="margin:0;">
						<tr><th><label><?php esc_html_e( 'Access Key ID', 'qtale-tts' ); ?></label></th><td><input type="text" data-cs-creds="access_key" placeholder="AKIA…" style="width:340px;" autocomplete="off"></td></tr>
						<tr><th><label><?php esc_html_e( 'Secret Access Key', 'qtale-tts' ); ?></label></th><td><input type="password" data-cs-creds="secret_key" placeholder="••••••••" style="width:340px;" autocomplete="new-password"></td></tr>
						<tr><th><label><?php esc_html_e( 'Bucket-navn', 'qtale-tts' ); ?></label></th><td><input type="text" data-cs-creds="bucket" placeholder="ditt-bucket-navn" style="width:340px;"></td></tr>
						<tr><th><label><?php esc_html_e( 'Region', 'qtale-tts' ); ?></label></th><td>
							<select data-cs-creds="region" style="min-width:240px;" data-cs-default="s3">
								<optgroup label="<?php esc_attr_e( 'EU (GDPR-vennlig)', 'qtale-tts' ); ?>">
									<option value="eu-central-1" selected>Europe (Frankfurt) — eu-central-1</option>
									<option value="eu-west-1">Europe (Ireland) — eu-west-1</option>
									<option value="eu-west-2">Europe (London) — eu-west-2</option>
									<option value="eu-west-3">Europe (Paris) — eu-west-3</option>
									<option value="eu-north-1">Europe (Stockholm) — eu-north-1</option>
									<option value="eu-south-1">Europe (Milan) — eu-south-1</option>
									<option value="eu-south-2">Europe (Spain) — eu-south-2</option>
									<option value="eu-central-2">Europe (Zurich) — eu-central-2</option>
								</optgroup>
								<optgroup label="<?php esc_attr_e( 'Andre regioner', 'qtale-tts' ); ?>">
									<option value="us-east-1">US East (Virginia) — us-east-1</option>
									<option value="us-west-2">US West (Oregon) — us-west-2</option>
								</optgroup>
							</select>
						</td></tr>
						<tr><th><label><?php esc_html_e( 'Key-prefix (valgfri)', 'qtale-tts' ); ?></label></th><td><input type="text" data-cs-creds="key_prefix" placeholder="qtale-mp3" style="width:340px;"><p class="description"><?php esc_html_e( 'Prefix for alle filer i bucket. Tom = rotnivå.', 'qtale-tts' ); ?></p></td></tr>
					</table>
				</div>

				<div id="qtale-cs-form-s3compat" class="qtale-cs-form" hidden style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px 18px;margin:14px 0;">
					<table class="form-table" style="margin:0;">
						<tr><th><label><?php esc_html_e( 'Access Key ID', 'qtale-tts' ); ?></label></th><td><input type="text" data-cs-creds="access_key" style="width:340px;" autocomplete="off"></td></tr>
						<tr><th><label><?php esc_html_e( 'Secret Access Key', 'qtale-tts' ); ?></label></th><td><input type="password" data-cs-creds="secret_key" style="width:340px;" autocomplete="new-password"></td></tr>
						<tr><th><label><?php esc_html_e( 'Bucket-navn', 'qtale-tts' ); ?></label></th><td><input type="text" data-cs-creds="bucket" style="width:340px;"></td></tr>
						<tr><th><label><?php esc_html_e( 'Endpoint URL', 'qtale-tts' ); ?></label></th><td><input type="url" data-cs-creds="endpoint_url" placeholder="https://s3.eu-central-1.wasabisys.com" style="width:520px;"><p class="description"><?php esc_html_e( 'Wasabi: s3.[region].wasabisys.com · R2: [account-id].r2.cloudflarestorage.com · B2: s3.[region].backblazeb2.com', 'qtale-tts' ); ?></p></td></tr>
						<tr><th><label><?php esc_html_e( 'Region', 'qtale-tts' ); ?></label></th><td><input type="text" data-cs-creds="region" value="eu-central-1" style="width:200px;"></td></tr>
						<tr><th><label><?php esc_html_e( 'Key-prefix (valgfri)', 'qtale-tts' ); ?></label></th><td><input type="text" data-cs-creds="key_prefix" placeholder="qtale-mp3" style="width:340px;"></td></tr>
					</table>
				</div>

				<div style="display:flex;gap:10px;margin-top:14px;align-items:center;flex-wrap:wrap;">
					<button type="button" class="button" id="qtale-cs-test"><?php esc_html_e( 'Test tilkobling', 'qtale-tts' ); ?></button>
					<button type="button" class="button button-primary" id="qtale-cs-save"><?php esc_html_e( 'Lagre konfigurasjon', 'qtale-tts' ); ?></button>
					<button type="button" class="button" id="qtale-cs-delete" style="color:#b91c1c;"><?php esc_html_e( 'Slett (deaktiver)', 'qtale-tts' ); ?></button>
					<span id="qtale-cs-msg" style="font-size:13px;font-weight:700;"></span>
				</div>
			</div>

			<script>
			(function(){
				const NONCE   = '<?php echo esc_js( wp_create_nonce( 'qtale_tts_cloud_storage' ) ); ?>';
				const HAS_KEY = <?php echo esc_js( $has_key ? 'true' : 'false' ); ?>;
				const STATUS_DIV = document.getElementById('qtale-cs-status');
				const BACKEND_SEL = document.getElementById('qtale-cs-backend');
				const AGE_INP   = document.getElementById('qtale-cs-age');
				const URL_INP   = document.getElementById('qtale-cs-urlbase');
				const MSG       = document.getElementById('qtale-cs-msg');
				const FORMS = {
					ftp: document.getElementById('qtale-cs-form-ftp'),
					sftp: document.getElementById('qtale-cs-form-sftp'),
					s3: document.getElementById('qtale-cs-form-s3'),
					wasabi: document.getElementById('qtale-cs-form-s3compat'),
					r2: document.getElementById('qtale-cs-form-s3compat'),
					b2: document.getElementById('qtale-cs-form-s3compat'),
				};
				function showForm(type){
					Object.entries(FORMS).forEach(([t,el])=>{ if(el) el.hidden = (t !== type) && !(el === FORMS[type]); });
					// Shared s3compat container is used for wasabi/r2/b2
					const compat = document.getElementById('qtale-cs-form-s3compat');
					if (compat) compat.hidden = !(type === 'wasabi' || type === 'r2' || type === 'b2');
					if (FORMS.s3) FORMS.s3.hidden = (type !== 's3');
					if (FORMS.ftp) FORMS.ftp.hidden = (type !== 'ftp');
					if (FORMS.sftp) FORMS.sftp.hidden = (type !== 'sftp');
				}
				BACKEND_SEL.addEventListener('change', ()=> showForm(BACKEND_SEL.value));
				function gather(){
					const type = BACKEND_SEL.value;
					if (!type) return null;
					let panel = FORMS[type];
					if (type === 'wasabi' || type === 'r2' || type === 'b2') {
						panel = document.getElementById('qtale-cs-form-s3compat');
					}
					const creds = {};
					if (panel) {
						panel.querySelectorAll('[data-cs-creds]').forEach(el => {
							const k = el.getAttribute('data-cs-creds');
							const v = (el.value || '').trim();
							if (v) creds[k] = v;
						});
					}
					return {
						backend_type: type,
						age_threshold_days: parseInt(AGE_INP.value, 10) || 30,
						url_base: URL_INP.value.trim(),
						creds: creds,
					};
				}
				// All calls go to admin-ajax; the server adds the API key and talks to Q-Tale.
				async function apiCall(action, fields){
					const fd = new FormData();
					fd.append('action', action);
					fd.append('nonce', NONCE);
					if (fields) {
						Object.entries(fields).forEach(([k, v]) => {
							if (v && typeof v === 'object') {
								Object.entries(v).forEach(([ck, cv]) => fd.append(k + '[' + ck + ']', cv));
							} else if (v !== undefined && v !== null) {
								fd.append(k, v);
							}
						});
					}
					let j = null;
					try {
						const r = await fetch(ajaxurl, { method: 'POST', credentials: 'same-origin', body: fd });
						j = await r.json();
					} catch (e) {
						return { ok: false, body: { message: e.message } };
					}
					if (j && j.success) return { ok: true, body: j.data || {} };
					return { ok: false, body: (j && j.data) || { message: '<?php echo esc_js( __( 'Feilet', 'qtale-tts' ) ); ?>' } };
				}
				function setMsg(text, color){
					MSG.textContent = text;
					MSG.style.color = color || '#0a7f3a';
				}
				// parts: array of strings or { b: 'bold text' } — rendered with textContent only.
				function showStatus(parts, css){
					STATUS_DIV.textContent = '';
					const box = document.createElement('div');
					box.style.cssText = css;
					parts.forEach(p => {
						if (p && typeof p === 'object') {
							const s = document.createElement('strong');
							s.textContent = p.b;
							box.appendChild(s);
						} else {
							box.appendChild(document.createTextNode(p));
						}
					});
					STATUS_DIV.appendChild(box);
				}
				const CSS_ERR  = 'color:#b40000;font-size:13px;';
				const CSS_WARN = 'background:#fef3c7;border:1px solid #fbbf24;border-radius:8px;padding:10px 14px;font-size:13px;color:#78350f;';
				const CSS_OK   = 'background:#dcfce7;border:1px solid #4ade80;border-radius:8px;padding:10px 14px;font-size:13px;color:#14532d;';
				async function loadCurrent(){
					if (!HAS_KEY) {
						showStatus(['<?php echo esc_js( __( 'Sett API-nøkkel og lagre først for å konfigurere cloud storage.', 'qtale-tts' ) ); ?>'], CSS_ERR);
						return;
					}
					const res = await apiCall('qtale_tts_cs_load');
					if (!res.ok) { showStatus([(res.body.message || res.body.error || '')], CSS_ERR); return; }
					const configs = (res.body && res.body.configs) || [];
					if (configs.length === 0) {
						showStatus(['<?php echo esc_js( __( 'Ingen cloud storage konfigurert. Velg en backend nedenfor for å aktivere.', 'qtale-tts' ) ); ?>'], CSS_WARN);
						return;
					}
					const c = configs[0];
					const usedGB = ((c.bytes_used || 0) / 1e9).toFixed(2);
					const parts = [
						{ b: '<?php echo esc_js( __( 'Aktiv:', 'qtale-tts' ) ); ?>' }, ' ' + String(c.backend_type || '').toUpperCase(),
						' · ', { b: usedGB + ' GB' }, ' <?php echo esc_js( __( 'lagret cold-tier', 'qtale-tts' ) ); ?>',
						' · <?php echo esc_js( __( 'flytter filer eldre enn', 'qtale-tts' ) ); ?> ', { b: c.age_threshold_days + ' <?php echo esc_js( __( 'dager', 'qtale-tts' ) ); ?>' }
					];
					if (c.last_run_at) parts.push(' · <?php echo esc_js( __( 'sist kjørt', 'qtale-tts' ) ); ?>: ' + c.last_run_at);
					showStatus(parts, CSS_OK);
					// Pre-fill the form
					BACKEND_SEL.value = c.backend_type;
					AGE_INP.value = c.age_threshold_days;
					URL_INP.value = c.url_base || '';
					showForm(c.backend_type);
					// Fill the non-sensitive credential fields
					const target = c.backend_type;
					let panel = FORMS[target];
					if (target === 'wasabi' || target === 'r2' || target === 'b2') panel = document.getElementById('qtale-cs-form-s3compat');
					if (panel && c.creds) {
						Object.entries(c.creds).forEach(([k, v]) => {
							const el = panel.querySelector('[data-cs-creds="' + k + '"]');
							if (el) el.value = v;
						});
					}
				}
				document.getElementById('qtale-cs-test').addEventListener('click', async ()=>{
					const data = gather();
					if (!data) { setMsg('<?php echo esc_js( __( 'Velg en backend først', 'qtale-tts' ) ); ?>', '#b40000'); return; }
					setMsg('<?php echo esc_js( __( 'Tester…', 'qtale-tts' ) ); ?>', '#475569');
					const r = await apiCall('qtale_tts_cs_test', data);
					if (r.ok && r.body.ok) setMsg(r.body.message || '<?php echo esc_js( __( 'OK', 'qtale-tts' ) ); ?>', '#0a7f3a');
					else setMsg(r.body.message || r.body.error || '<?php echo esc_js( __( 'Feilet', 'qtale-tts' ) ); ?>', '#b40000');
				});
				document.getElementById('qtale-cs-save').addEventListener('click', async ()=>{
					const data = gather();
					if (!data) { setMsg('<?php echo esc_js( __( 'Velg en backend først', 'qtale-tts' ) ); ?>', '#b40000'); return; }
					setMsg('<?php echo esc_js( __( 'Lagrer…', 'qtale-tts' ) ); ?>', '#475569');
					const r = await apiCall('qtale_tts_cs_save', data);
					if (r.ok && r.body.ok) {
						setMsg('<?php echo esc_js( __( 'Lagret', 'qtale-tts' ) ); ?>', '#0a7f3a');
						loadCurrent();
					} else {
						setMsg(r.body.message || r.body.error || '<?php echo esc_js( __( 'Feilet', 'qtale-tts' ) ); ?>', '#b40000');
					}
				});
				document.getElementById('qtale-cs-delete').addEventListener('click', async ()=>{
					if (!confirm('<?php echo esc_js( __( 'Slette cloud storage-konfigurasjon? (Eksisterende cold-filer ligger der de er — kun deaktivering)', 'qtale-tts' ) ); ?>')) return;
					const type = BACKEND_SEL.value || 'ftp';
					setMsg('<?php echo esc_js( __( 'Sletter…', 'qtale-tts' ) ); ?>', '#475569');
					const r = await apiCall('qtale_tts_cs_delete', { backend_type: type });
					if (r.ok && r.body.ok) {
						setMsg('<?php echo esc_js( __( 'Slettet', 'qtale-tts' ) ); ?>', '#0a7f3a');
						BACKEND_SEL.value = ''; showForm(''); loadCurrent();
					} else {
						setMsg(r.body.message || r.body.error || '<?php echo esc_js( __( 'Feilet', 'qtale-tts' ) ); ?>', '#b40000');
					}
				});
				loadCurrent();
			})();
			</script>
		</div>
		<?php
	}

	/**
	 * AJAX: flush the queued audio-generation cron events ("Stopp & tøm kø" button).
	 * Uses the same helper as the activation hook so a runaway generation queue can be
	 * drained at any time without reinstalling the plugin.
	 */
	public static function ajax_flush_queue() {
		check_ajax_referer( 'qtale_tts_flush_queue' );
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( array( 'message' => __( 'Forbidden', 'qtale-tts' ) ), 403 );
		}
		$cleared = Qtale_TTS::flush_pending_queue();
		wp_send_json_success( array(
			'cleared' => (int) $cleared,
			'message' => sprintf(
				/* translators: %d = number of queued generations removed */
				_n( '%d planlagt generering fjernet fra køen.', '%d planlagte genereringer fjernet fra køen.', (int) $cleared, 'qtale-tts' ),
				(int) $cleared
			),
		) );
	}

	/**
	 * Allowed cold-storage backends.
	 */
	private static function cold_storage_backends() {
		return array( 'ftp', 'sftp', 's3', 'wasabi', 'r2', 'b2' );
	}

	/**
	 * Nonce + capability guard shared by the cold-storage AJAX handlers.
	 */
	private static function cold_storage_guard() {
		check_ajax_referer( 'qtale_tts_cloud_storage', 'nonce' );
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( array( 'message' => __( 'Forbidden', 'qtale-tts' ) ), 403 );
		}
	}

	/**
	 * Server-side call to the Q-Tale cold-storage API. The API key is read from the
	 * saved option and sent as X-API-Key (same headers as Qtale_TTS_Client), so it
	 * never reaches the browser. Returns array( 'code' => int, 'data' => array ) or WP_Error.
	 */
	private static function cold_storage_request( $method, $path, $body = null ) {
		$settings = Qtale_TTS::settings();
		$key      = isset( $settings['api_key'] ) ? trim( (string) $settings['api_key'] ) : '';
		if ( $key === '' ) {
			return new WP_Error( 'qtale_not_configured', __( 'Sett API-nøkkel og lagre først for å konfigurere cloud storage.', 'qtale-tts' ) );
		}
		$api_base = ! empty( $settings['api_base'] ) ? untrailingslashit( $settings['api_base'] ) : 'https://api.qtale.no';
		$args     = array(
			'method'  => $method,
			'timeout' => 30,
			'headers' => array(
				'X-API-Key'    => $key,
				'Content-Type' => 'application/json',
				'Accept'       => 'application/json',
			),
		);
		if ( null !== $body ) {
			$args['body'] = wp_json_encode( $body );
		}
		$resp = wp_remote_request( $api_base . $path, $args );
		if ( is_wp_error( $resp ) ) {
			return $resp;
		}
		$data = json_decode( wp_remote_retrieve_body( $resp ), true );
		return array(
			'code' => (int) wp_remote_retrieve_response_code( $resp ),
			'data' => is_array( $data ) ? $data : array(),
		);
	}

	/**
	 * Sends the upstream result back to the settings page as a JSON success/error.
	 */
	private static function cold_storage_respond( $result ) {
		if ( is_wp_error( $result ) ) {
			wp_send_json_error( array( 'message' => $result->get_error_message() ) );
		}
		$data = $result['data'];
		if ( $result['code'] >= 400 ) {
			if ( ! empty( $data['error'] ) ) {
				$msg = $data['error'];
			} elseif ( ! empty( $data['message'] ) ) {
				$msg = $data['message'];
			} else {
				/* translators: %d: HTTP status code. */
				$msg = sprintf( __( 'API-feil (HTTP %d).', 'qtale-tts' ), $result['code'] );
			}
			wp_send_json_error( array( 'message' => sanitize_text_field( (string) $msg ) ) );
		}
		wp_send_json_success(
			array(
				'ok'      => ! empty( $data['ok'] ),
				'message' => isset( $data['message'] ) ? sanitize_text_field( (string) $data['message'] ) : '',
				'error'   => isset( $data['error'] ) ? sanitize_text_field( (string) $data['error'] ) : '',
			)
		);
	}

	/**
	 * Reads and sanitizes the storage form posted from the settings page.
	 * Secrets (password / secret key) get sanitize_text_field( wp_unslash() ) only.
	 */
	private static function cold_storage_payload() {
		check_ajax_referer( 'qtale_tts_cloud_storage', 'nonce' );
		$backend = isset( $_POST['backend_type'] ) ? sanitize_key( wp_unslash( $_POST['backend_type'] ) ) : '';
		if ( ! in_array( $backend, self::cold_storage_backends(), true ) ) {
			wp_send_json_error( array( 'message' => __( 'Velg en backend først', 'qtale-tts' ) ) );
		}
		$age      = isset( $_POST['age_threshold_days'] ) ? absint( $_POST['age_threshold_days'] ) : 30;
		$age      = max( 1, min( 3650, $age ) );
		$url_base = isset( $_POST['url_base'] ) ? esc_url_raw( trim( sanitize_text_field( wp_unslash( $_POST['url_base'] ) ) ) ) : '';

		$raw = array();
		if ( isset( $_POST['creds'] ) && is_array( $_POST['creds'] ) ) {
			$raw = wp_unslash( $_POST['creds'] ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- every field is sanitized individually below.
		}
		$creds = array();
		foreach ( array( 'host', 'user', 'base_dir', 'access_key', 'bucket', 'region', 'key_prefix', 'pass', 'secret_key' ) as $field ) {
			if ( isset( $raw[ $field ] ) && is_scalar( $raw[ $field ] ) ) {
				$val = sanitize_text_field( (string) $raw[ $field ] );
				if ( $val !== '' ) {
					$creds[ $field ] = $val;
				}
			}
		}
		if ( isset( $raw['port'] ) && is_scalar( $raw['port'] ) ) {
			$port = absint( $raw['port'] );
			if ( $port > 0 && $port <= 65535 ) {
				$creds['port'] = $port;
			}
		}
		if ( isset( $raw['endpoint_url'] ) && is_scalar( $raw['endpoint_url'] ) ) {
			$endpoint = esc_url_raw( trim( sanitize_text_field( (string) $raw['endpoint_url'] ) ) );
			if ( $endpoint !== '' ) {
				$creds['endpoint_url'] = $endpoint;
			}
		}
		return array(
			'backend_type'       => $backend,
			'enabled'            => true,
			'age_threshold_days' => $age,
			'url_base'           => $url_base,
			'creds'              => $creds,
		);
	}

	/**
	 * AJAX: current cold-storage configuration (secrets are not returned by the API).
	 */
	public static function ajax_cs_load() {
		self::cold_storage_guard();
		$result = self::cold_storage_request( 'GET', '/api/v1/cold-storage/config' );
		if ( is_wp_error( $result ) ) {
			wp_send_json_error( array( 'message' => $result->get_error_message() ) );
		}
		if ( $result['code'] >= 400 ) {
			self::cold_storage_respond( $result );
		}
		$configs = array();
		$list    = isset( $result['data']['configs'] ) && is_array( $result['data']['configs'] ) ? $result['data']['configs'] : array();
		foreach ( $list as $c ) {
			if ( ! is_array( $c ) ) {
				continue;
			}
			$creds = array();
			if ( isset( $c['creds'] ) && is_array( $c['creds'] ) ) {
				foreach ( $c['creds'] as $k => $v ) {
					if ( is_scalar( $v ) ) {
						$creds[ sanitize_key( $k ) ] = sanitize_text_field( (string) $v );
					}
				}
			}
			$configs[] = array(
				'backend_type'       => isset( $c['backend_type'] ) ? sanitize_key( $c['backend_type'] ) : '',
				'enabled'            => ! empty( $c['enabled'] ),
				'age_threshold_days' => isset( $c['age_threshold_days'] ) ? absint( $c['age_threshold_days'] ) : 30,
				'url_base'           => isset( $c['url_base'] ) ? esc_url_raw( (string) $c['url_base'] ) : '',
				'bytes_used'         => isset( $c['bytes_used'] ) ? (float) $c['bytes_used'] : 0,
				'last_run_at'        => isset( $c['last_run_at'] ) ? sanitize_text_field( (string) $c['last_run_at'] ) : '',
				'creds'              => $creds,
			);
		}
		wp_send_json_success( array( 'configs' => $configs ) );
	}

	/**
	 * AJAX: test the storage credentials (server-side call to /api/v1/cold-storage/test).
	 */
	public static function ajax_cs_test() {
		self::cold_storage_guard();
		$payload = self::cold_storage_payload();
		self::cold_storage_respond( self::cold_storage_request( 'POST', '/api/v1/cold-storage/test', $payload ) );
	}

	/**
	 * AJAX: save the storage configuration.
	 */
	public static function ajax_cs_save() {
		self::cold_storage_guard();
		$payload = self::cold_storage_payload();
		self::cold_storage_respond( self::cold_storage_request( 'POST', '/api/v1/cold-storage/config', $payload ) );
	}

	/**
	 * AJAX: delete (deactivate) the storage configuration for one backend.
	 */
	public static function ajax_cs_delete() {
		self::cold_storage_guard();
		check_ajax_referer( 'qtale_tts_cloud_storage', 'nonce' );
		$backend = isset( $_POST['backend_type'] ) ? sanitize_key( wp_unslash( $_POST['backend_type'] ) ) : '';
		if ( ! in_array( $backend, self::cold_storage_backends(), true ) ) {
			wp_send_json_error( array( 'message' => __( 'Velg en backend først', 'qtale-tts' ) ) );
		}
		self::cold_storage_respond( self::cold_storage_request( 'DELETE', '/api/v1/cold-storage/config?backend_type=' . rawurlencode( $backend ) ) );
	}

	public static function ajax_test_key() {
		check_ajax_referer( 'qtale_tts_test_key' );
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( array( 'message' => __( 'Forbidden', 'qtale-tts' ) ), 403 );
		}
		$key      = isset( $_POST['key'] ) ? sanitize_text_field( wp_unslash( $_POST['key'] ) ) : '';
		$settings = Qtale_TTS::settings();
		$client   = new Qtale_TTS_Client( $settings['api_base'], $key );

		// 1) Verify key + fetch tier from /api/v1/me
		$me = $client->me();
		if ( is_wp_error( $me ) ) {
			wp_send_json_error( array( 'message' => $me->get_error_message() ) );
		}

		// 2) Persist tier_label + allowed_designs (admin can't edit these directly)
		$saved = get_option( Qtale_TTS::OPTION_KEY, array() );
		if ( ! is_array( $saved ) ) {
			$saved = array();
		}
		$saved['tier_name']       = isset( $me['tier_label'] ) ? sanitize_text_field( $me['tier_label'] ) : '';
		$saved['tier_key']        = isset( $me['tier'] ) ? sanitize_text_field( $me['tier'] ) : '';
		$saved['allowed_designs'] = isset( $me['allowed_designs'] ) && is_array( $me['allowed_designs'] )
			? array_map( 'sanitize_key', $me['allowed_designs'] )
			: array();
		$saved['company_name']    = isset( $me['company'] ) ? sanitize_text_field( $me['company'] ) : '';
		// v2.4.3 — addon-gating: lese addons.dual_player fra /me-respons
		$saved['dual_player_addon']       = ! empty( $me['addons']['dual_player'] ) ? 1 : 0;
		// v2.5 — addon-gating: addons.translation_modal styrer om Translation Modal-feature rendres
		$saved['translation_modal_addon'] = ! empty( $me['addons']['translation_modal'] ) ? 1 : 0;
		// v2.6 — addon-gating: addons.utility_pack styrer Print + PDF (A+/Del er alltid gratis)
		$saved['utility_pack_addon']      = ! empty( $me['addons']['utility_pack'] ) ? 1 : 0;
		// v2.6.17 — Q-Text tier (access/pro/enterprise) for badge i modal + tier-cap
		$saved['qtext_tier']              = isset( $me['addons']['qtext_tier'] ) ? sanitize_key( (string) $me['addons']['qtext_tier'] ) : '';
		// Bypass persistent object caches (Redis/Memcached): clear before and after the
		// update, otherwise a stale read can be served back to the render layer.
		wp_cache_delete( Qtale_TTS::OPTION_KEY, 'options' );
		update_option( Qtale_TTS::OPTION_KEY, $saved );
		wp_cache_delete( Qtale_TTS::OPTION_KEY, 'options' );

		// 3) Voice count is just informational
		$voices = $client->voices();
		$voice_count = ! is_wp_error( $voices ) && isset( $voices['voices'] ) ? count( $voices['voices'] ) : 0;

		wp_send_json_success(
			array(
				'voice_count'    => $voice_count,
				'tier_label'     => $saved['tier_name'],
				'allowed_count'  => count( $saved['allowed_designs'] ),
				'total_designs'  => count( Qtale_TTS::designs() ),
				'company'        => $saved['company_name'],
			)
		);
	}

	/**
	 * Refresh customer's saved player designs from app.qtale.no/api/public/player-designs.
	 * Persists list to OPTION_KEY['player_designs'] + 'player_designs_fetched_at'.
	 */
	public static function ajax_refresh_designs() {
		check_ajax_referer( 'qtale_tts_refresh_designs' );
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_send_json_error( array( 'message' => __( 'Forbidden', 'qtale-tts' ) ), 403 );
		}
		$settings = Qtale_TTS::settings();
		$key      = isset( $settings['api_key'] ) ? $settings['api_key'] : '';
		if ( ! $key ) {
			wp_send_json_error( array( 'message' => __( 'API-nøkkel mangler. Lim inn nøkkel + test først.', 'qtale-tts' ) ) );
		}
		$client = new Qtale_TTS_Client( $settings['api_base'], $key );
		$resp   = $client->player_designs();
		if ( is_wp_error( $resp ) ) {
			wp_send_json_error( array( 'message' => $resp->get_error_message() ) );
		}
		$designs = isset( $resp['designs'] ) && is_array( $resp['designs'] ) ? $resp['designs'] : array();

		// v2.6.2 — Refresh syncer NÅ også addon/tier-flagg fra /api/v1/me. Tidligere
		// måtte admin klikke separat "Test nøkkel" når et addon (Translation Modal,
		// Utility Pack, Dual Player) ble aktivert serverside — UX-felle. Én knapp,
		// ett API-kall ekstra: hele server-state speilet til WP-options.
		$me = $client->me();
		if ( ! is_wp_error( $me ) && is_array( $me ) ) {
			$saved_me = get_option( Qtale_TTS::OPTION_KEY, array() );
			if ( ! is_array( $saved_me ) ) $saved_me = array();
			$saved_me['tier_name']                = isset( $me['tier_label'] ) ? sanitize_text_field( $me['tier_label'] ) : ( $saved_me['tier_name'] ?? '' );
			$saved_me['tier_key']                 = isset( $me['tier'] ) ? sanitize_text_field( $me['tier'] ) : ( $saved_me['tier_key'] ?? '' );
			$saved_me['allowed_designs']          = isset( $me['allowed_designs'] ) && is_array( $me['allowed_designs'] )
				? array_map( 'sanitize_key', $me['allowed_designs'] ) : ( $saved_me['allowed_designs'] ?? array() );
			$saved_me['company_name']             = isset( $me['company'] ) ? sanitize_text_field( $me['company'] ) : ( $saved_me['company_name'] ?? '' );
			$saved_me['dual_player_addon']        = ! empty( $me['addons']['dual_player'] ) ? 1 : 0;
			$saved_me['translation_modal_addon']  = ! empty( $me['addons']['translation_modal'] ) ? 1 : 0;
			$saved_me['utility_pack_addon']       = ! empty( $me['addons']['utility_pack'] ) ? 1 : 0;
			$saved_me['qtext_tier']               = isset( $me['addons']['qtext_tier'] ) ? sanitize_key( (string) $me['addons']['qtext_tier'] ) : '';
			wp_cache_delete( Qtale_TTS::OPTION_KEY, 'options' );
			update_option( Qtale_TTS::OPTION_KEY, $saved_me );
			wp_cache_delete( Qtale_TTS::OPTION_KEY, 'options' );
		}

		// Clear the short-lived design transients (qtale_design_<md5>) for every design id
		// we know about, so shortcodes pick up the fresh config immediately.
		$design_ids = array();
		foreach ( $designs as $d ) {
			if ( ! empty( $d['public_id'] ) ) {
				$design_ids[] = (string) $d['public_id'];
			}
		}
		$previous = isset( $settings['player_designs'] ) && is_array( $settings['player_designs'] ) ? $settings['player_designs'] : array();
		foreach ( $previous as $d ) {
			if ( ! empty( $d['public_id'] ) ) {
				$design_ids[] = (string) $d['public_id'];
			}
		}
		foreach ( array( 'default_design_public_id', 'dual_slot1_id', 'dual_slot2_id' ) as $field ) {
			if ( ! empty( $settings[ $field ] ) ) {
				$design_ids[] = (string) $settings[ $field ];
			}
		}
		foreach ( array_unique( $design_ids ) as $design_id ) {
			delete_transient( 'qtale_design_' . md5( $design_id ) );
		}
		delete_transient( 'qtale_tts_designs_list' );

		// Persist on the option blob so render_page() + shortcode handlers can read it back
		$saved = get_option( Qtale_TTS::OPTION_KEY, array() );
		if ( ! is_array( $saved ) ) {
			$saved = array();
		}
		$clean = array();
		foreach ( $designs as $d ) {
			if ( empty( $d['public_id'] ) ) {
				continue;
			}
			$clean[] = array(
				'public_id'  => sanitize_text_field( $d['public_id'] ),
				'name'       => isset( $d['name'] ) ? sanitize_text_field( $d['name'] ) : '',
				'shortcode'  => isset( $d['shortcode'] ) ? sanitize_text_field( $d['shortcode'] ) : '',
				'updated_at' => isset( $d['updated_at'] ) ? sanitize_text_field( $d['updated_at'] ) : '',
				'config'     => isset( $d['config'] ) && is_array( $d['config'] ) ? $d['config'] : array(),
			);
		}
		// Write player_designs to its OWN option key (no sanitize_callback, no stripping).
		// Clear cache before + after to bypass persistent object caches.
		$designs_blob = array(
			'designs'    => $clean,
			'fetched_at' => gmdate( 'Y-m-d H:i:s' ),
		);
		wp_cache_delete( Qtale_TTS::OPTION_KEY_DESIGNS, 'options' );
		$write_ok = update_option( Qtale_TTS::OPTION_KEY_DESIGNS, $designs_blob, false );
		wp_cache_delete( Qtale_TTS::OPTION_KEY_DESIGNS, 'options' );

		// Verify by re-reading the dedicated option
		$verify_blob = get_option( Qtale_TTS::OPTION_KEY_DESIGNS, array() );
		$verify_count = ( is_array( $verify_blob ) && isset( $verify_blob['designs'] ) && is_array( $verify_blob['designs'] ) )
			? count( $verify_blob['designs'] ) : 0;

		wp_send_json_success(
			array(
				'count'        => count( $clean ),
				'designs'      => $clean,
				'fetched_at'   => $designs_blob['fetched_at'],
				'write_ok'     => $write_ok,
				'verify_count' => $verify_count,
				'diag'         => sprintf(
					'wrote=%d verified=%d %s',
					count( $clean ),
					$verify_count,
					$verify_count === count( $clean ) ? 'OK' : 'MISMATCH - options not persisted (object cache?)'
				),
			)
		);
	}
}
