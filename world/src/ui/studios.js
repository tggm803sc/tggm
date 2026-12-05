/**
 * Immersive studios that live over the viewport: 3D scanning and motion capture.
 * Both stop their camera and AI sessions when closed.
 */
import { app, on, setMode } from '../core/state.js';
import { addScanToScene } from '../scan/silhouette.js';
import { analyzeFace, scanFace, createCharacterFromFace } from '../scan/facefit.js';
import { environmentFromImages, loadEquirect } from '../vfx/environment.js';
import {
  autoCaptureTurntable,
  cameraCapabilities,
  captureVideoFrame,
  filesToScanShots,
  filesToShots,
  startCamera,
  stopCamera,
} from '../scan/capture.js';
import {
  captureCoverage,
  createScanSession,
  exportScanGLB,
  reconstructScan,
  saveScanToCatalog,
  touchScanSession,
} from '../scan/reconstruction.js';
import { createRiggedCharacterFromBodyScan } from '../scan/bodyfit.js';
import { depthCapabilities, depthSummary } from '../scan/depth.js';
import { formatMocapCapabilities, mocapCapabilities, startMocapSession } from '../anim/mocap.js';
import { retryMocapStart } from '../anim/mocap-retry.js';
import { currentCharacter, anyCharacter } from '../character/humanoid.js';
import { providerReady } from '../ai/providers.js';
import { ui, setStudio } from './state.js';
import { toast } from './toast.js';
import {
  h,
  clear,
  btn,
  iconBtn,
  section,
  slider,
  toggle,
  emptyState,
  openFilePicker,
} from './dom.js';
import { openSettings } from './settings.js';

let sessionCleanup = null;

export function closeActiveStudio() {
  stopCamera();
  if (ui.mocap.session) {
    try {
      ui.mocap.session.stop();
    } catch {
      // already closed
    }
    ui.mocap.session = null;
  }
  sessionCleanup?.();
  sessionCleanup = null;
  ui.scan.streaming = false;
  ui.scan.busy = false;
  if (ui.studio) setStudio(null);
  const layer = document.getElementById('studio-layer');
  if (layer) {
    layer.hidden = true;
    layer.innerHTML = '';
  }
  document.body.classList.remove('studio-open');
}

function openLayer(name, title, subtitle) {
  closeActiveStudio();
  const layer = document.getElementById('studio-layer');
  layer.hidden = false;
  layer.innerHTML = '';
  document.body.classList.add('studio-open');
  setStudio(name);
  const overlay = h(
    'div',
    { class: `studio studio-${name}` },
    h(
      'div',
      { class: 'studio-head' },
      h('div', {}, h('span', { class: 'studio-kicker', text: 'TGG STUDIO' }), h('h2', { text: title }), h('p', { text: subtitle })),
      h('div', { class: 'studio-head-actions' }, iconBtn('✕', 'Close studio', () => closeActiveStudio())),
    ),
    h('div', { class: 'studio-body' }),
  );
  layer.appendChild(overlay);
  return { layer, overlay, body: overlay.querySelector('.studio-body') };
}

/* ------------------------------------------------------------------ *
 * Scan studio
 * ------------------------------------------------------------------ */

export function openScanStudio({ tab = 'object' } = {}) {
  ui.scan.tab = tab;
  const { body } = openLayer(
    'scan',
    'Reality Scan',
    'Turn the real world into editable 3D. Photos stay on this device.',
  );
  const side = h('aside', { class: 'studio-side' });
  const stage = h('section', { class: 'scan-stage' });
  body.append(side, stage);

  const tabs = [
    { id: 'face', label: 'Face' },
    { id: 'body', label: 'Full Body' },
    { id: 'object', label: 'Object' },
    { id: 'environment', label: 'Environment' },
  ];
  side.appendChild(
    h(
      'div',
      { class: 'studio-tabs' },
      tabs.map((t) =>
        h('button', {
          type: 'button',
          class: `studio-tab ${ui.scan.tab === t.id ? 'active' : ''}`,
          onclick: () => {
            stopCamera();
            ui.scan.tab = t.id;
            openScanStudio({ tab: t.id });
          },
          text: t.label,
        }),
      ),
    ),
  );
  side.appendChild(scanTips(ui.scan.tab));
  side.appendChild(
    btn('Close studio', () => closeActiveStudio(), { icon: '✕' }),
  );
  renderScanTab(stage, side);
}

function scanTips(tab) {
  const tips = {
    face: [
      'Front-facing, even light, plain background.',
      'The local fit reads proportions and skin tone; AI vision is sharper when a provider key is set.',
      'Fits onto any character in the scene — nothing is uploaded unless you enable AI.',
    ],
    body: [
      'Stand centred with the full body in frame.',
      'Slowly walk a full circle while auto-capture runs (12 frames).',
      'Plain background, even light, arms slightly away from the body.',
    ],
    object: [
      'Place the object on a plain surface, centred.',
      'Orbit with the camera or rotate the object between captures.',
      '8–16 photos or sampled video frames give the best silhouette intersection.',
    ],
    environment: [
      'Photograph the space from several positions around its perimeter.',
      'Volume reconstruction needs four or more views covering the missing sides; gaps over 120° are rejected.',
      'Apply captured lighting separately when you only need a palette/environment relight.',
      'A panorama drives image-based lighting; it is not a reconstructed room mesh.',
    ],
  };
  return h(
    'div',
    { class: 'studio-tips' },
    (tips[tab] || tips.object).map((tip) => h('p', { text: tip })),
  );
}

function renderScanTab(stage, side) {
  clear(stage);
  if (ui.scan.tab === 'face') return buildFaceScan(stage);
  if (ui.scan.tab === 'environment') return buildEnvScan(stage);
  return buildObjectScan(stage, ui.scan.tab === 'body');
}

