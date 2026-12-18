/** The save and showroom share one whitelist; this module has no renderer dependency. */
const choices=(pairs)=>Object.freeze(pairs.map(([id,label])=>Object.freeze({id,label})));
export const EXOTIC_STYLE_OPTIONS=Object.freeze({
  wrap:choices([['stock','Factory paint'],['midnight-stripe','Midnight Stripe'],['chrome-pulse','Chrome Pulse'],['carolina-duotone','Carolina Duotone']]),
  neon:choices([['off','Off'],['ice-blue','Ice Blue'],['hot-violet','Hot Violet'],['molten-gold','Molten Gold']]),
  camber:choices([['stock','Factory'],['sport','Sport −2°'],['show','Show −4°']]),
});

export function normalizeExoticCarStyle(style={}){
  const pick=(axis)=>EXOTIC_STYLE_OPTIONS[axis].find(({id})=>id===style?.[axis])?.id??EXOTIC_STYLE_OPTIONS[axis][0].id;
  return {wrap:pick('wrap'),neon:pick('neon'),camber:pick('camber')};
}
