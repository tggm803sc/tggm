import { gameConfirm } from '../../ui/game-dialog.js';
const folderHint = 'world/public/models/unreal';

function button(label, action) {
  const node = document.createElement('button');
  node.className = 'w-btn';
  node.type = 'button';
  node.textContent = label;
  node.addEventListener('click', action);
  return node;
}

async function writeGlb(directory, blob, filename) {
  try {
    await directory.getFileHandle(filename);
    if (!await gameConfirm('Replace ' + filename + ' in the selected Unreal folder?')) return false;
  } catch (error) {
    if (error.name !== 'NotFoundError') throw error;
  }
  const file = await directory.getFileHandle(filename, { create: true });
  const stream = await file.createWritable();
  try {
    await stream.write(blob);
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => {});
    throw error;
  }
  return true;
}

export function mountUnrealExport({ host, getSource, note } = {}) {
  const panel = document.createElement(host ? 'section' : 'dialog');
  panel.className = 'w-unreal-export';
  panel.setAttribute('aria-label', 'Export Scene / Car to Unreal (.glb)');
  const title = document.createElement('h2');
  title.textContent = 'Export Scene / Car to Unreal (.glb)';
  const help = document.createElement('p');
  help.textContent = note || 'Exports your saved Chester furnishings and Meridian paint from this browser.';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const fileLink = document.createElement('a');
  fileLink.className = 'w-btn';
  fileLink.hidden = true;
  const clearDownload = () => {
    if (fileLink.hasAttribute('href')) URL.revokeObjectURL(fileLink.href);
    fileLink.removeAttribute('href');
    fileLink.hidden = true;
  };
  const actions = document.createElement('div');
  actions.className = 'w-unreal-export-actions';
  let directory = null;
  let busy = false;
  const folder = button('Choose Unreal export folder', async () => {
    if (busy) return;
    directory = null;
    useDownload.hidden = true;
    try {
      const selection = await window.showDirectoryPicker({ id: 'tgg-unreal-exports', mode: 'readwrite' });
      if (selection.name !== 'unreal') {
        status.textContent = 'Select the unreal folder at ' + folderHint + '.';
        return;
      }
      directory = selection;
      status.textContent = 'Unreal folder selected. Choose a model to save there.';
      useDownload.hidden = false;
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = 'Folder access unavailable. Models can still download as .glb files.';
    }
  });
  const useDownload = button('Use browser downloads', () => {
    directory = null;
    useDownload.hidden = true;
    status.textContent = 'Models will use browser downloads.';
  });
  useDownload.hidden = true;
  folder.hidden = typeof window.showDirectoryPicker !== 'function';
  const guide = document.createElement('p');
  guide.textContent = folder.hidden
    ? 'Your browser downloads the GLB. Move it to ' + folderHint + ' before importing in Unreal.'
    : 'To save directly, choose ' + folderHint + ' in your checkout. Otherwise the browser downloads the GLB.';

  async function exportModel(kind) {
    if (busy) return;
    busy = true;
    clearDownload();
    modelButtons.forEach(node => { node.disabled = true; });
    folder.disabled = useDownload.disabled = true;
    status.textContent = 'Preparing the .glb…';
    try {
      const { exportUnrealGlb } = await import('../studio/unreal-export.js');
      if (!panel.isConnected) return;
      const { filename, blob } = await exportUnrealGlb(kind, getSource?.());
      if (!panel.isConnected) return;
      if (!directory) {
        fileLink.href = URL.createObjectURL(blob);
        fileLink.download = filename;
        fileLink.textContent = 'Download ' + filename;
        fileLink.hidden = false;
        status.textContent = 'Your .glb is ready to download.';
        fileLink.focus();
      } else if (await writeGlb(directory, blob, filename)) {
        status.textContent = 'Saved ' + filename + ' in the selected Unreal folder.';
      } else {
        status.textContent = 'Existing file was not replaced.';
      }
    } catch (error) {
      status.textContent = 'Export failed: ' + (error.message || error);
    } finally {
      busy = false;
      modelButtons.forEach(node => { node.disabled = false; });
      folder.disabled = useDownload.disabled = false;
    }
  }

  const modelButtons = [
    button('Export Chester Family House', () => exportModel('house')),
    button('Export Meridian Horizon', () => exportModel('car')),
  ];
  actions.append(folder, useDownload, ...modelButtons);
  panel.append(title, help, guide, actions, status, fileLink);
  if (!host) {
    panel.append(button('Close export', () => panel.close()));
    panel.addEventListener('close', () => { clearDownload(); panel.remove(); }, { once: true });
  }
  (host || document.body).append(panel);
  if (!host) panel.showModal();
  return panel;
}
