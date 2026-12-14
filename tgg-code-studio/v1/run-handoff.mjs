import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {collectCodeStudioPacket} from './collect.mjs';
import {collectCreativeEvidence} from './creative-bridge.mjs';
import {renderIntegratedStudio} from './creative-ui.mjs';
import {collectHandoffs,addInbox} from './handoff-inbox.mjs';
import {prepareDispatch,validateDispatchRequest,addDispatchControls} from './dispatch-request.mjs';
const output=resolve(process.env.TGG_CODE_STUDIO_OUTPUT||'code-studio-handoff-output');
await mkdir(output,{recursive:true});
const [studio,creative,inbox]=await Promise.all([collectCodeStudioPacket(),collectCreativeEvidence(),collectHandoffs()]);
await writeFile(join(output,'handoff-inbox.json'),JSON.stringify(inbox,null,2)+'\n');

const dispatch=prepareDispatch(inbox);
await writeFile(join(output,'dispatch-status.json'),JSON.stringify(dispatch,null,2)+'\n');
if (dispatch.request) {
  if (!validateDispatchRequest(dispatch.request)) throw Error('Invalid dispatch request envelope');
  await writeFile(join(output,'moving-day-dispatch-request.json'),JSON.stringify(dispatch.request,null,2)+'\n');
}
await writeFile(join(output,'index.html'),addDispatchControls(addInbox(renderIntegratedStudio(studio,creative),inbox),dispatch));
const ch=inbox.cards.find(x=>x.id==='chester-driving');
if(!ch?.exactHead || ch.receipts[0].result!=='passed' || ch.receipts[1].result!=='failed')
 throw Error('Chester exact-head handoff proof missing or status changed');
console.log('TGG_HANDOFF_INBOX_READONLY',JSON.stringify(inbox.cards.map(c=>({pr:c.pr,commit:c.commit,evidence:c.receipts.map(r=>r.result)}))));
