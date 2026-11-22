/**
 * TGG Auto Builder — project catalog and capability profiles.
 *
 * This module is shared by the browser cockpit and the Node execution server.
 * It contains no DOM or filesystem access.
 */

export const PROJECT_TYPES = Object.freeze([
  { id: 'game-3d', label: '3D game', family: 'immersive', dimensions: ['3d', '4d'], tech: 'Three.js + Vite', keywords: ['3d game', 'game', 'player', 'level', 'enemy'] },
  { id: 'game-2d', label: '2D game', family: 'canvas', dimensions: ['2d'], tech: 'Canvas 2D + Vite', keywords: ['2d game', 'arcade', 'platformer', 'puzzle', 'sprite'] },
  { id: 'experience-4d', label: '4D immersive experience', family: 'immersive', dimensions: ['4d', '3d'], tech: 'Three.js + time systems', keywords: ['4d', 'immersive', 'time', 'weather', 'simulation', 'story'] },
  { id: 'website', label: 'Website / web app', family: 'web', dimensions: ['2d'], tech: 'HTML + CSS + JS', keywords: ['website', 'landing', 'web app', 'dashboard', 'store'] },
  { id: 'mobile', label: 'Mobile app / PWA', family: 'web', dimensions: ['2d'], tech: 'PWA + responsive web', keywords: ['mobile', 'android', 'phone', 'tablet', 'pwa'] },
  { id: 'desktop', label: 'Desktop application', family: 'web', dimensions: ['2d', '3d'], tech: 'Standalone web shell + Node launcher', keywords: ['desktop', 'windows', 'macos', 'linux', 'tool'] },
  { id: 'backend', label: 'Backend system / API', family: 'api', dimensions: ['2d'], tech: 'Node HTTP + JSON', keywords: ['api', 'backend', 'server', 'endpoint', 'service'] },
  { id: 'business', label: 'Business / client project', family: 'web', dimensions: ['2d'], tech: 'Responsive web', keywords: ['business', 'client', 'crm', 'booking', 'portal'] },
  { id: 'branding', label: 'Graphics / branding', family: 'branding', dimensions: ['2d'], tech: 'SVG + generated brand kit', keywords: ['brand', 'logo', 'graphics', 'identity', 'palette'] },
  { id: 'media', label: 'Music / video production', family: 'media', dimensions: ['2d', '3d'], tech: 'Web Audio + Canvas', keywords: ['music', 'audio', 'video', 'track', 'visualizer'] },
  { id: 'assets-3d', label: '3D models / environments', family: 'immersive', dimensions: ['3d', '4d'], tech: 'Three.js scene + asset manifest', keywords: ['3d model', 'environment', 'asset', 'prop', 'world'] },
  { id: 'virtual-world', label: 'Virtual world / simulation', family: 'immersive', dimensions: ['3d', '4d'], tech: 'Three.js + simulation', keywords: ['virtual world', 'simulation', 'city', 'world', 'sandbox'] },
  { id: 'interactive', label: 'Interactive entertainment', family: 'immersive', dimensions: ['3d', '4d'], tech: 'Three.js + interaction', keywords: ['interactive', 'experience', 'installation', 'attraction'] },
]);

export const BUILD_MODES = Object.freeze([
  { id: 'new', label: 'New project', icon: '+', copy: 'Create an isolated project from a brief.' },
  { id: 'existing', label: 'Existing project', icon: '◷', copy: 'Inspect and continue a saved workspace.' },
  { id: 'repair', label: 'Repair project', icon: '!', copy: 'Diagnose failures, repair safely and rerun checks.' },
  { id: 'expand', label: 'Expand project', icon: '⌗', copy: 'Add features while preserving existing files and checks.' },
  { id: 'clone', label: 'Clone template', icon: '⧉', copy: 'Create a new independent project from a template.' },
]);

export const DIMENSIONS = Object.freeze([
  { id: '2d', label: '2D', copy: 'Interfaces, canvas games, APIs and media.' },
  { id: '3d', label: '3D', copy: 'Real-time WebGL worlds, characters and objects.' },
  { id: '4d', label: '4D', copy: 'Time-responsive, interactive 3D simulation.' },
]);

