import { gameConfirm } from './game-dialog.js';
/**
 * Settings, AI provider configuration, project I/O and TGG integrations.
 * Keys are written only to this device's localStorage.
 */
import { app, applyHistoryLimit, on, savePrefs, setMode } from '../core/state.js';
import { exportProjectJSON, importProjectJSON, loadLocal, newProject, restoreAutosaveBackup, saveLocal } from '../core/project.js';
import { loadRecentProjects } from '../core/recent-projects.js';
import { AUTOSAVE_INTERVAL_MAX, AUTOSAVE_INTERVAL_MIN, autosaveIntervalSeconds } from '../core/autosave-settings.js';
import { HISTORY_LIMIT_OPTIONS } from '../core/history-settings.js';
import { auditSecretsBoundary } from '../integrations/secrets-boundary.js';
import { checkImportFile } from '../assets/import-guard.js';
import { FEATURE_FLAGS, featureFlags, setFeatureFlag } from '../integrations/feature-flags.js';
import { analyticsConsent, analyticsStatus, setAnalyticsConsent } from '../integrations/analytics.js';
import {
  beginBridgeHandshake,
  bridgeStatus,
  buildDAWCueSheet,
  discoverTGGAssets,
  importTGGAsset,
  sendAssetToTGG,
} from '../integrations/tgg.js';
import { deleteAllAssets, exportLibraryJSON } from '../assets/library.js';
import { healthSummary, integrationHealth } from '../integrations/health.js';
import { integrationPanelLines, integrationPanelSummary } from '../integrations/panel.js';
import { detectFreeBuffHost } from '../integrations/freebuff-host.js';
import { syncQueue } from '../assets/sync-queue.js';
import { integrationDiagnosticsReport } from '../integrations/diagnostics-report.js';
import { clearDiagnostics, listDiagnostics } from '../core/diagnostics.js';
import { view, gpuTimerReport, setMotionBlur, setPostFX } from '../core/scene.js';
import { capabilitySummary, rendererCapabilityReport } from '../core/renderer-capabilities.js';
import { sceneDrawReport } from '../create/draw-budget.js';
import { sceneComplexity } from '../create/complexity.js';
import { PROVIDERS, providerStatus, setProvider, testConnection } from '../ai/providers.js';
import { DEFAULT_MODEL_ID, catalogForDisplay, loadRegistry } from '../ai/model-registry.js';
import { discoverLocalModels, normalizeLocalEndpoint } from '../ai/local-endpoint.js';
import { consentAudit, consentStatus, rejectOptionalConsent, CONSENT_POLICY_VERSION } from '../integrations/revisit-consent.js';
import { openRevisitConsent } from './revisit-consent.js';
import { openModelLibrary } from './model-library.js';
import { exportGLB, exportProjectFile, formatExportReport } from '../assets/io.js';
import { mocapCapabilities, formatMocapCapabilities } from '../anim/mocap.js';
import { recordingCapabilityReport, formatRecordingCapabilities } from '../film/recorder.js';
import { downloadBlob } from '../scan/capture.js';
import { h, btn, clear, section, slider, toggle, iconBtn } from './dom.js';
import { focusFirst, trapFocus } from './focus.js';
import { toast } from './toast.js';

let modalHost = null;
let modalKeyHandler = null;
let modalCleanup = null;
let modalPreviousFocus = null;

