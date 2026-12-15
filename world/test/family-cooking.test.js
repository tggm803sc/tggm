import test from 'node:test';
import assert from 'node:assert/strict';
import { canCookFamilyMeal,cookFamilyMeal,FAMILY_COOKTOP } from '../src/world/life/family-cooking.js';
import { eatFamilyMeal } from '../src/world/life/family-visits.js';
import { readNeeds } from '../src/world/life/needs.js';
import { readEntry } from '../src/world/entry.js';

const fresh=(stage='family-home')=>({profile:{cash:950},world:{entry:{mode:'new-life',stage,movingDay:{done:['pack']}},life:{activities:{stats:{hunger:30}}}}});
test('cooking requires being on foot beside the Chester cooktop',()=>{
 const p={sceneId:'scene-family-home',mode:'foot',player:{x:FAMILY_COOKTOP.x,z:FAMILY_COOKTOP.z}};
 assert.equal(canCookFamilyMeal(p),true);
 assert.equal(canCookFamilyMeal({...p,mode:'vehicle'}),false);
 assert.equal(canCookFamilyMeal({...p,sceneId:'scene-apartments'}),false);
 assert.equal(canCookFamilyMeal({...p,player:{...p.player,z:p.player.z-2}}),false);
});
test('both recipes share the table meal allowance and preserve money',()=>{
 const save=fresh();
 assert.equal(cookFamilyMeal(save,'leave',{day:2}),null);
 const result=cookFamilyMeal(save,'skillet-eggs',{day:2,at:30});
 assert.match(result.line,/Skillet eggs/);
 assert.equal(readNeeds(result.save).hunger,54);
 assert.equal(readNeeds(save).hunger,30);
 assert.equal(result.save.profile.cash,950);
 assert.ok(readEntry(result.save).movingDay.done.includes('breakfast'));
 const reloaded=JSON.parse(JSON.stringify(result.save));
 assert.equal(eatFamilyMeal(reloaded,{day:2}).save,reloaded);
 assert.equal(cookFamilyMeal(reloaded,'apple-oats',{day:2}).save,reloaded);
 assert.match(cookFamilyMeal(reloaded,'apple-oats',{day:3}).line,/Apple cinnamon oats/);
});
test('a table meal first blocks cooking a second meal and does not rewind the career',()=>{
 const save=fresh('chester');
 const meal=eatFamilyMeal(save,{day:2});
 const repeat=cookFamilyMeal(meal.save,'apple-oats',{day:2});
 assert.equal(repeat.already,true);
 assert.equal(repeat.save,meal.save);
 assert.equal(readEntry(repeat.save).stage,'chester');
});
