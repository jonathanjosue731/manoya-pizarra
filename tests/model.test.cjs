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
