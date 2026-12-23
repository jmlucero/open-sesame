# Chrome Web Store listing

Copy for the Chrome Web Store developer dashboard. Images are in this folder
(rebuild them with `node scripts/demo/make-demo.mjs`); the package comes from
`scripts/package.sh`.

## Summary (comes from the manifest)

- en: Reads your Google Calendar and opens the Meet (or Zoom) link in a new tab one minute before each meeting.
- es: Lee tu Google Calendar y abre el Meet (o Zoom) en una pestaña nueva un minuto antes de cada reunión.

## Description — English

```
Open Sesame opens your next meeting for you. One minute before it starts, the Google Meet (or Zoom) link opens in a new tab and Chrome comes to the front, so you're never late hunting for the link.

No sign-in. Open Sesame doesn't ask for access to your Google account. It reads your calendar through its secret iCal address, a private read-only link Google Calendar gives every calendar. Paste it once in the settings and it tells you right away whether it works.

What it does
• Opens Google Meet, Zoom and (optionally) Microsoft Teams links, including Meet added with Google's video call button
• Handles recurring meetings, even when you moved a single occurrence
• Skips meetings you declined, cancelled ones and all-day events
• Opens Meet with the Google account that owns the calendar
• Never opens the same meeting twice
• Shows what's coming next when you click its icon, and opens any meeting right away with one click
• English and Spanish

Privacy
Your calendar address and events stay in Chrome. The only site the extension talks to is calendar.google.com, to download your own calendar. No servers, no analytics, no tracking.

Good to know
Chrome has to be running. Google can take a few minutes to publish brand-new events to the iCal address, so a meeting created two minutes before it starts may not open by itself.

Open source: https://github.com/jmlucero/open-sesame
```

## Description — Spanish

```
Ábrete Sésamo abre tu próxima reunión por vos. Un minuto antes de que empiece, el link de Google Meet (o Zoom) se abre en una pestaña nueva y Chrome pasa al frente, así no llegás tarde buscando el link.

Sin iniciar sesión. Ábrete Sésamo no pide acceso a tu cuenta de Google. Lee tu calendario por la dirección secreta en formato iCal, un link privado de solo lectura que Google Calendar da para cada calendario. La pegás una vez en la configuración y ahí mismo te dice si funciona.

Qué hace
• Abre links de Google Meet, Zoom y (si querés) Microsoft Teams, incluido el Meet que se agrega con el botón de videollamada de Google
• Entiende las reuniones que se repiten, incluso si moviste una sola fecha
• Saltea las reuniones que rechazaste, las canceladas y las de día completo
• Abre Meet con la cuenta de Google dueña del calendario
• Nunca abre dos veces la misma reunión
• Al tocar su ícono, muestra qué viene, y abre cualquier reunión en el momento con un clic
• En castellano e inglés

Privacidad
La dirección de tu calendario y tus reuniones quedan en Chrome. El único sitio con el que habla la extensión es calendar.google.com, para bajar tu propio calendario. Sin servidores, sin estadísticas, sin rastreo.

Bueno saber
Chrome tiene que estar abierto. Google puede tardar unos minutos en publicar en la dirección iCal una reunión recién creada, así que una reunión creada dos minutos antes puede no abrirse sola.

Código abierto: https://github.com/jmlucero/open-sesame
```

## Store details

- Category: Productivity → Workflow & planning
- Homepage URL: https://github.com/jmlucero/open-sesame
- Support URL: https://github.com/jmlucero/open-sesame/issues
- Privacy policy URL: https://github.com/jmlucero/open-sesame/blob/main/PRIVACY.md

## Privacy practices

Single purpose:

```
Opens the video call link of the user's next Google Calendar meeting in a new tab one minute before it starts.
```

Permission justifications:

- alarms: `Schedules one alarm per upcoming meeting so its video call opens one minute before the start, plus a periodic alarm to re-read the calendar every few minutes.`
- storage: `Stores the user's settings, including the calendar address they paste, and the list of upcoming meetings to open.`
- notifications: `Shows an optional system notification when a meeting's video call is opened.`
- Host permission (calendar.google.com): `Downloads the user's own calendar from the secret iCal address they paste in the settings. No other site is accessed.`
- Remote code: No.

Data usage: Personally identifiable information (the email address inside the
calendar address) and Website content (the calendar events). Certify that the
data is not sold, not used for unrelated purposes and not used for
creditworthiness.
