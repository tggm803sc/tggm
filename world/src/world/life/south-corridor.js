/**
 * Chester -> Columbia corridor route basis.
 * Real interchanges are grounded in SCDOT references, but the geometry distances
 * and art placement will be authored game scale, not a navigational map.
 * This module is NOT wired into travel or a playable city until scene and QA gates pass.
 */
export const SOUTH_CORRIDOR = Object.freeze({
  id: 'chester-columbia',
  from: 'chester', to: 'columbia',
  highway: 'I-77 South', sceneId: 'scene-corridor-columbia',
  status: 'under-construction',
  scaleNote: 'Schematic compressed game route; not real-world distance or lanes.',
});
const gate = (id,label,kind,exit,reference) => Object.freeze({id,label,kind,exit,reference});
export const SOUTH_CORRIDOR_GATES = Object.freeze([
  gate('chester-departure','Chester departure','street',null,'SC-9 / Lancaster Highway'),
  gate('sc9-i77','I-77 South','highway',65,'SC-9 / Exit 65'),
  gate('sc56','Chester County','highway',62,'SC-56 / Exit 62'),
  gate('sc97','Chester County','highway',55,'SC-97 / Exit 55'),
  gate('peach-road','Fairfield County','highway',32,'Peach Road / Exit 32'),
  gate('us21','Richland County','highway',24,'US-21 / Exit 24'),
  gate('i20','Columbia approach','highway',16,'I-20 / Exit 16'),
  gate('columbia-arrival','Columbia arrival district','arrival',null,'Fictional compressed city gateway; district geometry pending'),
]);
export const SOUTH_CORRIDOR_REFERENCES = Object.freeze([
  'https://projects.scdot.org/Multimodal/pdf/SC_MTP_Interstate_Plan_FINAL.pdf#page=87',
  'https://info2.scdot.org/SCDOTPress/Lists/Posts/Post.aspx?ID=1175',
  'https://www.scdot.org/inside/SCDOTPress/2026/scdot-to-implement-new-traffic-pattern-for-us-21-interchange-at-.html',
  'https://projects.scdot.org/Multimodal/pdf/SC_MTP_Interstate_Plan_FINAL.pdf#page=90',
]);
