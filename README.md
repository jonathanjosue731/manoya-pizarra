# ManoYa · Pizarra de proyectos

Organiza una idea en un mapa de tarjetas y conviértela en un documento que puedas compartir. Ambas vistas editan los mismos datos. La aplicación funciona sin conexión, en el navegador y como programa de escritorio para Windows.

**JavaScript · HTML · CSS · SVG · Canvas · C · WebView2**

![Vista previa del taller vecinal con seis secciones conectadas y una nota adhesiva](docs/pizarra.svg)

## Probar en un minuto

1. [Descarga el código en ZIP](https://github.com/jonathanjosue731/manoya-pizarra/archive/refs/heads/main.zip) y extrae la carpeta completa. También puedes clonar el repositorio.
2. Abre [index.html](index.html) desde la carpeta extraída con Chrome, Brave o Edge. La interfaz se carga desde los archivos locales de `web/`.
3. En la pizarra de ejemplo, abre **Materiales** y modifica una cantidad del inventario. Cambia a **Documento** para ver la misma tabla con el cambio aplicado.
4. Arrastra la tarjeta y pulsa **Exportar .txt**. El texto conserva el orden de lectura aunque cambie el mapa.

```sh
git clone https://github.com/jonathanjosue731/manoya-pizarra.git
cd manoya-pizarra
```

## Qué se puede hacer

| En la pizarra | En el documento |
| --- | --- |
| Crear tarjetas, notas adhesivas y texto libre | Editar títulos, fichas y tablas |
| Escribir dentro de figuras y cambiar su forma o color | Reordenar las anotaciones para el TXT |
| Pegar capturas, importar logos y reutilizar imágenes | Ver las imágenes y editar sus descripciones |
| Conectar ideas con líneas o flechas | Ordenar secciones sin mover las tarjetas |
| Dibujar, ampliar el lienzo y usar el minimapa | Buscar en todas las fichas y copiar el contenido |

### Figuras, notas y capturas

- **G** abre la galería. Elige un cuadrado, círculo, triángulo, rectángulo, rombo o hexágono y pulsa sobre el lienzo para colocarlo. Escribe en el panel lateral y verás el texto dentro de la figura. Puedes cambiar la forma conservando el texto.
- **N** abre las notas con cinta, cuadradas, con esquina doblada, rayadas o con chincheta.
- **I** abre el selector de imágenes. También puedes arrastrar un PNG, JPG, WebP o SVG al lienzo. Para pegar una captura en Windows, usa **Win + Mayús + S**, selecciona el recorte y pulsa **Ctrl + V** en la pizarra.
- **Supr** elimina la selección, incluida la tarjeta central. Dentro de un campo de texto, pulsa primero **Esc** para salir de la escritura. El borrador también funciona sobre cualquier objeto. **Ctrl + Z** recupera la selección eliminada y sus conexiones.
- **Figuras recientes utilizadas** conserva hasta ocho referencias o plantillas por pizarra. Pulsa **G** para volver a colocar un objeto con su contenido. La portada original de ManoYa sigue disponible aunque vacíes la lista. El panel de la portada permite quitar el logo y el eslogan por separado. Puedes ocultar la marca superior desde el menú del proyecto.

Usa **C** para conectar objetos, **F** para encuadrar el mapa y **Ctrl + F** para buscar en el proyecto.

## Cómo se conservan los cambios

El navegador guarda la pizarra en `localStorage`. La aplicación de Windows escribe un archivo JSON en `%LOCALAPPDATA%\ManoYaPizarraDemo`. Cada versión mantiene su propia copia local. La colaboración en tiempo real y la sincronización en la nube quedan fuera del alcance actual.

- **TXT** sirve para leer y compartir las fichas, las tablas, las conexiones y el texto de las figuras y las descripciones de imágenes y dibujos.
- **JSON** permite recuperar la pizarra completa, incluidos colores, posiciones, trazos, imágenes y recientes. Pulsa `Ctrl + S` para guardar un respaldo. Desde el menú del proyecto puedes abrirlo en otro navegador o equipo.

Antes de compartir un respaldo, revisa **Figuras recientes utilizadas**. Puede contener imágenes y notas eliminadas. Pulsa **Vaciar recientes** para excluir esas plantillas del próximo JSON.

Las imágenes se procesan en el equipo y se almacenan como copias estáticas de hasta 1600 píxeles en el lado largo. Se aceptan archivos de hasta 16 MB, sujetos a límites de resolución y espacio. El SVG se convierte en imagen al entrar. Conserva el archivo original para editar sus trazados. Si el navegador muestra **Sin guardar**, descarga un respaldo JSON antes de cerrar la ventana.

## Decisiones de implementación

- **Un modelo para dos vistas.** [model.js](web/model.js) valida identificadores, coordenadas, conexiones y tipos de datos antes de importar un respaldo. El exportador usa el orden de la colección para construir las secciones del TXT.
- **Coordenadas del lienzo.** [board.js](web/board.js) transforma las posiciones del puntero según el desplazamiento y el zoom. Las tarjetas son elementos HTML, las conexiones y los trazos usan SVG y el minimapa se dibuja en Canvas.
- **Galería e imágenes.** [objects.js](web/objects.js) procesa el portapapeles, la selección de archivos y el arrastre. El código de los SVG externos nunca se inserta en la página.
- **Edición e historial.** [editor.js](web/editor.js) actualiza las fichas desde las dos vistas. [state.js](web/state.js) agrupa pulsaciones consecutivas y limita el historial para controlar el consumo de memoria.
- **Escritorio.** [desktop.c](windows/desktop.c) integra WebView2 con la ventana de Windows, el portapapeles y el selector de archivos. Guarda primero en un archivo temporal y confirma la escritura antes de reemplazar la versión anterior.

## Pruebas y empaquetado

Para desarrollar, utiliza Node.js 20 o posterior. Las pruebas y el empaquetado usan módulos integrados de Node.

```sh
node --test tests/model.test.cjs
node scripts/build.mjs
```

Las [pruebas](tests/model.test.cjs) cubren la recuperación desde JSON, los cambios de orden, el texto con tildes y emojis, las referencias rotas y otros casos de importación inválida.

El segundo comando genera `build/ManoYa.html`, un archivo portátil con estilos, fuentes y scripts integrados. También prepara los recursos para compilar la aplicación de escritorio.

<details>
<summary>Compilar el ejecutable para Windows x64</summary>

Se necesita Zig 0.13.0, el [SDK Microsoft.Web.WebView2 1.0.2903.40](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.2903.40) y el runtime WebView2 para ejecutar la aplicación. Extrae el contenido del paquete NuGet en `vendor/webview2/` y ejecuta estos comandos en PowerShell desde la raíz del repositorio.

```powershell
node scripts/build.mjs
$sdk = "vendor/webview2/build/native"
zig cc -target x86_64-windows-gnu "-I$sdk/include" -std=c11 -municode -O2 -s "-Wl,/subsystem:windows" windows/desktop.c build/app.rc "$sdk/x64/WebView2Loader.dll.lib" -lcomdlg32 -luser32 -lole32 -lshell32 -luuid -o build/ManoYa.exe
Copy-Item "$sdk/x64/WebView2Loader.dll" "build/WebView2Loader.dll"
```

Conserva `WebView2Loader.dll` junto a `ManoYa.exe`. El repositorio distribuye el código fuente. La compilación cruzada se verificó para x64 y queda pendiente la prueba de la ventana nativa en Windows.

</details>

## Recursos

La [pizarra inicial](web/demo.js) usa datos ficticios de un taller vecinal. Los íconos de Lucide, las tipografías DM Sans y Caveat y el cargador de WebView2 se rigen por sus respectivas [licencias](THIRD_PARTY_NOTICES.md).
