import test from 'node:test';
import assert from 'node:assert/strict';
import { hiddenByClosedDetails, scopedControllerModal, visibleControls } from '../src/world/game/controller.js';
function node(tag,parent=null){
 const n={tagName:tag,parentElement:parent,children:[],open:false,disabled:false,getAttribute:()=>null,
 closest:()=>null,getClientRects:()=>[{}],contains(child){for(let p=child;p;p=p.parentElement)if(p===this)return true;return false;}};
 if(parent)parent.children.push(n);return n;
}
test('closed details children with layout rectangles are skipped; visible summary and open children retained',()=>{
 const root=node('DIV'),details=node('DETAILS',root),summary=node('SUMMARY',details),inner=node('SPAN',summary),input=node('INPUT',details),next=node('BUTTON',root);
 root.querySelectorAll=()=>[summary,inner,input,next];
 assert.equal(hiddenByClosedDetails(summary),false);assert.equal(hiddenByClosedDetails(inner),false);
 assert.equal(hiddenByClosedDetails(input),true);
 assert.deepEqual(visibleControls(root),[summary,inner,next]);
 details.open=true;assert.equal(hiddenByClosedDetails(input),false);
 assert.deepEqual(visibleControls(root),[summary,inner,input,next]);
});
test('nested closed details remains excluded even inside open details',()=>{
 const outer=node('DETAILS');outer.open=true;const inner=node('DETAILS',outer),sum=node('SUMMARY',inner),input=node('INPUT',inner);
 assert.equal(hiddenByClosedDetails(sum),false);assert.equal(hiddenByClosedDetails(input),true);
 outer.open=false;assert.equal(hiddenByClosedDetails(sum),true);
});
test('controller overlay scope excludes HUD only when a phone/pause or higher-priority existing dialog is open',()=>{
 const pause={},phone={},choice={},playtest={};let open=null;
 const doc={querySelector(selector){if(open===playtest&&selector.includes('tgg-playtest-dialog'))return playtest;if(open===choice&&selector.includes('w-dialogue'))return choice;if([pause,phone].includes(open)&&selector.includes('w-phone'))return open;return null;}};
 assert.equal(scopedControllerModal(doc),null);
 open=pause;assert.equal(scopedControllerModal(doc),pause);
 open=phone;assert.equal(scopedControllerModal(doc),phone);
 open=choice;assert.equal(scopedControllerModal(doc),choice);
 open=playtest;assert.equal(scopedControllerModal(doc),playtest);
});