export function openModal(title, content, { wide = false, className = '', onClose = null } = {}) {
  closeModal();
  modalPreviousFocus = typeof document !== 'undefined' ? document.activeElement : null;
  modalCleanup = typeof onClose === 'function' ? onClose : null;
  const overlay = h(
    'div',
    { class: 'modal-backdrop', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h(
      'div',
      { class: `modal ${wide ? 'wide' : ''} ${className}`.trim(), tabindex: '-1' },
      h(
        'div',
        { class: 'modal-head' },
        h('h2', { text: title }),
        iconBtn('✕', 'Close', closeModal),
      ),
      h('div', { class: 'modal-body' }),
    ),
  );
  const panel = overlay.querySelector('.modal');
  overlay.querySelector('.modal-body').appendChild(content);
  overlay.addEventListener('pointerdown', (event) => {
    if (event.target === overlay) closeModal();
  });
  document.body.appendChild(overlay);
  modalHost = overlay;
  requestAnimationFrame(() => {
    if (modalHost !== overlay) return;
    overlay.classList.add('in');
    focusFirst(panel);
  });
  modalKeyHandler = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal();
      return;
    }
    if (event.key === 'Tab') trapFocus(event, panel);
  };
  document.addEventListener('keydown', modalKeyHandler);
  return overlay;
}

export function closeModal() {
  if (modalKeyHandler) {
    document.removeEventListener('keydown', modalKeyHandler);
    modalKeyHandler = null;
  }
  if (modalCleanup) {
    const cleanup = modalCleanup;
    modalCleanup = null;
    cleanup();
  }
  if (!modalHost) return;
  const el = modalHost;
  modalHost = null;
  const previous = modalPreviousFocus;
  modalPreviousFocus = null;
  el.classList.remove('in');
  setTimeout(() => el.remove(), 200);
  if (previous?.isConnected && typeof previous.focus === 'function') {
    previous.focus({ preventScroll: true });
  }
}

