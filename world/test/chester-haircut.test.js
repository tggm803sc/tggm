import assert from 'node:assert/strict';
import test from 'node:test';
import { createCareerSave } from '../src/world/save.js';
import {defaultAvatarConfig} from '../src/world/avatar-config.js';
import { playChesterHaircut } from '../src/world/game/chester-haircut.js';

test('the Chester barber charges the actual confirmed quote and saves the visible hairstyle once',()=>{
 const save=createCareerSave({profile:{id:'cut-qa',name:'Jordan',careerId:'producer',cash:100,avatar:defaultAvatarConfig({name:'Jordan'})}}).save;
 assert.equal(playChesterHaircut(save,'wave-fade',{hour:4,total:24,confirm:true}).save,save);
 assert.equal(playChesterHaircut(save,'wave-fade',{hour:12,total:1,confirm:true}).save,save);
 const cut=playChesterHaircut(save,'wave-fade',{hour:12,total:24,confirm:true});
 assert.ok(cut.ok,cut.reason);
 assert.equal(cut.save.profile.avatar.drip.hair,'wave-fade');
 assert.equal(cut.save.profile.cash,76);
 assert.equal(playChesterHaircut(cut.save,'wave-fade',{hour:12,total:24,confirm:true}).save,cut.save);
});
