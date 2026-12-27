"use strict";
// Modelo independiente del DOM, compartido por la app y las pruebas de Node.
const txt = (v) => String(v || "").trim();
const flat = (v) => txt(v).replace(/\s+/g, " ");
const palette = {
  violet: [
    "Violeta",
    "#eee9ff",
    "#d8cbfc",
    "#dcd0ff",
    "#6241ca",
    "#ae92fa",
    "#7a55ee",
    "#e9e0ff",
    "#d7c7fc",
  ],
  blue: [
    "Azul",
    "#e4f1ff",
    "#bddcfa",
    "#c6e0ff",
    "#245fbb",
    "#78b3f2",
    "#478cf1",
    "#e0efff",
    "#b6d9ff",
  ],
  pink: [
    "Rosa",
    "#fce6f0",
    "#f4c8db",
    "#ffcfe3",
    "#ba407e",
    "#ef8bb9",
    "#e4619e",
    "#ffe1ec",
    "#ffccde",
  ],
  orange: [
    "Naranja",
    "#ffecdc",
    "#f9d1b3",
    "#ffdab9",
    "#b74c19",
    "#f2a062",
    "#eb8e4e",
    "#ffe6cc",
    "#ffd2ad",
  ],
  green: [
    "Verde",
    "#e2f6e9",
    "#bde7ce",
    "#bfeccc",
    "#1c7a50",
    "#62c597",
    "#39af7a",
    "#ddf8df",
    "#c1edc4",
  ],
  teal: [
    "Turquesa",
    "#def5f7",
    "#b2e3e8",
    "#afe9ea",
    "#127280",
    "#5bc3d0",
    "#39a9bd",
    "#d8fafa",
    "#b7f1ee",
  ],
  yellow: [
    "Amarillo",
    "#fff5ce",
    "#f3dfa0",
    "#ffe9a2",
    "#9a6312",
    "#ecc650",
    "#e3a326",
    "#fff19a",
    "#ffe77f",
  ],
  gray: [
    "Grafito",
    "#eeeff5",
    "#d9dae4",
    "#dcdfea",
    "#36394c",
    "#888ca6",
    "#555871",
    "#f7f6fa",
    "#e4e4ec",
  ],
};
const icons = [
  "Lightbulb",
  "Zap",
  "UsersRound",
  "Wallet",
  "ShieldCheck",
  "MapPin",
  "House",
  "Wrench",
  "CalendarDays",
  "Heart",
  "Compass",
  "Target",
  "Rocket",
  "Clock",
  "Phone",
  "ClipboardList",
  "ChartColumn",
  "Flag",
  "Layers",
  "MessageCircle",
  "Star",
  "ListChecks",
  "StickyNote",
  "Type",
];
const shapes = {
  square: "Cuadrado",
  circle: "Círculo",
  triangle: "Triángulo",
  rectangle: "Rectángulo",
  diamond: "Rombo",
  hexagon: "Hexágono",
};
const papers = {
  tape: "Con cinta",
  plain: "Cuadrada",
  folded: "Esquina doblada",
  ruled: "Rayada",
  pin: "Con chincheta",
};
const recentLimit = 8;
const isAnnotation = (n) => ["sticky", "text", "shape", "image"].includes(n.kind);
const nameOf = (n) =>
  flat(n?.title) ||
  (n?.kind === "shape" ? shapes[n.shape] : n?.kind === "image" ? "Imagen" : "Sin título");

