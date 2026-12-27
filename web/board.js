"use strict";
// Lienzo y conectores. Cada nodo se posiciona por su centro en el espacio de trabajo.
function nodeHTML(n) {
  let inner = "",
    more = btn("Ellipsis", "nodeMenu", "Opciones de " + nameOf(n), `data-id="${n.id}"`, "nodeMore");
  if (n.kind === "topic") {
    inner = `<div class="nodeHead">${tile(n)}<h2>${esc(n.title || "Sin título")}</h2>${more}</div><p>${esc(n.summary)}</p><div class="tail">${icon("Files")}${qty(n.items.length, "ficha")}${icon("ArrowUpRight")}</div>`;
  } else if (n.kind === "hub") {
    inner =
      (n.hideArt ? "" : $("#art").innerHTML) +
      `<h1>${esc(n.title)}<svg class="swoosh" viewBox="0 0 160 13" fill="none" preserveAspectRatio="none" aria-hidden="true"><path d="M4 9Q73 -1 155 7Q95 5 31 11" stroke="#ffdc63" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg></h1><p>${esc(n.summary)}</p>`;
  } else if (n.kind === "sticky") {
    inner = `<span class="tape"></span><span class="words">${esc(n.title || "Escribe aquí")}${n.title.length < 42 ? '<svg class="scribble" viewBox="0 0 80 10" aria-hidden="true"><path d="M3 7Q32 2 76 5M22 9Q51 5 68 7" fill="none" stroke="#ed9d44" stroke-width="2.7" stroke-linecap="round"/></svg>' : ""}</span>`;
  } else if (n.kind === "shape") {
    inner = `<span class="shapeLabel">${esc(n.title || "Escribe aquí")}</span>`;
  } else if (n.kind === "image") {
    inner = `<img src="${esc(n.src)}" alt="${esc(n.title)}" draggable="false" style="aspect-ratio:${n.ratio}">`;
  } else inner = esc(n.title || "Texto");
  return `<div class="card">${inner}</div><div class="resize" title="Arrastra para cambiar el ancho"></div>`;
}
function fitLabel(el) {
  const label = $(".shapeLabel", el);
  if (!label) return;
  // Priorizar palabras completas antes de partir un término que no quepa.
  label.style.overflowWrap = "normal";
  let low = 6,
    high = Math.min(42, Math.round(el.offsetWidth / 8));
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    label.style.fontSize = mid + "px";
    if (label.scrollHeight > label.clientHeight || label.scrollWidth > label.clientWidth)
      high = mid - 1;
    else low = mid;
  }
  label.style.overflowWrap = "anywhere";
  label.style.fontSize = low + "px";
}
function positionNode(n, el) {
  el.style.left = n.x + "px";
  el.style.top = n.y + "px";
  el.style.width = n.w + "px";
}
function renderNode(n) {
  let el = nodeEl(n.id);
  if (!el) {
    el = document.createElement("article");
    el.id = "node-" + n.id;
    el.dataset.id = n.id;
    el.tabIndex = 0;
    cards.append(el);
  }
  el.className =
    "node " +
    n.kind +
    (n.title.length > 50 ? " long" : "") +
    (selected.includes(n.id) ? " selected" : "") +
    (linkStart === n.id ? " pending" : "");
  el.style.cssText = colors(n.color) + ";--tilt:" + (n.tilt || 0) + "deg";
  positionNode(n, el);
  if (n.kind === "sticky") el.dataset.paper = n.paper || "tape";
  if (n.kind === "shape") el.dataset.shape = n.shape;
  el.innerHTML = nodeHTML(n);
  if (n.kind === "shape") fitLabel(el);
  if (n.kind === "hub" && !n.title) $("h1", el).hidden = true;
  el.setAttribute("aria-label", "Editar " + nameOf(n));
}
function renderBoard() {
  cards.replaceChildren();
  data.nodes.forEach(renderNode);
  drawLines();
  drawInk();
  camera();
}
function size(n) {
  const el = nodeEl(n.id);
  return { w: n.w, h: el?.offsetHeight || 160 };
}
function bounds() {
  let x1 = Infinity,
    x2 = -Infinity,
    y1 = Infinity,
    y2 = -Infinity;
  function add(x, y) {
    x1 = Math.min(x1, x);
    x2 = Math.max(x2, x);
    y1 = Math.min(y1, y);
    y2 = Math.max(y2, y);
  }
  for (const n of data.nodes) {
    const { w, h } = size(n),
      m = n.tilt ? 10 : 0;
    add(
      n.x - w / 2 - m,
      n.y - h / 2 - (n.kind === "hub" && !n.hideArt ? 131 : n.kind === "sticky" ? 18 : 0) - m,
    );
    add(n.x + w / 2 + m, n.y + h / 2 + m);
  }
  for (const s of data.strokes) for (const p of s.pts) add(...p);
  if (x1 === Infinity) {
    add(-320, -210);
    add(320, 210);
  }
  if (x1 === x2) {
    x1--;
    x2++;
  }
  if (y1 === y2) {
    y1--;
    y2++;
  }
  return { x1, x2, y1, y2, w: x2 - x1, h: y2 - y1, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2 };
}
// Elegir los lados de anclaje a partir de las dimensiones de las dos tarjetas.
function port(a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    A = size(a),
    B = size(b),
    hor = Math.abs(dx) > (A.w + B.w) * 0.39 || Math.abs(dx) > 1.45 * Math.abs(dy);
  const x = hor ? Math.sign(dx) || 1 : 0,
    y = hor ? 0 : Math.sign(dy) || 1;
  const off = (n, h) => (n.kind === "hub" ? clip(dy * 0.24, -h * 0.31, h * 0.31) : 0);
  let x1 = a.x + (x * A.w) / 2,
    x2 = b.x - (x * B.w) / 2,
    y1 = a.y + (y * A.h) / 2 + (hor ? off(a, A.h) : 0),
    y2 = b.y - (y * B.h) / 2 - (hor ? off(b, B.h) : 0);
  const m = hor ? Math.max(46, Math.abs(x2 - x1) * 0.58) : Math.max(36, Math.abs(y2 - y1) * 0.58);
  return {
    x1,
    x2,
    y1,
    y2,
    x,
    y,
    path: `M ${x1} ${y1} C ${x1 + x * m} ${y1 + y * m},${x2 - x * m} ${y2 - y * m},${x2} ${y2}`,
  };
}
function drawLines() {
  let out = "";
  for (const e of data.edges) {
    const a = obj(e.a),
      b = obj(e.b);
    if (!a || !b) continue;
    const { x, y, x1, y1, x2, y2, path } = port(a, b);
    const sel = selected.includes(e.id),
      color = sel ? "#6243e2" : palette[e.color][5];
    const label = flat(e.label),
      len = Math.min(24, label.length);
    out += `<g data-edge="${e.id}"><path class="edge-hit" d="${path}" fill="none" stroke="transparent" stroke-width="18"/><g pointer-events="none" stroke="${color}" stroke-width="${sel ? 4 : 2.8}" fill="none" stroke-linecap="round">
  <path d="${path}" ${e.style === "dash" ? 'stroke-dasharray="7 6"' : ""}/>
  ${a.kind !== "hub" ? `<circle cx="${x1 - 5 * x}" cy="${y1 - 5 * y}" r="4" fill="white"/>` : ""}
  ${e.style === "arrow" ? `<path d="M${x2 - 11 * x - 6 * y} ${y2 - 11 * y - 6 * x} L${x2 - x} ${y2 - y} L${x2 - 11 * x + 6 * y} ${y2 - 11 * y + 6 * x}" stroke-linejoin="round"/>` : `<circle cx="${x2 - 5 * x}" cy="${y2 - 5 * y}" r="4.6" fill="white"/>`}</g>
  ${len ? `<g class="edge-text" transform="translate(${(x1 + x2) / 2} ${(y1 + y2) / 2})"><rect x="-${len * 4 + 9}" y="-12" width="${len * 8 + 18}" height="24" stroke="${color}" fill="white" rx="8"/><text text-anchor="middle" fill="#48465a" font-size="13" dy="4">${esc(label.slice(0, len) + (label.length > len ? "…" : ""))}</text></g>` : ""}</g>`;
  }
  lines.innerHTML =
    out +
    '<path id="wirePreview" stroke="#8460e7" stroke-width="2.8" stroke-dasharray="6 5" fill="none" pointer-events="none"/>';
}
function penPath(pts) {
  if (pts.length === 1) return "M" + pts[0].join(" ") + "h.1";
  let v = "M" + pts[0].join(" ");
  for (let i = 1; i < pts.length - 1; i++)
    v +=
      "Q" +
      pts[i].join(" ") +
      " " +
      (pts[i][0] + pts[i + 1][0]) / 2 +
      " " +
      (pts[i][1] + pts[i + 1][1]) / 2;
  return v + "L" + pts.at(-1).join(" ");
}
function drawInk() {
  ink.innerHTML = data.strokes
    .map((s) => {
      const d = penPath(s.pts);
      return `<g data-stroke="${s.id}" fill="none" stroke-linecap="round" stroke-linejoin="round"><path class="ink-hit" d="${d}" stroke="transparent" stroke-width="${s.width + 12}"/>${selected.includes(s.id) ? `<path d="${d}" stroke="#8866e877" stroke-width="${s.width + 7}"/>` : ""}<path d="${d}" stroke="${palette[s.color][4]}" stroke-width="${s.width}"/></g>`;
    })
    .join("");
}
function fwidth() {
  return view.clientWidth - (panel.hidden ? 0 : panel.offsetWidth);
}
function center() {
  return { x: Math.max(fwidth(), 200) / 2, y: view.clientHeight / 2 };
}
function toWorld(p) {
  return { x: (p.x - cam.x) / cam.z, y: (p.y - cam.y) / cam.z };
}
function local(ev) {
  return { x: ev.clientX, y: ev.clientY - view.getBoundingClientRect().top };
}
function camera() {
  world.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.z})`;
  let step = 22 * cam.z;
  while (step < 14) step *= 2;
  while (step > 32) step /= 2;
  view.style.backgroundPosition = `${cam.x - step / 2}px ${cam.y - step / 2}px`;
  view.style.backgroundSize = step + "px " + step + "px";
  $("#zoom").textContent = Math.round(cam.z * 100) + "%";
  renderBar();
  mapDraw();
}
function fit() {
  if (board.hidden) return;
  const r = bounds(),
    w = fwidth(),
    h = view.clientHeight,
    small = w < 760,
    margin = small ? 70 : 154;
  let z = Math.max(
    0.025,
    Math.min((Math.max(w, 250) - margin) / r.w, (h - (small ? 100 : 132)) / r.h, 1.22),
  );
  if (z >= 1 && z < 1.12) z = 1;

  cam = { x: (w + (small ? 29 : 45)) / 2 - r.cx * z, y: (h - 42) / 2 - r.cy * z, z };
  autoFit = true;
  camera();
}
function zoom(z, p = center()) {
  const w = toWorld(p);
  cam.z = clip(z, 0.025, 3);
  cam.x = p.x - w.x * cam.z;
  cam.y = p.y - w.y * cam.z;
  autoFit = false;
  camera();
}
function mapDraw() {
  if (mini.hidden || board.hidden) return;
  const c = mini.getContext("2d"),
    r = bounds(),
    w = mini.width,
    h = mini.height,
    m = Math.min((w - 42) / r.w, (h - 42) / r.h);
  const x = w / 2 - r.cx * m,
    y = h / 2 - r.cy * m;
  miniInfo = { x, y, m };
  c.clearRect(0, 0, w, h);
  c.save();
  c.translate(x, y);
  c.scale(m, m);
  c.lineWidth = 3 / m;
  for (const e of data.edges) {
    const a = obj(e.a),
      b = obj(e.b);
    c.strokeStyle = palette[e.color][5];
    c.stroke(new Path2D(port(a, b).path));
  }
  for (const n of data.nodes) {
    const v = size(n);
    c.fillStyle = palette[n.color][n.kind === "hub" ? 4 : 3];
    c.fillRect(n.x - v.w / 2, n.y - v.h / 2, v.w, v.h);
  }
  for (const s of data.strokes) {
    c.strokeStyle = palette[s.color][4];
    c.stroke(new Path2D(penPath(s.pts)));
  }
  c.lineWidth = 2.4 / m;
  c.strokeStyle = "#6945dc";
  c.fillStyle = "#785bee0c";
  const box = [-cam.x / cam.z, -cam.y / cam.z, fwidth() / cam.z, view.clientHeight / cam.z];
  c.fillRect(...box);
  c.strokeRect(...box);
  c.restore();
}
function mapJump(e) {
  const { x, y, m } = miniInfo,
    r = mini.getBoundingClientRect(),
    cx = ((e.clientX - r.left) * 2 - x) / m,
    cy = ((e.clientY - r.top) * 2 - y) / m;
  cam.x = center().x - cx * cam.z;
  cam.y = center().y - cy * cam.z;
  autoFit = false;
  camera();
}
mini.onpointerdown = (e) => {
  mini.setPointerCapture(e.pointerId);
  mapJump(e);
};
mini.onpointermove = (e) => {
  if (mini.hasPointerCapture(e.pointerId)) mapJump(e);
};
function select(ids) {
  selected = ids.filter(get);
  $$(".node").forEach((el) => {
    el.classList.toggle("selected", selected.includes(el.dataset.id));
    el.classList.toggle("pending", el.dataset.id === linkStart);
  });
  drawLines();
  drawInk();
  renderBar();
}
function renderBar() {
  bar.hidden = true;
  if (!selected.length || !panel.hidden || drag || currentTool !== "select" || board.hidden) return;
  let x, y;
  const id = selected[0],
    n = obj(id),
    s = stroke(id),
    e = edge(id);
  let body = btn("PencilLine", "edit", "Editar", `data-id="${id}"`);
  if (!get(id)) return;
  if (n) {
    const box = size(n);
    x = n.x;
    y = n.y - box.h / 2;
    body +=
      (n.kind === "image" ? "" : btn("Palette", "palette", "Cambiar color", `data-id="${id}"`)) +
      btn("Spline", "startLink", "Conectar", `data-id="${id}"`);
    if (n.kind !== "hub") body += btn("Copy", "duplicate", "Duplicar (Ctrl + D)", `data-id="${id}"`);
  } else if (e) {
    const p = port(obj(e.a), obj(e.b));
    x = (p.x1 + p.x2) / 2;
    y = (p.y1 + p.y2) / 2;
    body += btn("ArrowRight", "edgeStyle", "Tipo de línea", `data-id="${id}"`);
  } else if (s) {
    x = s.pts[0][0];
    y = s.pts[0][1];
  }
  if (selected.length === 1 && !n)
    body += btn("Palette", "palette", "Cambiar color", `data-id="${id}"`);
  if (selected.length > 1) body = "";
  body +=
    (body ? '<span class="vr"></span>' : "") + btn("Trash2", "remove", "Eliminar selección", "", "bad");
  bar.innerHTML = body;
  bar.hidden = false;
  x = x * cam.z + cam.x;
  y = y * cam.z + cam.y;
  if (x < -50 || x > view.clientWidth + 50 || y > view.clientHeight + 100) {
    bar.hidden = true;
    return;
  }
  bar.style.left = clip(x - bar.offsetWidth / 2, 8, view.clientWidth - bar.offsetWidth - 8) + "px";
  bar.style.top = clip(y - bar.offsetHeight - 15, 5, view.clientHeight - 55) + "px";
}
function setTool(t, from = "") {
  currentTool = t;
  if (t !== "place") pendingObject = null;
  linkStart = from;
  view.dataset.tool = t;
  $$("#tools [data-tool]").forEach((b) => {
    b.classList.toggle("active", b.dataset.tool === t);
    b.setAttribute("aria-pressed", b.dataset.tool === t);
  });
  const hint = {
    link: from ? "Elige otra tarjeta para conectarla" : "Elige dos tarjetas para conectarlas",
    draw: "Dibuja sobre el lienzo · Esc para salir",
    erase: "Haz clic en cualquier elemento para eliminarlo",
    topic: "Haz clic en el lienzo para crear una sección",
    sticky: "Haz clic para colocar la nota adhesiva",
    place: "Haz clic para insertar · Esc para cancelar",
    text: "Haz clic para insertar texto",
    hand: "Arrastra para mover el lienzo · V para seleccionar",
  }[t];
  $("#hint").textContent = hint || "";
  $("#hint").hidden = !hint;
  $("#guide").hidden = !guide || !!hint;
  $("#inkbar").hidden = t !== "draw";
  if (t === "draw")
    $("#inkbar").innerHTML =
      swatches("", pen, "pen") +
      btn("Minus", "penThin", "Reducir grosor") +
      widthPen +
      btn("Plus", "penThick", "Aumentar grosor");
  select(t === "select" ? selected : []);
}
function initTools() {
  $("#tools").innerHTML = tools
    .map((t) => {
      if (!t) return "<hr>";
      const [k, i, label, key] = t;
      shortcuts[key.toLowerCase()] = k;
      return `<button class="iconbtn" data-tool="${k}" data-tip="${label}  ·  ${key}" aria-label="${label}">${icon(i)}</button>`;
    })
    .join("");
  $("#tools").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    closePanel();
    chooseTool(b.dataset.tool);
  };
}

// Edición del grafo y gestos con el puntero o el teclado.
function spaceFor(n) {
  let tries = 0;
  while (
    tries++ < 500 &&
    data.nodes.some(
      (a) =>
        Math.abs(a.x - n.x) < (a.w + n.w) / 2 + 20 && Math.abs(a.y - n.y) < (size(a).h + 176) / 2 + 22,
    )
  )
    n.y += 211;
}
// Los recientes apuntan al objeto en uso, así reflejan también sus ediciones.
const recentNode = (entry) => (typeof entry === "string" ? obj(entry) : entry);
function remember(n, deleting = false) {
  if (!n || !["shape", "image", "sticky", "hub"].includes(n.kind)) return;
  const matches = (other) =>
    other &&
    (other.id === n.id ||
      (other.kind === n.kind &&
        (n.kind === "hub" ||
          (n.kind === "image" && other.src === n.src) ||
          (n.kind === "shape" && other.shape === n.shape) ||
          (n.kind === "sticky" && (other.paper || "tape") === (n.paper || "tape")))));
  const others = (data.recent || []).filter((entry) => !matches(recentNode(entry)));
  data.recent = [deleting ? n : n.id, ...others].slice(0, recentLimit);
}
function addNode(kind, p, preset = {}) {
  const n = {
    kind,
    w: kind === "topic" ? 326 : kind === "sticky" ? 218 : 238,
    icon: kind === "topic" ? "Layers" : kind === "sticky" ? "StickyNote" : "Type",
    color: kind === "sticky" ? "yellow" : kind === "text" ? "gray" : "violet",
    title: "",
    summary: "",
    items: [],
    tilt: kind === "sticky" ? -3 : 0,
    ...preset,
  };
  // Las plantillas nunca comparten identificadores ni fichas con la figura anterior.
  n.id = uid();
  n.x = Math.round(p.x);
  n.y = Math.round(p.y);
  n.items = n.items.map((i) => ({ ...i, id: uid() }));
  if (kind === "hub" && hub()) {
    openEditor(hub().id);
    return;
  }
  checkpoint();
  if (board.hidden) spaceFor(n);
  else autoFit = false;
  data.nodes.push(n);
  remember(n);
  persist();
  refresh();
  if (kind === "image" || kind === "hub") {
    setTool("select");
    select([n.id]);
  } else openEditor(n.id, "", true);
}
function duplicate(id) {
  const n = obj(id);
  if (!n || n.kind === "hub") return;
  const f = copy(n);
  f.id = uid();
  f.x += 38;
  f.y += 44;
  f.items.forEach((i) => (i.id = uid()));
  checkpoint();
  data.nodes.push(f);
  remember(f);
  persist();
  refresh();
  openEditor(f.id, "", true);
}
function removeObjects(list) {
  const ids = list.filter(get);
  if (!ids.length) return;
  hideMenu();
  const remove = () => {
    checkpoint();
    if (ids.includes(active) || [edge(active)?.a, edge(active)?.b].some((id) => ids.includes(id)))
      closePanel();
    for (const id of ids) remember(obj(id), true);
    data.nodes = data.nodes.filter((n) => !ids.includes(n.id));
    data.edges = data.edges.filter((e) => ![e.id, e.a, e.b].some((id) => ids.includes(id)));
    data.strokes = data.strokes.filter((s) => !ids.includes(s.id));
    selected = [];
    linkStart = "";
    persist();
    refresh(true);
    toast(ids.length > 1 ? "Selección eliminada" : "Elemento eliminado", true);
  };
  const count = ids.reduce((total, id) => total + (obj(id)?.items.length || 0), 0);
  if (count)
    confirmBox(
      "Eliminar contenido",
      "Se eliminarán " +
        qty(count, "ficha") +
        " y las conexiones de la selección. Podrás deshacer este cambio.",
      "Eliminar",
      remove,
      "Cancelar",
      true,
    );
  else remove();
}
function makeLink(a, b) {
  return { id: uid(), a, b, color: obj(b).color, style: "arrow", label: "" };
}
function linkNode(id) {
  if (!linkStart) {
    setTool("link", id);
    return;
  }
  if (linkStart === id) {
    setTool("link");
    return;
  }
  const other = data.edges.find(
    (e) => (e.a === linkStart && e.b === id) || (e.b === linkStart && e.a === id),
  );
  if (other) {
    setTool("select");
    openEditor(other.id);
    return;
  }
  checkpoint();
  const e = makeLink(linkStart, id);
  data.edges.push(e);
  persist();
  setTool("select");
  select([e.id]);
  mapDraw();
}
function onPointer(e) {
  if (!booted || drag || e.button === 2) return;
  if (e.target.closest("button") && currentTool === "select" && !spaceDown) return;
  const here = local(e),
    pos = toWorld(here),
    id = e.target.closest(".node")?.dataset.id;
  const other =
    e.target.closest("[data-edge]")?.dataset.edge || e.target.closest("[data-stroke]")?.dataset.stroke;
  const pan = e.button === 1 || spaceDown || currentTool === "hand";
  e.preventDefault();
  document.activeElement?.blur?.();
  hideMenu();
  if (!pan && currentTool === "erase") {
    if (id || other) removeObjects([id || other]);
    return;
  }
  if (!pan && currentTool === "link") {
    if (id) linkNode(id);
    else if (linkStart) setTool("link");
    return;
  }
  if (!pan && currentTool === "place") {
    const preset = pendingObject;
    setTool("select");
    if (preset) addNode(preset.kind, pos, preset);
    return;
  }
  if (!pan && ["topic", "text", "sticky"].includes(currentTool)) {
    addNode(currentTool, pos);
    return;
  }
  drag = {
    pointer: e.pointerId,
    at: here,
    pos,
    id,
    moved: false,
    cam: { ...cam },
    shift: e.shiftKey || e.ctrlKey || e.metaKey,
  };
  if (!pan && currentTool === "draw") {
    const s = { id: uid(), color: pen, width: widthPen, label: "", pts: [[pos.x, pos.y]] };
    drag.type = "draw";
    drag.pen = s;
    ink.insertAdjacentHTML(
      "beforeend",
      `<path id="previewPen" stroke="${palette[pen][4]}" stroke-width="${widthPen}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
    );
  } else if (!pan && other) {
    drag.type = stroke(other) ? "stroke" : "edge";
    drag.id = other;
    select([other]);
    if (stroke(other)) drag.pts = stroke(other).pts;
  } else if (!pan && id) {
    const n = obj(id);
    if (e.target.closest(".resize")) {
      drag.type = "resize";
      drag.w = n.w;
      drag.startX = n.x;
      select([id]);
    } else {
      drag.type = "node";
      if (drag.shift)
        select(selected.includes(id) ? selected.filter((i) => i !== id) : [...selected, id]);
      else if (!selected.includes(id)) select([id]);
      drag.orig = selected.filter(obj).map((i) => ({ id: i, x: obj(i).x, y: obj(i).y }));
    }
  } else if (!pan && drag.shift) {
    drag.type = "box";
    $("#rubber").hidden = false;
    $("#rubber").style.cssText = "width:0;height:0";
  } else {
    drag.type = "pan";
    view.classList.add("panning");
  }
  view.setPointerCapture(e.pointerId);
  bar.hidden = true;
}
function movePointer(e) {
  const here = local(e),
    p = toWorld(here);
  if (!drag) {
    if (currentTool === "link" && linkStart && obj(linkStart)) {
      const n = obj(linkStart);
      $("#wirePreview")?.setAttribute("d", `M ${n.x} ${n.y} L ${p.x} ${p.y}`);
    }
    return;
  }
  if (e.pointerId !== drag.pointer) return;
  const g = drag,
    dx = here.x - g.at.x,
    dy = here.y - g.at.y;
  if (!g.moved && Math.hypot(dx, dy) < 4 && g.type !== "draw") return;
  if (!g.moved) {
    if (["node", "resize", "stroke"].includes(g.type)) checkpoint();
    if (g.type === "node") view.classList.add("moving");
    g.moved = true;
  }
  if (g.type === "pan") {
    cam.x = g.cam.x + dx;
    cam.y = g.cam.y + dy;
    autoFit = false;
    camera();
    return;
  }
  if (g.type === "box") {
    $("#rubber").style.cssText =
      `left:${Math.min(here.x, g.at.x)}px;top:${Math.min(here.y, g.at.y)}px;width:${Math.abs(dx)}px;height:${Math.abs(dy)}px`;
    const within = (a, b, c) => c >= Math.min(a, b) && c <= Math.max(a, b);
    select(
      data.nodes.filter((n) => within(g.pos.x, p.x, n.x) && within(g.pos.y, p.y, n.y)).map((n) => n.id),
    );
    return;
  }
  if (g.type === "node") {
    for (const o of g.orig) {
      const n = obj(o.id);
      n.x = Math.round(o.x + dx / g.cam.z);
      n.y = Math.round(o.y + dy / g.cam.z);
      positionNode(n, nodeEl(n.id));
    }
    autoFit = false;
    drawLines();
    mapDraw();
  } else if (g.type === "resize") {
    const n = obj(g.id);
    n.w = clip(
      Math.round(g.w + dx / g.cam.z),
      n.kind === "topic" ? 234 : n.kind === "hub" ? 200 : 135,
      1100,
    );
    n.x = g.startX + (n.w - g.w) / 2;
    positionNode(n, nodeEl(n.id));
    if (n.kind === "shape") fitLabel(nodeEl(n.id));
    autoFit = false;
    drawLines();
    mapDraw();
  } else if (g.type === "stroke") {
    stroke(g.id).pts = g.pts.map((a) => [a[0] + dx / g.cam.z, a[1] + dy / g.cam.z]);
    drawInk();
  } else if (g.type === "draw") {
    const prev = g.pen.pts.at(-1);
    if (Math.hypot(prev[0] - p.x, prev[1] - p.y) * cam.z < 1.7) return;
    g.pen.pts.push([Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]);
    $("#previewPen").setAttribute("d", penPath(g.pen.pts));
  }
}
function endPointer(e) {
  if (!drag || e.pointerId !== drag.pointer) return;
  const g = drag;
  drag = null;
  view.classList.remove("panning", "moving");
  $("#rubber").hidden = true;
  if (view.hasPointerCapture(e.pointerId)) view.releasePointerCapture(e.pointerId);
  if (g.type === "draw") {
    checkpoint();
    data.strokes.push(g.pen);
    drawInk();
    persist();
    mapDraw();
  } else if (g.moved && ["node", "resize", "stroke"].includes(g.type)) {
    persist();
    if (!panel.hidden && g.id !== active) {
      closePanel();
      select(selected);
    }
  } else if (!g.moved && e.type !== "pointercancel" && !g.shift) {
    if (g.type === "pan") {
      closePanel();
      select([]);
    } else if (g.type !== "resize" && g.id) openEditor(g.id);
  }
  renderBar();
}
view.addEventListener("pointerdown", onPointer);
view.addEventListener("pointermove", movePointer);
for (const k of ["pointerup", "pointercancel", "lostpointercapture"])
  view.addEventListener(k, endPointer);