function ensureScanSession(kind) {
  ui.scan.sessions = ui.scan.sessions || {};
  let session = ui.scan.sessions[kind];
  if (!session) {
    const label = kind === 'body' ? 'Full body' : kind === 'environment' ? 'Environment' : 'Object';
    session = createScanSession({ kind, name: `${label} scan` });
    ui.scan.sessions[kind] = session;
  }
  ui.scan.session = session;
  ui.scan.shots = session.shots;
  return session;
}

function depthCard() {
  const capabilities = depthCapabilities();
  return section(
    'Depth capability',
    [
      h('p', { class: 'muted tiny', text: depthSummary(capabilities) }),
      h('div', { class: 'row gap wrap' }, [
        h('span', { class: 'badge' }, h('span', { text: 'RGB fallback' })),
        h('span', { class: 'muted mono tiny', text: capabilities.secureContext ? 'secure context' : 'HTTPS required for camera' }),
        h('span', { class: 'muted mono tiny', text: capabilities.xr ? 'WebXR present' : 'no WebXR' }),
      ]),
      h('p', { class: 'muted tiny', text: 'Depth hardware is only used when a browser exposes readable depth frames. No depth values are invented.' }),
    ],
    { open: false },
  );
}

function shotSourceLabel(shot) {
  if (shot?.source === 'camera') return 'LIVE';
  if (shot?.source === 'video') return 'VIDEO';
  return 'IMPORT';
}

function shotSourceSummary(shots) {
  const counts = { camera: 0, video: 0, import: 0 };
  (shots || []).forEach((shot) => {
    if (shot?.source === 'camera') counts.camera += 1;
    else if (shot?.source === 'video') counts.video += 1;
    else counts.import += 1;
  });
  return `${counts.camera} live · ${counts.video} video · ${counts.import} imported`;
}

function stageStatusLabel(status) {
  if (status === 'done') return 'done';
  if (status === 'error') return 'failed';
  if (status === 'running') return 'running';
  return 'pending';
}

function renderJobProgress(host, job) {
  if (!host || !job) return;
  clear(host);
  host.hidden = false;
  host.append(
    h(
      'div',
      { class: 'progress-head' },
      h('span', { text: job.message || job.phase }),
      h('strong', { text: `${Math.round((job.progress || 0) * 100)}%` }),
    ),
    h('div', { class: 'progress-bar' }, h('i', { style: `width:${Math.round((job.progress || 0) * 100)}%` })),
    h(
      'div',
      { class: 'scan-stage-list' },
      (job.stages || []).map((stage) =>
        h(
          'span',
          { class: `scan-stage-chip ${stageStatusLabel(stage.status)}` },
          stage.label || stage.id,
        ),
      ),
    ),
  );
}

function scanResultActions(result, { kind = 'object', isBody = false } = {}) {
  const name = result.scan?.name || (isBody ? 'Body Scan' : kind === 'environment' ? 'Environment Volume' : 'Object Scan');
  return h('div', { class: 'row gap wrap' }, [
    btn('Add to scene', () => {
      addScanToScene(result, { name });
      toast('Reconstruction added to the universe.', 'success');
      closeActiveStudio();
    }, { variant: 'primary', icon: '＋' }),
    btn('Save to catalog', async () => {
      try {
        await saveScanToCatalog(result, { name, kind });
        toast('Scan saved to the shared catalog.', 'success');
      } catch (err) {
        toast(`Catalog save failed: ${err.message || err}`, 'error', 5000);
      }
    }, { icon: '❒' }),
    btn('Export GLB', async () => {
      const res = await exportScanGLB(result, { filename: `${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'tgg-scan'}.glb` });
      toast(res.ok ? `GLB exported (${(res.bytes / 1024).toFixed(0)} KB, validated).` : res.message, res.ok ? 'success' : 'error', 5000);
    }, { icon: '⇩' }),
    isBody
      ? btn('Create rigged character', async () => {
          try {
            const { char } = await createRiggedCharacterFromBodyScan(result, {
              referenceHeight: Number(ui.scan.referenceHeight) || 0,
              name: 'Scan Subject',
              rawName: `${name} raw`,
              saveRaw: saveScanToCatalog,
            });
            toast(`Created ${char.params.name} with ${char.boneList.length} bones. Raw scan kept separately.`, 'success', 5000);
            closeActiveStudio();
            setMode('character');
          } catch (err) {
            toast(`Character creation failed: ${err.message || err}`, 'error', 5000);
          }
        }, { variant: 'primary', icon: '☺' })
      : null,
  ]);
}

