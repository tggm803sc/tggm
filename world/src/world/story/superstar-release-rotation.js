import index from './superstar-release-rotation.json' with { type: 'json' };

const sources = new Set(['car', 'station', 'studio', 'boombox', 'stage']);
const releaseId = title => 'yung-superstar-release:' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
const rotation = Object.freeze(index.groups.flatMap(({ name, releases }) =>
  releases.map(title => Object.freeze({
    id: releaseId(title),
    title,
    artist: 'Yung Superstar',
    category: name,
    localOnly: true,
  })),
));

/** Curated release metadata is neither a grant to publish recordings nor a
 * filename-to-release mapping. Never probe the deployed audio folder with it. */
export function superstarReleaseRotationFor(source) {
  return sources.has(source) ? rotation : [];
}

export function isSuperstarLocalRelease(id) {
  return rotation.some(row => row.id === id);
}