export function openSettings() {
  const body = h('div', { class: 'settings' });
  const activeProvider = ['local', 'local-endpoint'].includes(app.ai.provider) ? app.ai.provider : 'local';
  const providerSelect = h(
    'select',
    {
      class: 'select',
      onchange: (e) => {
        setProvider({ provider: e.target.value });
        refreshStatus();
      },
    },
    ['local', 'local-endpoint'].map((id) => h('option', { value: id, selected: id === activeProvider }, PROVIDERS[id].label)),
  );

  const statusEl = h('div', { class: 'provider-status' });
  const refreshStatus = () => {
    statusEl.textContent = providerStatus();
  };
  refreshStatus();

  const endpointInput = h('input', {
    type: 'url',
    class: 'input mono',
    value: app.ai.localEndpoint,
    placeholder: 'http://127.0.0.1:11434/v1',
    autocomplete: 'off',
    onchange: (e) => {
      const normalized = normalizeLocalEndpoint(e.target.value);
      if (!normalized.ok) {
        toast(normalized.message, 'error', 5200);
        return;
      }
      setProvider({ localEndpoint: normalized.baseUrl });
      e.target.value = normalized.baseUrl;
      refreshStatus();
      toast('Local endpoint saved. No key was requested.', 'success');
    },
  });
  const modelInput = h('input', {
    type: 'text',
    class: 'input mono',
    value: app.ai.localModel || '',
    placeholder: 'discover a local model',
    onchange: (e) => setProvider({ localModel: e.target.value.trim() }),
  });
  const discoveryHost = h('div', { class: 'model-usage-list' });
  const discover = async () => {
    clear(discoveryHost);
    discoveryHost.append(h('span', { text: 'Checking the local endpoint…' }));
    const result = await discoverLocalModels({ baseUrl: app.ai.localEndpoint });
    clear(discoveryHost);
    discoveryHost.append(h('span', { class: result.ok ? '' : 'error-text', text: result.message }));
    result.models.forEach((model) => {
      discoveryHost.append(
        h('button', {
          type: 'button',
          class: 'link-btn',
          text: model.id,
          onclick: () => {
            setProvider({ localEndpoint: result.baseUrl, localModel: model.id, provider: 'local-endpoint' });
            modelInput.value = model.id;
            refreshStatus();
            toast(`${model.id} selected. Local inference needs no API key.`, 'success');
          },
        }),
      );
    });
    toast(result.message, result.ok ? 'success' : 'info', 5600);
    refreshStatus();
  };

  const aiSection = section(
    'AI providers — local first',
    [
      h('p', { class: 'muted tiny', text: 'The TGG Local Director needs no key or network. Connect an OpenAI-compatible local endpoint for real local inference. External providers are disabled in this build, and no API key is requested.' }),
      statusEl,
      h('label', { class: 'field' }, h('span', { class: 'field-label', text: 'Inference route' }), providerSelect),
      h('label', { class: 'field' }, h('span', { class: 'field-label', text: 'Local OpenAI-compatible endpoint' }), endpointInput),
      h('label', { class: 'field' }, h('span', { class: 'field-label', text: 'Local model id' }), modelInput),
      discoveryHost,
      slider({
        label: 'Creative temperature',
        min: 0,
        max: 1,
        step: 0.05,
        value: app.ai.creativity,
        onChange: (v) => setProvider({ creativity: v }),
      }),
      h(
        'div',
        { class: 'row gap wrap' },
        btn('Test local endpoint', async () => {
          toast('Testing the local route…', 'info', 1600);
          const result = await testConnection();
          toast(result.ok ? result.message : result.message || 'The local route is not configured.', result.ok ? 'success' : 'error', 5000);
        }, { icon: '◉' }),
        btn('Discover models', discover, { icon: '⌕' }),
        btn('Model library', () => {
          closeModal();
          openModelLibrary();
        }, { icon: '◇', variant: 'primary' }),
        app.ai.apiKey
          ? btn('Clear stored legacy key', () => {
              setProvider({ apiKey: '', proxyUrl: '' });
              refreshStatus();
              toast('Legacy provider key removed from this device.', 'success');
            }, { icon: '⌫', variant: 'danger' })
          : null,
      ),
      h('p', { class: 'muted tiny', text: 'No key is bundled, committed or requested by this build. If a legacy key remains on this device, clear it; local models never need one.' }),
    ],
    { open: true },
  );

  const studioSection = section(
    'Studio',
    [
      toggle({
        label: 'Show grid',
        checked: app.settings.grid,
        onChange: (v) => {
          app.settings.grid = v;
          if (view.grid) view.grid.visible = v;
          savePrefs();
        },
      }),
      toggle({
        label: 'Bloom / post FX',
        checked: app.settings.bloom,
        onChange: (v) => {
          app.settings.bloom = v;
          setPostFX(v);
          savePrefs();
        },
      }),
      toggle({
        label: 'Motion blur',
        checked: Boolean(app.settings.motionBlur),
        onChange: (v) => {
          app.settings.motionBlur = v;
          setMotionBlur(v);
          savePrefs();
        },
      }),
      toggle({
        label: 'Autosave on this device',
        checked: app.settings.autosave,
        onChange: (v) => {
          app.settings.autosave = v;
          savePrefs();
        },
      }),
      h(
        'label',
        { class: 'field compact' },
        h('span', { class: 'field-label', text: 'Autosave interval' }),
        h(
          'select',
          {
            class: 'select',
            'aria-label': 'Autosave interval in seconds',
            onchange: (event) => {
              app.settings.autosaveInterval = autosaveIntervalSeconds(event.target.value);
              savePrefs();
            },
          },
          [1, 2, 5, 10]
            .filter((value) => value >= AUTOSAVE_INTERVAL_MIN && value <= AUTOSAVE_INTERVAL_MAX)
            .map((value) =>
              h('option', { value, selected: autosaveIntervalSeconds(app.settings.autosaveInterval) === value }, `${value} s`),
            ),
        ),
      ),
      h(
        'label',
        { class: 'field compact' },
        h('span', { class: 'field-label', text: 'Undo history' }),
        h(
          'select',
          {
            class: 'select',
            'aria-label': 'Undo history steps',
            onchange: (event) => {
              applyHistoryLimit(event.target.value);
              savePrefs();
            },
          },
          HISTORY_LIMIT_OPTIONS.map((value) =>
            h('option', { value, selected: app.history.limit === value }, `${value} steps`),
          ),
        ),
      ),
      toggle({
        label: 'Shadows',
        checked: app.settings.shadows,
        onChange: (v) => {
          app.settings.shadows = v;
          view.renderer.shadowMap.enabled = v;
          savePrefs();
        },
      }),
      toggle({
        label: 'Show performance stats',
        checked: app.settings.showStats,
        onChange: (v) => {
          app.settings.showStats = v;
          savePrefs();
          document.querySelector('.viewport-stats')?.classList.toggle('hidden', !v);
        },
      }),
    ],
    { open: false },
  );

  const projectSection = section(
    'Project',
    [
      h('div', { class: 'row gap wrap' }, [
        btn('Save now', () => {
          const res = saveLocal();
          toast(res.message, res.ok ? 'success' : 'error');
        }, { icon: '◉', variant: 'primary' }),
        btn('Load saved', () => {
          const res = loadLocal();
          toast(res.message, res.ok ? 'success' : 'error');
          if (res.ok) closeModal();
        }, { icon: '↺' }),
      ]),
      h('div', { class: 'row gap wrap' }, [
        btn('Restore previous autosave', async () => {
          if (!await gameConfirm('Replace the current scene with the previous autosave?')) return;
          const res = restoreAutosaveBackup();
          toast(res.message, res.ok ? 'success' : 'info');
          if (res.ok) closeModal();
        }, { icon: '⤺' }),
      ]),
      h('p', { class: 'muted tiny', text: loadRecentProjects().length
        ? `Recent: ${loadRecentProjects().slice(0, 3).map((entry) => entry.name).join(' · ')}`
        : 'No recent projects yet — save once to start the index.' }),
      h('div', { class: 'row gap wrap' }, [
        btn('New demo universe', async () => {
          if (!await gameConfirm('Replace the current scene with the demo?')) return;
          newProject({ name: 'TGG Creative Universe — Pilot', demo: true });
          closeModal();
          toast('Demo universe rebuilt.', 'success');
        }, { icon: '✧' }),
        btn('Blank universe', async () => {
          if (!await gameConfirm('Start a blank universe? Save or export first.')) return;
          newProject({ name: 'Untitled Universe' });
          closeModal();
          toast('Blank universe ready.', 'success');
        }, { icon: '＋' }),
      ]),
      h('div', { class: 'row gap wrap' }, [
        btn('Export project file', async () => {
          const result = await exportProjectFile({ filename: 'tgg-universe.tggcu.json' });
          toast(
            result.ok
              ? `Project file exported · sha256 ${result.integrity.hash.slice(0, 12)}…`
              : result.message || 'Project export failed.',
            result.ok ? 'success' : 'error',
            5200,
          );
        }, { icon: '⇩' }),
        btn('Import project', () => {
          const input = h('input', {
            type: 'file',
            accept: '.json',
            onchange: async (e) => {
              const [file] = e.target.files;
              if (!file) return;
              const guard = checkImportFile(file, { kind: 'project' });
              if (!guard.ok) {
                toast(guard.message, 'error', 6000);
                return;
              }
              try {
                const result = await importProjectJSON(await file.text());
                if (!result.ok) {
                  toast(result.message, 'error', 6000);
                  return;
                }
                closeModal();
                toast('Project imported.', 'success');
              } catch (err) {
                toast(err.message, 'error', 5000);
              }
            },
          });
          input.click();
        }, { icon: '⇪' }),
      ]),
      h('div', { class: 'row gap wrap' }, [
        btn('Export full GLB', async () => {
          const result = await exportGLB({ filename: 'tgg-universe.glb' });
          toast(
            result.ok ? `Exported ${result.filename}. ${formatExportReport(result)}` : result.message || 'GLB export failed validation.',
            result.ok ? (result.warnings?.length ? 'info' : 'success') : 'error',
            result.warnings?.length ? 9000 : 5200,
          );
        }, { icon: '◇' }),
        btn('Manage library', async () => {
          closeModal();
          setMode('library');
        }, { icon: '❒' }),
      ]),
      h('p', { class: 'muted tiny', text: 'Downloads and autosaves are local. Publish to a site only when you choose.' }),
    ],
    { open: true },
  );

  const bridgeStatusHost = h('div', { class: 'provider-status' });
  const bridgeHealthHost = h('p', { class: 'muted tiny bridge-health' });
  const bridgePanelHost = h('div', { class: 'muted tiny integration-panel' });
  const flags = featureFlags();
  let lastPanelLines = '';
  const refreshBridge = () => {
    const status = bridgeStatus();
    const handshake = status.handshake;
    const health = integrationHealth({ bridge: status });
    bridgeHealthHost.textContent = healthSummary(health);
    const freebuff = detectFreeBuffHost({ globals: status.globals, host: handshake.host });
    const summary = integrationPanelSummary({ bridge: status, health, queueSize: syncQueue.size(), freebuff });
    const lines = integrationPanelLines(summary);
    const key = lines.join('|');
    if (key !== lastPanelLines) {
      lastPanelLines = key;
      clear(bridgePanelHost);
      lines.forEach((line) => bridgePanelHost.append(h('div', { text: line })));
    }
    clear(bridgeStatusHost);
    bridgeStatusHost.append(
      h('span', { text: status.globals.length ? status.globals.join(', ') : 'no host bridge detected' }),
      h('span', {
        class: 'muted tiny bridge-handshake',
        text: handshake.state === 'ready'
          ? `Handshake ready · ${handshake.host.name}${handshake.host.version ? ` ${handshake.host.version}` : ''}${handshake.host.capabilities.length ? ` · ${handshake.host.capabilities.length} capabilities` : ''}`
          : `Handshake ${handshake.state}${handshake.error ? ` · ${handshake.error}` : ''}`,
      }),
    );
  };
  refreshBridge();
  const stopBridge = on('tgg:bridge-handshake', refreshBridge);
  const stopSync = on('tgg:sync-acked', refreshBridge);
  const stopExport = on('tgg:bridge-export', refreshBridge);

  const integrationSection = section(
    'TGG systems',
    [
      h('p', { class: 'muted tiny', text: 'TGG Creative Universe reuses compatible TGG assets through a bridge. It never edits another project.' }),
      bridgeStatusHost,
      bridgeHealthHost,
      bridgePanelHost,
      h('div', { class: 'feature-flags' }, Object.entries(FEATURE_FLAGS).map(([id, flag]) =>
        toggle({
          label: flag.label,
          hint: flag.hint,
          checked: flags[id],
          onChange: (enabled) => {
            const result = setFeatureFlag(id, enabled);
            toast(result.ok ? `${flag.label} ${enabled ? 'on' : 'off'}.` : result.message, result.ok ? 'success' : 'error');
          },
        }),
      )),
      toggle({
        label: 'Analytics opt-in',
        hint: 'Separate consent; this build never sends analytics.',
        checked: analyticsConsent(),
        onChange: (enabled) => {
          const result = setAnalyticsConsent(enabled);
          toast(result.message, result.ok ? 'success' : 'error');
        },
      }),
      h('p', { class: 'muted tiny', text: `Analytics: ${analyticsStatus().consented ? 'opted in' : 'off'} · sends ${analyticsStatus().sends ? 'on' : 'off'}.` }),
      h('div', { class: 'row gap wrap' }, [
        btn('Audit secrets boundary', () => {
          const report = auditSecretsBoundary({
            project: exportProjectJSON(),
            diagnostics: integrationDiagnosticsReport({ extra: { surface: 'settings' } }),
          });
          toast(
            report.ok
              ? `Secrets boundary clean · ${report.scanned.length} documents scanned.`
              : `Secrets boundary needs review: ${report.findings.map((finding) => finding.where).join(', ')}`,
            report.ok ? 'success' : 'error',
            6000,
          );
        }, { icon: '⛨' }),
        btn('Handshake with host', () => {
          const status = beginBridgeHandshake();
          refreshBridge();
          toast(
            status.state === 'unavailable'
              ? `Bridge handshake unavailable: ${status.error}`
              : `Bridge handshake ${status.state}…`,
            status.state === 'unavailable' ? 'info' : 'success',
            4200,
          );
        }, { icon: '⇄' }),
        btn('Discover TGG assets', async () => {
          const assets = await discoverTGGAssets();
          if (!assets.length) {
            toast('No TGG asset manifest found. Place one at /tgg-assets/manifest.json or in localStorage.', 'info', 6000);
            return;
          }
          toast(`${assets.length} TGG assets found. Importing the first…`, 'info');
          try {
            await importTGGAsset(assets[0]);
            toast(`Imported ${assets[0].name || 'TGG asset'}.`, 'success');
          } catch (err) {
            toast(err.message, 'error', 5000);
          }
        }, { icon: '⇄' }),
        btn('Send film cue sheet', () => {
          const sheet = buildDAWCueSheet(app.project?.film);
          if (!sheet) {
            toast('No shots to send.', 'info');
            return;
          }
          const sent = sendAssetToTGG({ kind: 'daw-cuesheet', payload: sheet });
          toast(
            sent.ok
              ? 'Cue sheet sent to the TGG bridge.'
              : sent.queued
                ? 'Cue sheet queued; it will be sent on the next handshake.'
                : `Cue sheet not sent: ${sent.reason || 'no host bridge is listening.'}`,
            sent.ok ? 'success' : sent.queued ? 'info' : 'error',
            5200,
          );
        }, { icon: '▤' }),
      ]),
    ],
    { open: false },
  );

  const librarySection = section(
    'Library & local data',
    [
      h('p', { class: 'muted tiny', text: 'Assets are stored in IndexedDB on this device. Autosaves and provider keys live in localStorage.' }),
      h('div', { class: 'row gap wrap' }, [
        btn('Export library', async () => {
          try {
            const res = await exportLibraryJSON();
            toast(res.ok ? `${res.count} assets exported.` : res.message || 'Library export failed.', res.ok ? 'success' : 'error', 6000);
          } catch (err) {
            toast(`Library export failed: ${err.message}`, 'error', 6000);
          }
        }, { icon: '⇩' }),
        btn('Clear library', async () => {
          const res = await deleteAllAssets({
            confirmBackup: ({ count }) =>
              gameConfirm(
                `A backup of ${count} asset${count === 1 ? '' : 's'} is downloading. Delete every library asset now? Cancel keeps the library intact.`,
              ),
          });
          toast(
            res.ok ? `Library cleared; backup confirmed (${res.count} assets).` : res.message || 'Library backup failed; nothing was deleted.',
            res.ok ? 'success' : res.cancelled ? 'info' : 'error',
            6000,
          );
        }, { icon: '⌫', variant: 'danger' }),
      ]),
    ],
    { open: false },
  );

  const privacyStatus = consentStatus();
  const privacyLine = h('p', { class: 'muted tiny' });
  const refreshPrivacyLine = () => {
    const status = consentStatus();
    const enabled = Object.entries(status.categories)
      .filter(([id, value]) => id !== 'necessary' && value === true)
      .map(([id]) => status.labels[id]);
    privacyLine.textContent = status.decided
      ? `Policy ${status.policyVersion} · saved ${new Date(status.updatedAt).toLocaleString()} · optional on: ${enabled.length ? enabled.join(', ') : 'none'}`
      : `Policy ${status.policyVersion} · no choice saved · optional categories are off`;
  };
  refreshPrivacyLine();
  const privacySection = section(
    'Privacy & consent',
    [
      h('p', { class: 'muted tiny', text: 'Revisit Consent works with every AI provider disconnected. It needs no account, network request or API key.' }),
      privacyLine,
      h(
        'div',
        { class: 'row gap wrap' },
        btn('Revisit Consent', () => {
          closeModal();
          openRevisitConsent({ source: 'TGG Creative Universe' });
        }, { variant: 'primary', icon: '◈' }),
        btn('Reject optional', () => {
          const result = rejectOptionalConsent({ source: 'TGG Creative Universe — Settings' });
          toast(result.ok ? 'Optional processing rejected and saved.' : result.message, result.ok ? 'success' : 'error');
          if (result.ok) refreshPrivacyLine();
        }, { icon: '⛨' }),
        btn('Consent audit', () => {
          closeModal();
          openConsentAuditView();
        }, { icon: '▤' }),
      ),
      h('p', { class: 'muted tiny', text: `Records are local to this device in this build. There is no server database or admin-wide consent report here, so none is claimed. Policy ${CONSENT_POLICY_VERSION}.` }),
    ],
    { open: false },
  );

  const diagnosticsSection = section('Diagnostics', [diagnosticsPanel()], { open: false });

  const about = h(
    'div',
    { class: 'about-block' },
    h('p', { text: 'TGG Creative Universe · v0.1.0' }),
    h('p', { class: 'muted tiny', text: 'A modular creation universe: 3D modelling, scanning, character design, rigging, animation, motion capture, VFX, film direction, game play and export. Built with Three.js and designed for keyboard + touch.' }),
    h('p', { class: 'muted tiny', text: 'AI partners: Google AI Studio (Gemini) and TGG AI. No provider is required for the studio to function.' }),
  );

  body.append(aiSection, studioSection, projectSection, integrationSection, privacySection, diagnosticsSection, librarySection, about);
  openModal('Settings', body, { wide: true, onClose: () => { stopBridge(); stopSync(); stopExport(); } });
}

