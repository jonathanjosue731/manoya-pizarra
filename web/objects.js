"use strict";
// Galería y entrada de imágenes. Las plantillas se materializan al pulsar el lienzo.
tools.splice(
  tools.findIndex((t) => t?.[0] === "sticky"),
  0,
  ["gallery", "Shapes", "Figuras y recientes", "G"],
  ["image", "Image", "Insertar imagen o logo", "I"],
);
let pendingObject = null;
function chooseTool(key) {
  if (key === "gallery" || key === "sticky") showGallery(key === "sticky");
  else if (key === "image") $("#imageInput").click();
  else setTool(key);
}

function previewObject(n) {
  if (n.kind === "image") return `<img src="${esc(n.src)}" alt="">`;
  if (n.kind === "hub") return `<span class="sampleHub">${icon("House")}</span>`;
  if (n.kind === "shape") return `<span class="sampleShape" data-shape="${n.shape}"></span>`;
  return `<span class="samplePaper" data-paper="${n.paper || "tape"}"></span>`;
}
function showGallery(notesFirst = false) {
  const choices = [];
  function choice(n, label) {
    const id = choices.push(n) - 1;
    return `<button type="button" data-choice="${id}" title="${esc(label)}" style="${colors(n.color)}">
    <span class="sampleWrap">${previewObject(n)}</span><span class="truncate">${esc(label)}</span></button>`;
  }
  const list = (data.recent || []).map(recentNode).filter(Boolean);
  const original = SEED.nodes.find((n) => n.kind === "hub");
  // Incluso si se vacía el historial, la portada original se puede volver a insertar.
  if (original && !list.some((n) => n.kind === "hub")) list.push(hub() || original);
  const recents = `<div class="galleryHeading">Figuras recientes utilizadas
    ${data.recent?.length ? '<button type="button" id="clearRecent">Vaciar recientes</button>' : ""}</div>
    <div class="galleryGrid recentGrid">${list.map((n) => choice(n, n.title || (n.kind === "sticky" ? papers[n.paper || "tape"] : nameOf(n)))).join("")}</div>`;
  const geometry = `<div class="galleryHeading">Figuras con texto</div><div class="galleryGrid">${Object.entries(
    shapes,
  )
    .map(([shape, label], i) =>
      choice(
        {
          kind: "shape",
          shape,
          icon: "Layers",
          color: ["violet", "blue", "orange", "green", "pink", "teal"][i],
        },
        label,
      ),
    )
    .join("")}</div>`;
  const notes = `<div class="galleryHeading">Notas adhesivas</div><div class="galleryGrid">${Object.entries(
    papers,
  )
    .map(([paper, label], i) =>
      choice(
        {
          kind: "sticky",
          paper,
          tilt: paper === "tape" ? -3 : 0,
          color: ["yellow", "pink", "green", "blue", "orange"][i],
        },
        label,
      ),
    )
    .join("")}</div>`;
  displayModal(
    notesFirst ? "Notas adhesivas" : "Figuras e imágenes",
    (notesFirst ? notes + recents + geometry : recents + geometry + notes) +
      `<div class="galleryFooter"><button class="primary" id="pickImage">${icon("Image")} Insertar imagen o logo</button>
      <small>PNG, JPG, WebP y SVG · Ctrl + V para pegar capturas.</small></div>`,
    "gallery",
  );
  $("#pickImage").onclick = () => {
    modal.close();
    $("#imageInput").click();
  };
  const clear = $("#clearRecent");
  if (clear)
    clear.onclick = () => {
      checkpoint();
      data.recent = [];
      persist();
      showGallery(notesFirst);
    };
  $$("[data-choice]", modal).forEach(
    (b) =>
      (b.onclick = () => {
        const n = choices[Number(b.dataset.choice)];
        modal.close();
        if (n.kind === "hub" && hub()) {
          openEditor(hub().id);
          return;
        }
        pendingObject = n;
        setTool("place");
      }),
  );
}

// Decodificar como imagen aislada. Nunca insertar marcado SVG externo en el documento.
async function readPicture(file) {
  if (!file.size || file.size > 16 * 1024 * 1024) throw Error("Elige una imagen de hasta 16 MB.");
  const svg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
  const blob = svg ? new Blob([file], { type: "image/svg+xml" }) : file;
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth,
      h = img.naturalHeight,
      ratio = w / h;
    if (!w || !h || ratio < 0.05 || ratio > 20 || w * h > 48000000)
      throw Error("Revisa las dimensiones de la imagen.");
    const canvas = document.createElement("canvas");
    const scale = Math.min(svg ? 6 : 1, 1600 / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    const src = canvas.toDataURL("image/webp", 0.9);
    if (!src.startsWith("data:image/") || src.length > 4000000)
      throw Error("Reduce el tamaño de la imagen.");
    return {
      kind: "image",
      src,
      ratio,
      w: Math.round(clip(Math.min(w, 430, 420 * ratio), 135, 430)),
      icon: "Layers",
      color: "gray",
      title: file.name.replace(/\.[^.]+$/, "") || "Imagen",
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
async function importPictures(files, point) {
  const current = data;
  let index = 0;
  for (const file of files) {
    try {
      const picture = await readPicture(file);
      if (data !== current || board.hidden || modal.open || drag) return;
      if (JSON.stringify(data).length + picture.src.length > 15000000)
        throw Error("La pizarra es muy grande. Vacía recientes o reduce las imágenes.");
      closePanel();
      setTool("select");
      const origin = point || toWorld(center());
      addNode("image", { x: origin.x + index * 32, y: origin.y + index * 32 }, picture);
      index++;
    } catch (e) {
      toast(e.name === "Error" ? e.message : "No se pudo leer la imagen. Prueba PNG, JPG, WebP o SVG.");
    }
  }
}
$("#imageInput").onchange = (e) => {
  const files = [...e.target.files];
  e.target.value = "";
  importPictures(files);
};
document.addEventListener("paste", (e) => {
  if (!booted || modal.open || board.hidden || drag || !e.clipboardData) return;
  let pictures = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
  if (!pictures.length && !e.target.matches("textarea,input,[contenteditable=true]")) {
    const raw = e.clipboardData.getData("text/plain").trim();
    if (/^<svg[\s>]/i.test(raw)) pictures = [new File([raw], "Vector.svg", { type: "image/svg+xml" })];
  }
  if (!pictures.length) return;
  e.preventDefault();
  importPictures(pictures);
});
for (const name of ["dragover", "drop"])
  document.addEventListener(name, (e) => {
    if (!e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
    if (name === "drop" && booted && !board.hidden && !modal.open && !drag && view.contains(e.target))
      importPictures([...e.dataTransfer.files], toWorld(local(e)));
  });
