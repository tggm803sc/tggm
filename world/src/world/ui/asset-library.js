/**
 * TGG World — the in-game World Asset Library.
 *
 * This is the normal player-facing surface for delivered assets: it lists what
 * was approved and delivered, shows where each one stands, and lets a player
 * preview, place, move, rotate, scale, replace and remove them. It edits the
 * placement document only; a career save is never read or written here.
 */
import { h } from '../../ui/dom.js';

const STEP = 1.5;
const TURN = Math.PI / 12;
const SCALE_STEP = 0.25;

const style = document.createElement('style');
style.textContent = `
.w-assets { position: fixed; inset: 0; z-index: 96; display: flex; align-items: center; justify-content: center;
  padding: 16px; background: rgba(4, 6, 10, .78); backdrop-filter: blur(6px); }
.w-assets-shell { display: flex; flex-direction: column; width: min(980px, 100%); max-height: min(760px, 100%);
  border-radius: 16px; border: 1px solid rgba(124, 246, 201, .22); background: #0b1116; color: #e8f3ef; overflow: hidden; }
.w-assets-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, .07); }
.w-assets-head h2 { margin: 2px 0 4px; font-size: 20px; }
.w-assets-kicker { font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: #7cf6c9; }
.w-assets-sub { margin: 0; font-size: 12px; color: #8fa39c; max-width: 56ch; }
.w-assets-body { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 0; flex: 1; min-height: 0; }
.w-assets-col { padding: 14px; overflow-y: auto; }
.w-assets-col + .w-assets-col { border-left: 1px solid rgba(255, 255, 255, .07); }
.w-assets-title { font-size: 11px; letter-spacing: .1em; text-transform: uppercase; color: #8fa39c; margin: 0 0 8px; }
.w-assets-empty { font-size: 12px; color: #8fa39c; border: 1px dashed rgba(255, 255, 255, .14); border-radius: 10px; padding: 14px; }
.w-assets-card { border: 1px solid rgba(255, 255, 255, .1); border-radius: 12px; padding: 10px; margin-bottom: 10px; background: rgba(255,255,255,.02); }
.w-assets-card-head { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
.w-assets-name { font-weight: 600; font-size: 13px; }
.w-assets-meta { font-size: 10px; color: #8fa39c; }
.w-assets-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.w-assets-btn { border: 1px solid rgba(255, 255, 255, .16); background: rgba(255,255,255,.04); color: #e8f3ef;
  border-radius: 8px; padding: 6px 10px; font-size: 11px; cursor: pointer; }
.w-assets-btn:hover { border-color: rgba(124, 246, 201, .5); }
.w-assets-btn.primary { background: rgba(124, 246, 201, .16); border-color: rgba(124, 246, 201, .5); color: #eafff7; }
.w-assets-btn.danger { border-color: rgba(255, 138, 128, .5); color: #ffb3ad; }
.w-assets-btn:disabled { opacity: .45; cursor: default; }
.w-assets-badge { font-size: 9px; letter-spacing: .06em; text-transform: uppercase; border-radius: 999px;
  padding: 2px 7px; border: 1px solid rgba(255, 255, 255, .18); color: #b9c8c2; }
.w-assets-badge.cleared { border-color: rgba(124, 246, 201, .5); color: #7cf6c9; }
.w-assets-badge.review, .w-assets-badge.unspecified { border-color: rgba(255, 196, 120, .5); color: #ffc478; }
.w-assets-foot { display: flex; justify-content: space-between; gap: 10px; align-items: center; padding: 10px 14px;
  border-top: 1px solid rgba(255, 255, 255, .07); font-size: 11px; color: #8fa39c; }
.w-assets-status { font-size: 11px; color: #cfe3dd; min-height: 1.4em; padding: 0 14px 12px; }
@media (max-width: 760px) {
  .w-assets { padding: 8px; }
  .w-assets-body { grid-template-columns: minmax(0, 1fr); }
  .w-assets-col + .w-assets-col { border-left: 0; border-top: 1px solid rgba(255, 255, 255, .07); }
  /* Thumbs, not mice: a 28 px button is a coin toss on a phone. */
  .w-assets-btn { min-height: 38px; min-width: 38px; padding: 9px 12px; font-size: 12px; }
  .w-assets-actions { gap: 8px; }
  .w-assets-head { padding: 12px; }
  .w-assets-head .w-icon-btn { min-width: 40px; min-height: 40px; }
  .w-assets-col { padding: 12px; }
}
@media (max-width: 420px) {
  .w-assets-btn { min-height: 42px; min-width: 42px; }
  .w-assets-name { font-size: 12px; }
}
`;

let stylesMounted = false;
function mountStyles() {
  if (stylesMounted || typeof document === 'undefined') return;
  document.head.appendChild(style);
  stylesMounted = true;
}

