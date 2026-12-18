import test from 'node:test';
import assert from 'node:assert/strict';
import { xboxDirectionIndex, xboxMenuSurface } from '../src/world/game/xbox-menu.js';

const card = (x,y,w=100,h=38) => ({ left:x,top:y,right:x+w,bottom:y+h });
test('spatial menu movement chooses its visual row and column before DOM order', () => {
  const layout = [card(110,55),card(0,0),card(110,0),card(0,55),card(230,105)];
  assert.equal(xboxDirectionIndex(layout,1,'right'),2);
  assert.equal(xboxDirectionIndex(layout,2,'down'),0);
  assert.equal(xboxDirectionIndex(layout,0,'left'),3);
  assert.equal(xboxDirectionIndex(layout,3,'up'),1);
  assert.equal(xboxDirectionIndex(layout,2,'up'),0); // wrap within column
});

test('a lone menu control cannot move to a background surface', () => {
  assert.equal(xboxDirectionIndex([card(0,0)],0,'down'),0);
  assert.equal(xboxDirectionIndex([],0,'right'),-1);
  assert.equal(xboxDirectionIndex([card(0,0)],0,'other'),-1);
  assert.equal(xboxMenuSurface(null),null);
});
