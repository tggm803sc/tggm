import authored from '../src/world/story/next-albums-playable.json' with { type: 'json' };

const byId = new Map(authored.chapters.flatMap(chapter=>chapter.missions.map(m=>[m.id,m])));
const text = (v,max) => typeof v==='string' && v.length<=max ?
  v.replace(/[\u0000-\u001f\u007f]/g,' ').trim() : '';
const fold = s => typeof s==='string' ? s.trim().normalize('NFKC').toLowerCase() : '';

/** Accept text only for an exact known six-mission export. Branch IDs must
 * agree so externally authored labels cannot select a different consequence.
 * Compiled data omits audio paths, dialogue metadata and unknown fields. */
export function selectNextAlbumsCopy(raw){
 const rows=Array.isArray(raw)?raw:Array.isArray(raw?.missions)?raw.missions:
   Array.isArray(raw?.chapters)&&raw.chapters.length===2?raw.chapters.flatMap(ch=>Array.isArray(ch.missions)?ch.missions:[]):null;
 if(!rows||rows.length!==byId.size)return {};
 const selected={};
 for(const row of rows){
  const id=row?.id??row?.missionId;
  const known=byId.get(id);
  if(!known||Object.hasOwn(selected,id)||fold(row.title)!==fold(known.title))return {};
  const verse=text(row.verseSetup,500),hook=text(row.hookChoice?.prompt,420);
  const choices=[row.hookChoice?.optionA,row.hookChoice?.optionB];
  if(!verse||!hook||choices.some(choice=>!Object.hasOwn(known.branches,choice?.id)||!text(choice.label,90))||
     choices[0].id===choices[1].id)return {};
  selected[id]={verse,hook,buttons:Object.fromEntries(choices.map(choice=>[choice.id,text(choice.label,90)]))};
 }
 return selected;
}
