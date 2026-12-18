/**
 * Depth capability detection for the scan studio.
 *
 * Web browsers do not expose a portable depth-frame API today. We only report
 * a native depth path when a media track actually advertises a depth
 * capability. Otherwise every scan is explicitly an RGB/photo reconstruction,
 * even when the operating system or device has depth hardware.
 */

export const DEPTH_FALLBACK =
  'No browser-exposed depth stream is available. Captures use ordinary camera or imported photos; no depth reconstruction is claimed.';

function secureContext(context) {
  if (typeof context?.isSecureContext === 'boolean') return context.isSecureContext;
  const protocol = context?.location?.protocol || '';
  const host = context?.location?.hostname || '';
  return protocol === 'https:' || host === 'localhost' || host === '127.0.0.1';
}

/**
 * Inspect the active video track, not just the browser. A camera can exist
 * without a depth-capable track, and a depth constraint can exist without a
 * readable depth frame in this build.
 */
export function inspectDepthTrack(track) {
  const capabilities = track?.getCapabilities?.() || {};
  const settings = track?.getSettings?.() || {};
  const supported = capabilities.depth === true && settings.depth != null;
  return {
    supported,
    trackCapabilities: capabilities,
    trackSettings: settings,
    reason: supported
      ? 'A depth-capable media track is exposed by this device.'
      : DEPTH_FALLBACK,
  };
}

export function depthCapabilities(nav = globalThis.navigator, context = globalThis) {
  const mediaDevices = nav?.mediaDevices;
  const camera = !!mediaDevices?.getUserMedia;
  const secure = secureContext(context);
  let constraints = {};
  try {
    constraints = mediaDevices?.getSupportedConstraints?.() || {};
  } catch (err) {
    constraints = {};
  }
  const depthConstraint = constraints.depth === true;
  const xr = !!nav?.xr;
  const nativePath =
    camera && secure && depthConstraint
      ? 'Depth constraint is advertised, but this build has no readable depth-frame adapter.'
      : DEPTH_FALLBACK;
  return {
    supported: false,
    camera,
    secureContext: secure,
    depthConstraint,
    xr,
    nativePath,
    mode: 'rgb-fallback',
    reason: nativePath,
  };
}

export function depthSummary(capabilities = depthCapabilities()) {
  if (capabilities.supported) return 'Native depth stream detected.';
  return capabilities.reason || DEPTH_FALLBACK;
}
