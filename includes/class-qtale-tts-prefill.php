<?php
/**
 * Optional activation-time prefill.
 *
 * Reads a `qtale-prefill.json` file from the plugin directory (API key,
 * default voice, design, API base) on activation, copies the values into the
 * plugin options and then deletes the file so the key does not linger on disk
 * once the WP options are populated.
 *
 * The file is only ever present in ZIPs that a customer downloads from their
 * own Q-Tale account portal (pre-configured for that customer). The package
 * distributed through wordpress.org never contains this file, so on those
 * installs `maybe_hydrate()` is a no-op: it checks for the file, finds nothing
 * and returns false without touching the file system or any option.
 *
 * @package Qtale_TTS
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Qtale_TTS_Prefill {

	const FILE = 'qtale-prefill.json';

	/**
	 * Called from Qtale_TTS::activate(). Idempotent: bails if nothing to read.
	 *
	 * Only acts when the file exists AND is readable. Deletion failures are
	 * never fatal: the file is simply left in place and the method still
	 * returns true because the options were populated.
	 *
	 * @return bool true if hydration happened, false otherwise.
	 */
	public static function maybe_hydrate() {
		$path = QTALE_TTS_DIR . self::FILE;
		if ( ! is_file( $path ) || ! is_readable( $path ) ) {
			return false;
		}
		// Local file inside the plugin directory, not a remote URL.
		$raw = file_get_contents( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		if ( ! is_string( $raw ) || $raw === '' ) {
			return false;
		}
		$data = json_decode( $raw, true );
		if ( ! is_array( $data ) ) {
			return false;
		}

		$defaults = Qtale_TTS::default_settings();
		$existing = get_option( Qtale_TTS::OPTION_KEY, array() );
		if ( ! is_array( $existing ) ) {
			$existing = array();
		}
		// First install = no saved settings yet. On first install we apply the
		// prefill values OVER the boilerplate defaults (so the tier-correct
		// default_design actually takes effect instead of the hardcoded default).
		// On later re-activations we only fill fields the user left empty, so we
		// never clobber a customised setting.
		$first_install = empty( $existing );
		$merged        = array_merge( $defaults, $existing );

		$url_fields = array( 'api_base', 'cdn_base' );
		foreach ( array( 'api_key', 'default_voice', 'default_design', 'default_design_public_id', 'default_theme', 'api_base', 'cdn_base' ) as $field ) {
			if ( ! isset( $data[ $field ] ) || ! is_scalar( $data[ $field ] ) ) {
				continue;
			}
			$value = in_array( $field, $url_fields, true )
				? esc_url_raw( (string) $data[ $field ] )
				: sanitize_text_field( (string) $data[ $field ] );
			if ( $value === '' ) {
				continue;
			}
			if ( $first_install || empty( $merged[ $field ] ) ) {
				$merged[ $field ] = $value;
			}
		}
		update_option( Qtale_TTS::OPTION_KEY, $merged );

		// Remove the file so the API key does not sit on the file system
		// unnecessarily. Best effort: a read-only directory is not an error.
		wp_delete_file( $path );
		return true;
	}
}
