// Crea dos documentos autónomos a partir de los mismos archivos de la interfaz.
// Ejecutar con Node.js desde cualquier directorio.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const out = new URL("build/", root);
mkdirSync(out, { recursive: true });

function packageBoard(native) {
  const html = read("index.html")
    .replace("script-src 'self'", "script-src 'unsafe-inline'")
    .replace("style-src 'self' 'unsafe-inline'", "style-src 'unsafe-inline'")
    .replace(
      /<link rel="stylesheet" href="(web\/[\w-]+\.css)"\s*\/?>/g,
      (_, path) => `<style>\n${read(path)}\n</style>`,
    )
    .replace(/<script src="(web\/[\w-]+\.js)"><\/script>/g, (_, path) => {
      let code = read(path);
      if (native && path === "web/state.js") {
        if (!/const native\s*=\s*false;/.test(code))
          throw Error("Falta la opción del host de escritorio");
        code = code.replace(
          /const native\s*=\s*false;/,
          "const native = true;",
        );
      }
      return `<script>\n${code.replace(/<\/script/gi, "<\\/script")}\n</script>`;
    });
  if (html.includes('src="web/') || html.includes('href="web/'))
    throw Error("Hay archivos sin integrar");
  return html.replace(
    "</body>",
    () =>
      "<!--\n" +
      read("THIRD_PARTY_NOTICES.md").replaceAll("--", "- -") +
      "\n-->\n</body>",
  );
}

for (const [name, content] of [
  ["ManoYa.html", packageBoard(false)],
  ["desktop.html", packageBoard(true)],
  ["app.rc", '1 24 "windows/app.manifest"\n101 RCDATA "build/desktop.html"\n'],
]) {
  writeFileSync(new URL(name, out), content);
  console.log(`build/${name}  (${Buffer.byteLength(content)} bytes)`);
}
