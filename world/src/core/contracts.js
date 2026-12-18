/**
 * Stable cross-module contracts shared by the studio, the asset library and
 * external TGG/FreeBuff hosts. These values are append-only: bump a version
 * when a breaking change lands, and keep older readers able to reject newer
 * documents explicitly instead of failing halfway through a load.
 */
export const INTEGRATION_ID = 'tgg-creative-universe';

export const PROJECT_FORMAT = 'tgg-creative-universe';
export const PROJECT_VERSION = 1;

export const ASSET_LIBRARY_FORMAT = 'tgg-asset-library';
export const ASSET_LIBRARY_VERSION = 1;

export const LIBRARY_ASSET_FORMAT = 'tgg-library-asset';
export const LIBRARY_ASSET_VERSION = 1;

export const GLB_FORMAT = 'gltf-binary';
export const GLB_VERSION = '2.0';

export const CHARACTER_FORMAT = 'tgg-character';
export const CHARACTER_VERSION = 1;

export const LIGHT_RIG_FORMAT = 'tgg-light-rig';
export const LIGHT_RIG_VERSION = 1;

export const POSE_FORMAT = 'tgg-pose';
export const POSE_VERSION = 1;

export const ANIMATION_FORMAT = 'tgg-animation';
export const ANIMATION_VERSION = 1;

export const FILM_FORMAT = 'tgg-film';
export const FILM_VERSION = 1;

export const GAME_EXPORT_FORMAT = 'tgg-game-export';
export const GAME_EXPORT_VERSION = 1;

export const BRIDGE_EVENT = 'tgg:creative-universe';
export const BRIDGE_EVENT_VERSION = 1;

/** Bridge handshake protocol (W4-25); append-only like every other contract. */
export const BRIDGE_PROTOCOL_VERSION = 1;
export const BRIDGE_HELLO = 'tgg:bridge-hello';
export const BRIDGE_ACK = 'tgg:bridge-ack';
/** Host → studio: one export id was received (optionally with its revision). */
export const BRIDGE_DELIVERY_ACK = 'tgg:bridge-delivery-ack';