export const DEVICE_TARGETS = Object.freeze([
  { id: 'auto', label: 'Auto-detect', copy: 'Choose from browser capabilities.' },
  { id: 'android', label: 'Android phone', copy: 'Touch controls, mobile performance mode.' },
  { id: 'tablet', label: 'Tablet', copy: 'Touch controls, balanced graphics.' },
  { id: 'desktop', label: 'Desktop computer', copy: 'Keyboard and mouse, high quality.' },
  { id: 'pc', label: 'PC gaming', copy: 'Ultra 3D, shadows and high frame budget.' },
  { id: 'vr', label: 'VR headset', copy: 'WebXR required; blocked when unavailable.' },
  { id: 'ar', label: 'AR device', copy: 'WebXR required; blocked when unavailable.' },
]);

export const QUALITY_PROFILES = Object.freeze([
  { id: 'mobile', label: 'Mobile performance', pixelRatio: 0.75, shadows: false, rain: 110, lights: 3, copy: 'Best battery and frame stability.' },
  { id: 'balanced', label: 'Balanced', pixelRatio: 1, shadows: true, rain: 240, lights: 5, copy: 'Default for tablets and laptops.' },
  { id: 'high', label: 'High quality', pixelRatio: 1.5, shadows: true, rain: 420, lights: 7, copy: 'Sharper shadows and denser weather.' },
  { id: 'ultra', label: 'Ultra 3D', pixelRatio: 2, shadows: true, rain: 760, lights: 9, copy: 'Desktop and gaming PCs.' },
  { id: 'immersive', label: 'Immersive 4D', pixelRatio: 1.75, shadows: true, rain: 620, lights: 8, timeScale: 2, copy: 'Fast time cycle, weather and events.' },
]);

export const AUTO_MODES = Object.freeze([
  { id: 'auto-mode', label: 'AUTO MODE', copy: 'Run the safe pipeline continuously.' },
  { id: 'auto-next', label: 'AUTO NEXT', copy: 'Execute the next dependency-ready task.' },
  { id: 'auto-fix', label: 'AUTO FIX', copy: 'Diagnose and repair failed checks.' },
  { id: 'auto-test', label: 'AUTO TEST', copy: 'Run tests in the isolated workspace.' },
  { id: 'auto-review', label: 'AUTO REVIEW', copy: 'Run independent acceptance review.' },
  { id: 'auto-build', label: 'AUTO BUILD', copy: 'Run every build task to completion.' },
  { id: 'auto-recovery', label: 'AUTO RECOVERY', copy: 'Create a local recovery commit.' },
  { id: 'auto-optimize', label: 'AUTO OPTIMIZE', copy: 'Apply the recommended quality profile.' },
  { id: 'auto-3d', label: 'AUTO 3D', copy: 'Build the 3D scene and checks.' },
  { id: 'auto-4d', label: 'AUTO 4D', copy: 'Build time, weather and interaction systems.' },
  { id: 'speed', label: 'SPEED MODE', copy: 'Prioritize fast checks and mobile profile.' },
  { id: 'quality', label: 'QUALITY MODE', copy: 'Prefer high quality and full checks.' },
  { id: 'focus', label: 'FOCUS MODE', copy: 'Run only the selected project.' },
]);

/**
 * The nine 3D/4D responsibilities are owned by existing specialists so the
 * 27-person workforce and its dashboard stay intact.
 */
export const SPATIAL_ROLES = Object.freeze([
  { id: 'environment', role: '3D environment creation', specialistId: 'systems-architect', duties: ['world layout', 'streets', 'buildings', 'landscape'] },
  { id: 'objects', role: 'Character and object creation', specialistId: 'gameplay-engineer', duties: ['characters', 'vehicles', 'props', 'interaction rigs'] },
  { id: 'animation', role: 'Animation', specialistId: 'narrative-designer', duties: ['movement', 'world events', 'scene beats'] },
  { id: 'lighting', role: 'Lighting and materials', specialistId: 'frontend-engineer', duties: ['shadows', 'PBR materials', 'time-of-day lighting'] },
  { id: 'physics', role: 'Physics and simulation', specialistId: 'gameplay-engineer', duties: ['collision', 'movement', 'event simulation'] },
  { id: 'audio', role: 'Spatial audio', specialistId: 'frontend-engineer', duties: ['positional audio', 'environment beds', 'audio fallback'] },
  { id: 'interaction', role: 'Immersive interaction', specialistId: 'ux-designer', duties: ['camera', 'touch and keyboard input', 'interactive objects'] },
  { id: 'device', role: 'Device optimization', specialistId: 'performance-engineer', duties: ['quality profiles', 'frame budget', 'capability fallback'] },
  { id: 'qa', role: '3D / 4D quality assurance', specialistId: 'qa-engineer', duties: ['scene checks', 'time-response checks', 'interaction checks'] },
]);

