// TGG Build & Buy — popup menu (reuses existing lot-construction contracts)
// Non-destructive integration: augments Build Studio, does not replace it.
export function openBuildBuyPopup(root) {
  if (document.getElementById("tgg-build-buy-popup")) return;
  const popup = document.createElement("div");
  popup.id = "tgg-build-buy-popup";
  popup.style.cssText = "position:fixed;right:12px;bottom:12px;width:320px;max-height:70vh;overflow:auto;background:#111;color:#fff;padding:12px;border-radius:8px;z-index:9999;font-family:sans-serif;";
  popup.innerHTML = `
    <h3 style="margin:0 0 8px">TGG Build & Buy</h3>
    <input id="tbb-search" placeholder="Search furniture..." style="width:100%;margin-bottom:8px" />
    <div id="tbb-categories" style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:8px"></div>
    <div id="tbb-items" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px"></div>
    <div style="margin-top:8px;display:flex;gap:4px">
      <button id="tbb-undo">Undo</button>
      <button id="tbb-redo">Redo</button>
      <button id="tbb-close">Close</button>
    </div>`;
  document.body.appendChild(popup);
  const close = () => popup.remove();
  popup.querySelector("#tbb-close").addEventListener("click", close);
  return popup;
}
`