<?php
/**
 * Fires on plugin uninstall.
 *
 * Removes plugin options, per-post meta, scheduled cron events and every
 * transient the plugin creates (audio cache, design cache, API lookups).
 *
 * @package Qtale_TTS
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

// Options.
delete_option( 'qtale_tts_settings' );
delete_option( 'qtale_tts_player_designs' );
delete_option( 'qtale_tts_backfill_state' );

// Per-post meta (player toggle + per-post player override).
delete_post_meta_by_key( '_qtale_player_enabled' );
delete_post_meta_by_key( '_qtale_player_design' );

// Scheduled audio-generation events. These are single events scheduled WITH
// arguments, so wp_unschedule_hook() (all events for the hook) is required;
// wp_clear_scheduled_hook() only matches identical args.
foreach ( array( 'qtale_embed_gen_voice', 'qtale_embed_gen_lang', 'qtale_tts_gen' ) as $qtale_tts_hook ) {
	if ( function_exists( 'wp_unschedule_hook' ) ) {
		wp_unschedule_hook( $qtale_tts_hook );
	} else {
		wp_clear_scheduled_hook( $qtale_tts_hook );
	}
}

// Transients. Prefixes used by the plugin:
//   qtale_tts_    audio cache, daily counter, job state, /me + design-list lookups
//   qtale_design_ Studio design config cache
//   qtale_emb_    embed-player audio cache
//   qtt_          legacy prefix for title/translation/tier caches (older versions)
// The plugin may have created thousands of audio-cache transients, so a single
// bulk DELETE is used instead of iterating delete_transient() per key.
global $wpdb;
$qtale_tts_patterns = array(
	$wpdb->esc_like( '_transient_qtale_tts_' ) . '%',
	$wpdb->esc_like( '_transient_timeout_qtale_tts_' ) . '%',
	$wpdb->esc_like( '_transient_qtale_design_' ) . '%',
	$wpdb->esc_like( '_transient_timeout_qtale_design_' ) . '%',
	$wpdb->esc_like( '_transient_qtale_emb_' ) . '%',
	$wpdb->esc_like( '_transient_timeout_qtale_emb_' ) . '%',
	$wpdb->esc_like( '_transient_qtt_' ) . '%',
	$wpdb->esc_like( '_transient_timeout_qtt_' ) . '%',
);
foreach ( $qtale_tts_patterns as $qtale_tts_pattern ) {
	// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- bulk transient cleanup on uninstall; no WP API for deleting transients by prefix.
	$wpdb->query(
		$wpdb->prepare(
			"DELETE FROM {$wpdb->options} WHERE option_name LIKE %s",
			$qtale_tts_pattern
		)
	);
}

// Object cache may still hold the deleted options/transients.
wp_cache_flush();