export function openDiagnosticsView() {
  openModal('Diagnostics', diagnosticsPanel(), { className: 'diagnostics-modal' });
}

/** Local consent audit. No account identifier, email or individual choice is exposed beyond this device. */
export function openConsentAuditView() {
  const audit = consentAudit();
  const records = audit.records.slice().reverse();
  const content = h(
    'div',
    { class: 'consent-audit' },
    h('p', { class: 'muted tiny', text: `Policy ${audit.policyVersion} · effective ${audit.effectiveDate} · ${audit.storage}. This is a local device audit, not a server-wide admin report.` }),
    h(
      'div',
      { class: 'model-usage-grid' },
      h('div', { class: 'model-usage-stat' }, h('strong', { text: String(audit.totals.records) }), h('span', { text: 'records' })),
      h('div', { class: 'model-usage-stat' }, h('strong', { text: String(audit.totals.accepted) }), h('span', { text: 'accepted all' })),
      h('div', { class: 'model-usage-stat' }, h('strong', { text: String(audit.totals.rejected) }), h('span', { text: 'rejected optional' })),
      h('div', { class: 'model-usage-stat' }, h('strong', { text: String(audit.totals.withdrawn) }), h('span', { text: 'withdrawals' })),
    ),
    h('p', { class: 'muted tiny', text: `Current optional categories: ${Object.entries(audit.current.categories).filter(([id, value]) => id !== 'necessary' && value).map(([id]) => audit.current.labels[id]).join(', ') || 'none'}.` }),
    h(
      'div',
      { class: 'model-usage-list' },
      records.length
        ? records.map((entry) => h('span', { text: `${new Date(entry.at).toLocaleString()} · ${entry.action} · policy ${entry.policyVersion} · ${entry.source || 'unknown source'}` }))
        : h('span', { text: 'No consent records on this device yet.' }),
    ),
    h(
      'div',
      { class: 'row gap wrap' },
      btn('Download audit JSON', () => {
        const blob = new Blob([JSON.stringify(audit, null, 2)], { type: 'application/json' });
        const saved = downloadBlob(blob, `tgg-consent-audit-${Date.now()}.json`);
        toast(saved.ok ? 'Consent audit downloaded.' : saved.message || 'Audit could not be downloaded.', saved.ok ? 'success' : 'error');
      }, { icon: '⇩' }),
    ),
    h('p', { class: 'muted tiny', text: 'A proper legal-compliance review is still required; this implementation records choices and withdrawals, it does not certify compliance.' }),
  );
  openModal('Consent audit — this device', content, { wide: true });
}