export const TEMPLATE_FAMILIES = Object.freeze(['immersive', 'canvas', 'web', 'api', 'branding', 'media']);

export function projectTypeById(id) {
  return PROJECT_TYPES.find((entry) => entry.id === id) || null;
}

export function qualityById(id) {
  return QUALITY_PROFILES.find((entry) => entry.id === id) || null;
}

export function deviceById(id) {
  return DEVICE_TARGETS.find((entry) => entry.id === id) || null;
}

export function defaultDimensionFor(projectTypeId) {
  const type = projectTypeById(projectTypeId);
  if (!type) return '3d';
  return type.dimensions.includes('4d') ? '4d' : type.dimensions.includes('3d') ? '3d' : '2d';
}

export function defaultQualityFor(deviceId, dimension = '3d') {
  if (dimension === '4d') return 'immersive';
  if (deviceId === 'android') return 'mobile';
  if (deviceId === 'tablet') return 'balanced';
  if (deviceId === 'pc') return 'ultra';
  return 'high';
}

export function detectDeviceProfile(nav = {}, gl = null) {
  const ua = String(nav.userAgent || '');
  const memory = Number(nav.deviceMemory) || 4;
  const cores = Number(nav.hardwareConcurrency) || 4;
  const mobile = /Android|iPhone|iPad|Mobile/i.test(ua);
  const tablet = /iPad|Tablet/i.test(ua) || (mobile && Math.min(Number(nav.screen?.width) || 0, Number(nav.screen?.height) || 0) >= 600);
  const device = tablet ? 'tablet' : mobile ? 'android' : 'desktop';
  const renderer = gl?.getParameter?.(gl.RENDERER) || '';
  const webgl2 = Boolean(gl);
  const xr = Boolean(nav.xr);
  const quality = cores <= 4 || memory <= 3 ? 'mobile' : cores >= 8 && memory >= 8 && device === 'desktop' ? 'high' : 'balanced';
  return {
    device,
    recommendedQuality: quality,
    cores,
    memory,
    webgl2,
    xr,
    renderer: String(renderer).slice(0, 80),
    touch: mobile || tablet || Number(nav.maxTouchPoints) > 0,
    mobileFallback: mobile,
  };
}

export function profileReport({ deviceId = 'auto', qualityId = 'balanced', profile = {}, dimension = '3d' } = {}) {
  const quality = qualityById(qualityId) || qualityById('balanced');
  const device = deviceById(deviceId) || deviceById('auto');
  const checks = [
    { id: 'webgl', label: 'WebGL renderer', pass: profile.webgl2 !== false, detail: profile.webgl2 === false ? 'Blocked: WebGL is unavailable.' : profile.renderer || 'WebGL available' },
    { id: 'touch', label: 'Touch controls', pass: deviceId !== 'android' && deviceId !== 'tablet' ? true : profile.touch !== false, detail: profile.touch === false && (deviceId === 'android' || deviceId === 'tablet') ? 'Blocked: touch input not detected.' : 'Keyboard, touch and pointer fallbacks enabled.' },
    { id: 'xr', label: 'VR / AR', pass: deviceId !== 'vr' && deviceId !== 'ar' ? true : profile.xr === true, detail: profile.xr ? 'WebXR capability detected.' : 'Optional WebXR not requested or not available.' },
    { id: '4d', label: 'Time-responsive 4D systems', pass: dimension !== '4d' || true, detail: dimension === '4d' ? 'Clock, weather and interactive event simulation enabled.' : 'Not requested for this project.' },
  ];
  return {
    device: device.id,
    quality: quality.id,
    checks,
    blocked: checks.filter((check) => !check.pass),
    copy: `${device.label} · ${quality.label}`,
  };
}
