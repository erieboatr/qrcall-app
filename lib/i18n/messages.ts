/**
 * Every word an operator or technician sees on the QRcall phone screens.
 *
 * HOW TO ADD OR CHANGE TEXT
 *  1. Add the key to `en` below (English is the source of truth).
 *  2. Add the same key to `es`. TypeScript will not compile, and
 *     tests/i18n.test.ts will fail, until both languages have it.
 *  3. In a component: `const { t } = useLang()` then `t('call.title')`.
 *     Use `{name}` for values: `t('board.plant', { plant })`.
 *     `**bold**` inside a string is turned into <strong> by <Rich>.
 *
 * Spanish style: Latin American, "usted", short, plain shop-floor words.
 * Status and priority NAMES here are only labels. The values stored in the
 * database stay English ("Waiting", "Critical", ...), so never translate those
 * where they are saved or compared.
 */
export const en = {
  // ----- shared -----
  'common.loading': 'Loading...',
  'common.logoAlt': 'logo',
  'common.issuePhotoAlt': 'issue',
  'common.backToHome': 'Back to home',
  'lang.switchLabel': 'Change language',

  'notFound.title': 'Page not found',
  'notFound.body': 'That address isn’t a QRcall page or a plant we recognize.',

  // ----- priority and status labels (display only) -----
  'priority.Critical': 'Critical',
  'priority.High': 'High',
  'priority.Medium': 'Medium',
  'priority.Low': 'Low',
  'status.Open': 'Open',
  'status.Waiting': 'Waiting',
  'status.Arrived': 'Arrived',
  'status.Needs More Work': 'Needs More Work',
  'status.Completed': 'Completed',

  // ----- /call: service call form and confirmation -----
  'call.title': 'Service Call',
  'call.equipment': 'Equipment',
  'call.location': 'Location',
  'call.assetCode': 'Asset #',
  'call.priority': 'Priority',
  'call.description': 'Description',
  'call.photo': 'Photo (optional)',
  'call.submitter': 'Your Name',
  'call.submit': 'Submit Call',
  'call.submitting': 'Submitting...',
  'call.successTitle': 'Call Submitted',
  'call.successMsg': 'A technician has been notified.',
  'call.returnHint':
    'Back to this machine shows the call status. Technicians sign in there with their mobile number and PIN.',
  'call.backToMachine': 'Back to this machine',
  'call.viewBoard': 'View Status Board',
  'call.rateLimited': 'Please wait a minute before submitting another call.',
  'call.photoFailed': 'Photo upload failed: {message}',
  'call.submitFailed': 'Error: {message}',
  'call.company': 'Company (optional)',
  'call.visitorPhone': 'Mobile number (optional)',
  'call.consent':
    'Optional: I agree that Robert at QRcall may call or text me at this number about the product. This is not a sign-up for recurring service-call alerts. Message and data rates may apply. Reply STOP to opt out of texts, or HELP for help. See our',
  'call.consentAnd': 'and',
  'call.privacy': 'Privacy Policy',
  'call.terms': 'Terms',
  'call.consentRequired': 'Please check the box if you leave a mobile number.',
  'call.sampleSms': 'This is the text a technician would get:',
  'call.demoHint': 'This is a demo. No real plant technicians will be dispatched.',

  // ----- technician panel on an open call -----
  'tech.title': 'Current Call',
  'tech.operator': 'Call submitted. A technician has been notified.',
  'tech.heading': 'Technician',
  'tech.help': 'Enter the mobile number you signed up with and your PIN. This phone will remember you.',
  'tech.phone': 'Mobile number',
  'tech.pin': 'PIN',
  'tech.continue': 'Continue',
  'tech.working': 'Saving...',
  'tech.signedIn': 'Signed in as',
  'tech.notYou': 'Not you?',
  'tech.arrived': 'Arrived',
  'tech.needsMore': 'Needs More Work',
  'tech.note': 'What additional work is needed?',
  'tech.saveNote': 'Save Additional Work Note',
  'tech.completed': 'Completed',
  'tech.submittedBy': 'Submitted by: {name}',
  'tech.signInFailed': 'Could not sign in.',
  'tech.updateFailed': 'Update failed.',

  // ----- /board: live status board -----
  'board.title': 'Live Status Board',
  'board.plant': 'Plant: {plant}',
  'board.onDuty': 'On duty: {names}',
  'board.nobodyScheduled': 'No one currently scheduled',
  'board.noCalls': 'No open service calls',
  'board.needsAdditional': 'Needs Additional Work',
  'board.updated': 'Updated: {time}',
  'board.photoAlt': 'Issue photo',
  'board.enlarge': 'Click photo to enlarge',
  'board.submittedBy': 'Submitted by: {name}',
  'board.submitted': 'Submitted:',
  'board.arrived': 'Arrived:',
  'board.moreWork': 'More Work:',
  'board.loading': 'Loading board…',
  'board.refresh': 'Refresh',
  'board.lastUpdated': 'Last updated: {time}',

  // ----- /completed -----
  'completed.title': 'Completed Calls',
  'completed.completedAt': 'Completed:',
  'completed.none': 'No completed calls yet.',

  // ----- /[plant]: plant home page -----
  'plant.tagline': 'QRcall Service Alerts',
  'plant.logoAlt': '{name} logo',
  'plant.demoCall': 'Try a Demo Service Call',
  'plant.board': 'Live Status Board',
  'plant.signup': 'Tech Signup',
  'plant.admin': 'Admin',

  // ----- public demo plant (/QRcall) -----
  'demo.title': 'Try QRcall',
  'demo.intro':
    'Scan a code with your phone, or tap a machine on this page, to fill out a real service call. It shows on the live board.',
  'demo.scanHint': 'Scan with your phone’s camera',
  'demo.orTap': 'Or tap a machine to try it on this device',
  'demo.printSheet': 'Print the trade-show QR sheet',
  'demo.note': 'This is a demo. No real plant technicians will be dispatched. Leave your number on the form only if you want a follow-up.',

  // ----- /tech-signup/sms -----
  'signup.doneTitle': 'You’re Signed Up',
  'signup.doneBody': 'You will now receive service call alerts when you are on duty.',
  'signup.title': 'Join QRcall Alerts',
  'signup.intro':
    'Receive service-call alerts when equipment needs attention. Only on-duty technicians are notified.',
  'signup.name': 'Your Name',
  'signup.phone': 'Mobile Number',
  'signup.language': 'Language',
  'signup.prefsTitle': 'Communication Preferences',
  'signup.prefsHelp': 'How and why do you prefer we contact you.',
  'signup.consentTitle': 'Service Communications',
  'signup.consentIntro':
    'By checking this box, you agree to receive service communications via SMS notifications from **QRcall**.',
  'signup.consent1': 'These messages may include important information about equipment service calls.',
  'signup.consent2': 'Message frequency may vary.',
  'signup.consent3': 'Message and data rates may apply.',
  'signup.consent4':
    'Your mobile phone number will not be sold or shared with third parties for promotional or marketing purposes.',
  'signup.consent5': 'Reply STOP to opt out. Reply HELP for help.',
  'signup.consentRequired': 'You must agree to receive messages.',
  'signup.otherPlant':
    'This mobile number is already signed up at a different plant. A number can be at only one plant. Use a different mobile number, or ask your plant admin to move you.',
  'signup.submit': 'SUBSCRIBE',
  'signup.submitting': 'Submitting…',
  'signup.privacy': 'Privacy Policy',
  'signup.terms': 'Terms of Service',

  // ----- install button (Android) -----
  'installBtn.standalone': 'You are using the QRcall app. You are all set.',
  'installBtn.installed': 'QRcall is installed. Look for the QRcall icon on your phone.',
  'installBtn.title': 'Install QRcall on this phone',
  'installBtn.install': 'Install app',
  'installBtn.notNow': 'Not now',

  // ----- /install page ("**x**" = bold) -----
  'install.title': 'Put QRcall on your phone',
  'install.intro':
    "For technicians and supervisors. You get an icon on your Home Screen that opens full screen, like any other app. If your plant has a logo, the icon is your plant's logo and it opens your plant's page. It takes about 30 seconds and it is free.",
  'install.step1Title': "Step 1: open your plant's page",
  'install.openPlant': 'Open {name}',
  'install.doOnThatPage': 'Do the steps below **on that page**, so the icon is made for your plant.',
  'install.plantPageNamed': "your plant's page, **{name}** (the button above)",
  'install.plantPageGeneric':
    "your plant's QRcall page. It is the page with the **Live Status Board** and **Tech Signup** buttons, for example **qrcall.app/ppi**. Your supervisor or the flyer has your plant's address",
  'install.iphone': 'iPhone',
  'install.ios1': 'Open **Safari** and go to {plantPage}. Do this first, then add it to your Home Screen.',
  'install.ios2':
    'Tap the **Share** button (the square with an arrow pointing up, at the bottom of the screen).',
  'install.ios3': 'Scroll down and tap **Add to Home Screen**. If you do not see it, tap **View More** first.',
  'install.ios4': 'Tap **Add**.',
  'install.ios5':
    'Open the new icon from your Home Screen. If it asks you to sign in, do it once. The app remembers you.',
  'install.android': 'Android',
  'install.and1': 'Open **Chrome** and go to {plantPage}. Do this first.',
  'install.and2': 'Tap the **three dots** at the top right.',
  'install.and3':
    'Tap **Install app** (some phones say **Add to Home screen**, then **Install**).',
  'install.and4': 'Tap **Install** to confirm. The icon appears on your Home Screen and in your app list.',
  'install.goodToKnow': 'Good to know',
  'install.know1':
    '**Operators do not need this.** To report a problem, scan the QR code on the machine with your phone camera, like always.',
  'install.know2': 'Your text alerts do not change. QRcall still texts you when you are on duty.',
  'install.know3':
    "Already put QRcall on your phone before? Press and hold the old icon and remove it, then add it again from your plant's page. Your phone keeps the old icon until you do.",
  'install.know4':
    'Scanning a machine QR code opens your regular browser, not the Home Screen icon. If the browser asks for your phone number and PIN, that is normal.',
  'install.know5':
    'The app needs a signal. With no connection it shows a "No connection" page instead of old information.',
  'install.know6': 'To remove it, press and hold the icon and choose Remove (iPhone) or Uninstall (Android).',
} as const

