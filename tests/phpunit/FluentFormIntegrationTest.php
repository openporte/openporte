<?php
/**
 * Classic Fluent Forms integration.
 *
 * @package OpenPorte\Tests
 * @since 1.31.0
 */

/**
 * Exercise the callbacks with the parsed fields passed by Fluent Forms.
 *
 * @since 1.31.0
 */
class FluentFormIntegrationTest extends OpenPorteTestCase {
  /**
   * Load the widget helpers and the integration.
   *
   * @since 1.31.0
   */
  public static function setUpBeforeClass(): void {
    parent::setUpBeforeClass();
    require_once dirname( __DIR__, 2 ) . '/includes/helpers.php';
    require_once dirname( __DIR__, 2 ) . '/integrations/fluentform.php';
  }

  /**
   * A disabled integration must leave existing fields and errors alone.
   *
   * @since 1.31.0
   */
  public function test_disabled_by_default() {
    $form = (object) array( 'id' => 7 );
    $data = array( '_openporte' => 'existing' );
    $this->expectOutputString( '' );
    openporte_fluentform_render( array(), $form );
    $this->assertSame( array(), openporte_fluentform_fields( array(), 7 ) );
    $this->assertSame( array(), openporte_fluentform_validate( array(), $data, $form ) );
    $this->assertSame( $data, openporte_fluentform_remove_token( $data, 7 ) );
  }

  /**
   * The widget, allowlist and verifier must agree on the field name.
   *
   * @since 1.31.0
   */
  public function test_valid_proof_is_not_persisted() {
    update_option( OpenPortePlugin::$option_integration_fluentform, 1 );
    $form = (object) array( 'id' => 7 );
    ob_start();
    openporte_fluentform_render( array(), $form );
    $html = ob_get_clean();
    $this->assertStringContainsString( 'name="_openporte"', $html );
    $this->assertSame( array( 'email', '_openporte' ), openporte_fluentform_fields( array( 'email' ), 7 ) );

    $data = array(
      'email'      => 'user@example.org',
      '_openporte' => $this->token(),
    );
    $this->assertSame( array(), openporte_fluentform_validate( array(), $data, $form ) );
    $this->assertSame( array( 'email' => 'user@example.org' ), openporte_fluentform_remove_token( $data, 7 ) );
  }

  /**
   * Reject missing or malformed input without replacing native validation errors.
   *
   * @since 1.31.0
   */
  public function test_invalid_proof_and_field_errors() {
    update_option( OpenPortePlugin::$option_integration_fluentform, 1 );
    $form   = (object) array( 'id' => 7 );
    $errors = array( 'email' => array( 'Required' ) );
    $this->assertSame( $errors, openporte_fluentform_validate( $errors, array(), $form ) );
    foreach ( array( array(), array( '_openporte' => 'invalid' ), array( '_openporte' => array() ) ) as $data ) {
      $this->assertArrayHasKey( 'openporte', openporte_fluentform_validate( array(), $data, $form ) );
    }
  }
}
