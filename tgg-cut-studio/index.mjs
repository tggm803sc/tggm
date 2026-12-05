// TGG CUT STUDIO — public integration surface for FreeBuff
export * from './quick-edit-engine.mjs';
export * from './music-engine.mjs';
export * from './video-effects.mjs';
export * from './action-camera.mjs';
export * from './export-engine.mjs';

export const TGG_CUT_STUDIO_VERSION = '0.1.0-mvp';
export const INTEGRATION = {
  module: 'tgg-cut-studio',
  entry: 'index.mjs',
  avoidFiles: [], // secondary builder must not edit FreeBuff files
};
