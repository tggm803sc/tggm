/** Links to existing game entry points, never a mode-specific save writer. */
const modes = Object.freeze([
  { id:'world', label:'TGG World', detail:'One career for the campaign, neighborhoods and free roam.', type:'world' },
  { id:'studio-808', label:'TGG Studio 808', detail:'Follow GPS to the real studio entrance, then walk to the desk.', type:'studio' },
  { id:'motors', label:'TGG Motors / Goldline Motorsport', detail:'Visit Motors Yard for repairs and rims, or open the existing Exit 78 closed-course board.', type:'district', secondary:'goldline' },
  { id:'pro-pickup', label:'TGG Pro Pickup Basketball', detail:'Route to West End Pickup for the existing 1v1 and 3v3 games.', type:'district' },
  { id:'active-fit', label:'TGG Active Fit', detail:'Training for this career. No second player profile.', type:'optional' },
  { id:'lost-heir', label:'The Lost Heir Bonus Episode', detail:'A standalone story with a separate checkpoint. No career needed.', type:'optional', standalone:true },
].map(mode => Object.freeze(mode)));
const catalog = new Map(modes.map(mode => [mode.id,mode]));
catalog.set('goldline', Object.freeze({ id:'goldline',label:'Goldline / Exit 78',type:'race' }));

/** This is used by both menus and by the dispatchers. The visible button is
 * not the gate: missing developer adapters and active objectives still refuse
 * stale clicks or a fabricated ID. */
export function universeMode(id, { hasCareer=false, busy=false, capabilities={} } = {}) {
  const mode = catalog.get(id);
  if (!mode) return null;
  let reason = '';
  if (mode.type === 'optional' && capabilities[mode.id] !== true) {
    reason = 'Not available in this build.';
  } else if (!mode.standalone && mode.type !== 'world' && !hasCareer) {
    reason = 'Start a career first. This mode uses the same save.';
  } else if (busy && mode.type !== 'world') {
    reason = 'Finish the current objective before switching.';
  }
  return { ...mode, available:!reason, reason };
}

export function universeModeRows(context) {
  return modes.map(mode => ({
    ...universeMode(mode.id, context),
    secondary: mode.secondary ? universeMode(mode.secondary, context) : null,
  }));
}
