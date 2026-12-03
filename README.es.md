<p align="center">
  <img src="icons/icon128.png" width="72" alt="" />
</p>

<h1 align="center">Ábrete Sésamo</h1>

<p align="center">
  Una extensión de Chrome y Firefox que abre tu Google Meet un minuto antes de cada reunión.<br />
  Sin iniciar sesión, sin proyectos en Google Cloud, sin mandar nada a ningún lado.
</p>

<p align="center"><a href="README.md">Read in English</a></p>

<p align="center">
  <img src="docs/demo.gif" width="800" alt="Ábrete Sésamo muestra la próxima reunión con la cuenta regresiva y abre sola la pestaña de Meet un minuto antes" />
</p>

<p align="center"><sub>En inglés se llama Open Sesame. Con Chrome en castellano, la extensión se muestra en castellano.</sub></p>

## Por qué

La mayoría de las extensiones para "unirse solo" te piden iniciar sesión con
Google y después no abren nada: el inicio de sesión falla, el permiso de Google
queda "en revisión" o solo buscan links pegados en la descripción, cuando
Google guarda el link de Meet en un campo aparte.

Ábrete Sésamo lee tu calendario por la **dirección secreta en formato iCal**, el
link privado de solo lectura que Google Calendar da para cada calendario.
Encuentra el link de la videollamada donde Google lo pone de verdad, programa
una alarma de Chrome por reunión y, un minuto antes, abre la llamada en una
pestaña nueva y trae Chrome al frente.

- Google Meet, Zoom y (si querés) Microsoft Teams.
- Reuniones que se repiten, incluso si moviste una sola de las fechas.
- Saltea las reuniones que rechazaste, las canceladas y las de día completo.
- Abre Meet con la cuenta de Google dueña del calendario, aunque tengas varias
  cuentas en Chrome.
- Nunca abre dos veces la misma reunión.
- En castellano e inglés, según el idioma de tu navegador.

## Instalar

**Chrome:** [instalá Ábrete Sésamo desde la Chrome Web Store](https://chromewebstore.google.com/detail/jindobagogpllamdjchbkhbhfkpjcodd) y fijala:
tocá la pieza de rompecabezas al lado de la barra de direcciones y el alfiler al
lado de Ábrete Sésamo. Su ícono es un reloj blanco sobre un cuadrado azul. Al
instalarla se abre sola la configuración.

**Firefox** (140 o posterior): la ficha en addons.mozilla.org está esperando la
revisión de Mozilla. Mientras tanto se puede probar: bajá este repositorio
(**Code → Download ZIP**), descomprimilo, abrí
`about:debugging#/runtime/this-firefox`, tocá **Cargar complemento temporal** y
elegí el `manifest.json` de esa carpeta. Los complementos temporales se borran al
cerrar Firefox.

<details>
<summary>Instalar desde el código en Chrome</summary>

1. Bajá este repositorio (**Code → Download ZIP**) y descomprimilo, o clonalo.
2. En Chrome, entrá a `chrome://extensions` y prendé **Modo de desarrollador**
   (arriba a la derecha).
3. Tocá **Cargar descomprimida** y elegí la carpeta que descomprimiste.

</details>

## Conectar tu calendario

1. En [Google Calendar](https://calendar.google.com), abrí **Configuración**,
   elegí tu calendario a la izquierda y bajá hasta **Integrar calendario**.
2. Copiá la **Dirección secreta en formato iCal**. No la pública: esa solo sirve
   si tu calendario es público.
3. Tocá el ícono de Ábrete Sésamo → **Configuración**, pegá la dirección y tocá
   **Conectar calendario**. Ahí mismo te dice si funciona y cuál es la próxima
   reunión.

Después no hay que hacer nada más. Tocá el ícono cuando quieras para ver qué viene.

## Privacidad

- La dirección secreta es como una contraseña de solo lectura de tu calendario.
  Ábrete Sésamo la guarda en el almacenamiento de extensiones de Chrome y solo
  la usa para bajar tu calendario de `calendar.google.com`.
- No hay servidor, estadísticas ni rastreo. El único permiso sobre sitios web
  es `calendar.google.com`.
- Si la dirección se filtra, podés regenerarla en Google Calendar (en la misma
  sección **Integrar calendario**) y pegar la nueva.

## Bueno saber

- **Chrome tiene que estar abierto.** Si Chrome arranca en los primeros cinco
  minutos de una reunión, la abre igual.
- **Reuniones de último momento.** Google puede tardar unos minutos en publicar
  en la dirección iCal una reunión nueva o movida, así que una reunión creada
  dos minutos antes puede no abrirse sola.
- **Teams** viene apagado; se prende en Configuración.
- **Varios calendarios:** pegá una dirección por línea.

## Desarrollo, créditos y licencia

El detalle técnico está en el [README en inglés](README.md#development).
Ábrete Sésamo parte de
[ito-ops/meeting-auto-opener](https://github.com/ito-ops/meeting-auto-opener)
(MIT) y se publica con [licencia MIT](LICENSE). ical.js se distribuye con la
Mozilla Public License 2.0; su aviso queda en `lib/vendor/ical.js`.
