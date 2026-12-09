<?php

if ( ! defined( 'ABSPATH' ) ) exit;

add_filter('script_loader_tag', 'openporte_script_tags', 10, 3);

function openporte_script_tags($tag, $handle, $src)
{
	if ('altcha-widget' == $handle) {
		return str_replace('<script', '<script async defer type="module"', $tag);
	}
	return $tag;
}

add_action('wp_head', 'openporte_print_noscript_style');
add_action('login_head', 'openporte_print_noscript_style');

/**
 * Reveal the widget's no-JavaScript message when scripting is disabled.
 *
 * render_widget() prints the message as a `div.openporte-noscript` with the
 * `hidden` attribute, because WordPress 7.2+ wp_kses() drops a <noscript>
 * and everything after it (#165). `!important` beats the browser's own
 * `[hidden]` rule. A <noscript> holding a <style> is valid in the
 * document head, and this one is printed here, never through wp_kses(). It
 * goes on every front-end and login page: the head is printed before any
 * form, so it cannot know yet whether the page has a widget.
 *
 * Without wp_head() or login_head (a non-conforming theme), the message
 * simply stays hidden.
 *
 * @since 1.30.4
 */
function openporte_print_noscript_style()
{
	echo '<noscript><style>.openporte-noscript{display:block !important}</style></noscript>' . "\n";
}