export function openAssetLibrary({ session, onClose = null } = {}) {
  mountStyles();
  if (!session || typeof session.worldAssetLibrary !== 'function') {
    throw new Error('openAssetLibrary needs a running World session');
  }
  let confirmRemove = null;
  let status = 'Select an asset to preview or place it.';

  const overlay = h('div', { class: 'w-assets', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'World asset library' });
  const shell = h('div', { class: 'w-assets-shell' });
  const listColumn = h('div', { class: 'w-assets-col' });
  const placeColumn = h('div', { class: 'w-assets-col' });
  const statusLine = h('p', { class: 'w-assets-status', text: status });

  function close() {
    overlay.remove();
    onClose?.();
  }

  function describeAsset(asset) {
    const bits = [`v${asset.version}`, `${asset.triangles} tris`].filter(Boolean);
    return bits.join(' · ');
  }

  function renderAssets(library) {
    listColumn.innerHTML = '';
    listColumn.appendChild(h('p', { class: 'w-assets-title', text: 'Delivered assets' }));
    if (!library.assets.length) {
      listColumn.appendChild(
        h('div', {
          class: 'w-assets-empty',
          text: 'Nothing delivered yet. Approve an asset in the 3D Builder, then choose Deliver to World.',
        }),
      );
      return;
    }
    library.assets.forEach((asset) => {
      const card = h('div', { class: 'w-assets-card' });
      card.appendChild(
        h(
          'div',
          { class: 'w-assets-card-head' },
          h('span', { class: 'w-assets-name', text: asset.name || asset.assetId }),
          h('span', { class: `w-assets-badge ${asset.license?.status || 'unspecified'}`, text: asset.license?.status || 'unspecified' }),
        ),
      );
      card.appendChild(h('p', { class: 'w-assets-meta', text: `${describeAsset(asset)} · ${asset.availableProfiles?.join(' / ') || 'pc'}` }));
      if (asset.license && asset.license.distributable === false) {
        card.appendChild(h('p', { class: 'w-assets-meta', text: asset.license.message }));
      }
      const actions = h('div', { class: 'w-assets-actions' });
      actions.appendChild(
        h('button', {
          class: 'w-assets-btn',
          type: 'button',
          text: 'Preview',
          onclick: async () => {
            const mounted = await session.previewDelivered(asset.assetId);
            status = mounted?.mounted === false
              ? `Preview refused: ${mounted.errors?.[0]?.message || 'the asset could not be mounted'}.`
              : `Previewing ${asset.assetId} in front of you · ${mounted?.triangles ?? 0} tris drawn.`;
            render();
          },
        }),
      );
      actions.appendChild(
        h('button', {
          class: 'w-assets-btn primary',
          type: 'button',
          text: 'Place here',
          onclick: async () => {
            const placed = await session.placeDelivered({ assetId: asset.assetId });
            status = placed.ok
              ? `Placed ${asset.assetId}.${placed.nudged ? ' The wall was in the way, so it went as far forward as there is floor.' : ''}${placed.clamped ? ' Moved to the edge of the site — that spot is outside the buildable area.' : ''} Use the layout controls on the right to move it.`
              : `Could not place it: ${placed.message || placed.error}`;
            render();
          },
        }),
      );
      if (asset.previousVersion) {
        actions.appendChild(
          h('button', {
            class: 'w-assets-btn',
            type: 'button',
            text: `Roll back to v${asset.previousVersion}`,
            onclick: async () => {
              const mounted = await session.rollbackDelivered(asset.assetId);
              // Report the version the loader actually mounted, not the one the
              // ledger promised: a silent fallback to current would look fine here.
              status = mounted?.mounted === false
                ? `Rollback refused: ${mounted.errors?.[0]?.message || 'no previous delivery'}.`
                : `Mounted v${mounted?.version || asset.previousVersion} (previous) for inspection — ${mounted?.triangles ?? 0} tris. The ledger still lists v${asset.version}.`;
              render();
            },
          }),
        );
      }
      card.appendChild(actions);
      listColumn.appendChild(card);
    });
  }

  function renderPlacements(library) {
    placeColumn.innerHTML = '';
    placeColumn.appendChild(h('p', { class: 'w-assets-title', text: `Placed in the world (${library.placements.length})` }));
    if (!library.placements.length) {
      placeColumn.appendChild(h('div', { class: 'w-assets-empty', text: 'No placed assets yet. Place one from the delivered list.' }));
      return;
    }
    library.placements.forEach((placement) => {
      const asset = library.assets.find((entry) => entry.assetId === placement.assetId);
      const card = h('div', { class: 'w-assets-card' });
      card.appendChild(
        h(
          'div',
          { class: 'w-assets-card-head' },
          h('span', { class: 'w-assets-name', text: asset?.name || placement.assetId }),
          h('span', { class: 'w-assets-meta', text: `${placement.x.toFixed(1)}, ${placement.z.toFixed(1)}` }),
        ),
      );
      card.appendChild(
        h('p', {
          class: 'w-assets-meta',
          text: `facing ${(placement.heading * 180 / Math.PI).toFixed(0)}° · scale ${placement.scale.toFixed(2)}`,
        }),
      );
      const move = h('div', { class: 'w-assets-actions' });
      const nudge = (dx, dz) =>
        session.updatePlaced(placement.id, { x: placement.x + dx, z: placement.z + dz });
      [
        ['←', -STEP, 0],
        ['→', STEP, 0],
        ['↑', 0, -STEP],
        ['↓', 0, STEP],
      ].forEach(([label, dx, dz]) => {
        move.appendChild(
          h('button', {
            class: 'w-assets-btn',
            type: 'button',
            text: label,
            'aria-label': `Move ${label}`,
            onclick: () => {
              const result = nudge(dx, dz);
              status = result.ok ? 'Moved.' : result.message;
              render();
            },
          }),
        );
      });
      move.appendChild(
        h('button', {
          class: 'w-assets-btn',
          type: 'button',
          text: '↺',
          'aria-label': 'Rotate left',
          onclick: () => {
            session.updatePlaced(placement.id, { heading: placement.heading - TURN });
            status = 'Rotated.';
            render();
          },
        }),
      );
      move.appendChild(
        h('button', {
          class: 'w-assets-btn',
          type: 'button',
          text: '↻',
          'aria-label': 'Rotate right',
          onclick: () => {
            session.updatePlaced(placement.id, { heading: placement.heading + TURN });
            status = 'Rotated.';
            render();
          },
        }),
      );
      move.appendChild(
        h('button', {
          class: 'w-assets-btn',
          type: 'button',
          text: '−',
          'aria-label': 'Scale down',
          onclick: () => {
            session.updatePlaced(placement.id, { scale: placement.scale - SCALE_STEP });
            status = 'Scaled.';
            render();
          },
        }),
      );
      move.appendChild(
        h('button', {
          class: 'w-assets-btn',
          type: 'button',
          text: '+',
          'aria-label': 'Scale up',
          onclick: () => {
            session.updatePlaced(placement.id, { scale: placement.scale + SCALE_STEP });
            status = 'Scaled.';
            render();
          },
        }),
      );
      card.appendChild(move);

      const swap = h('div', { class: 'w-assets-actions' });
      const alternatives = library.assets.filter((entry) => entry.assetId !== placement.assetId);
      if (alternatives.length) {
        const next = alternatives[(alternatives.findIndex((entry) => entry.assetId === placement.assetId) + 1) % alternatives.length] || alternatives[0];
        swap.appendChild(
          h('button', {
            class: 'w-assets-btn',
            type: 'button',
            text: `Replace with ${next.name || next.assetId}`,
            onclick: async () => {
              const replaced = await session.replacePlaced(placement.id, next.assetId);
              status = replaced.ok ? `Replaced with ${next.assetId}.` : `Replace failed: ${replaced.message}`;
              render();
            },
          }),
        );
      }
      swap.appendChild(
        h('button', {
          class: 'w-assets-btn danger',
          type: 'button',
          text: confirmRemove === placement.id ? 'Confirm remove' : 'Remove',
          onclick: () => {
            if (confirmRemove !== placement.id) {
              confirmRemove = placement.id;
              status = 'Press Confirm remove to take this asset out of the world.';
              render();
              return;
            }
            confirmRemove = null;
            const removed = session.removePlaced(placement.id);
            status = removed.ok ? 'Removed from the world.' : removed.message;
            render();
          },
        }),
      );
      card.appendChild(swap);
      placeColumn.appendChild(card);
    });
  }

  function render() {
    const library = session.worldAssetLibrary();
    renderAssets(library);
    renderPlacements(library);
    statusLine.textContent = status;
    footer.textContent = `Stored in ${library.store === 'indexeddb' ? 'IndexedDB' : library.store} · ${library.assets.length} delivered · ${library.placements.length} placed${library.note ? ` · ${library.note}` : ''}`;
  }

  const footer = h('div', { class: 'w-assets-foot' });
  shell.appendChild(
    h(
      'div',
      { class: 'w-assets-head' },
      h(
        'div',
        {},
        h('p', { class: 'w-assets-kicker', text: 'TGG World' }),
        h('h2', { text: 'World asset library' }),
        h('p', {
          class: 'w-assets-sub',
          text: 'Approved assets delivered from the 3D Builder. Placing one changes the world layout only — career progress, identity and missions are untouched.',
        }),
      ),
      h('button', { class: 'w-icon-btn', type: 'button', text: '✕', 'aria-label': 'Close asset library', onclick: close }),
    ),
  );
  shell.appendChild(h('div', { class: 'w-assets-body' }, listColumn, placeColumn));
  shell.appendChild(statusLine);
  shell.appendChild(footer);
  overlay.appendChild(shell);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });
  document.body.appendChild(overlay);
  render();
  return { close, render };
}
