import assert from 'node:assert/strict';
import test from 'node:test';
import { PHONE_HUB_APPS, phoneHubIcon } from '../src/world/game/phone-hub.js';

test('quick apps enter existing game features in one action, including Build / Buy and Wardrobe', () => {
  const shortcuts = Object.fromEntries(PHONE_HUB_APPS.map(row=>[row.id,[row.action,row.payload]]));
  assert.equal(new Set(PHONE_HUB_APPS.map(row=>row.id)).size,13);
  assert.deepEqual(shortcuts,{
    missions:['openApp',{id:'missions'}],radio:['worldRadio',undefined],wallet:['openApp',{id:'wallet'}],
    gram:['act2Culture',{app:'gram'}],stream:['act2Culture',{app:'stream'}],
    map:['openApp',{id:'map'}],ride:['openApp',{id:'ride'}],garage:['openApp',{id:'garage'}],
    beats:['studioConsole',undefined],build:['phoneBuildBuy',undefined],
    wardrobe:['openWardrobe',undefined],career:['openApp',{id:'profile'}],contacts:['openApp',{id:'contacts'}],
  });
});

test('every quick app draws distinct local SVG artwork without assets or system emoji', () => {
  const doc = { createElementNS(ns,tag) {
    return { ns, tag, attributes:{}, children:[],
      setAttribute(key,value){ this.attributes[key]=value; },
      append(child){ this.children.push(child); } };
  } };
  const icons=PHONE_HUB_APPS.map(app=>phoneHubIcon(app.icon,doc));
  assert.ok(icons.every(icon=>icon.ns==='http://www.w3.org/2000/svg' && icon.tag==='svg' &&
    icon.attributes.viewBox==='0 0 24 24' && !icon.attributes.href));
  const paths=icons.map(icon=>icon.children[0].attributes.d);
  assert.ok(paths.every(path=>/^[Mm]/u.test(path) && path.length>20));
  assert.equal(new Set(paths).size,icons.length);
});
