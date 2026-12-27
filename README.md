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
| Crear tarjetas, adhesivos y texto libre | Editar títulos, fichas y tablas |
| Conectar ideas con líneas o flechas | Ordenar secciones sin mover las tarjetas |
| Dibujar, ampliar el lienzo y usar el minimapa | Buscar en todas las fichas y copiar el contenido |

**Atajos** · `N` crea un adhesivo, `C` conecta dos tarjetas, `F` encuadra el mapa y `Ctrl + F` busca en todo el proyecto. El botón de ayuda muestra los demás atajos.

## Cómo se conservan los cambios

El navegador guarda la pizarra en `localStorage`. La aplicación de Windows escribe un archivo JSON en `%LOCALAPPDATA%\ManoYaPizarraDemo`. Cada versión mantiene su propia copia local. La colaboración en tiempo real y la sincronización en la nube quedan fuera del alcance actual.

- **TXT** sirve para leer y compartir las fichas, las tablas, las conexiones y las descripciones de los dibujos.
- **JSON** permite recuperar la pizarra completa, incluidos colores, posiciones y trazos. Pulsa `Ctrl + S` para guardar un respaldo. Desde el menú del proyecto puedes abrirlo en otro navegador o equipo.

Antes de mover la carpeta o borrar los datos del navegador, guarda un respaldo JSON.

## Decisiones de implementación

- **Un modelo para dos vistas.** [model.js](web/model.js) valida identificadores, coordenadas, conexiones y tipos de datos antes de importar un respaldo. El exportador usa el orden de la colección para construir las secciones del TXT.
- **Coordenadas del lienzo.** [board.js](web/board.js) transforma las posiciones del puntero según el desplazamiento y el zoom. Las tarjetas son elementos HTML, las conexiones y los trazos usan SVG y el minimapa se dibuja en Canvas.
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
