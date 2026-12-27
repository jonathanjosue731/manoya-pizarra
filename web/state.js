"use strict";
// Estado de la sesión, referencias del DOM, historial y persistencia.
const $ = (s, root = document) => root.querySelector(s),
  $$ = (s, root = document) => Array.from(root.querySelectorAll(s));
const board = $("#board"),
  doc = $("#doc"),
  panel = $("#panel"),
  view = $("#viewport"),
  world = $("#world"),
  cards = $("#cards"),
  lines = $("#lines"),
  ink = $("#ink"),
  mini = $("#mini"),
  modal = $("#modal"),
  menu = $("#menu"),
  bar = $("#selectionbar"),
  pages = $("#pages");
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const icon = (name, cls = "") =>
  `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
const btn = (name, action, label, attrs = "", cls = "") =>
  `<button class="iconbtn ${cls}" data-act="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${attrs}>${icon(name)}</button>`;
const opt = (name, action, label, attrs = "", key = "", cls = "") =>
  `<button type="button" data-act="${action}" class="${cls}" ${attrs}>${icon(name)}<span class="truncate">${esc(label)}</span>${key ? `<small>${esc(key)}</small>` : ""}</button>`;
const clip = (v, l, h) => Math.min(h, Math.max(l, v));
const uid = () =>
  "x" + Array.from(crypto.getRandomValues(new Uint32Array(3)), (i) => i.toString(36)).join("");
const copy = (obj) => JSON.parse(JSON.stringify(obj));
const qty = (v, unit) => v + " " + unit + (v === 1 ? "" : "s");
const native = false;
const KEY = "manoya-pizarra.demo.v1";
const colors = (k) => {
  const c = palette[k];
  return ["fill", "edge", "mid", "deep", "wire", "strong", "paper", "paperend"]
    .map((p, i) => "--" + p + ":" + c[i + 1])
    .join(";");
};
const swatches = (id, k, action = "color") =>
  `<div class="colors">${Object.keys(palette)
    .map(
      (key) =>
        `<button type="button" data-act="${action}" data-id="${id}" data-color="${key}" class="dot ${k === key ? "chosen" : ""}" style="${colors(key)}" title="${palette[key][0]}" aria-label="${palette[key][0]}"></button>`,
    )
    .join("")}</div>`;
const tile = (n) => `<span class="groupIcon">${icon(n.icon)}</span>`;
const tools = [
  ["select", "MousePointer2", "Seleccionar", "V"],
  ["hand", "Hand", "Mover lienzo", "H"],
  null,
  ["topic", "SquarePlus", "Nueva sección", "B"],
  ["sticky", "StickyNote", "Nota adhesiva", "N"],
  ["text", "Type", "Texto", "T"],
  ["link", "Spline", "Conector", "C"],
  null,
  ["draw", "Pencil", "Lápiz", "P"],
  ["erase", "Eraser", "Borrador", "E"],
];
const shortcuts = {};
let data = copy(SEED),
  cam = { x: 0, y: 0, z: 1 },
  history = [],
  future = [],
  active = "",
  selected = [],
  linkStart = "",
  currentTool = "select",
  pen = "gray",
  widthPen = 3,
  drag = null,
  spaceDown = false,
  guide = true,
  miniInfo,
  focusedGroup = "",
  autoFit = true,
  booted = false;
let lastChange = 0,
  prevField = null,
  toastTimer = 0,
  ioSeq = 0,
  failed = false,
  waitingSave = false,
  untrusted = false;
const obj = (id) => data.nodes.find((n) => n.id === id),
  edge = (id) => data.edges.find((e) => e.id === id),
  stroke = (id) => data.strokes.find((s) => s.id === id);