view.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    if (drag) return;
    if (e.shiftKey || (Math.abs(e.deltaX) > 2 && !e.ctrlKey)) {
      cam.x -= e.deltaX || e.deltaY;
      if (e.deltaX) cam.y -= e.deltaY;
      autoFit = false;
      camera();
      return;
    }
    const delta = clip(e.deltaY * (e.deltaMode ? 18 : 1), -180, 180);
    zoom(cam.z * Math.exp(-delta * (e.ctrlKey ? 0.008 : 0.0017)), local(e));
  },
  { passive: false },
);
view.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  const id = e.target.closest(".node")?.dataset.id;
  if (id) {
    select([id]);
    nodeMenu(id, { left: e.clientX, bottom: e.clientY, top: e.clientY });
  } else {
    const p = toWorld(local(e)),
      args = `data-x="${p.x}" data-y="${p.y}"`;
    showMenu(
      { left: e.clientX, top: e.clientY, bottom: e.clientY },
      opt("SquarePlus", "hereTopic", "Nueva sección", args) +
        opt("StickyNote", "hereSticky", "Nota adhesiva", args) +
        opt("Type", "hereText", "Texto", args) +
        "<hr>" +
        opt("Maximize", "fit", "Ajustar todo"),
    );
  }
});
window.addEventListener("resize", () => {
  if (!booted) return;
  if (!doc.hidden) sizes(pages);
  else {
    if (!panel.hidden) sizes(panel);
    if (autoFit) fit();
    else camera();
  }
  hideMenu();
});
document.addEventListener("keydown", (e) => {
  if (modal.open || drag) return;
  const k = e.key.toLowerCase(),
    target = e.target,
    typing = target.matches("input,textarea,[contenteditable=true]"),
    ctrl = e.metaKey || e.ctrlKey;
  if (ctrl && ["f", "s", "k"].includes(k)) {
    e.preventDefault();
    if (k === "s") download("json");
    else searchBox();
    return;
  }
  if (k === "escape") {
    if (!menu.hidden) {
      hideMenu();
      return;
    }
    if (typing) {
      target.blur();
      return;
    }
    closePanel();
    setTool("select");
    select([]);
    return;
  }
  if (typing) return;
  if (ctrl && ["z", "y"].includes(k)) {
    e.preventDefault();
    timeTravel(k === "y" || e.shiftKey);
    return;
  }
  if (k === "?" || k === "f1") {
    e.preventDefault();
    help();
    return;
  }
  if (target.matches("[data-editbody]") && k === "enter") {
    e.preventDefault();
    startBody(target);
    return;
  }
  if (board.hidden) return;
  if (k === "enter" && selected.length === 1 && !target.matches("button,.node")) {
    e.preventDefault();
    openEditor(selected[0], "", true);
    return;
  }
  if (k === "enter" && target.matches(".node")) {
    e.preventDefault();
    openEditor(target.dataset.id, "", true);
    return;
  }
  if (k === " " && !target.matches("button")) {
    e.preventDefault();
    spaceDown = true;
    view.dataset.tool = "hand";
    return;
  }
  if (ctrl && k === "d") {
    e.preventDefault();
    if (selected.length === 1) duplicate(selected[0]);
    return;
  }
  if (ctrl || e.altKey) return;
  if (["backspace", "delete"].includes(k) && selected.length) {
    e.preventDefault();
    if (!e.repeat) removeObjects(selected);
    return;
  }
  if (k === "f") {
    fit();
    return;
  }
  if (k === "0") {
    zoom(1);
    return;
  }
  if (k === "+" || k === "=") {
    zoom(cam.z * 1.2);
    return;
  }
  if (k === "-") {
    zoom(cam.z / 1.2);
    return;
  }
  if (shortcuts[k]) {
    closePanel();
    chooseTool(shortcuts[k]);
  }
});
const releaseSpace = () => {
  spaceDown = false;
  view.dataset.tool = currentTool;
};
window.addEventListener("keyup", (e) => {
  if (e.code === "Space") releaseSpace();
});
window.addEventListener("blur", releaseSpace);
