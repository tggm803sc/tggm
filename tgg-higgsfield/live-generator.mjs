import {createHash} from 'node:crypto';

export const ROUTE='tgg-local-concept-board-v1';

export function validateBrief(input) {
  if (!input || typeof input!=='object'||Array.isArray(input)
      || Object.keys(input).some(k=>!['project_id','brief'].includes(k))) throw new Error('invalid_concept_input');
  const project=String(input.project_id||'');
  const brief=typeof input.brief==='string'?input.brief.trim():'';
  if (!/^[a-z][a-z0-9-]{1,63}$/.test(project)||brief.length<12||brief.length>600) throw new Error('project_and_12_to_600_character_brief_required');
  return {project_id:project,prompt:brief};
}

export function renderBoard(brief) {
  const ink='#18262d', night=/\b(night|midnight|moonlit)\b/i.test(brief), warm=/\b(warm|amber|sunset|golden)\b/i.test(brief);
  const urban=/\b(city|street|downtown|studio|urban)\b/i.test(brief), wet=/\b(wet|rain|rainy|storm)\b/i.test(brief);
  const swatches=[night?'#182744':warm?'#ffc897':'#afd9e6', urban?'#626b73':'#52664c',
    wet?'#354d5b':'#6f6659',warm?'#ffbd61':night?'#b9cbf4':'#e7ead1'];
  const [sky,facade,ground,light]=swatches;
  const silhouette=urban
    ? '<path d="M40 243v-68h53v-64h65v57h44v-85h57v76h41v-42h68v72h41v54z"/>'
    : '<path d="M40 243v-43l57-22 54-58 69 46 36-21 62 46 49-11 42 20v43z"/>';
  const reflections=wet?'<path d="M96 268h46m73 10h87m30-23h44m-198 34h43" stroke="#dcdbc2" stroke-width="3" opacity=".6"/>':'';
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="384" viewBox="0 0 720 384" role="img" aria-label="TGG procedural concept board">
  <rect width="720" height="384" rx="14" fill="#f1eee7"/>
  <g font-family="sans-serif" fill="${ink}"><text x="40" y="53" font-size="23" font-weight="bold">TGG / Lighting Study</text><text x="455" y="51" font-size="15">${urban?'Urban streetscape':'Neighborhood courtyard'}</text></g>
  <rect x="40" y="72" width="369" height="171" fill="${sky}"/><circle cx="326" cy="131" r="23" fill="${light}"/>
  <g fill="${facade}">${silhouette}</g><rect x="40" y="243" width="369" height="57" fill="${ground}"/>
  <path d="M49 300l135-57h64l140 57" fill="#0e2028" opacity=".22"/>${reflections}
  <g font-family="sans-serif" fill="${ink}" font-size="14">${swatches.map((color,i)=>`<rect x="455" y="${84+i*54}" width="64" height="40" fill="${color}"/><text x="535" y="${108+i*54}">${['Sky','Architecture','Ground','Light'][i]} / ${color}</text>`).join('')}
  <text x="40" y="342">Local procedural SVG · ${night?'night':warm?'warm':'day'} · ${wet?'wet':'dry'} · manual review pending</text></g>
  </svg>`;
  const bytes=Buffer.from(svg);
  return {name:'tgg-lighting-study.svg',mimeType:'image/svg+xml',dataBase64:bytes.toString('base64'),
    sha256:createHash('sha256').update(bytes).digest('hex'),generator:ROUTE};
}
