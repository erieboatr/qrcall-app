/**
 * Spanish text for the messages our own API routes send back
 * (sign-in, Arrived / Needs More Work / Completed, PIN).
 *
 * The API keeps sending its English `error` text, so nothing about the
 * server or its tests changes. The screen looks the sentence up here and
 * shows Spanish when the person is using Spanish. Anything not listed here
 * is shown as the server sent it (English), which is a safe fallback.
 *
 * Add a line here whenever you add a new `error: "..."` message in
 * lib/tech-auth.ts, lib/tech-handlers.ts or lib/tech-deps.ts.
 * tests/i18n.test.ts fails if one is missing.
 */
export const SERVER_ERRORS_ES: Record<string, string> = {
  // sign in
  'That mobile number or PIN is not valid.': 'Ese número de celular o PIN no es válido.',
  'Enter the mobile number and PIN you were given.': 'Escriba el número de celular y el PIN que le dieron.',
  'Too many attempts. Try again in a few minutes.': 'Demasiados intentos. Intente de nuevo en unos minutos.',
  'Could not sign in.': 'No se pudo iniciar sesión.',
  'Sign in with your mobile number and PIN.': 'Inicie sesión con su número de celular y su PIN.',
  'This sign-in is no longer valid.': 'Esta sesión ya no es válida. Inicie sesión de nuevo.',
  'This technician is not active for that plant.': 'Este técnico no está activo en esa planta.',

  // actions on a call
  'Unknown action.': 'Acción desconocida.',
  'Missing service call.': 'Falta la llamada de servicio.',
  'That service call was not found.': 'No se encontró esa llamada de servicio.',
  'That service call belongs to a different plant.': 'Esa llamada de servicio es de otra planta.',
  'That note is too long.': 'La nota es demasiado larga.',
  'This call can no longer be marked arrived. Refresh and try again.':
    'Ya no se puede marcar esta llamada como llegada. Actualice la página e intente de nuevo.',
  'This call is not ready for that update. Refresh and try again.':
    'Esta llamada no está lista para ese cambio. Actualice la página e intente de nuevo.',
  'Describe the additional work before saving.': 'Escriba el trabajo adicional antes de guardar.',
  'This technician cannot update that call.': 'Este técnico no puede cambiar esa llamada.',
  'This call changed before the update was saved. Refresh and try again.':
    'La llamada cambió antes de guardar. Actualice la página e intente de nuevo.',
  'Could not update that service call.': 'No se pudo actualizar la llamada de servicio.',
  'The technician authorization migration has not been applied. Run it in the Supabase SQL editor, then try again.':
    'El sistema de técnicos todavía no está listo. Avise a su supervisor.',
  'SUPABASE_SERVICE_ROLE_KEY is missing or is not a service-role key. Technician actions are refused.':
    'Las acciones de técnicos todavía no están configuradas. Avise a su supervisor.',

  // set-up and admin messages (rarely shown to a technician)
  'Expected a JSON body.': 'La solicitud no es válida.',
  'Technician sign-in is not set up yet. Set TECH_SESSION_SECRET and SUPABASE_SERVICE_ROLE_KEY, and run the technician authorization SQL.':
    'El inicio de sesión de técnicos todavía no está configurado. Avise a su supervisor.',
  'Technician actions are not set up yet. Set TECH_SESSION_SECRET on the server.':
    'Las acciones de técnicos todavía no están configuradas. Avise a su supervisor.',
  'That session secret is not valid.': 'Esa clave de sesión no es válida.',
  'Choose a 4 to 6 digit PIN for a technician at this plant.': 'Elija un PIN de 4 a 6 dígitos para un técnico de esta planta.',
  'That technician is not at this plant.': 'Ese técnico no está en esta planta.',
  'Could not save that PIN.': 'No se pudo guardar ese PIN.',
}
