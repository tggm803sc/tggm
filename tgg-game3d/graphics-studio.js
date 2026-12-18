const frame = document.querySelector('#game');
const connection = document.querySelector('#connection');
const quality = document.querySelector('#quality');
const metrics = document.querySelector('#metrics');
const reportPanel = document.querySelector('#report');
const assetCount = document.querySelector('#asset-count');
const assetValidation = document.querySelector('#asset-validation');
const assetList = document.querySelector('#assets');
const assetSlot = document.querySelector('#asset-slot');
const glbFile = document.querySelector('#glb-file');
const importStatus = document.querySelector('#import-status');
const importButton = document.querySelector('#import-glb');
const unloadButton = document.querySelector('#unload-glb');
const qaStatus = document.querySelector('#qa-status');

function getStudio() {
  try {
    return frame.contentWindow?.__tgg?.graphicsStudio ?? null;
  } catch {
    return null;
  }
}

function refresh() {
  const studio = getStudio();
  if (!studio) {
    connection.textContent = 'Waiting for game renderer…';
    connection.classList.remove('ready');
    return;
  }
  try {
    const report = studio.report();
    const manifest = studio.manifest();
    const validation = studio.validateAssets();
    connection.textContent = 'Connected · live renderer';
    connection.classList.add('ready');
    quality.value = report.quality;
    const f = report.sample.frames;
    metrics.textContent = [
      `FPS: ${f.fps} · p95 frame: ${f.p95} ms`,
      `Draw calls: ${report.sample.drawCalls} · triangles: ${report.sample.triangles.toLocaleString()}`,
      `Pixel ratio: ${report.sample.pixelRatio} · textures: ${report.sample.textures}/${report.profile.maxTextures}`,
      `Budget: ${report.budget.ok ? 'within profile' : `over: ${report.budget.over.map((item) => item.metric).join(', ')}`}`, 
    ].join('\n');
    reportPanel.textContent = JSON.stringify({
      profile: report.profile,
      budget: report.budget,
      capabilities: studio.capabilities,
    }, null, 2);
    assetCount.textContent = `${manifest.counts.inGame} live · ${manifest.counts.declared} reserved`;
    assetValidation.textContent = validation.ok
      ? 'Manifest valid · live and reserved assets are distinguished.'
      : `Manifest issues: ${validation.problems.join('; ')}`;
    const glbAssets = manifest.assets.filter((asset) => asset.source === 'glb');
    const selectedSlot = assetSlot.value;
    assetSlot.replaceChildren();
    for (const asset of glbAssets) {
      const option = document.createElement('option');
      option.value = asset.id;
      option.textContent = `${asset.title} — ${asset.status}`;
      assetSlot.append(option);
    }
    if (glbAssets.some((asset) => asset.id === selectedSlot)) assetSlot.value = selectedSlot;
    const selectedAsset = glbAssets.find((asset) => asset.id === assetSlot.value);
    importButton.disabled = !selectedAsset || selectedAsset.status === 'in-game';
    unloadButton.disabled = !selectedAsset || selectedAsset.status !== 'in-game';
    assetList.replaceChildren();
    for (const asset of manifest.assets) {
      const item = document.createElement('li');
      item.textContent = `${asset.title} — ${asset.status}`;
      if (asset.status === 'declared') item.className = 'declared';
      assetList.append(item);
    }
  } catch (error) {
    connection.textContent = 'Renderer connected · diagnostics error';
    metrics.textContent = String(error?.message ?? error);
  }
}

quality.addEventListener('change', () => {
  const studio = getStudio();
  if (!studio) return;
  try {
    const result = studio.setQuality(quality.value);
    qaStatus.textContent = `Applied ${result.profile.label} profile · pixel ratio ${result.applied?.pixelRatio ?? 'unchanged'}.`;
    refresh();
  } catch (error) {
    qaStatus.textContent = `Could not apply profile: ${error?.message ?? error}`;
  }
});

document.querySelector('#save-baseline').addEventListener('click', () => {
  const studio = getStudio();
  if (!studio) return;
  try {
    const result = studio.saveBaseline();
    qaStatus.textContent = `Saved ${result.view} baseline (${result.bytes.toLocaleString()} bytes) in this browser.`;
  } catch (error) {
    qaStatus.textContent = `Baseline capture failed: ${error?.message ?? error}`;
  }
});

document.querySelector('#compare').addEventListener('click', async () => {
  const studio = getStudio();
  if (!studio) return;
  try {
    const result = await studio.compareToBaseline();
    qaStatus.textContent = result.ok
      ? `Visual diff: ${result.pctChanged}% pixels changed · mean delta ${result.meanAbs}.`
      : `No baseline yet: ${result.reason}.`;
  } catch (error) {
    qaStatus.textContent = `Comparison failed: ${error?.message ?? error}`;
  }
});


importButton.addEventListener('click', async () => {
  const studio = getStudio();
  const file = glbFile.files?.[0];
  const id = assetSlot.value;
  if (!studio || !id || !file) {
    importStatus.textContent = 'Choose a reserved asset slot and a .glb file first.';
    return;
  }
  importButton.disabled = true;
  importStatus.textContent = 'Reading and validating GLB locally…';
  try {
    const result = await studio.loadAssetFile(id, file);
    const report = result.report;
    importStatus.textContent = report
      ? `Imported ${file.name}: ${report.summary}. ${report.warnings?.join('; ') ?? ''}`
      : `Imported ${file.name} into the live scene.`;
    glbFile.value = '';
    refresh();
  } catch (error) {
    importStatus.textContent = `Import refused: ${error?.message ?? error}`;
    refresh();
  }
});

unloadButton.addEventListener('click', () => {
  const studio = getStudio();
  const id = assetSlot.value;
  if (!studio || !id) return;
  try {
    const unloaded = studio.unloadAsset(id);
    importStatus.textContent = unloaded ? 'Selected authored asset unloaded and its resources disposed.' : 'Selected asset is not loaded.';
    refresh();
  } catch (error) {
    importStatus.textContent = `Unload failed: ${error?.message ?? error}`;
  }
});

assetSlot.addEventListener('change', refresh);

frame.addEventListener('load', refresh);
window.setInterval(refresh, 1000);