function diagnosticsPanel() {
  const host = h('div', { class: 'diagnostics-panel' });
  const summary = h('p', { class: 'muted tiny', text: '' });

  const render = () => {
    const events = listDiagnostics();
    clear(host);
    summary.textContent = events.length
      ? `${events.length} of 50 retained events · newest first`
      : 'No diagnostic events recorded in this session.';
    if (!events.length) return;
    const list = h('div', { class: 'diagnostics-list' });
    events
      .slice()
      .reverse()
      .forEach((event) => {
        list.appendChild(
          h(
            'div',
            { class: 'diagnostics-row' },
            h(
              'div',
              { class: 'diagnostics-head' },
              h('strong', { text: event.kind }),
              h('span', { class: 'muted tiny', text: new Date(event.at).toLocaleTimeString() }),
            ),
            event.detail ? h('p', { class: 'muted tiny', text: event.detail }) : null,
            event.error
              ? h('pre', { class: 'diagnostics-trace', text: `${event.error.name}: ${event.error.message}` })
              : null,
          ),
        );
      });
    host.appendChild(list);
  };

  const report = () =>
    integrationDiagnosticsReport({
      extra: {
        version: app.version,
        project: app.project?.name || null,
        mode: app.mode,
        gpu: gpuTimerReport(),
        draws: sceneDrawReport(),
        complexity: sceneComplexity(),
        mocap: mocapCapabilities(),
        recording: recordingCapabilityReport(),
      },
    });

  const actions = h('div', { class: 'row gap wrap' }, [
    btn('Renderer report', () => {
      toast(capabilitySummary(rendererCapabilityReport(view.renderer)), 'info', 9000);
    }, { icon: '▦' }),
    btn('Mocap report', () => {
      toast(formatMocapCapabilities(mocapCapabilities()), 'info', 9000);
    }, { icon: '◉' }),
    btn('Recording report', () => {
      toast(formatRecordingCapabilities(recordingCapabilityReport()), 'info', 9000);
    }, { icon: '●' }),
    btn('Copy report', async () => {
      try {
        await navigator.clipboard.writeText(report());
        toast('Diagnostics report copied.', 'success');
      } catch (err) {
        toast(`Clipboard unavailable: ${err.message}`, 'error', 5000);
      }
    }, { icon: '▤' }),
    btn('Download report', () => {
      const blob = new Blob([report()], { type: 'application/json' });
      const saved = downloadBlob(blob, `tgg-diagnostics-${Date.now()}.json`);
      if (!saved.ok) toast(saved.message || 'Diagnostics report could not be downloaded.', 'error', 5000);
      toast('Diagnostics report downloaded.', 'success');
    }, { icon: '⇩' }),
    btn('Clear log', () => {
      clearDiagnostics();
      render();
      toast('Diagnostics cleared.', 'info');
    }, { icon: '⌫' }),
  ]);

  render();
  return h(
    'div',
    {},
    h('p', { class: 'muted tiny', text: 'Bounded session log for boot, runtime, autosave and integration failures. Provider keys and scene data are never recorded.' }),
    summary,
    actions,
    host,
  );
}


