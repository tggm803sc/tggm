import { ASSET_REVIEW_CATEGORIES, MAX_REVIEW_BYTES, createAssetReviewPack, inspectAssetReviewPack } from './asset-packager.js';

function saveJson(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function mountAssetPackager(host, { getReadyHandoff, capturePreview }) {
  const id = (suffix) => host.querySelector('#gx-pack-' + suffix);
  host.innerHTML = [
    '<h2>Asset Packager</h2>',
    '<p class="gx-note">Bundle the validated model, original source, thumbnail and provenance for review. Nothing is uploaded or imported by this tool.</p>',
    '<label class="gx-field">Asset category <select id="gx-pack-category">',
    ...ASSET_REVIEW_CATEGORIES.map(category => '<option value="' + category + '">' + category + '</option>'),
    '</select></label>',
    '<label class="gx-field">Creator <input id="gx-pack-creator" maxlength="240" /></label>',
    '<label class="gx-field">Original source <input id="gx-pack-source" maxlength="240" /></label>',
    '<label class="gx-field">License or reuse terms <input id="gx-pack-license" maxlength="240" /></label>',
    '<label class="gx-field">Review notes (optional) <input id="gx-pack-notes" maxlength="600" /></label>',
    '<button class="gx-btn primary" id="gx-pack-export" type="button">Download review pack</button>',
    '<label class="gx-field">Inspect a review pack without importing <input id="gx-pack-file" type="file" accept=".json,application/json" /></label>',
    '<p class="gx-note" id="gx-pack-status" role="status">Build and validate a World handoff to export a review pack.</p>',
    '<div id="gx-pack-results" hidden>',
    '<img id="gx-pack-preview" alt="Packaged asset thumbnail" />',
    '<p class="gx-note" id="gx-pack-summary"></p>',
    '<details id="gx-pack-details"><summary id="gx-pack-check-count">Import checks and warnings</summary><ul class="gx-checks" id="gx-pack-checks"></ul></details>',
    '<label class="gx-field"><span><input type="checkbox" id="gx-pack-reviewed" /> I reviewed the source, license and checks.</span></label>',
    '<button class="gx-btn" id="gx-pack-extract" type="button" disabled>Download verified handoff for separate import</button>',
    '</div>',
  ].join('');

  let reviewedPack = null;
  let previewUrl = null;
  let inspection = 0;
  const status = (message) => { id('status').textContent = message; };
  function clearReview() {
    reviewedPack = null;
    id('reviewed').checked = false;
    id('extract').disabled = true;
    id('results').hidden = true;
    id('preview').removeAttribute('src');
    id('details').open = false;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }
  id('export').addEventListener('click', async () => {
    id('export').disabled = true;
    try {
      const handoff = getReadyHandoff();
      if (!handoff) throw new Error('Build and validate a World handoff before exporting.');
      const provenance = {};
      for (const field of ['category', 'creator', 'source', 'license', 'notes']) provenance[field] = id(field).value;
      const preview = await capturePreview();
      const packet = await createAssetReviewPack({ handoff, preview, provenance });
      saveJson(packet.text, packet.manifest.assetId + '-' + packet.manifest.version + '.tggreview.json');
      status('Review pack downloaded. The asset is not imported or placed.');
    } catch (error) {
      status('Pack not exported: ' + error.message);
    } finally {
      id('export').disabled = false;
    }
  });

  id('file').addEventListener('change', async (event) => {
    const index = ++inspection;
    clearReview();
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    status('Checking archive, original World handoff and preview hashes…');
    try {
      if (file.size > MAX_REVIEW_BYTES) throw new Error('Review pack exceeds 64 MiB.');
      const packet = await inspectAssetReviewPack(await file.text());
      if (index !== inspection) return;
      reviewedPack = packet;
      previewUrl = URL.createObjectURL(new Blob([packet.preview], { type: 'image/png' }));
      id('preview').src = previewUrl;
      id('summary').textContent = [
        packet.manifest.assetId + '@' + packet.manifest.version,
        packet.provenance.category,
        'Creator: ' + packet.provenance.creator,
        'Source: ' + packet.provenance.source,
        'License: ' + packet.provenance.license,
        packet.provenance.notes ? 'Notes: ' + packet.provenance.notes : '',
      ].filter(Boolean).join(' · ');
      id('check-count').textContent = packet.checks.length + ' import checks passed · ' + packet.warnings.length + ' review warnings';
      id('checks').replaceChildren(...[...packet.checks.map(check => ({ label: 'Pass', detail: check.detail })),
        ...packet.warnings.map(warning => ({ label: 'Review', detail: warning }))].map(row => {
        const item = document.createElement('li');
        item.classList.toggle('ok', row.label === 'Pass');
        const label = document.createElement('strong');
        label.textContent = row.label;
        const detail = document.createElement('span');
        detail.textContent = row.detail;
        item.append(label, detail);
        return item;
      }));
      id('results').hidden = false;
      status('Verified for review. Nothing was imported.');
    } catch (error) {
      if (index === inspection) status('Pack rejected: ' + error.message);
    }
  });

  id('reviewed').addEventListener('change', () => {
    id('extract').disabled = !reviewedPack || !id('reviewed').checked;
  });
  id('extract').addEventListener('click', () => {
    if (!reviewedPack || !id('reviewed').checked) return;
    const { manifest, handoffText } = reviewedPack;
    saveJson(handoffText, manifest.assetId + '-' + manifest.version + '.tggworld.json');
    status('Verified handoff downloaded. Use World handoff import separately if approved.');
  });
}