// Validar el grafo completo antes de sustituir el estado de la sesión.
function validate(v) {
  const seen = new Set(),
    kinds = new Set(["hub", "topic", "sticky", "text", "image", "shape"]),
    num = (x) => Number.isFinite(x) && Math.abs(x) <= 1e8,
    str = (x) => typeof x === "string";
  function check(test) {
    if (!test) throw new Error("Archivo incompatible o incompleto.");
  }
  function id(x) {
    check(str(x) && /^[a-zA-Z0-9_-]{1,90}$/.test(x) && !seen.has(x));
    seen.add(x);
  }
  function base(o) {
    id(o.id);
    check(str(o.color) && Object.hasOwn(palette, o.color));
  }
  check(
    v?.format === "manoya-pizarra" &&
      v.version === 1 &&
      str(v.title) &&
      [v.nodes, v.edges, v.strokes].every(Array.isArray),
  );
  check(v.nodes.filter((n) => n.kind === "hub").length <= 1);
  const ids = new Set(v.nodes.map((n) => n.id));
  function checkNode(n) {
    base(n);
    if (n.kind === "shape") check(str(n.shape) && Object.hasOwn(shapes, n.shape));
    if (n.kind === "sticky" && "paper" in n) check(str(n.paper) && Object.hasOwn(papers, n.paper));
    if (n.kind === "hub" && "hideArt" in n) check(typeof n.hideArt === "boolean");
    if (n.kind === "image") {
      check(num(n.ratio) && n.ratio >= 0.05 && n.ratio <= 20);
      check(
        str(n.src) &&
          n.src.length <= 4000000 &&
          /^data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(n.src),
      );
    }
    check(
      kinds.has(n.kind) &&
        [n.x, n.y, n.w].every(num) &&
        n.w >= 110 &&
        n.w <= 1600 &&
        (!("tilt" in n) || num(n.tilt)) &&
        icons.includes(n.icon) &&
        str(n.title) &&
        str(n.summary) &&
        Array.isArray(n.items),
    );
    check(["hub", "topic"].includes(n.kind) || (!n.items.length && !n.summary));
    for (const i of n.items) {
      id(i.id);
      check(str(i.title) && str(i.body));
    }
  }
  v.nodes.forEach(checkNode);
  for (const e of v.edges) {
    base(e);
    check(
      ids.has(e.a) &&
        ids.has(e.b) &&
        e.a !== e.b &&
        ["line", "arrow", "dash"].includes(e.style) &&
        str(e.label),
    );
  }
  for (const s of v.strokes) {
    base(s);
    check(
      num(s.width) &&
        s.width > 0 &&
        s.width < 100 &&
        str(s.label) &&
        Array.isArray(s.pts) &&
        s.pts.length > 0 &&
        s.pts.every((p) => Array.isArray(p) && p.length === 2 && p.every(num)),
    );
  }
  // En uso se guarda solo una referencia. Al borrar se conserva una plantilla independiente.
  if ("recent" in v) {
    check(Array.isArray(v.recent) && v.recent.length <= recentLimit);
    for (const entry of v.recent) {
      if (str(entry)) check(ids.has(entry));
      else {
        checkNode(entry);
        check(["shape", "sticky", "image", "hub"].includes(entry.kind));
      }
    }
  }
  return v;
}

// El orden de lectura procede de la lista de nodos. Las coordenadas solo afectan al lienzo.
function projectText(d) {
  const root = d.nodes.find((n) => n.kind === "hub"),
    body = [],
    node = (id) => d.nodes.find((n) => n.id === id);
  const title = (n) => txt(n.title) || "Sin título";
  const section = (text) => {
    body.push("", text, "=".repeat(Math.min(70, text.length)));
  };
  function notes(n, prefix) {
    n.items.forEach((i, j) => {
      body.push("", prefix + (j + 1) + ". " + title(i), i.body);
    });
  }
  if (root) {
    body.push((txt(root.title) ? title(root) + " — " : "") + d.title, root.summary);
    notes(root, "");
  } else body.push(d.title);
  const free = d.nodes.filter(isAnnotation);
  if (free.length) {
    section("Anotaciones de la pizarra");
    free.forEach((n) => {
      const type = n.kind === "image" ? "Imagen" : n.kind === "shape" ? shapes[n.shape] : "";
      body.push("", type ? "[" + type + "] " + txt(n.title) : title(n));
    });
  }
  d.nodes
    .filter((n) => n.kind === "topic")
    .forEach((n, i) => {
      section(i + 1 + ". " + title(n));
      if (n.summary) body.push(n.summary);
      notes(n, i + 1 + ".");
    });
  if (d.edges.length) {
    section("Conexiones");
    for (const e of d.edges)
      body.push(
        "• " +
          nameOf(node(e.a)) +
          (e.style === "arrow" ? " → " : e.style === "dash" ? " ··· " : " ↔ ") +
          nameOf(node(e.b)) +
          (e.label ? " — " + e.label : ""),
      );
  }
  if (d.strokes.length) {
    section("Dibujos y anotaciones a mano alzada");
    d.strokes.forEach((s, i) =>
      body.push(i + 1 + ". " + palette[s.color][0] + " — " + (s.label || "Trazo sin descripción")),
    );
    body.push("Los trazos originales se conservan en el respaldo JSON de la pizarra.");
  }
  return body.join("\n").replace(/\r\n?/g, "\n") + "\n";
}

if (typeof module !== "undefined") module.exports = { validate, projectText };
