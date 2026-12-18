export const ui = {
  activeMode: 'universe',
  studio: null,
  activeShotId: null,
  lastRecording: null,
  scan: {
    tab: 'object',
    shots: [],
    sessions: {},
    session: null,
    job: null,
    busy: false,
    progress: null,
    result: null,
    facePhoto: null,
    faceSource: null,
    faceResult: null,
    useAI: false,
    resolution: 46,
    tolerance: 0.3,
    targetTriangles: 6000,
    optimizeRatio: 0.7,
    referenceSize: 0,
    referenceHeight: 0,
    referenceAxis: 'max',
    rotationY: 0,
    saveToCatalog: false,
    streaming: false,
  },
  mocap: {
    session: null,
    face: true,
  },
  library: {
    items: [],
    query: '',
    kind: '',
    loading: false,
  },
  ai: {
    messages: [],
    busy: false,
  },
  panelOpen: { left: false, right: false },
  showHelp: false,
};

export function setStudio(name, options = {}) {
  ui.studio = name ? { name, ...options } : null;
  document.dispatchEvent(new CustomEvent('tgg:studio-changed', { detail: { studio: ui.studio } }));
}

export function resetScan() {
  ui.scan.shots = [];
  ui.scan.sessions = {};
  ui.scan.session = null;
  ui.scan.job = null;
  ui.scan.result = null;
  ui.scan.progress = null;
  ui.scan.busy = false;
}
