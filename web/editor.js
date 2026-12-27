"use strict";
// Las dos vistas editan los mismos nodos. La prosa se transforma en un campo de texto al seleccionarla.
function field(o, key, label, cls = "", kind = "node") {
  return `<textarea rows="1" class="field ${cls}" aria-label="${esc(label)}" spellcheck="true" data-field="${key}" data-entity="${kind}" data-id="${o.id}" placeholder="${esc(label)}">${esc(o[key])}</textarea>`;
}
function prose(text) {
  if (text === "") return "Haz clic para escribir…";
  return text
    .split(/\n[ \t]*\n/)
    .map((s) => {
      const ls = s.split("\n");
      if (ls.length >= 2 && ls.every((l) => l.includes("|")) && ls[0].split("|").length <= 8) {
        return `<table class="block">${ls
          .map((line, i) => {
            const c = i ? "td" : "th";
            return (
              "<tr>" +
              line
                .replace(/^\||\|$/g, "")
                .split("|")
                .map((t) => `<${c}>${esc(t.trim())}</${c}>`)
                .join("") +
              "</tr>"
            );
          })
          .join("")}</table>`;
      }
      if (ls.every((l) => /^[•*-] /.test(l)))
        return (
          '<ul class="block">' + ls.map((l) => "<li>" + esc(l.slice(2)) + "</li>").join("") + "</ul>"
        );
      return '<div class="block">' + esc(s) + "</div>";
    })
    .join("");
}
function entry(i, parent) {
  const attrs = `data-id="${i.id}" data-parent="${parent}"`;
  return `<section class="entry" id="entry-${i.id}">
 <div class="entryHeading">${btn("ChevronDown", "fold", "Mostrar u ocultar la ficha", attrs)}${field(i, "title", "Título de la ficha", "itemTitle", "item")}${btn("Ellipsis", "entryMenu", "Opciones de la ficha", attrs)}</div>
 <div class="entryContent"><div tabindex="0" role="button" aria-label="Editar contenido de ${esc(nameOf(i))}" class="prose ${i.body ? "" : "empty"}" data-editbody="${i.id}">${prose(i.body)}</div></div></section>`;
}
function section(n, isDoc = false) {
  const attrs = `data-id="${n.id}"`,
    isGroup = n.kind === "hub" || n.kind === "topic",
    title = isGroup
      ? "Título de la sección"
      : n.kind === "sticky"
        ? "Nota adhesiva"
        : n.kind === "shape"
          ? shapes[n.shape]
          : n.kind === "image"
            ? "Descripción de la imagen"
            : "Texto libre";
  let head = `<div class="sectionHead"><button class="groupIcon" data-act="symbols" title="Elegir ícono" aria-label="Elegir ícono" ${attrs}>${icon(n.icon)}</button>${isGroup ? field(n, "title", n.kind === "hub" ? "Nombre del proyecto" : title, "nodeTitle") : `<strong style="margin-top:8px">${title}</strong>`}${btn("Ellipsis", "nodeMenu", "Opciones de la tarjeta", attrs)}</div>`;
  head += isGroup
    ? field(n, "summary", n.kind === "hub" ? "Eslogan" : "Resumen de la sección", "nodeCaption")
    : field(n, "title", title, "bigEdit");
  if (n.kind === "image") {
    if (isDoc) head += `<img class="docImage" src="${esc(n.src)}" alt="${esc(n.title)}">`;
  } else if (!isDoc)
    head += `<div class="sectionTools">${swatches(n.id, n.color)}${n.kind === "sticky" ? `<button class="extra" data-act="tilt" ${attrs}>${icon("RotateCw")} Girar</button>` : ""}</div>`;
  if (n.kind === "hub")
    head += `<div class="sectionTools">
    <button class="extra" data-act="toggleArt" ${attrs}>${icon("House")}${n.hideArt ? "Mostrar logo" : "Quitar logo"}</button>
    <button class="extra" data-act="clearSlogan" ${attrs}>${icon("Trash2")} Quitar eslogan</button></div>`;
  if (n.kind === "sticky" || n.kind === "shape") {
    const options = n.kind === "sticky" ? papers : shapes;
    head += `<div class="variantOptions">${Object.entries(options)
      .map(
        ([value, label]) =>
          `<button ${attrs} data-act="variant" data-variant="${value}" aria-pressed="${value === (n.shape || n.paper || "tape")}">${label}</button>`,
      )
      .join("")}</div>`;
  }
  let list = "";
  if (isGroup && !(isDoc && n.kind === "hub" && !n.items.length)) {
    list = `<div class="noteTop"><span class="cap">${qty(n.items.length, "ficha")}</span><button data-act="newItem" ${attrs}>${icon("Plus")} Añadir ficha</button></div>`;
    if (!n.items.length && !isDoc)
      list +=
        '<p class="noteHelp">Añade fichas para desarrollar los detalles de esta sección. Haz clic en cualquier texto para editarlo.</p>';
    list += n.items.map((i) => entry(i, n.id)).join("");
    if (n.items.length)
      list += `<button data-act="newItem" ${attrs} class="addItem">${icon("Plus")} Añadir ficha</button>`;
  }
  return `<div id="section-${n.id}" class="section" style="${colors(n.color)}">${head}${list}</div>`;
}
function relatedSection(o) {
  let e = edge(o.id);
  return `<div class="section" id="section-${o.id}" style="${colors(o.color)}"><div class="tagbox">${e ? esc(nameOf(obj(e.a))) + icon(e.style === "arrow" ? "ArrowRight" : "MoveHorizontal") + esc(nameOf(obj(e.b))) : icon("Pencil") + "Trazo a mano alzada"}</div>${field(o, "label", e ? "Nombre de la conexión" : "Descripción del dibujo", "nodeCaption")}
 <div class="sectionTools">${swatches(o.id, o.color)}${e ? `<button class="extra" data-act="edgeStyle" data-id="${o.id}">${icon("Spline")} Tipo de línea</button>` : ""}</div></div>`;
}
function fixSize(el) {
  el.style.height = "auto";
  el.style.height = el.scrollHeight + 2 + "px";
}
function sizes(base) {
  $$("textarea.field", base).forEach(fixSize);
}
function refresh(keep = false) {
  $("#boardName").textContent = data.title;
  $(".brand").hidden = $(".brandvr").hidden = data.hideBrand === true;
  document.title = (hub()?.title ? nameOf(hub()) + " • " : "") + data.title;
  if (board.hidden) {
    renderDoc(keep);
    return;
  }
  renderBoard();
  if (active && get(active)) renderPanel(keep);
}
function closePanel() {
  if (panel.hidden) return;
  panel.hidden = true;
  panel.innerHTML = "";
  active = "";
  board.classList.remove("panelOpen");
  bar.hidden = true;
  if (autoFit) fit();
}
function renderPanel(keep = false) {
  const o = get(active);
  if (!o) return;
  const y = keep ? $(".scroller", panel)?.scrollTop || 0 : 0;
  const n = obj(active),
    name = n
      ? n.kind === "hub"
        ? "Proyecto"
        : n.kind === "topic"
          ? "Sección"
          : n.kind === "sticky"
            ? "Nota adhesiva"
            : n.kind === "shape"
              ? "Figura"
              : n.kind === "image"
                ? "Imagen"
                : "Texto"
      : edge(active)
        ? "Conexión"
        : "Dibujo";
  panel.innerHTML = `<div class="panelTop"><strong>${icon("PencilLine")} Editar · ${name}</strong>${n ? btn("FileText", "showDoc", "Ver en el documento", `data-id="${active}"`) : ""}${btn("X", "done", "Cerrar (Esc)")}</div>
 <div class="scroller"><div class="panelBody">${n ? section(n) : relatedSection(o)}</div></div>
 <div class="panelEnd">${btn("Trash2", "remove", "Eliminar (Supr)", `data-id="${active}"`, "bad")}${n ? `<button class="secondary" data-act="startLink" data-id="${active}">${icon("Spline")} Conectar</button>` : ""}<button class="primary" data-act="done">${icon("Check")} Listo</button></div>`;
  sizes(panel);
  $(".scroller", panel).scrollTop = y;
}
function focusItem(iid, edit = false) {
  const el = $("#entry-" + iid);
  if (!el) return;
  const base = el.closest(".scroller") || pages;
  const diff = el.getBoundingClientRect().top - base.getBoundingClientRect().top;
  base.scrollTop += diff - 20;
  if (edit) {
    const f = $(".itemTitle", el);
    f.focus({ preventScroll: true });
    f.select();
  } else if (el.animate)
    el.animate([{ boxShadow: "0 0 0 3px #b9a4fa" }, { boxShadow: "0 0 0 3px #b9a4fa00" }], {
      duration: 1400,
    });
}
function openEditor(id, sub = "", focus = false) {
  const n = obj(id);
  if (!get(id)) return;
  if (board.hidden) {
    if (!$("#section-" + id)) renderDoc(true);
    jumpDoc(id);
    if (sub) focusItem(sub, focus);
    else if (focus) focusField(id);
    return;
  }
  setTool("select");
  active = id;
  selected = [id];
  panel.hidden = false;
  board.classList.add("panelOpen");
  renderPanel();
  select([id]);
  if (autoFit && fwidth() >= 680) fit();
  else if (n && fwidth() > 240) {
    const sx = n.x * cam.z + cam.x,
      sy = n.y * cam.z + cam.y,
      box = size(n),
      dx = (box.w * cam.z) / 2,
      dy = (box.h * cam.z) / 2;
    if (sx < dx + 60 || sx > fwidth() - dx - 12 || sy < dy || sy > view.clientHeight - dy) {
      cam.x = center().x - n.x * cam.z;
      cam.y = center().y - n.y * cam.z;
      camera();
    }
  }
  if (sub) focusItem(sub, focus);
  else if (focus) focusField(id);
}
function focusField(id) {
  const el = $("#section-" + id + " textarea");
  if (el) {
    el.focus({ preventScroll: true });
    el.select();
  }
}
function renderDoc(keep = false) {
  const y = keep ? pages.scrollTop : 0;
  const ordered = [
    ...data.nodes.filter((n) => n.kind === "hub"),
    ...data.nodes.filter(isAnnotation),
    ...data.nodes.filter((n) => n.kind === "topic"),
  ];
  $("#outline").innerHTML =
    '<div class="cap">Contenido</div>' +
    ordered
      .map(
        (n) =>
          `<button class="rowButton" data-act="jump" data-id="${n.id}" style="${colors(n.color)}">${icon(n.icon)}<span class="truncate">${esc(nameOf(n))}</span>${n.items.length ? `<small>${n.items.length}</small>` : ""}</button>`,
      )
      .join("") +
    (data.edges.length + data.strokes.length
      ? `<button class="rowButton" data-act="jump" data-id="relations">${icon("Spline")} Conexiones y dibujos</button>`
      : "") +
    `<hr><button class="rowButton" data-act="addTopic">${icon("Plus")} Nueva sección</button><div class="spacer"></div><button class="secondary" data-act="copyText">${icon("Copy")} Copiar todo el texto</button><div class="history" style="display:flex;justify-content:center">${btn("Undo2", "undo", "Deshacer")}${btn("Redo2", "redo", "Rehacer")}</div>`;
  const rel =
    data.edges.length + data.strokes.length
      ? `<div id="section-relations" class="section"><h2>Conexiones y dibujos</h2><p class="noteHelp">Escribe una descripción para incluirla en el TXT.</p>${[...data.edges, ...data.strokes].map(relatedSection).join("")}</div>`
      : "";
  pages.innerHTML = `<div class="sheet">${ordered.map((n) => section(n, true)).join("")}${rel}</div>`;
  sizes(pages);
  pages.scrollTop = y;
  syncUndo();
  docScroll();
}
function docScroll() {
  if (doc.hidden) return;
  let k = hub()?.id || "";
  const threshold = pages.getBoundingClientRect().top + Math.min(155, pages.clientHeight * 0.24);
  for (const el of $$(".sheet>.section"))
    if (el.getBoundingClientRect().top < threshold) k = el.id.slice(8);
  if (pages.scrollHeight - pages.scrollTop - pages.clientHeight < 3)
    k = $$(".sheet>.section").at(-1)?.id.slice(8);
  $$("#outline [data-act=jump]").forEach((b) => b.classList.toggle("active", b.dataset.id === k));
  focusedGroup = k;
}
pages.onscroll = docScroll;
function jumpDoc(id) {
  const el = $("#section-" + id);
  if (!el) return;
  pages.scrollTop += el.getBoundingClientRect().top - pages.getBoundingClientRect().top - 24;
  if (edge(id) || stroke(id)) focusField(id);
  docScroll();
}
function changeView(which, id = "") {
  const onDoc = which === "document";
  closePanel();
  setTool("select");
  select([]);
  board.hidden = onDoc;
  doc.hidden = !onDoc;
  $$(".tabs button").forEach((b) => {
    b.classList.toggle("active", b.dataset.act === which);
    b.setAttribute("aria-pressed", b.dataset.act === which);
  });
  if (onDoc) {
    cards.replaceChildren();
    renderDoc();
    if (id || focusedGroup) jumpDoc(id || focusedGroup);
  } else {
    pages.replaceChildren();
    $("#outline").replaceChildren();
    renderBoard();
    if (autoFit) fit();
    if (id) {
      const n = obj(id);
      if (n) {
        cam.x = center().x - n.x * cam.z;
        cam.y = center().y - n.y * cam.z;
        autoFit = false;
        select([id]);
        camera();
      }
    }
  }
}
function startBody(el) {
  const i = item(el.dataset.editbody);
  if (!i) return;
  const c = el.parentElement;
  c.innerHTML = field(i, "body", "Contenido de la ficha", "itemBody", "item");
  const ta = $("textarea", c);
  fixSize(ta);
  ta.focus({ preventScroll: true });
  ta.setSelectionRange(0, 0);
  if (i.body.includes(" | "))
    c.insertAdjacentHTML(
      "beforeend",
      '<p class="noteHelp">Separa las columnas con | y las filas con un salto de línea. Al salir verás la tabla.</p>',
    );
}
document.addEventListener("input", (e) => {
  const f = e.target;
  if (!f.matches(".field")) return;
  const o = f.dataset.entity === "item" ? item(f.dataset.id) : get(f.dataset.id);
  if (!o) return;
  checkpoint(f);
  o[f.dataset.field] = f.value;
  if (o.kind === "hub" && !board.hidden)
    document.title = (o.title ? nameOf(o) + " • " : "") + data.title;
  fixSize(f);
  persist();
  if (obj(o.id)) {
    if (!board.hidden) {
      renderNode(o);
      drawLines();
      mapDraw();
    } else {
      const label = $('#outline [data-id="' + o.id + '"] .truncate');
      if (label) label.textContent = nameOf(o);
    }
  } else if (edge(o.id) && !board.hidden) drawLines();
});
document.addEventListener("focusout", (e) => {
  const f = e.target;
  if (!f.matches("textarea")) return;
  prevField = null;
  if (f.classList.contains("itemBody")) {
    const i = item(f.dataset.id),
      c = f.closest(".entryContent");
    if (i && c)
      c.innerHTML = `<div tabindex="0" role="button" aria-label="Editar contenido de ${esc(nameOf(i))}" class="prose ${i.body ? "" : "empty"}" data-editbody="${i.id}">${prose(i.body)}</div>`;
  }
});
function newItem(id) {
  const n = obj(id);
  if (!n) return;
  const entry = { id: uid(), title: "", body: "" };
  checkpoint();
  n.items.push(entry);
  persist();
  refresh(true);
  openEditor(id, entry.id, true);
}
function modifyItem(b, action) {
  const n = obj(b.dataset.parent),
    i = item(b.dataset.id);
  if (!n || !i) return;
  const idx = n.items.indexOf(i),
    to = obj(b.dataset.to);
  let find = i.id;
  if (action === "freeItem") {
    checkpoint();
    n.items.splice(idx, 1);
    const f = {
      id: uid(),
      kind: "topic",
      x: n.x,
      y: n.y + 234,
      w: 326,
      color: n.color,
      icon: "Layers",
      title: i.title || "Nueva sección",
      summary: "",
      items: [i],
    };
    spaceFor(f);
    data.nodes.push(f);
    data.edges.push(makeLink(n.id, f.id));
    persist();
    refresh();
    openEditor(f.id);
    return;
  }
  checkpoint();
  if (action === "deleteItem") {
    n.items.splice(idx, 1);
    find = null;
  }
  if (action === "dupItem") {
    const a = { ...i, id: uid() };
    n.items.splice(idx + 1, 0, a);
    find = a.id;
  }
  if (action === "upItem" || action === "downItem") {
    n.items.splice(idx, 1);
    n.items.splice(idx + (action === "upItem" ? -1 : 1), 0, i);
  }
  if (action === "moveItem" && to) {
    n.items.splice(idx, 1);
    to.items.push(i);
  }
  persist();
  refresh(true);
  if (to) openEditor(to.id, i.id);
  else if (find) focusItem(find);
  else toast("Ficha eliminada", true);
}
