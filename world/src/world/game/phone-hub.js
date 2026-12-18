/** Main phone shortcuts. Keep this separate from the full legacy app index. */
export const PHONE_HUB_APPS = Object.freeze([
  { id:'missions', label:'Missions', tone:'gold', action:'openApp', payload:{id:'missions'}, icon:'missions' },
  { id:'contacts', label:'Contacts', tone:'mint', action:'openApp', payload:{id:'contacts'}, icon:'contacts' },
  { id:'radio', label:'Music / 98.7 Radio', tone:'violet', action:'worldRadio', icon:'radio' },
  { id:'wallet', label:'Wallet / Bank', tone:'gold', action:'openApp', payload:{id:'wallet'}, icon:'wallet' },
  { id:'gram', label:'TGG Gram', tone:'pink', action:'act2Culture', payload:{app:'gram'}, icon:'gram' },
  { id:'stream', label:'TGG Stream', tone:'violet', action:'act2Culture', payload:{app:'stream'}, icon:'stream' },
  { id:'map', label:'Map & GPS', tone:'blue', action:'openApp', payload:{id:'map'}, icon:'map' },
  { id:'ride', label:'TGG Ride', tone:'mint', action:'openApp', payload:{id:'ride'}, icon:'ride' },
  { id:'garage', label:'Garage', tone:'blue', action:'openApp', payload:{id:'garage'}, icon:'garage' },
  { id:'beats', label:'Studio 808 Beats', tone:'violet', action:'studioConsole', icon:'beats' },
  { id:'build', label:'Build / Buy', tone:'gold', action:'phoneBuildBuy', icon:'build' },
  { id:'wardrobe', label:'Wardrobe / Outfits', tone:'pink', action:'openWardrobe', icon:'wardrobe' },
  { id:'career', label:'Career', tone:'gold', action:'openApp', payload:{id:'profile'}, icon:'career' },
]);
const paths = {
  radio: 'M3 8h18v12H3zM5 8l12-5M6 12h7m-7 3h7m3-2a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  missions: 'M7 5H4v16h16V5h-3m-9-2h8v5H8zm0 9h8m-8 4h6',
  wallet: 'M3 6h17v4M3 6l13-3v3M3 6v14h18v-10h-6v6h6m-3-3h.02',
  gram: 'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  stream:'M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4',
  map:'m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15m6-12v15m-8-8 3-3 4 3 4-4',
  ride:'M4 15h16v4H4z M5 15l2-6h10l2 6M9 9V6h6v3M6 19v2m12-2v2',
  garage:'m2 10 10-7 10 7v11H2z M6 21v-9h12v9m-12-3h12m-12-3h12',
  beats:'M3 4h18v16H3zM3 9h18m-14 4v3m5-3v3m5-3v3m-10-10h1m3 0h1',
  build:'M2 19h20M5 19v-5l5-4 5 4v5m-7 0v-4h4v4m3-12 4-4 3 3-4 4m0-6 3 3',
  wardrobe:'m8 4 4 2 4-2 6 4-3 5-3-2v9H8v-9l-3 2-3-5z',
  career:'M3 7h18v13H3z M8 7V4h8v3M3 12l9 3 9-3m-9 1v4',
  contacts:'M5 3h15v18H5z M3 7h4M3 12h4m-4 5h4m9-8a2 2 0 1 1-4 0 2 2 0 1 1 4 0m-6 8a4 3 0 0 1 8 0',
};
export function phoneHubIcon(name, doc = document) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.65');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('focusable', 'false');
  const path = doc.createElementNS(ns, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}