function buildFaceScan(stage) {
  const targetSelect = h(
    'select',
    { class: 'select', id: 'face-target' },
    [...app.characters.values()].map((c) => h('option', { value: c.id, selected: c.id === (currentCharacter()?.id || anyCharacter()?.id) }, c.params.name)),
  );
  const previewWrap = h('div', { class: 'face-preview' });
  const resultBox = h('div', { class: 'scan-result' });
  const renderPreview = () => {
    clear(previewWrap);
    if (ui.scan.facePhoto) {
      const img = h('img', { src: ui.scan.facePhoto, alt: 'Face capture' });
      previewWrap.appendChild(img);
      previewWrap.appendChild(
        h('span', { class: 'face-source', text: ui.scan.faceSource === 'camera' ? 'LIVE CAMERA' : 'IMPORTED IMAGE' }),
      );
    } else {
      previewWrap.appendChild(
        h('div', { class: 'camera-placeholder' }, h('span', { text: '◉' }), h('p', { text: 'Add a clear portrait to fit a face.' })),
      );
    }
  };
  renderPreview();

  const aiToggle = toggle({
    label: 'Use AI vision (optional)',
    checked: ui.scan.useAI,
    onChange: (v) => {
      if (v && !providerReady()) {
        toast('Add a Google AI Studio or TGG AI key in Settings first.', 'info', 5000);
        openSettings();
        return;
      }
      ui.scan.useAI = v;
    },
    hint: providerReady() ? 'Provider configured' : 'Local fitting always works without a key',
  });

  const run = async () => {
    if (!ui.scan.facePhoto) {
      toast('Capture or import a portrait first.', 'info');
      return;
    }
    clear(resultBox);
    resultBox.appendChild(h('p', { class: 'muted', text: 'Analysing face…' }));
    try {
      const local = await analyzeFace(ui.scan.facePhoto);
      ui.scan.faceResult = local;
      const char = app.characters.get(targetSelect.value) || anyCharacter();
      if (!char) {
        clear(resultBox);
        resultBox.appendChild(
          h('div', { class: 'scan-result-card' }, [
            h('strong', { text: 'Face analysed' }),
            h('p', { class: 'muted', text: 'There is no character to fit onto. Create an editable character from this scan, or fit it to an existing rigged character.' }),
            h('div', { class: 'row gap wrap' }, [
              btn('Create scanned character', () => {
                try {
                  const { char } = createCharacterFromFace(local, { name: 'Face Scan' });
                  toast(`Created ${char.params.name} with the captured face and a ${char.boneList.length}-bone rig.`, 'success', 5000);
                  closeActiveStudio();
                  setMode('character');
                } catch (err) {
                  toast(`Could not create character: ${err.message || err}`, 'error', 5000);
                }
              }, { variant: 'primary', icon: '☺' }),
              btn('Add blank character', async () => {
                const { addCharacter } = await import('../character/humanoid.js');
                addCharacter({});
                closeActiveStudio();
              }, { icon: '＋' }),
            ]),
          ]),
        );
        return;
      }
      const outcome = await scanFace(ui.scan.facePhoto, { character: char, useAI: ui.scan.useAI });
      clear(resultBox);
      resultBox.appendChild(
        h('div', { class: 'scan-result-card' }, [
          h('strong', { text: outcome.ok ? 'Face fitted' : 'Analysis ready' }),
          h('p', { class: 'muted', text: outcome.message }),
          h('div', { class: 'stat-grid small' }, [
            h('div', { class: 'stat' }, h('span', { text: 'Confidence' }), h('strong', { text: `${Math.round((local.confidence || 0.5) * 100)}%` })),
            h('div', { class: 'stat' }, h('span', { text: 'Source' }), h('strong', { text: outcome.result?.source === 'ai-vision' ? 'AI vision' : 'Local fit' })),
          ]),
          ui.scan.useAI ? null : h('p', { class: 'muted tiny', text: 'Tip: activating AI vision refines the fit with a multimodal model.' }),
          btn('Back to the scene', () => closeActiveStudio(), { variant: 'primary', icon: '→' }),
        ]),
      );
    } catch (err) {
      clear(resultBox);
      resultBox.appendChild(h('p', { class: 'error-text', text: err.message || String(err) }));
    }
  };

  stage.appendChild(
    h(
      'div',
      { class: 'face-scan-grid' },
      h(
        'div',
        { class: 'scan-main' },
        previewWrap,
        h(
          'div',
          { class: 'scan-actions' },
          btn('Import portrait', () => openFilePicker({
            accept: 'image/*',
            onFiles: async (files) => {
              const [shot] = await filesToShots(files);
              if (shot) {
                ui.scan.facePhoto = shot.dataUrl;
                ui.scan.faceSource = 'import';
                renderPreview();
              }
            },
          }), { icon: '⇪' }),
          btn('Use camera', () => openFaceCamera(stage, renderPreview), { icon: '◉' }),
          btn('Fit to character', run, { variant: 'primary', icon: '✧' }),
        ),
      ),
      h(
        'aside',
        { class: 'scan-options' },
        section('Target character', [targetSelect], { open: true }),
        section('Matching', [aiToggle, h('p', { class: 'muted tiny', text: 'Photos never leave this device unless AI vision is enabled.' }), h('p', { class: 'muted tiny', text: depthSummary() })], { open: true }),
        resultBox,
      ),
    ),
  );
}

