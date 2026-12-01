<?php
/**
 * Seed the disposable CF7 test site and report the active runtime.
 *
 * @package OpenPorte
 * @since 1.31.0
 */

if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) {
  exit;
}

$form = WPCF7_ContactForm::get_template();
$form->set_title( 'OpenPorte compatibility form' );
$form->set_properties(
  array(
    'form' => "[text* your-name]\n[email* your-email]\n[text* your-subject]\n[textarea* your-message]\n[submit \"Send\"]",
    'additional_settings' => "skip_mail: on\ndo_not_store: true",
  )
);
$form->save();
if ( ! $form->id() ) {
  WP_CLI::error( 'Could not save the CF7 fixture.' );
}

$page = wp_insert_post(
  array(
    'post_type'    => 'page',
    'post_title'   => 'Contact Us',
    'post_name'    => 'contact-us',
    'post_status'  => 'publish',
    'post_content' => $form->shortcode(),
  ),
  true
);
if ( is_wp_error( $page ) || ! $page ) {
  WP_CLI::error( 'Could not save the fixture page.' );
}

global $wpdb;
$reflection = new ReflectionClass( OpenPortePlugin::class );
$plugin_dir = dirname( (string) $reflection->getFileName(), 2 );

echo wp_json_encode(
  array(
    'openporte'     => OPENPORTE_VERSION,
    'entryHash'     => hash_file( 'sha256', $plugin_dir . '/openporte.php' ),
    'checkout'      => is_file( $plugin_dir . '/tests/compatibility/versions.json' ),
    'wordpress'     => get_bloginfo( 'version' ),
    'php'           => PHP_VERSION,
    'cf7'           => WPCF7_VERSION,
    'database'      => $wpdb->db_server_info(),
  )
) . PHP_EOL;