const get = (id) => obj(id) || edge(id) || stroke(id);
const item = (id) => data.nodes.flatMap((n) => n.items).find((i) => i.id === id);
const nodeEl = (id) => document.getElementById("node-" + id);
const hub = () => data.nodes.find((n) => n.kind === "hub");
function toast(msg, undoable = false) {
  clearTimeout(toastTimer);
  const t = $("#toast");
  t.innerHTML = esc(msg) + (undoable ? ' <button data-act="undo">Deshacer</button>' : "");
  t.hidden = false;
  toastTimer = setTimeout(() => (t.hidden = true), undoable ? 5500 : 3500);
}
function status(what) {
  const b = $("#saveState");
  let warn = what === "error";
  b.classList.toggle("alert", warn);
  b.innerHTML =
    icon(warn ? "TriangleAlert" : what === "saving" ? "Clock" : "CircleCheck") +
    "<span>" +
    (warn ? "Sin guardar" : what === "saving" ? "Guardando…" : "Guardado") +
    "</span>";
  b.title = warn
    ? "No se pudo guardar. Crea un respaldo JSON."
    : native
      ? "Guardado local en este equipo"
      : "Guardado en este navegador";
  b.setAttribute("aria-label", b.title);
}
function saved(ok) {
  const say = !failed && !ok;
  failed = !ok;
  waitingSave = false;
  status(ok ? "ok" : "error");
  if (say) toast("No se pudo guardar. Usa «Guardar respaldo» para conservar tu trabajo.");
}
// En WebView2 el host confirma el guardado con el número de secuencia del mensaje.
function persist() {
  if (!booted || untrusted) return;
  const payload = JSON.stringify(data);
  if (native) {
    status("saving");
    waitingSave = true;
    window.chrome.webview.postMessage("save:" + ++ioSeq + ":" + payload);
  } else {
    try {
      localStorage.setItem(KEY, payload);
      saved(true);
    } catch {
      saved(false);
    }
  }
}
// Agrupar la escritura continua en la misma ficha para deshacer por bloques.
function checkpoint(field) {
  const now = Date.now();
  if (!field || field !== prevField || now - lastChange > 1700) {
    history.push(JSON.stringify(data));
    let length = 0;
    for (let i = history.length - 1; i >= 0; i--) {
      length += history[i].length;
      if ((length > 12500000 && i < history.length - 1) || history.length - i > 90) {
        history.splice(0, i + 1);
        break;
      }
    }
  }
  future = [];
  lastChange = now;
  prevField = field || null;
  syncUndo();
}
function syncUndo() {
  $$("[data-act=undo]").forEach((b) => (b.disabled = !history.length));
  $$("[data-act=redo]").forEach((b) => (b.disabled = !future.length));
}
function timeTravel(forward) {
  const from = forward ? future : history,
    to = forward ? history : future;
  if (!from.length) return;
  to.push(JSON.stringify(data));
  data = JSON.parse(from.pop());
  prevField = null;
  selected = selected.filter(get);
  if (!get(active)) closePanel();
  linkStart = "";
  hideMenu();
  $("#toast").hidden = true;
  refresh(true);
  syncUndo();
  persist();
}
function download(kind) {
  const isTxt = kind === "txt",
    content = isTxt ? projectText(data).replace(/\n/g, "\r\n") : JSON.stringify(data, null, 2);
  if (native) {
    window.chrome.webview.postMessage(kind + ":" + content);
    return;
  }
  const a = document.createElement("a"),
    url = URL.createObjectURL(
      new Blob([isTxt ? "\uFEFF" : "", content], {
        type: isTxt ? "text/plain;charset=utf-8" : "application/json",
      }),
    );
  a.href = url;
  a.download = isTxt ? "ManoYa_Proyecto.txt" : "ManoYa_Respaldo.json";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  toast(isTxt ? "TXT con todo el proyecto preparado." : "Respaldo JSON preparado.");
}
async function copyText() {
  const text = projectText(data);
  if (native) {
    window.chrome.webview.postMessage("copy:" + text);
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    toast("Proyecto copiado al portapapeles.");
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;left:0;top:0;opacity:0";
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    toast(ok ? "Proyecto copiado al portapapeles." : "Usa «Exportar .txt» para obtener el texto.");
  }
}
function loadData(raw) {
  let problem = false;
  if (raw) {
    try {
      data = validate(JSON.parse(raw));
    } catch {
      problem = true;
      untrusted = true;
    }
  }
  booted = true;
  setTool("select");
  refresh();
  fit();
  syncUndo();
  if (problem || failed) {
    failed = true;
    status("error");
  } else status("ok");
  document.fonts.ready.then(() => {
    if (autoFit) fit();
    drawLines();
  });
  if (problem)
    confirmBox(
      "No se pudo abrir el guardado",
      "El archivo local está dañado o es de otra versión. Para protegerlo, se desactivó el guardado automático. Puedes importar un respaldo JSON para recuperarlo o empezar con el contenido inicial.",
      "Usar contenido inicial",
      () => {
        untrusted = false;
        persist();
      },
      "Mantener sin guardar",
    );
}