function openFaceCamera(stage, onDone) {
  const wrap = h('div', { class: 'camera-frame' });
  const video = h('video', { playsinline: true, autoplay: true, muted: true, class: 'camera-video' });
  const status = h('p', { class: 'muted', text: 'Starting camera…' });
  wrap.append(video, status);
  stage.prepend(wrap);
  startCamera(video, { facing: 'user' })
    .then(() => {
      status.textContent = 'Frame your face, then capture.';
      const capture = btn('Capture portrait', () => {
        try {
          const shot = captureVideoFrame(video, { size: 720, mirrored: false });
          ui.scan.facePhoto = shot.dataUrl;
          ui.scan.faceSource = 'camera';
          stopCamera();
          wrap.remove();
          onDone();
          toast('Portrait captured.', 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
      }, { variant: 'primary', icon: '◎' });
      wrap.appendChild(h('div', { class: 'scan-actions' }, capture, btn('Cancel', () => {
        stopCamera();
        wrap.remove();
      }, { icon: '✕' })));
    })
    .catch((err) => {
      status.textContent = err.message;
      wrap.appendChild(btn('Close', () => wrap.remove(), { icon: '✕' }));
    });
}

function buildObjectScan(stage, isBody) {
  const kind = isBody ? 'body' : 'object';
  const session = ensureScanSession(kind);
  const shots = session.shots;
  ui.scan.resolution = ui.scan.resolution || (isBody ? 54 : 46);
  const shotsEl = h('div', { class: 'shot-grid' });
  const shotCount = h('strong', { text: String(shots.length) });
  const coverageLine = h('p', { class: 'muted mono tiny' });
  const progressBox = h('div', { class: 'scan-progress', hidden: true });
  const resultBox = h('div', { class: 'scan-result' });
  let video = null;
  let busy = false;

  const syncSession = () => touchScanSession(session);
  const renderCoverage = () => {
    const coverage = captureCoverage(shots);
    coverageLine.textContent = `${coverage.views} views · ${coverage.uniqueViews} distinct angles · max gap ${coverage.maxGapDeg.toFixed(0)}°${coverage.complete ? ' · full orbit' : ' · add the missing side'} · ${shotSourceSummary(shots)}`;
  };
  const renderShots = () => {
    clear(shotsEl);
    if (!shots.length) {
      shotsEl.appendChild(emptyState('No photos yet.', 'Auto-capture a turntable or import photos from disk.'));
    }
    shots.forEach((shot, index) => {
      const title =
        shot.videoTime != null
          ? `${shot.name || 'Video'} · ${Number(shot.videoTime).toFixed(2)} s`
          : shot.source === 'camera'
            ? 'Live camera capture'
            : shot.name || 'Imported image';
      const thumb = h(
        'div',
        { class: 'shot-thumb' },
        h('img', { src: shot.dataUrl, alt: `Capture ${index + 1}`, title }),
        h('span', { class: 'shot-index', text: String(index + 1).padStart(2, '0') }),
        h('span', { class: 'shot-source', text: shotSourceLabel(shot) }),
        iconBtn('✕', 'Remove photo', () => {
          shots.splice(index, 1);
          syncSession();
          renderShots();
        }),
      );
      shotsEl.appendChild(thumb);
    });
    shotCount.textContent = String(shots.length);
    renderCoverage();
  };
  renderShots();

  const captureBtn = btn('Capture photo', () => {
    if (!video) {
      toast('Start the camera first.', 'info');
      return;
    }
    try {
      const shot = captureVideoFrame(video, { size: 720 });
      shot.angle = (shots.length / 12) * Math.PI * 2;
      shot.source = 'camera';
      shots.push(shot);
      touchScanSession(session, { status: 'capturing' });
      renderShots();
    } catch (err) {
      toast(err.message, 'error');
    }
  }, { icon: '◉' });

  captureBtn.disabled = true;
  const autoBtn = btn('Auto-capture 12', async () => {
    if (!video) {
      toast('Start the camera first.', 'info');
      return;
    }
    autoBtn.disabled = true;
    toast('Auto-capture running — walk a slow full circle.', 'info', 5000);
    const taken = await autoCaptureTurntable(video, {
      count: 12,
      interval: 650,
      onShot: (shot, index) => {
        shot.angle = (index / 12) * Math.PI * 2;
        shot.source = 'camera';
        shots.push(shot);
        touchScanSession(session, { status: 'capturing' });
        renderShots();
      },
    });
    autoBtn.disabled = false;
    toast(`${taken.length} photos captured.`, 'success');
  }, { icon: '⟳' });
  autoBtn.disabled = true;

  const renderResult = (result) => {
    clear(resultBox);
    const quality = result.quality;
    const transform = result.transform;
    const size = transform?.size
      ? `${Number(transform.size.x).toFixed(2)} × ${Number(transform.size.y).toFixed(2)} × ${Number(transform.size.z).toFixed(2)} ${transform.unit === 'm' ? 'm' : 'relative units'}`
      : 'unknown';
    resultBox.appendChild(
      h('div', { class: 'scan-result-card' }, [
        h('strong', { text: 'Reconstruction complete' }),
        h('p', { class: 'muted tiny', text: `${result.stats.views} source views · ${quality.coverage.coveragePct.toFixed(0)}% coverage · max gap ${quality.coverage.maxGapDeg.toFixed(0)}°` }),
        h('div', { class: 'stat-grid small' }, [
          h('div', { class: 'stat' }, h('span', { text: 'Vertices' }), h('strong', { text: result.stats.vertices.toLocaleString() })),
          h('div', { class: 'stat' }, h('span', { text: 'Triangles' }), h('strong', { text: Math.round(result.stats.triangles).toLocaleString() })),
          h('div', { class: 'stat' }, h('span', { text: 'Texture' }), h('strong', { text: result.texture ? `${result.texture.width}×${result.texture.height}` : 'vertex colour' })),
          h('div', { class: 'stat' }, h('span', { text: 'GLB' }), h('strong', { text: `${(result.export.bytes / 1024).toFixed(0)} KB` })),
        ]),
        h('p', { class: 'muted mono tiny', text: `Dimensions ${size} · ${transform?.metric ? 'reference scale' : 'relative scale, no measurement claimed'}` }),
        h('p', { class: 'muted tiny', text: result.texture?.note || 'Texture atlas unavailable; captured vertex colours retained.' }),
        [...new Set([...(quality.warnings || []), ...(result.job?.warnings || [])])].length
          ? h(
              'div',
              { class: 'scan-warning-list' },
              [...new Set([...(quality.warnings || []), ...(result.job?.warnings || [])])].map((warning) =>
                h('p', { class: 'muted tiny', text: warning }),
              ),
            )
          : null,
        result.catalogAsset
          ? h('p', { class: 'muted tiny', text: `Saved as catalog asset “${result.catalogAsset.name}”.` })
          : null,
        scanResultActions(result, { kind, isBody }),
        h('div', { class: 'row gap wrap' }, [
          btn('Scan again', () => {
            ui.scan.result = null;
            clear(resultBox);
          }, { icon: '↺' }),
          isBody ? h('p', { class: 'muted tiny', text: 'The raw scan is kept separate from the editable rigged character.' }) : null,
        ]),
      ]),
    );
  };

  if (session.result) renderResult(session.result);

  const build = async () => {
    if (busy) return;
    if (shots.length < 4) {
      toast('Add at least four photos from different angles.', 'info');
      return;
    }
    busy = true;
    ui.scan.busy = true;
    ui.scan.job = null;
    progressBox.hidden = false;
    clear(progressBox);
    progressBox.appendChild(h('p', { class: 'muted', text: 'Starting reconstruction…' }));
    clear(resultBox);
    try {
      const result = await reconstructScan({
        session,
        shots,
        kind,
        options: {
          name: session.name || (isBody ? 'Body Scan' : 'Object Scan'),
          resolution: Number(ui.scan.resolution) || 46,
          tolerance: Number(ui.scan.tolerance) || 0.3,
          targetTriangles: Number(ui.scan.targetTriangles) || 6000,
          optimizeRatio: Number(ui.scan.optimizeRatio) || 0.7,
          referenceSize: Number(ui.scan.referenceSize) || 0,
          referenceAxis: ui.scan.referenceAxis || 'max',
          rotation: { y: Number(ui.scan.rotationY) || 0 },
          saveToCatalog: !!ui.scan.saveToCatalog,
        },
        onProgress: (event) => {
          ui.scan.job = event.job;
          if (event.job) renderJobProgress(progressBox, event.job);
        },
      });
      ui.scan.result = result;
      ui.scan.job = result.job;
      renderResult(result);
      toast(`Reconstructed ${Math.round(result.stats.triangles).toLocaleString()} triangles and validated the GLB.`, 'success', 5000);
    } catch (err) {
      ui.scan.job = err.job || ui.scan.job;
      if (err.job) renderJobProgress(progressBox, err.job);
      else progressBox.hidden = true;
      clear(resultBox);
      resultBox.appendChild(
        h('div', { class: 'scan-result-card error' }, [
          h('strong', { text: 'Reconstruction failed' }),
          h('p', { class: 'error-text', text: err.message || String(err) }),
          err.quality?.errors?.length
            ? h('ul', { class: 'scan-error-list' }, err.quality.errors.map((message) => h('li', { text: message })))
            : null,
          h('p', { class: 'muted tiny', text: 'Captured photos are preserved. Fix the capture and build again.' }),
        ]),
      );
      toast(err.message || String(err), 'error', 7000);
    } finally {
      busy = false;
      ui.scan.busy = false;
    }
  };

  const cameraArea = h('div', { class: 'camera-frame' }, h('div', { class: 'camera-placeholder' }, h('span', { text: '◉' }), h('p', { text: 'Start the camera to begin capturing.' })));
  startCameraButton(stage, cameraArea, (v) => {
    video = v;
    captureBtn.disabled = false;
    autoBtn.disabled = false;
  }, captureBtn, autoBtn);

  const referenceInput = h('input', {
    class: 'input',
    type: 'number',
    min: '0',
    max: '20',
    step: '0.01',
    value: String(ui.scan.referenceSize || ''),
    placeholder: '0 = relative',
    onchange: (e) => {
      ui.scan.referenceSize = Math.max(0, Number(e.target.value) || 0);
    },
  });
  const axisSelect = h(
    'select',
    {
      class: 'select',
      onchange: (e) => {
        ui.scan.referenceAxis = e.target.value;
      },
    },
    ['max', 'x', 'y', 'z'].map((axis) => h('option', { value: axis, selected: axis === ui.scan.referenceAxis }, axis === 'max' ? 'largest dimension' : axis.toUpperCase())),
  );

  stage.appendChild(
    h(
      'div',
      { class: 'scan-layout' },
      h(
        'div',
        { class: 'scan-main' },
        cameraArea,
        h('div', { class: 'scan-actions' }, captureBtn, autoBtn, btn('Import photos / video', () => openFilePicker({
          accept: 'image/*,video/*',
          multiple: true,
          onFiles: async (files) => {
            try {
              const imported = await filesToScanShots(files, { videoFrames: 12 });
              imported.forEach((shot, i) => {
                shot.angle = ((shots.length + i) / Math.max(12, shots.length + imported.length)) * Math.PI * 2;
                if (!shot.source) shot.source = 'import';
                shots.push(shot);
              });
              touchScanSession(session, { status: 'capturing' });
              renderShots();
              const rejected = imported.rejections?.length || 0;
              toast(
                `${imported.length} source frames imported${rejected ? ` · ${rejected} duplicate or unusable frame${rejected === 1 ? '' : 's'} rejected` : ''}. Keep orbit order for correct angles.`,
                'success',
                5000,
              );
            } catch (err) {
              toast(`Import failed: ${err.message || err}`, 'error', 6000);
            }
          },
        }), { icon: '⇪' }), btn('Build 3D scan', build, { variant: 'primary', icon: '◇' })),
        progressBox,
        resultBox,
      ),
      h(
        'aside',
        { class: 'scan-options' },
        section(
          'Capture session',
          [
            h('div', { class: 'shot-count' }, shotCount, h('span', { text: 'photos' })),
            coverageLine,
            shotsEl,
            btn('Clear photos', () => {
              shots.length = 0;
              touchScanSession(session, { status: 'empty' });
              renderShots();
              clear(resultBox);
            }, { icon: '⌫' }),
          ],
          { open: true },
        ),
        section(
          'Solver',
          [
            slider({
              label: 'Voxel resolution',
              min: 24,
              max: 72,
              step: 2,
              value: ui.scan.resolution,
              format: (v) => `${Math.round(v)}³`,
              onChange: (v) => {
                ui.scan.resolution = v;
              },
              hint: 'Higher = more detail, slower carve',
            }),
            slider({
              label: 'Background threshold',
              min: 0.05,
              max: 0.8,
              step: 0.01,
              value: ui.scan.tolerance,
              onChange: (v) => {
                ui.scan.tolerance = v;
              },
              hint: 'Raise if background is being kept',
            }),
            slider({
              label: 'Polygon budget',
              min: 0.2,
              max: 1,
              step: 0.05,
              value: ui.scan.optimizeRatio,
              format: (v) => `${Math.round(v * 100)}% detail`,
              onChange: (v) => {
                ui.scan.optimizeRatio = v;
              },
              hint: 'Applied while carving; texture is baked on the final mesh',
            }),
          ],
          { open: true },
        ),
        section(
          'Scale & orientation',
          [
            h('label', { class: 'field' }, h('span', { class: 'field-label', text: 'Reference size (metres, 0 = relative)' }), referenceInput),
            h('label', { class: 'field' }, h('span', { class: 'field-label', text: 'Size axis' }), axisSelect),
            slider({
              label: 'Corrective Y rotation',
              min: -180,
              max: 180,
              step: 5,
              value: ui.scan.rotationY || 0,
              format: (v) => `${Math.round(v)}°`,
              onChange: (v) => {
                ui.scan.rotationY = v;
              },
              hint: 'Rotation is baked into the exported mesh',
            }),
            isBody
              ? h('label', { class: 'field' }, h('span', { class: 'field-label', text: 'Subject height for character (m)' }), h('input', {
                  class: 'input',
                  type: 'number',
                  min: '0',
                  max: '2.4',
                  step: '0.01',
                  value: String(ui.scan.referenceHeight || ''),
                  placeholder: 'unknown → estimate',
                  onchange: (e) => {
                    ui.scan.referenceHeight = Math.max(0, Number(e.target.value) || 0);
                  },
                }))
              : null,
            h('p', { class: 'muted tiny', text: 'With no reference size the export is deliberately marked relative; it is not presented as a metric measurement.' }),
          ],
          { open: true },
        ),
        section(
          'Catalog',
          [
            toggle({
              label: 'Insert into shared catalog after validation',
              checked: !!ui.scan.saveToCatalog,
              onChange: (v) => {
                ui.scan.saveToCatalog = v;
              },
              hint: 'The scan is inserted only after the GLB validates.',
            }),
          ],
          { open: false },
        ),
        depthCard(),
      ),
    ),
  );
}

function startCameraButton(stage, container, onReady, captureBtn, autoBtn) {
  const capabilities = cameraCapabilities();
  const status = h(
    'div',
    { class: 'camera-placeholder' },
    h('span', { text: '◉' }),
    h('p', { text: capabilities.supported ? 'Start the camera to begin capturing.' : capabilities.reason }),
    capabilities.supported ? null : h('p', { class: 'muted tiny', text: 'Camera capture is unavailable; imported photos still use the real reconstruction pipeline.' }),
  );
  container.innerHTML = '';
  container.appendChild(status);
  const controls = h(
    'div',
    { class: 'scan-actions' },
    btn('Start camera', async () => {
      try {
        const video = h('video', { playsinline: true, autoplay: true, muted: true, class: 'camera-video' });
        stopCamera();
        container.innerHTML = '';
        container.appendChild(video);
        await startCamera(video, { facing: 'environment', width: 960, height: 720 });
        onReady(video);
        captureBtn.disabled = false;
        autoBtn.disabled = false;
        toast('Camera ready. Keep the subject centred.', 'info', 3200);
      } catch (err) {
        container.innerHTML = '';
        container.append(h('div', { class: 'camera-placeholder' }, h('span', { text: '⚠' }), h('p', { text: err.message })));
      }
    }, { variant: 'primary', icon: '◉', disabled: !capabilities.supported }),
    btn('Stop camera', () => {
      stopCamera();
      captureBtn.disabled = true;
      autoBtn.disabled = true;
      container.innerHTML = '';
      container.appendChild(h('div', { class: 'camera-placeholder' }, h('span', { text: '◉' }), h('p', { text: 'Camera stopped.' })));
    }, { icon: '■', disabled: !capabilities.supported }),
  );
  if (!capabilities.supported) {
    controls.querySelectorAll('button').forEach((button) => {
      button.disabled = true;
    });
  }
  container.appendChild(controls);
}

function buildEnvScan(stage) {
  const session = ensureScanSession('environment');
  const shots = session.shots;
  const shotsEl = h('div', { class: 'shot-grid small' });
  const coverageLine = h('p', { class: 'muted mono tiny' });
  const progressBox = h('div', { class: 'scan-progress', hidden: true });
  const resultBox = h('div', { class: 'scan-result' });
  let busy = false;

  const render = () => {
    clear(shotsEl);
    shots.forEach((shot, index) => {
              shotsEl.appendChild(
        h('div', { class: 'shot-thumb' }, h('img', { src: shot.dataUrl, alt: `Environment ${index + 1}` }), h('span', { class: 'shot-source', text: shotSourceLabel(shot) }), iconBtn('✕', 'Remove', () => {
          shots.splice(index, 1);
          touchScanSession(session);
          render();
        })),
      );
    });
    const coverage = captureCoverage(shots);
    coverageLine.textContent = `${coverage.views} references · max angle gap ${coverage.maxGapDeg.toFixed(0)}°${coverage.complete ? ' · orbit covered' : ' · volume needs a fuller orbit'} · ${shotSourceSummary(shots)}`;
  };
  render();

  const renderEnvironmentResult = (result) => {
    clear(resultBox);
    const transform = result.transform;
    resultBox.appendChild(
      h('div', { class: 'scan-result-card' }, [
        h('strong', { text: 'Environment volume reconstructed' }),
        h('p', { class: 'muted tiny', text: `${result.stats.views} source views · ${result.quality.coverage.coveragePct.toFixed(0)}% coverage · ${Math.round(result.stats.triangles).toLocaleString()} triangles` }),
        h('div', { class: 'stat-grid small' }, [
          h('div', { class: 'stat' }, h('span', { text: 'Texture' }), h('strong', { text: result.texture ? `${result.texture.width}×${result.texture.height}` : 'vertex colour' })),
          h('div', { class: 'stat' }, h('span', { text: 'Size' }), h('strong', { text: transform?.metric ? `${transform.referenceSize.toFixed(2)} m` : 'relative' })),
          h('div', { class: 'stat' }, h('span', { text: 'GLB' }), h('strong', { text: `${(result.export.bytes / 1024).toFixed(0)} KB` })),
        ]),
        h('p', { class: 'muted tiny', text: 'This is a coarse captured volume, not a room-detail or interior reconstruction. Use it as a scene asset and refine it in Create.' }),
        result.quality.warnings?.length
          ? h('div', { class: 'scan-warning-list' }, result.quality.warnings.map((warning) => h('p', { class: 'muted tiny', text: warning })))
          : null,
        scanResultActions(result, { kind: 'environment' }),
        btn('Scan again', () => {
          ui.scan.result = null;
          clear(resultBox);
        }, { icon: '↺' }),
      ]),
    );
  };

  if (session.result) renderEnvironmentResult(session.result);

  const buildVolume = async () => {
    if (busy) return;
    if (shots.length < 4) {
      toast('Environment volume needs at least four views around the space.', 'info');
      return;
    }
    busy = true;
    ui.scan.busy = true;
    progressBox.hidden = false;
    clear(progressBox);
    progressBox.appendChild(h('p', { class: 'muted', text: 'Starting environment reconstruction…' }));
    try {
      const result = await reconstructScan({
        session,
        shots,
        kind: 'environment',
        options: {
          name: 'Environment Volume',
          resolution: 40,
          tolerance: Number(ui.scan.tolerance) || 0.3,
          targetTriangles: 3000,
          optimizeRatio: 0.55,
          referenceSize: 0,
          referenceAxis: 'max',
          saveToCatalog: !!ui.scan.saveToCatalog,
        },
        onProgress: (event) => {
          if (event.job) renderJobProgress(progressBox, event.job);
        },
      });
      ui.scan.result = result;
      renderEnvironmentResult(result);
      toast('Environment volume reconstructed and GLB validated.', 'success', 5000);
    } catch (err) {
      if (err.job) renderJobProgress(progressBox, err.job);
      clear(resultBox);
      resultBox.appendChild(
        h('div', { class: 'scan-result-card error' }, [
          h('strong', { text: 'Environment reconstruction failed' }),
          h('p', { class: 'error-text', text: err.message || String(err) }),
          err.quality?.errors?.length ? h('ul', { class: 'scan-error-list' }, err.quality.errors.map((message) => h('li', { text: message }))) : null,
          h('p', { class: 'muted tiny', text: 'Add views around the missing side or use the lighting-only path below.' }),
        ]),
      );
      toast(err.message || String(err), 'error', 7000);
    } finally {
      busy = false;
      ui.scan.busy = false;
    }
  };

  stage.appendChild(
    h(
      'div',
      { class: 'scan-layout' },
      h(
        'div',
        { class: 'scan-main' },
        h('div', { class: 'camera-placeholder tall' }, h('span', { text: '▤' }), h('p', { text: 'Photograph the space from several positions. Volume reconstruction needs a real orbit; lighting-only relight needs just references.' })),
        h(
          'div',
          { class: 'scan-actions' },
          btn('Add environment photos / video', () => openFilePicker({
            accept: 'image/*,video/*',
            multiple: true,
            onFiles: async (files) => {
              try {
                const imported = await filesToScanShots(files, { videoFrames: 12 });
                imported.forEach((shot, i) => {
                  shot.angle = ((shots.length + i) / Math.max(12, shots.length + imported.length)) * Math.PI * 2;
                  if (!shot.source) shot.source = 'import';
                  shots.push(shot);
                });
                touchScanSession(session, { status: 'capturing' });
                render();
                toast(`${imported.length} environment references imported.`, 'success');
              } catch (err) {
                toast(`Import failed: ${err.message || err}`, 'error', 6000);
              }
            },
          }), { icon: '⇪' }),
          btn('Reconstruct volume', buildVolume, { variant: 'primary', icon: '◇' }),
          btn('Apply captured lighting only', async () => {
            if (shots.length < 1) {
              toast('Add at least one reference photo.', 'info');
              return;
            }
            await environmentFromImages(shots);
            const { applyEnvironment, serializeEnvironment } = await import('../vfx/environment.js');
            const { app: state, commit } = await import('../core/state.js');
            state.project.env = serializeEnvironment();
            commit('Environment relight');
            toast('Environment relit from photos. This changes lighting, not scene geometry.', 'success');
            closeActiveStudio();
          }, { icon: '✦' }),
          btn('Load panorama', () => openFilePicker({
            accept: 'image/*',
            onFiles: async ([file]) => {
              const { fileToDataUrl } = await import('../scan/capture.js');
              const dataUrl = await fileToDataUrl(file);
              await loadEquirect(dataUrl);
              toast('Image-based lighting loaded. A panorama is not a reconstructed room mesh.', 'success');
              closeActiveStudio();
            },
          }), { icon: '◍' }),
        ),
        progressBox,
        resultBox,
      ),
      h(
        'aside',
        { class: 'scan-options' },
        section('Captured references', [coverageLine, shotsEl, btn('Clear', () => {
          shots.length = 0;
          touchScanSession(session, { status: 'empty' });
          render();
          clear(resultBox);
        }, { icon: '⌫' })], { open: true }),
        section('Volume limits', [
          h('p', { class: 'muted tiny', text: 'The volume is carved by silhouette intersection. It does not recover unseen interiors, windows or fine room detail.' }),
          h('p', { class: 'muted tiny', text: 'Keep the camera at a consistent height and photograph all sides. Four views is the minimum, not a quality guarantee.' }),
        ], { open: true }),
        depthCard(),
      ),
    ),
  );
}

/* ------------------------------------------------------------------ *
 * Mocap studio
 * ------------------------------------------------------------------ */

export function openMocapStudio({ character } = {}) {
  const char = character || currentCharacter() || anyCharacter();
  if (!char) {
    toast('Add or select a character first.', 'info');
    return;
  }
  const capabilities = mocapCapabilities();
  const { body } = openLayer(
    'mocap',
    'Motion Capture',
    'Drive the rig live from your camera, then bake the performance into an editable clip.',
  );
  const stage = h('div', { class: 'mocap-stage' });
  const video = h('video', { playsinline: true, autoplay: true, muted: true, class: 'mocap-video' });
  const overlay = h('canvas', { class: 'mocap-overlay' });
  const placeholder = h(
    'div',
    { class: 'camera-placeholder' },
    h('span', { text: '◉' }),
    h('p', {
      text: capabilities.supported
        ? 'Start the mocap camera. Nothing is uploaded — the AI runs locally.'
        : `Camera unavailable. ${capabilities.reason}`,
    }),
  );
  const frame = h('div', { class: 'mocap-frame' }, placeholder);
  const statusText = h('span', {
    class: `mocap-status-text ${capabilities.supported ? '' : 'warn'}`,
    text: capabilities.supported ? 'Idle' : 'Camera unavailable',
  });
  const takeInfo = h('span', { class: 'muted mono', text: '0f' });
  const recordBtn = btn('Start take', () => toggleRecord(), { icon: '●', variant: 'primary', disabled: true });
  const startBtn = btn('Start camera', () => startSession(), { icon: '◉', disabled: !capabilities.supported });
  const stopBtn = btn('Stop session', () => closeActiveStudio(), { icon: '■' });

  const faceToggle = toggle({
    label: 'Face tracking',
    checked: ui.mocap.face,
    onChange: (v) => {
      ui.mocap.face = v;
    },
    hint: 'Drives smile, jaw, brows and blink',
  });

  let targetId = char.id;
  const targetSelect = h(
    'select',
    {
      class: 'select',
      id: 'mocap-target',
      onchange: (e) => {
        targetId = e.target.value;
        startSession();
      },
    },
    [...app.characters.values()].map((c) => h('option', { value: c.id, selected: c.id === char.id }, c.params.name)),
  );

  stage.append(
    frame,
    h(
      'div',
      { class: 'mocap-hud' },
      h('div', { class: 'mocap-status' }, h('span', { class: `live-dot ${ui.mocap.session ? 'on' : ''}` }), statusText, takeInfo),
      h('div', { class: 'mocap-controls' }, startBtn, recordBtn, stopBtn),
    ),
  );
  body.append(
    stage,
    h(
      'aside',
      { class: 'studio-side mocap-side' },
      section('Performance', [
        h('label', { class: 'field' }, h('span', { class: 'field-label', text: 'Rig target' }), targetSelect),
        faceToggle,
        h('p', { class: 'muted tiny', text: 'Stand back so hips, hands and feet are visible. Keep the whole body in frame.' }),
        h('p', { class: capabilities.supported ? 'muted tiny' : 'error-text', text: capabilities.supported ? 'Camera API available.' : capabilities.reason }),
        btn('Capability report', () => toast(formatMocapCapabilities(capabilities), 'info', 9000), { icon: '▦' }),
      ], { open: true }),
      section('How it works', [
        h('p', { class: 'muted tiny', text: 'MediaPipe pose landmarks drive the 19-bone rig. Record a take to bake the motion into the active clip, then edit keys in the timeline.' }),
        h('p', { class: 'muted tiny', text: 'First run downloads the on-device pose model (~6 MB). Camera permission, browser support and network access are all required; failures are reported in the status line.' }),
        h('p', { class: 'muted tiny', text: 'Face tracking is optional. If the face model loads, it drives smile, jaw, brow and blink expressions.' }),
      ], { open: true }),
    ),
  );

  let detectionTimer = null;
  function clearDetectionTimer() {
    if (!detectionTimer) return;
    clearInterval(detectionTimer);
    detectionTimer = null;
  }
  async function startSession() {
    if (!capabilities.supported) {
      statusText.textContent = `Camera unavailable — ${capabilities.reason}`;
      statusText.classList.add('warn');
      return;
    }
    clearDetectionTimer();
    if (ui.mocap.session) {
      ui.mocap.session.stop();
      ui.mocap.session = null;
    }
    recordBtn.disabled = true;
    recordBtn.textContent = 'Start take';
    const target = app.characters.get(targetId) || char;
    statusText.textContent = 'Starting camera…';
    try {
      stopCamera();
      frame.innerHTML = '';
      frame.append(video, overlay);
      const started = await retryMocapStart(
        () => startMocapSession({
          video,
          overlay,
          character: target,
          face: ui.mocap.face,
          onStatus: (status) => {
            statusText.textContent = status.message || status.phase;
            statusText.classList.toggle('warn', !!status.lost);
          },
          onFrame: () => {
            if (ui.mocap.session?.isRecording) {
              takeInfo.textContent = `${ui.mocap.session.frameCount}f`;
            }
          },
        }),
        {
          onRetry: ({ attempt, attempts }) => {
            statusText.textContent = `Retrying camera (${attempt}/${attempts})…`;
          },
        },
      );
      if (!started.ok) throw started.error;
      const session = started.session;
      ui.mocap.session = session;
      recordBtn.disabled = false;
      startBtn.textContent = 'Restart camera';
      statusText.textContent = session.status?.message || 'Tracking';
      statusText.classList.toggle('warn', !session.status?.faceAvailable && ui.mocap.face);
      detectionTimer = setInterval(() => {
        if (!ui.mocap.session) return;
        const sessionRef = ui.mocap.session;
        if (sessionRef.isRecording) {
          takeInfo.textContent = `${sessionRef.frameCount}f · ${sessionRef.takeElapsed.toFixed(1)}s`;
        }
      }, 200);
    } catch (err) {
      statusText.textContent = err.message || String(err);
      frame.innerHTML = '';
      frame.append(h('div', { class: 'camera-placeholder' }, h('span', { text: '⚠' }), h('p', { text: err.message }), btn('Try again', () => startSession(), { icon: '↺' })));
    }
  }

  function toggleRecord() {
    const session = ui.mocap.session;
    if (!session) {
      toast('Start the mocap camera first.', 'info');
      return;
    }
    if (session.isRecording) {
      const clip = session.stopRecording();
      recordBtn.textContent = 'Start take';
      statusText.textContent = clip ? `Take baked (${clip.duration.toFixed(1)}s)` : 'Take too short';
      if (clip) toast('Motion capture take baked into the active clip.', 'success');
    } else {
      session.startRecording();
      recordBtn.textContent = 'Stop take';
      statusText.textContent = 'Recording performance';
    }
  }

  sessionCleanup = () => {
    clearDetectionTimer();
    if (ui.mocap.session) {
      try {
        ui.mocap.session.stop();
      } catch {
        // ignore
      }
    }
    ui.mocap.session = null;
    stopCamera();
  };
  if (capabilities.supported) startSession();
  else toast(`Camera unavailable: ${capabilities.reason}`, 'info', 5000);
}
