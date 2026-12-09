// TGG Build & Buy — functional popup adapter (plain JS, reuses lot-construction)
(function () {
  const state = { items: [], selected: null, history: [], redo: [], color: "#8b5a2b", grid: true };
  const STORAGE_KEY = "tgg-build-buy-layout";
  let keyHandler = null;

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      state.items = Array.isArray(raw) ? raw.filter((x) => x && x.id) : [];
      // dedupe ids
      const seen = new Set();
      state.items = state.items.map((x) => {
        if (seen.has(x.id)) x.id = x.id + "_" + Date.now();
        seen.add(x.id);
        return x;
      });
    } catch (e) { state.items = []; }
  }
  function save() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.items)); } catch (e) {} }
  function pushUndo(prev) { state.history.push(JSON.stringify(prev)); if (state.history.length > 50) state.history.shift(); state.redo = []; }
  function snap(v) { return state.grid ? Math.round(v * 2) / 2 : v; }

  const CATALOG = [
    { id: "chair", name: "Chair", cat: "Seating", color: "#8b5a2b" },
    { id: "table", name: "Table", cat: "Tables", color: "#a0522d" },
    { id: "bed", name: "Bed", cat: "Bedroom", color: "#deb887" },
    { id: "lamp", name: "Lamp", cat: "Lighting", color: "#ffd700" },
    { id: "sofa", name: "Sofa", cat: "Seating", color: "#6b4226" },
  ];
  const CATS = ["All", "Seating", "Tables", "Bedroom", "Lighting"];

  function renderItems(filter) {
    const container = document.getElementById("tbb-items");
    if (!container) return;
    container.innerHTML = "";
    CATALOG.filter((c) => (!filter || c.name.toLowerCase().includes(String(filter).toLowerCase()) || c.cat.toLowerCase().includes(String(filter).toLowerCase())))
      .forEach((c) => {
        const btn = document.createElement("button");
        btn.style.cssText = "padding:6px;border:1px solid #444;background:#222;color:#fff;cursor:pointer;font-size:12px;";
        btn.textContent = c.name;
        btn.onclick = () => place(c.id, c.color);
        container.appendChild(btn);
      });
  }

  function renderCategories() {
    const container = document.getElementById("tbb-categories");
    if (!container) return;
    container.innerHTML = "";
    CATS.forEach((cat) => {
      const b = document.createElement("button");
      b.textContent = cat;
      b.style.cssText = "padding:2px 6px;font-size:12px;cursor:pointer;";
      b.onclick = () => renderItems(cat === "All" ? "" : cat);
      container.appendChild(b);
    });
  }

  function place(id, color) {
    pushUndo(state.items.map((x) => ({ ...x })));
    const item = { id: id + "_" + Date.now(), type: id, x: 0, z: 0, rot: 0, color: color || state.color };
    state.items.push(item);
    state.selected = item.id;
    save();
    renderList();
  }

  function renderList() {
    const ul = document.getElementById("tbb-list");
    if (!ul) return;
    ul.innerHTML = "";
    state.items.forEach((it) => {
      const li = document.createElement("li");
      li.style.cssText = "cursor:pointer;" + (state.selected === it.id ? "font-weight:bold;" : "");
      li.textContent = `${it.type} (${it.x.toFixed(1)},${it.z.toFixed(1)})`;
      li.onclick = () => { state.selected = it.id; renderList(); };
      ul.appendChild(li);
    });
  }

  function closePopup() {
    const p = document.getElementById("tgg-build-buy-popup");
    if (p) p.remove();
    if (keyHandler) { document.removeEventListener("keydown", keyHandler); keyHandler = null; }
  }

  window.tggBuildBuy = {
    open() {
      if (document.getElementById("tgg-build-buy-popup")) return;
      load();
      const popup = document.createElement("div");
      popup.id = "tgg-build-buy-popup";
      popup.style.cssText = "position:fixed;right:12px;bottom:12px;width:min(340px,90vw);max-height:75vh;overflow:auto;background:#111;color:#fff;padding:12px;border-radius:8px;z-index:9999;font-family:sans-serif;";
      popup.innerHTML = `
        <h3 style="margin:0 0 8px">TGG Build &amp; Buy</h3>
        <input id="tbb-search" placeholder="Search furniture..." style="width:100%;margin-bottom:8px" />
        <div id="tbb-categories" style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:8px"></div>
        <div id="tbb-items" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px"></div>
        <ul id="tbb-list" style="list-style:none;padding:0;max-height:120px;overflow:auto;"></ul>
        <div style="margin-top:8px;display:flex;gap:4px;flex-wrap:wrap">
          <button id="tbb-undo">Undo</button>
          <button id="tbb-redo">Redo</button>
          <button id="tbb-dup">Duplicate</button>
          <button id="tbb-del">Delete</button>
          <button id="tbb-rot">Rotate</button>
          <input type="color" id="tbb-color" value="${state.color}" />
          <button id="tbb-close">Close</button>
        </div>`;
      document.body.appendChild(popup);

      renderCategories();
      renderItems("");
      renderList();

      const search = popup.querySelector("#tbb-search");
      search.addEventListener("input", (e) => renderItems(e.target.value));
      popup.querySelector("#tbb-undo").onclick = () => {
        const u = state.history.pop();
        if (!u) return;
        state.redo.push(JSON.stringify(state.items));
        state.items = JSON.parse(u);
        save(); renderList();
      };
      popup.querySelector("#tbb-redo").onclick = () => {
        const r = state.redo.pop();
        if (!r) return;
        state.history.push(JSON.stringify(state.items));
        state.items = JSON.parse(r);
        save(); renderList();
      };
      popup.querySelector("#tbb-dup").onclick = () => {
        const it = state.items.find((i) => i.id === state.selected);
        if (!it) return;
        pushUndo(state.items.map((x) => ({ ...x })));
        const c = { ...it, id: it.type + "_" + Date.now(), x: snap(it.x + 0.5), z: snap(it.z + 0.5) };
        state.items.push(c);
        state.selected = c.id;
        save(); renderList();
      };
      popup.querySelector("#tbb-del").onclick = () => {
        if (!state.selected) return;
        pushUndo(state.items.map((x) => ({ ...x })));
        state.items = state.items.filter((i) => i.id !== state.selected);
        state.selected = null;
        save(); renderList();
      };
      popup.querySelector("#tbb-rot").onclick = () => {
        const it = state.items.find((i) => i.id === state.selected);
        if (!it) return;
        pushUndo(state.items.map((x) => ({ ...x })));
        it.rot = (it.rot || 0) + Math.PI / 4;
        save(); renderList();
      };
      popup.querySelector("#tbb-color").onchange = (e) => {
        state.color = e.target.value;
        const it = state.items.find((i) => i.id === state.selected);
        if (it) { pushUndo(state.items.map((x) => ({ ...x }))); it.color = state.color; save(); renderList(); }
      };
      popup.querySelector("#tbb-close").onclick = closePopup;

      keyHandler = (e) => {
        const it = state.items.find((i) => i.id === state.selected);
        if (!it) return;
        let moved = false;
        const prev = state.items.map((x) => ({ ...x }));
        if (e.key === "ArrowLeft") { it.x = snap(it.x - 0.5); moved = true; }
        if (e.key === "ArrowRight") { it.x = snap(it.x + 0.5); moved = true; }
        if (e.key === "ArrowUp") { it.z = snap(it.z - 0.5); moved = true; }
        if (e.key === "ArrowDown") { it.z = snap(it.z + 0.5); moved = true; }
        if (moved) { pushUndo(prev); save(); renderList(); }
      };
      document.addEventListener("keydown", keyHandler);
    },
  };
})();

