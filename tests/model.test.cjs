const test = require("node:test");
const assert = require("node:assert/strict");
const { validate, projectText } = require("../web/model.js");
const seed = require("../web/demo.js");
const board = () => structuredClone(seed);

test("el respaldo JSON conserva tarjetas, conexiones y trazos", () => {
  const d = board();
  d.strokes.push({
    id: "lapiz",
    color: "violet",
    width: 2,
    label: "Recorrido",
    pts: [
      [5, 8],
      [50, 90],
    ],
  });
  const decoded = JSON.parse(JSON.stringify(d));
  assert.deepEqual(validate(decoded), d);
  assert.match(projectText(decoded), /Recorrido/);
});

test("el TXT conserva cada ficha, tabla, nota y relación", () => {
  const d = board();
  const text = projectText(validate(d));
  for (const n of d.nodes) {
    assert.ok(text.includes(n.title));
    if (n.summary) assert.ok(text.includes(n.summary));
    for (const f of n.items) {
      assert.ok(text.includes(f.title));
      assert.ok(text.includes(f.body));
    }
  }
  for (const edge of d.edges) {
    const title = (id) => d.nodes.find((n) => n.id === id).title;
    assert.ok(text.includes(`${title(edge.a)} ↔ ${title(edge.b)}`));
  }
});

test("mover una tarjeta no cambia el orden de lectura", () => {
  const d = board();
  const start = projectText(d);
  const a = d.nodes.findIndex((n) => n.kind === "topic");
  d.nodes[a].x = -1600;
  d.nodes[a].y = 930;
  assert.equal(projectText(d), start);
  const b = d.nodes.findIndex((n, i) => i > a && n.kind === "topic");
  [d.nodes[a], d.nodes[b]] = [d.nodes[b], d.nodes[a]];
  assert.ok(projectText(d).includes(`1. ${d.nodes[a].title}`));
});

test("el exportador conserva Unicode y normaliza los saltos de línea", () => {
  const d = board();
  d.nodes[1].items[0].body = "Papel, género y cartón 📝\r\nÚltima revisión";
  assert.ok(
    projectText(d).includes("Papel, género y cartón 📝\nÚltima revisión"),
  );
});

for (const [name, corrupt] of [
  ["versión desconocida", (d) => (d.version = 99)],
  ["identificador duplicado", (d) => (d.nodes[1].id = d.nodes[0].id)],
  ["conexión sin destino", (d) => (d.edges[0].b = "no-existe")],
  ["bucle en el mismo nodo", (d) => (d.edges[0].a = d.edges[0].b)],
  ["coordenada no numérica", (d) => (d.nodes[1].x = "derecha")],
  ["dos nodos centrales", (d) => (d.nodes[1].kind = "hub")],
  ["tipo de ficha inválido", (d) => (d.nodes[1].items[0].body = 42)],
  ["color desconocido", (d) => (d.nodes[1].color = "otro")],
  [
    "trazo incompleto",
    (d) =>
      d.strokes.push({
        id: "test",
        color: "blue",
        label: "",
        width: 2,
        pts: [[0]],
      }),
  ],
]) {
  test("rechaza un JSON con " + name, () => {
    const d = board();
    corrupt(d);
    assert.throws(() => validate(d), /incompatible/);
  });
}
test("sin tarjeta central se pueden guardar y exportar incluso pizarras vacías", () => {
  const d = { ...board(), nodes: [], edges: [], strokes: [] };
  assert.equal(projectText(validate(d)), d.title + "\n");
  d.nodes.push(board().nodes[1]);
  assert.ok(projectText(validate(d)).includes(d.nodes[0].title));
});

const visual = (values) => ({
  ...board().nodes[0],
  kind: "shape",
  title: "Prueba",
  shape: "triangle",
  id: "figura",
  summary: "",
  items: [],
  ...values,
});

test("el TXT incluye las figuras y las descripciones sin incrustar imágenes ni recientes", () => {
  const d = board();
  d.nodes.push(
    visual(),
    visual({
      kind: "image",
      id: "logo",
      title: "Logo del taller",
      ratio: 1.5,
      src: "data:image/webp;base64,UklGRg==",
    }),
  );
  d.recent = ["figura", "logo", visual({ id: "previa", title: "Anterior" })];
  const text = projectText(validate(JSON.parse(JSON.stringify(d))));
  assert.match(text, /\[Triángulo\] Prueba/);
  assert.match(text, /\[Imagen\] Logo del taller/);
  assert.doesNotMatch(text, /Anterior|base64/);
});

for (const [name, entry] of [
  ["forma inexistente", visual({ shape: "constructor" })],
  ["tipo de papel desconocido", visual({ kind: "sticky", paper: "custom" })],
  ["referencia perdida", "no-existe"],
  [
    "imagen externa",
    visual({ kind: "image", ratio: 1, src: "https://example.org/a.png" }),
  ],
  [
    "SVG sin convertir",
    visual({
      kind: "image",
      ratio: 1,
      src: "data:image/svg+xml;base64,PHN2Zy8+",
    }),
  ],
  [
    "atributo inyectado",
    visual({
      kind: "image",
      ratio: 1,
      src: 'data:image/png;base64,AA" onload="x',
    }),
  ],
]) {
  test("rechaza en recientes un objeto con " + name, () => {
    assert.throws(
      () => validate({ ...board(), recent: [entry] }),
      /incompatible/,
    );
  });
}
