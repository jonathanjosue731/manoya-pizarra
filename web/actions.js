"use strict";
// Menús, búsqueda y acciones delegadas. Al final se inicia el almacenamiento correspondiente.
function hideMenu() {
  menu.hidden = true;
}
function showMenu(r, html) {
  const pos = r.getBoundingClientRect ? r.getBoundingClientRect() : r;
  menu.innerHTML = html;
  menu.hidden = false;
  menu.scrollTop = 0;
  const mw = menu.offsetWidth,
    mh = menu.offsetHeight;
  menu.style.left = clip(pos.left, 9, innerWidth - mw - 9) + "px";
  menu.style.top =
    clip(
      pos.bottom + 6 + mh < innerHeight - 8 ? pos.bottom + 6 : pos.top - mh - 5,
      8,
      innerHeight - mh - 8,
    ) + "px";
}
document.addEventListener(
  "pointerdown",
  (e) => {
    if (!menu.hidden && !menu.contains(e.target)) hideMenu();
  },
  true,
);
document.addEventListener(
  "wheel",
  (e) => {
    if (!menu.hidden && !menu.contains(e.target)) hideMenu();
  },
  { capture: true, passive: true },
);
function projectMenu(r) {
  showMenu(
    r,
    opt("PencilLine", "rename", "Cambiar nombre") +
      opt("House", "toggleBrand", data.hideBrand ? "Mostrar marca ManoYa" : "Ocultar marca ManoYa") +
      opt("SquarePlus", "addTopic", "Nueva sección") +
      "<hr>" +
      opt("Copy", "copyText", "Copiar todo el texto") +
      opt("FileDown", "export", "Exportar .txt") +
      "<hr>" +
      opt("Save", "backup", "Guardar respaldo .json", "", "Ctrl + S") +
      opt("FolderOpen", "import", "Abrir respaldo .json") +
      "<hr>" +
      opt("CircleHelp", "help", "Ayuda y atajos", "", "?") +
      opt("RotateCcw", "reset", "Restaurar pizarra inicial", "", "", "bad"),
  );
}
function siblings(n) {
  return data.nodes.filter((v) => (n.kind === "topic" ? v.kind === "topic" : isAnnotation(v)));
}
function rearrange(n, dir) {
  const rows = siblings(n),
    other = rows[rows.indexOf(n) + dir];
  if (!other) return;
  const i = data.nodes.indexOf(n),
    j = data.nodes.indexOf(other);
  checkpoint();
  [data.nodes[i], data.nodes[j]] = [other, n];
  persist();
  refresh(true);
  if (!doc.hidden) jumpDoc(n.id);
  toast("Orden actualizado en el documento y el TXT", true);
}
function nodeMenu(id, r) {
  const n = obj(id),
    attrs = `data-id="${id}"`;
  if (!n) return;
  const group = siblings(n),
    idx = group.indexOf(n);
  const ordering =
    idx < 0 || group.length < 2
      ? ""
      : '<hr><div class="cap">Orden del documento y TXT</div>' +
        (idx > 0 ? opt("ArrowUp", "earlier", "Subir", attrs) : "") +
        (idx < group.length - 1 ? opt("ArrowDown", "later", "Bajar", attrs) : "");
  showMenu(
    r,
    (n.kind === "image" ? "" : swatches(id, n.color) + "<hr>") +
      opt("PencilLine", "edit", "Editar", attrs) +
      (board.hidden
        ? opt("LayoutDashboard", "locate", "Ver en la pizarra", attrs)
        : opt("FileText", "showDoc", "Ver en el documento", attrs)) +
      (n.kind === "topic" || n.kind === "hub" ? opt("Plus", "newItem", "Añadir ficha", attrs) : "") +
      (board.hidden ? "" : opt("Spline", "startLink", "Conectar", attrs)) +
      (n.kind !== "hub" ? opt("Copy", "duplicate", "Duplicar", attrs, "Ctrl + D") + ordering : "") +
      "<hr>" +
      opt("Trash2", "remove", "Eliminar", attrs, "Supr", "bad"),
  );
}
function entryMenu(b, r) {
  const id = b.dataset.id,
    n = obj(b.dataset.parent),
    idx = n.items.findIndex((i) => i.id === id),
    attrs = `data-id="${id}" data-parent="${n.id}"`;
  showMenu(
    r,
    opt("PencilLine", "editBody", "Editar contenido", attrs) +
      (idx > 0 ? opt("ArrowUp", "upItem", "Subir ficha", attrs) : "") +
      (idx < n.items.length - 1 ? opt("ArrowDown", "downItem", "Bajar ficha", attrs) : "") +
      opt("FolderInput", "moveTo", "Mover a otra sección", attrs) +
      opt("SquareArrowOutUpRight", "freeItem", "Convertir en sección", attrs) +
      opt("Copy", "dupItem", "Duplicar ficha", attrs) +
      "<hr>" +
      opt("Trash2", "deleteItem", "Eliminar ficha", attrs, "", "bad"),
  );
}
function displayModal(title, html, cls = "") {
  if (modal.open) modal.close();
  hideMenu();
  modal.className = cls;
  modal.innerHTML = `<div class="modalTop"><h2>${esc(title)}</h2>${btn("X", "dismiss", "Cerrar")}</div>${html}`;
  modal.showModal();
}
function confirmBox(title, msg, ok, onYes, cancel = "Cancelar", danger = false) {
  displayModal(
    title,
    `<p>${esc(msg)}</p><div class="buttons"><button class="secondary" data-act="dismiss">${esc(cancel)}</button><button class="${danger ? "danger" : "primary"}" id="confirm">${esc(ok)}</button></div>`,
  );
  $("#confirm").onclick = () => {
    modal.close();
    onYes();
  };
}
function help() {
  displayModal(
    "Cómo usar la pizarra",
    `<p>Haz clic en una tarjeta para editar su contenido. Arrástrala para moverla y usa la esquina inferior derecha de la selección para cambiar su ancho. En Documento puedes editar las fichas y tablas. El menú de cada sección permite cambiar su orden en el documento y el TXT.</p><div class="shortcuts">${[
      ["Seleccionar · Mover lienzo", "V · H"],
      ["Nueva sección · Adhesivo · Texto", "B · N · T"],
      ["Conectar dos tarjetas", "C"],
      ["Figuras y recientes · Imagen", "G · I"],
      ["Pegar una captura", "Ctrl + V"],
      ["Eliminar selección · Editar texto", "Supr · Intro"],
      ["Lápiz · Borrador", "P · E"],
      ["Mover la vista", "Espacio + arrastrar"],
      ["Seleccionar varias tarjetas", "Mayús + arrastrar"],
      ["Ampliar o reducir", "Rueda del mouse"],
      ["Ajustar todo · Tamaño real", "F · 0"],
      ["Buscar · Duplicar", "Ctrl + F · Ctrl + D"],
      ["Deshacer · Rehacer", "Ctrl + Z · Ctrl + Y"],
      ["Guardar respaldo", "Ctrl + S"],
      ["Salir de una herramienta", "Esc"],
    ]
      .map((a) => `<span>${a[0]}</span><kbd>${a[1]}</kbd>`)
      .join(
        "",
      )}</div><p>El TXT incluye todas las fichas, notas, conexiones y descripciones de dibujos. Para editar la descripción, selecciona el trazo. El respaldo JSON conserva el diseño completo y se abre desde el menú del proyecto.</p><div class="buttons"><button class="primary" data-act="dismiss">Entendido</button></div>`,
    "help",
  );
}
function searchBox() {
  displayModal(
    "Buscar en el proyecto",
    `<label class="searchInput">${icon("Search")}<input id="searchTerm" type="search" placeholder="Buscar fichas, notas o conexiones…" autocomplete="off"></label><div id="results"></div>`,
    "searcher",
  );
  const field = $("#searchTerm"),
    results = $("#results"),
    norm = (v) =>
      v
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase("es");
  function go() {
    const term = norm(field.value.trim()),
      rows = [];
    function match(id, sub, title, txt, ico, k) {
      const pos = norm(txt).indexOf(term);
      if (term && pos < 0 && !norm(title).includes(term)) return;
      const start = Math.max(0, pos - 31);
      rows.push(
        `<button class="rowButton" style="${colors(k)}" data-act="result" data-id="${id}" data-sub="${sub}"><span class="groupIcon">${icon(ico)}</span><div><div class="truncate"><strong>${esc(title || "Sin título")}</strong></div>${txt ? `<small class="truncate">${esc((start ? "…" : "") + txt.slice(start, start + 140))}</small>` : ""}</div></button>`,
      );
    }
    for (const n of data.nodes) {
      match(n.id, "", nameOf(n), n.summary, n.icon, n.color);
      if (term) for (const i of n.items) match(n.id, i.id, nameOf(i), i.body, "FileText", n.color);
    }
    if (term)
      for (const s of [...data.edges, ...data.strokes])
        if (s.label)
          match(s.id, "", s.label, s.pts ? "Dibujo" : "Conexión", s.pts ? "Pencil" : "Spline", s.color);
    results.innerHTML = rows.length
      ? `<div class="cap">${term ? qty(rows.length, "resultado") : "Tarjetas"}</div>` + rows.join("")
      : "<p>No hay coincidencias. Prueba con otra palabra.</p>";
    results.scrollTop = 0;
  }
  field.oninput = go;
  field.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      $("button", results)?.click();
    }
  };
  go();
  field.focus();
}
function resetData(d) {
  if (untrusted) untrusted = false;
  checkpoint();
  data = d;
  closePanel();
  autoFit = true;
  focusedGroup = "";
  persist();
  changeView("board");
  fit();
  toast("Pizarra cargada", true);
}
$("#importer").onchange = async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  e.target.value = "";
  try {
    if (f.size > 64 * 1024 * 1024) throw new Error("Archivo demasiado grande.");
    const d = validate(JSON.parse((await f.text()).replace(/^\uFEFF/, "")));
    confirmBox(
      "Abrir respaldo",
      "Se cargará «" +
        d.title +
        "» con " +
        qty(d.nodes.length, "tarjeta") +
        ". Puedes volver a la versión anterior con Deshacer.",
      "Abrir respaldo",
      () => resetData(d),
    );
  } catch {
    toast("El archivo no es un respaldo JSON válido de ManoYa. Tu pizarra sigue intacta.");
  }
};
modal.addEventListener("click", (e) => {
  if (e.target === modal) {
    const b = modal.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
      modal.close();
  }
});
document.addEventListener("click", (ev) => {
  const f = ev.target.closest("[data-editbody]");
  if (f && !window.getSelection().toString()) {
    startBody(f);
    return;
  }
  const b = ev.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const { act: a, id, parent, sub } = b.dataset,
    o = get(id),
    n = obj(id),
    r = b.getBoundingClientRect(),
    attrs = `data-id="${id}"`;
  hideMenu();
  switch (a) {
    case "dismiss":
      modal.close();
      return;
    case "toggleBrand":
      checkpoint();
      data.hideBrand = !data.hideBrand;
      persist();
      refresh(true);
      return;
    case "project":
      projectMenu(r);
      return;
    case "board":
    case "document":
      if (!b.classList.contains("active")) changeView(a);
      return;
    case "locate":
      changeView("board", id);
      return;
    case "showDoc":
      changeView("document", id);
      return;
    case "jump":
      jumpDoc(id);
      return;
    case "result":
      modal.close();
      openEditor(id, sub);
      return;
    case "search":
      searchBox();
      return;
    case "nodeMenu":
      nodeMenu(id, r);
      return;
    case "edit":
      openEditor(id, "", true);
      return;
    case "done":
      closePanel();
      select([]);
      return;
    case "startLink":
      closePanel();
      setTool("link", id);
      return;
    case "duplicate":
      duplicate(id);
      return;
    case "earlier":
    case "later":
      rearrange(n, a === "earlier" ? -1 : 1);
      return;
    case "remove":
      removeObjects(id ? [id] : selected);
      return;
    case "newItem":
      newItem(id);
      return;
    case "entryMenu":
      entryMenu(b, r);
      return;
    case "editBody": {
      const el = $("#entry-" + id + " .entryContent");
      el.hidden = false;
      const p = $(".prose", el);
      if (p) startBody(p);
      return;
    }
    case "moveTo":
      showMenu(
        r,
        '<div class="cap">Mover a</div>' +
          data.nodes
            .filter((n) => ["topic", "hub"].includes(n.kind) && n.id !== parent)
            .map((n) =>
              opt(n.icon, "moveItem", nameOf(n), attrs + ` data-parent="${parent}" data-to="${n.id}"`),
            )
            .join(""),
      );
      return;
    case "moveItem":
    case "upItem":
    case "downItem":
    case "dupItem":
    case "freeItem":
    case "deleteItem":
      modifyItem(b, a);
      return;
    case "fold": {
      const el = $("#entry-" + id + " .entryContent");
      el.hidden = !el.hidden;
      $(".ic", b).classList.toggle("rotated", el.hidden);
      return;
    }
    case "hereTopic":
    case "hereSticky":
    case "hereText":
      addNode(a.slice(4).toLowerCase(), { x: +b.dataset.x, y: +b.dataset.y });
      return;
    case "addTopic":
      if (board.hidden) addNode("topic", { x: 0, y: 422 });
      else {
        closePanel();
        setTool("topic");
      }
      return;
    case "edgeStyle":
      showMenu(
        r,
        opt("MoveHorizontal", "style", "Línea", attrs + ' data-style="line"') +
          opt("ArrowRight", "style", "Flecha", attrs + ' data-style="arrow"') +
          opt("Ellipsis", "style", "Discontinua", attrs + ' data-style="dash"'),
      );
      return;
    case "palette":
      showMenu(r, swatches(id, o.color));
      return;
    case "symbols":
      showMenu(
        r,
        '<div class="cap">Ícono</div><div class="icons">' +
          icons
            .map((k) =>
              btn(
                k,
                "chooseIcon",
                "Elegir ícono " + k,
                attrs + ` data-symbol="${k}"`,
                o.icon === k ? "active" : "",
              ),
            )
            .join("") +
          "</div>",
      );
      return;
    case "toggleArt":
    case "clearSlogan":
    case "variant":
      checkpoint();
      if (a === "toggleArt") n.hideArt = !n.hideArt;
      if (a === "clearSlogan") n.summary = "";
      if (a === "variant") {
        n[n.kind === "sticky" ? "paper" : "shape"] = b.dataset.variant;
        remember(n);
      }
      persist();
      refresh(true);
      return;
    case "style":
    case "color":
    case "chooseIcon":
    case "tilt":
      checkpoint();
      if (a === "color") {
        o.color = b.dataset.color;
        if (n) for (const e of data.edges) if (e.b === id && obj(e.a).kind === "hub") e.color = o.color;
      }
      if (a === "style") o.style = b.dataset.style;
      if (a === "chooseIcon") o.icon = b.dataset.symbol;
      if (a === "tilt") n.tilt = n.tilt < 0 ? 0 : n.tilt === 0 ? 4 : -4;
      persist();
      refresh(true);
      return;
    case "pen":
    case "penThick":
    case "penThin":
      if (a === "pen") pen = b.dataset.color;
      else widthPen = clip(widthPen + (a === "penThin" ? -1 : 1), 1, 15);
      setTool("draw");
      return;
    case "undo":
      timeTravel(false);
      return;
    case "redo":
      timeTravel(true);
      return;
    case "in":
      zoom(cam.z * 1.2);
      return;
    case "out":
      zoom(cam.z / 1.2);
      return;
    case "fit":
      fit();
      return;
    case "zoom":
      showMenu(
        r,
        [50, 75, 100, 125, 150, 200]
          .map((v) => opt("ZoomIn", "setZoom", v + "%", `data-value="${v}"`))
          .join("") +
          "<hr>" +
          opt("Maximize", "fit", "Ajustar todo", "", "F"),
      );
      return;
    case "setZoom":
      zoom(parseInt(b.dataset.value) / 100);
      return;
    case "minimap":
      mini.hidden = !mini.hidden;
      b.classList.toggle("active", !mini.hidden);
      mapDraw();
      return;
    case "hideGuide":
      $("#guide").hidden = true;
      guide = false;
      return;
    case "help":
      help();
      return;
    case "export":
      download("txt");
      return;
    case "copyText":
      copyText();
      return;
    case "backup":
      download("json");
      return;
    case "import":
      $("#importer").click();
      return;
    case "saveInfo":
      confirmBox(
        failed ? "Guardado pendiente" : "Guardado automático",
        (failed
          ? "No se han podido guardar los últimos cambios. Crea una copia JSON antes de salir."
          : native
            ? "Tus cambios se guardan en este equipo, en la carpeta local de ManoYa."
            : "Los cambios se guardan en este navegador. Si mueves el HTML, cambias de navegador o borras sus datos, es posible que necesites un respaldo.") +
          "\n\nEl menú junto al nombre de la pizarra permite abrir y guardar respaldos.",
        "Guardar respaldo",
        () => download("json"),
        "Cerrar",
      );
      return;
    case "reset":
      confirmBox(
        "Restaurar la pizarra inicial",
        "Se recuperará el contenido de partida de ManoYa. Tu pizarra actual se reemplazará. Puedes deshacer esta acción durante la sesión.",
        "Restaurar",
        () => resetData(copy(SEED)),
        "Cancelar",
        true,
      );
      return;
    case "rename": {
      displayModal(
        "Nombre de la pizarra",
        `<form><input class="prompt" value="${esc(data.title)}" aria-label="Nombre de la pizarra" required><div class="buttons"><button type="button" class="secondary" data-act="dismiss">Cancelar</button><button class="primary" type="submit">Guardar</button></div></form>`,
      );
      const input = $("input", modal);
      input.select();
      $("form", modal).onsubmit = (e) => {
        e.preventDefault();
        if (!input.value.trim()) return;
        checkpoint();
        data.title = input.value.trim();
        modal.close();
        refresh(true);
        persist();
      };
      return;
    }
  }
});
$$("i[data-i]").forEach((el) => (el.outerHTML = icon(el.dataset.i)));
initTools();
if (native) {
  const host = window.chrome.webview;
  host.addEventListener("message", (ev) => {
    const m = String(ev.data);
    if (m.startsWith("load:") && !booted) {
      loadData(m.slice(5));
      return;
    }
    if (m.startsWith("ok:") || m.startsWith("error:")) {
      if (+m.split(":")[1] === ioSeq) saved(m.startsWith("ok:"));
      return;
    }
    if (m === "close") {
      if (drag && ["stroke", "node", "resize"].includes(drag.type)) persist();
      host.postMessage("closed:" + (failed || untrusted ? "error" : "ok"));
      return;
    }
    if (m === "copied") toast("Proyecto copiado al portapapeles.");
    if (m === "txt-saved") toast("Se guardó todo el proyecto en un TXT.");
    if (m === "json-saved") toast("Respaldo guardado.");
    if (m === "export-error") toast("No fue posible guardar. Prueba otra ubicación.");
    if (m === "copy-error") toast("No se pudo copiar. Usa «Exportar .txt».");
  });
  host.postMessage("get");
} else {
  let raw = "";
  try {
    raw = localStorage.getItem(KEY) || "";
  } catch {
    failed = true;
  }
  loadData(raw);
  window.addEventListener("beforeunload", (e) => {
    if (failed) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
  window.addEventListener("storage", (e) => {
    if (e.key === KEY && e.newValue && e.newValue !== JSON.stringify(data)) {
      try {
        const v = validate(JSON.parse(e.newValue));
        confirmBox(
          "Pizarra editada en otra ventana",
          "Abrir esos cambios sustituirá el contenido de esta ventana. Guarda un respaldo si deseas conservar ambas versiones.",
          "Abrir cambios",
          () => resetData(v),
          "Conservar esta versión",
        );
      } catch {}
    }
  });
}
