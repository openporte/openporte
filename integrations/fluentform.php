<?php
/**
 * Fluent Forms integration for classic forms.
 *
 * @package OpenPorte
 * @since 1.31.0
 */

if ( ! defined( 'ABSPATH' ) ) {
  exit;
}

/**
 * Check the saved form type on both paths. Conversational forms use a
 * separate renderer that cannot display this widget.
 *
 * @since 1.31.0
 * @param int $form_id Fluent Forms ID.
 * @return bool
 */
function openporte_fluentform_enabled( $form_id ) {
  if ( ! OpenPortePlugin::$instance->get_integration_fluentform() ) {
    return false;
  }

  $is_conversational = array( 'FluentForm\App\Helpers\Helper', 'isConversionForm' );
  return ! is_callable( $is_conversational ) || ! $is_conversational( $form_id );
}

/**
 * Place the widget before the submit button or final step controls.
 *
 * @since 1.31.0
 * @param array  $element Button or step configuration.
 * @param object $form    Form being rendered.
 */
function openporte_fluentform_render( $element, $form ) {
  if ( openporte_fluentform_enabled( $form->id ) ) {
    echo wp_kses(
      OpenPortePlugin::$instance->render_widget( true, true, null, '_openporte' ),
      OpenPortePlugin::$html_espace_allowed_tags
    );
  }
}
add_action( 'fluentform/render_item_submit_button', 'openporte_fluentform_render', 5, 2 );
add_action( 'fluentform/render_item_step_end', 'openporte_fluentform_render', 5, 2 );

/**
 * Fluent Forms drops unknown inputs before validating its AJAX payload.
 *
 * @since 1.31.0
 * @param array $fields Additional fields to keep.
 * @param int   $form_id Fluent Forms ID.
 * @return array
 */
function openporte_fluentform_fields( $fields, $form_id ) {
  if ( openporte_fluentform_enabled( $form_id ) ) {
    $fields[] = '_openporte';
  }
  return $fields;
}
add_filter( 'fluentform/white_listed_fields', 'openporte_fluentform_fields', 10, 2 );

/**
 * Verify only after field validation succeeds so a correction can reuse the proof.
 *
 * @since 1.31.0
 * @param array  $errors    Validation errors keyed by field.
 * @param array  $form_data Parsed form inputs.
 * @param object $form      Submitted form.
 * @return array
 */
function openporte_fluentform_validate( $errors, $form_data, $form ) {
  if ( $errors || ! openporte_fluentform_enabled( $form->id ) ) {
    return $errors;
  }

  $token = $form_data['_openporte'] ?? '';
  if ( ! is_string( $token ) || ! OpenPortePlugin::$instance->verify( $token, null, 'fluentform' ) ) {
    $errors['openporte'] = array( esc_html__( 'Could not verify you are not a robot.', 'openporte' ) );
  }
  return $errors;
}
add_filter( 'fluentform/validation_errors', 'openporte_fluentform_validate', 100, 3 );

/**
 * Keep the proof out of saved entries and notifications.
 *
 * @since 1.31.0
 * @param array $data    Entry data.
 * @param int   $form_id Fluent Forms ID.
 * @return array
 */
function openporte_fluentform_remove_token( $data, $form_id ) {
  if ( openporte_fluentform_enabled( $form_id ) ) {
    unset( $data['_openporte'] );
  }
  return $data;
}
add_filter( 'fluentform/insert_response_data', 'openporte_fluentform_remove_token', 5, 2 );
