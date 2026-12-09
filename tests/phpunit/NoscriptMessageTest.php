<?php
/**
 * The widget's no-JavaScript message must survive WordPress 7.2+ wp_kses(),
 * which stops at the first <noscript> opener and drops it and everything
 * after it (#165). The shim's wp_kses() reproduces exactly that cut.
 *
 * @package OpenPorte\Tests
 * @since 1.30.4
 */

/**
 * Verify the hidden message div and the head style that reveals it.
 *
 * @since 1.30.4
 */
class NoscriptMessageTest extends OpenPorteTestCase
{
  /**
   * Load the helpers render_widget() calls and the file that registers the
   * head style.
   *
   * @since 1.30.4
   */
  public static function setUpBeforeClass(): void
  {
    parent::setUpBeforeClass();
    require_once dirname(__DIR__, 2) . '/includes/helpers.php';
    require_once dirname(__DIR__, 2) . '/public/widget.php';
  }

  /**
   * The shim cuts at <noscript> like WordPress 7.2, so the tests below would
   * catch a <noscript> coming back.
   *
   * @since 1.30.4
   */
  public function test_shim_wp_kses_cuts_at_noscript_like_wordpress_7_2()
  {
    $kept = wp_kses('<div class="w"><span>a</span><noscript>JS!</noscript></div><p>after</p>', array());

    $this->assertSame('<div class="w"><span>a</span>', $kept);
  }

  /**
   * The widget carries the message as a hidden div with our class, and no
   * <noscript> at all.
   *
   * @since 1.30.4
   */
  public function test_widget_has_a_hidden_message_and_no_noscript()
  {
    $html = $this->plugin->render_widget('captcha', false);

    $this->assertStringNotContainsStringIgnoringCase('<noscript', $html);
    $this->assertStringEndsWith(
      '</altcha-widget><div class="openporte-noscript" hidden>This form requires JavaScript!</div>',
      $html
    );
  }

  /**
   * The wrapped widget, as every integration prints it, comes out of
   * wp_kses() whole, wrapper's closing </div> included. Losing that </div>
   * is what pulled the WooCommerce checkout form into the hidden login form.
   *
   * @since 1.30.4
   */
  public function test_wrapped_widget_survives_wp_kses_whole()
  {
    $html = $this->plugin->render_widget('captcha', true, null, 'openporte_register');

    $this->assertSame($html, wp_kses($html, OpenPortePlugin::$html_espace_allowed_tags));
    // The shim keeps every attribute: real wp_kses() keeps `hidden` only if allowed.
    $this->assertArrayHasKey('hidden', OpenPortePlugin::$html_espace_allowed_tags['div']);
    $this->assertStringStartsWith('<div class="altcha-widget-wrap"><altcha-widget ', $html);
    $this->assertStringEndsWith('</div></div>', $html);
  }

  /**
   * The style that reveals the message is printed on the front end and on
   * wp-login.php.
   *
   * @since 1.30.4
   *
   * @dataProvider provide_head_hooks
   *
   * @param string $hook Action that prints the page head.
   */
  public function test_noscript_style_is_hooked_into_the_head($hook)
  {
    $hooked = array_filter(OpenPorte_Test_Env::$registered_actions, function ($call) use ($hook) {
      return $call[0] === $hook && $call[1] === 'openporte_print_noscript_style';
    });

    $this->assertCount(1, $hooked);
  }

  /**
   * Head hooks of the pages that can show the widget.
   *
   * @since 1.30.4
   *
   * @return array<string,array{string}>
   */
  public function provide_head_hooks()
  {
    return array(
      'front end' => array('wp_head'),
      'login'     => array('login_head'),
    );
  }

  /**
   * The head style overrides the `hidden` attribute only when scripting is
   * disabled.
   *
   * @since 1.30.4
   */
  public function test_noscript_style_reveals_the_message()
  {
    ob_start();
    openporte_print_noscript_style();
    $printed = ob_get_clean();

    $this->assertSame("<noscript><style>.openporte-noscript{display:block !important}</style></noscript>\n", $printed);
  }
}
