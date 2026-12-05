// TGG CUT STUDIO — Action Camera Support
export function importGoPro(meta) {
  if (!meta || !meta.id) throw new Error('video.id required');
  const supported = meta.codec === 'h264' || meta.codec === 'h265' || meta.codec === 'hevc';
  return {
    id: meta.id,
    source: 'gopro',
    codec: meta.codec,
    supported,
    fps: Number(meta.fps) || 30,
    highFrameRate: (Number(meta.fps) || 0) >= 60,
    has360: !!meta.is360,
    hasGPS: !!meta.gps,
    hasSpeed: !!meta.speed,
    hasTelemetry: !!meta.telemetry,
  };
}

export function preserveMetadata(video) {
  return { ...video, metadataPreserved: true };
}

export function reframingPlan(video) {
  if (!video.has360) return null;
  return { type: 'reframe360', sourceId: video.id, outputAspect: '16:9', mode: 'equirectangular-to-rectilinear' };
}

export function telemetryOverlays(video) {
  const overlays = [];
  if (video.hasGPS) overlays.push({ type: 'gps', enabled: true });
  if (video.hasSpeed) overlays.push({ type: 'speed', enabled: true });
  if (video.hasTelemetry) overlays.push({ type: 'telemetry', enabled: true });
  return overlays;
}

export default { importGoPro, preserveMetadata, reframingPlan, telemetryOverlays };