export type MessageKey = keyof typeof en

export const es: Record<MessageKey, string> = {
  // ----- shared -----
  'common.loading': 'Cargando...',
  'common.logoAlt': 'logotipo',
  'common.issuePhotoAlt': 'foto del problema',
  'common.backToHome': 'Volver al inicio',
  'lang.switchLabel': 'Cambiar idioma',

  'notFound.title': 'Página no encontrada',
  'notFound.body': 'Esa dirección no es una página de QRcall ni una planta que reconozcamos.',

  // ----- priority and status labels -----
  'priority.Critical': 'Crítica',
  'priority.High': 'Alta',
  'priority.Medium': 'Media',
  'priority.Low': 'Baja',
  'status.Open': 'Abierta',
  'status.Waiting': 'En espera',
  'status.Arrived': 'Técnico en sitio',
  'status.Needs More Work': 'Necesita más trabajo',
  'status.Completed': 'Completada',

  // ----- /call -----
  'call.title': 'Llamada de servicio',
  'call.equipment': 'Equipo',
  'call.location': 'Ubicación',
  'call.assetCode': 'Activo #',
  'call.priority': 'Prioridad',
  'call.description': 'Descripción',
  'call.photo': 'Foto (opcional)',
  'call.submitter': 'Su nombre',
  'call.submit': 'Enviar llamada',
  'call.submitting': 'Enviando...',
  'call.successTitle': 'Llamada enviada',
  'call.successMsg': 'Se avisó a un técnico.',
  'call.returnHint':
    'Al volver a esta máquina verá el estado de la llamada. Los técnicos inician sesión ahí con su número de celular y su PIN.',
  'call.backToMachine': 'Volver a esta máquina',
  'call.viewBoard': 'Ver el tablero de estado',
  'call.rateLimited': 'Espere un minuto antes de enviar otra llamada.',
  'call.photoFailed': 'No se pudo subir la foto: {message}',
  'call.submitFailed': 'No se pudo enviar la llamada. Detalle: {message}',
  'call.company': 'Empresa (opcional)',
  'call.visitorPhone': 'Número de celular (opcional)',
  'call.consent':
    'Opcional: acepto que Robert de QRcall me llame o me envíe un mensaje de texto a este número acerca del producto. Esto no es un registro para alertas recurrentes de llamadas de servicio. Pueden aplicarse tarifas de mensajes y de datos. Responda STOP para dejar de recibir mensajes, o HELP para recibir ayuda. Consulte nuestra',
  'call.consentAnd': 'y los',
  'call.privacy': 'Política de privacidad',
  'call.terms': 'Términos',
  'call.consentRequired': 'Si deja un número de celular, marque la casilla.',
  'call.sampleSms': 'Este es el mensaje de texto que recibiría un técnico:',
  'call.demoHint': 'Esto es una demostración. No se avisará a técnicos de una planta real.',

  // ----- technician panel -----
  'tech.title': 'Llamada actual',
  'tech.operator': 'Llamada enviada. Se avisó a un técnico.',
  'tech.heading': 'Técnico',
  'tech.help': 'Escriba el número de celular con el que se registró y su PIN. Este teléfono lo recordará.',
  'tech.phone': 'Número de celular',
  'tech.pin': 'PIN',
  'tech.continue': 'Continuar',
  'tech.working': 'Guardando...',
  'tech.signedIn': 'Sesión de',
  'tech.notYou': '¿No es usted?',
  'tech.arrived': 'Llegué',
  'tech.needsMore': 'Necesita más trabajo',
  'tech.note': '¿Qué trabajo adicional se necesita?',
  'tech.saveNote': 'Guardar nota de trabajo adicional',
  'tech.completed': 'Terminado',
  'tech.submittedBy': 'Enviada por: {name}',
  'tech.signInFailed': 'No se pudo iniciar sesión.',
  'tech.updateFailed': 'No se pudo guardar el cambio.',

  // ----- /board -----
  'board.title': 'Tablero de estado en vivo',
  'board.plant': 'Planta: {plant}',
  'board.onDuty': 'De guardia: {names}',
  'board.nobodyScheduled': 'Nadie programado por ahora',
  'board.noCalls': 'No hay llamadas de servicio abiertas',
  'board.needsAdditional': 'Necesita trabajo adicional',
  'board.updated': 'Actualizado: {time}',
  'board.photoAlt': 'Foto del problema',
  'board.enlarge': 'Toque la foto para agrandarla',
  'board.submittedBy': 'Enviada por: {name}',
  'board.submitted': 'Enviada:',
  'board.arrived': 'Llegó:',
  'board.moreWork': 'Más trabajo:',
  'board.loading': 'Cargando tablero…',
  'board.refresh': 'Actualizar',
  'board.lastUpdated': 'Última actualización: {time}',

  // ----- /completed -----
  'completed.title': 'Llamadas completadas',
  'completed.completedAt': 'Terminada:',
  'completed.none': 'Todavía no hay llamadas completadas.',

  // ----- plant home -----
  'plant.tagline': 'Alertas de servicio QRcall',
  'plant.logoAlt': 'Logotipo de {name}',
  'plant.demoCall': 'Probar una llamada de servicio de demostración',
  'plant.board': 'Tablero de estado en vivo',
  'plant.signup': 'Registro de técnicos',
  'plant.admin': 'Admin',

  // ----- public demo plant (/QRcall) -----
  'demo.title': 'Pruebe QRcall',
  'demo.intro':
    'Escanee un código con su teléfono, o toque una máquina en esta página, para llenar una llamada de servicio real. Aparece en el tablero en vivo.',
  'demo.scanHint': 'Escanee con la cámara de su teléfono',
  'demo.orTap': 'O toque una máquina para probarlo en este aparato',
  'demo.printSheet': 'Imprimir la hoja de códigos QR para ferias',
  'demo.note': 'Esto es una demostración. No se avisará a técnicos de una planta real. Deje su número en el formulario solo si desea que le contactemos.',

  // ----- /tech-signup/sms -----
  'signup.doneTitle': 'Ya está registrado',
  'signup.doneBody': 'Ahora recibirá alertas de llamadas de servicio cuando esté de guardia.',
  'signup.title': 'Únase a las alertas de QRcall',
  'signup.intro':
    'Reciba alertas cuando un equipo necesite atención. Solo se avisa a los técnicos que están de guardia.',
  'signup.name': 'Su nombre',
  'signup.phone': 'Número de celular',
  'signup.language': 'Idioma',
  'signup.prefsTitle': 'Preferencias de comunicación',
  'signup.prefsHelp': 'Cómo y por qué prefiere que nos comuniquemos con usted.',
  'signup.consentTitle': 'Comunicaciones de servicio',
  'signup.consentIntro':
    'Al marcar esta casilla, usted acepta recibir comunicaciones de servicio por mensajes de texto (SMS) de **QRcall**.',
  'signup.consent1':
    'Estos mensajes pueden incluir información importante sobre las llamadas de servicio de los equipos.',
  'signup.consent2': 'La frecuencia de los mensajes puede variar.',
  'signup.consent3': 'Pueden aplicarse tarifas de mensajes y de datos.',
  'signup.consent4':
    'Su número de celular no se venderá ni se compartirá con terceros con fines promocionales o de mercadeo.',
  'signup.consent5': 'Responda STOP para dejar de recibir mensajes. Responda HELP para recibir ayuda.',
  'signup.consentRequired': 'Debe aceptar recibir mensajes.',
  'signup.otherPlant':
    'Este número de celular ya está registrado en otra planta. Un número solo puede estar en una planta. Use otro número de celular o pida al administrador de su planta que lo cambie.',
  'signup.submit': 'SUSCRIBIRME',
  'signup.submitting': 'Enviando…',
  'signup.privacy': 'Política de privacidad',
  'signup.terms': 'Términos del servicio',

  // ----- install button -----
  'installBtn.standalone': 'Está usando la app de QRcall. Todo listo.',
  'installBtn.installed': 'QRcall ya está instalada. Busque el ícono de QRcall en su teléfono.',
  'installBtn.title': 'Instalar QRcall en este teléfono',
  'installBtn.install': 'Instalar app',
  'installBtn.notNow': 'Ahora no',

  // ----- /install -----
  'install.title': 'Ponga QRcall en su teléfono',
  'install.intro':
    'Para técnicos y supervisores. Tendrá un ícono en la pantalla de inicio que abre a pantalla completa, como cualquier otra app. Si su planta tiene logotipo, el ícono es el logotipo de su planta y abre la página de su planta. Toma unos 30 segundos y es gratis.',
  'install.step1Title': 'Paso 1: abra la página de su planta',
  'install.openPlant': 'Abrir {name}',
  'install.doOnThatPage': 'Haga los pasos de abajo **en esa página**, para que el ícono sea el de su planta.',
  'install.plantPageNamed': 'la página de su planta, **{name}** (el botón de arriba)',
  'install.plantPageGeneric':
    'la página de QRcall de su planta. Es la página con los botones **Tablero de estado en vivo** y **Registro de técnicos**, por ejemplo **qrcall.app/ppi**. Su supervisor o el volante tiene la dirección de su planta',
  'install.iphone': 'iPhone',
  'install.ios1':
    'Abra **Safari** y vaya a {plantPage}. Haga esto primero y después agréguela a la pantalla de inicio.',
  'install.ios2':
    'Toque el botón **Compartir** (el cuadro con una flecha hacia arriba, abajo en la pantalla).',
  'install.ios3':
    'Baje y toque **Agregar a pantalla de inicio** (en algunos teléfonos dice **Añadir a pantalla de inicio**). Si no la ve, toque primero **Ver más**.',
  'install.ios4': 'Toque **Agregar** (o **Añadir**).',
  'install.ios5':
    'Abra el ícono nuevo desde la pantalla de inicio. Si le pide iniciar sesión, hágalo una sola vez. La app lo recuerda.',
  'install.android': 'Android',
  'install.and1': 'Abra **Chrome** y vaya a {plantPage}. Haga esto primero.',
  'install.and2': 'Toque los **tres puntos** arriba a la derecha.',
  'install.and3':
    'Toque **Instalar app** (en algunos teléfonos dice **Agregar a la pantalla de inicio** y luego **Instalar**).',
  'install.and4':
    'Toque **Instalar** para confirmar. El ícono aparece en la pantalla de inicio y en la lista de apps.',
  'install.goodToKnow': 'Es bueno saber',
  'install.know1':
    '**Los operadores no necesitan esto.** Para reportar un problema, escanee el código QR de la máquina con la cámara del teléfono, como siempre.',
  'install.know2': 'Sus alertas por mensaje de texto no cambian. QRcall le sigue enviando mensajes cuando está de guardia.',
  'install.know3':
    '¿Ya había puesto QRcall en su teléfono? Mantenga presionado el ícono viejo y quítelo, y luego agréguelo de nuevo desde la página de su planta. El teléfono conserva el ícono viejo hasta que lo haga.',
  'install.know4':
    'Al escanear el código QR de una máquina se abre su navegador normal, no el ícono de la pantalla de inicio. Si el navegador le pide su número de celular y su PIN, es normal.',
  'install.know5':
    'La app necesita señal. Sin conexión muestra una página de "Sin conexión" en vez de información vieja.',
  'install.know6':
    'Para quitarla, mantenga presionado el ícono y elija Eliminar (iPhone) o Desinstalar (Android).',
}
