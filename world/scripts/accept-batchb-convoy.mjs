import assert from 'node:assert/strict';

export async function exerciseConvoy({ page, openPhone, resume }) {
  const app = () => page.getByRole('region',{name:'TGG Convoy Desk'});
  const button = (name) => app().getByRole('button',{name,exact:true});
  const read = () => page.evaluate(() => {
    const {save} = window.__TGG_WORLD__;
    return { cash:save.profile.cash, completed:save.world.batchBConvoy?.completed || {},
      storage:JSON.parse(localStorage.getItem('tgg-world:saves:v1') || '{}'),
    };
  });
  const openApp = async () => {
    await openPhone();
    if (await app().isVisible()) return;
    const tab = page.getByRole('tab',{name:'Convoy',exact:true});
    if (await tab.isVisible()) await tab.click();
    else await page.locator('.w-phone').getByRole('button',{name:/Convoy/}).first().click();
    await app().waitFor();
  };
  const starting = await read();
  await openApp();
  console.log('Convoy: opened the live phone app');
  await button('Start Paparazzi Escape').click();
  await button('Glasslight Parking Deck').click();
  await button('Steer right').click();
  await button('Boost').click();
  await button('Boost').click();
  await app().getByText('The crew called the run.',{exact:false}).waitFor();
  assert.equal((await read()).cash,starting.cash);
  assert.deepEqual((await read()).completed,{});
  await button('Back to Convoy Desk').click();
  console.log('Convoy: failed rehearsal paid nothing');

  const scenes = new Set();
  async function drive(id, routes, keyboard = false) {
    await button('Start '+id).click();
    for (const route of routes) {
      await button(route).click();
      const course = app().getByLabel('Convoy driving controls');
      const road = course.getByRole('img');
      await road.waitFor();
      assert.equal(await road.locator('svg .tgg-convoy-player').count(),1);
      assert.equal(await road.locator('svg .tgg-convoy-vip').count(),1);
      assert.equal(await road.locator('svg .tgg-convoy-camera-car').count(),1);
      assert.equal(await road.locator('svg .tgg-convoy-chopper').count(), route==='Echo Subway Shortcut' ? 0 : 1);
      scenes.add(route);
      let lane = 1;
      for (let i=0; i<3; i++) {
        const marker = course.locator('.tgg-convoy-marker');
        const text = await marker.textContent();
        const target = Number(await marker.getAttribute('data-lane'));
        const pace = await marker.getAttribute('data-pace');
        if (lane !== target) {
          if (keyboard) await course.press(lane > target ? 'ArrowLeft' : 'ArrowRight');
          else await button(lane > target ? 'Steer left' : 'Steer right').click();
          const positions=['101','200','299'];
          assert.match(await road.locator('.tgg-convoy-player').getAttribute('transform'),new RegExp('translate\\('+positions[target]+' '));
        }
        lane = target;
        if (keyboard) await course.press(pace==='boost'?'ArrowUp':'ArrowDown');
        else await button(pace==='boost'?'Boost':'Drive steady').click();
        await app().getByText(text,{exact:true}).waitFor({state:'detached'});
      }
    }
    await button('File convoy receipt').click();
    await button(id+' delivered').waitFor();
  }
  await drive('Master-Tape Escort',['Glasslight Parking Deck','Echo Subway Shortcut'],true);
  assert.equal((await read()).cash,starting.cash+180);
  console.log('Convoy: keyboard escort filed once');
  await drive('Paparazzi Escape',['Neon Spine','Glasslight Parking Deck','Echo Subway Shortcut']);
  const paid = await read();
  assert.equal(paid.cash,starting.cash+420);
  assert.deepEqual(Object.keys(paid.completed),['master-tape','paparazzi']);
  console.log('Convoy: pointer escape filed once');
  await resume();
  const continued = await read();
  assert.equal(continued.cash,paid.cash);
  assert.deepEqual(continued.completed,paid.completed);
  const saveList = continued.storage.saves || continued.storage.slots;
  assert.ok(Array.isArray(saveList), 'Career receipt must be written to normal storage.');
  assert.ok(saveList.some((slot) => slot.profile.cash === paid.cash &&
    Object.keys(slot.world?.batchBConvoy?.completed || {}).length === 2), 'Both convoy receipts belong to the saved career.');
  await openApp();
  assert.ok(await button('Master-Tape Escort delivered').isDisabled());
  assert.ok(await button('Paparazzi Escape delivered').isDisabled());
  assert.equal(await button('File convoy receipt').count(),0);
  assert.equal((await read()).cash,paid.cash);
  return {feature:'convoy',status:'passed',scenes:[...scenes], keyboardAndPointer:true,
    failedRunPay:0,paidOnce:420, ordinaryContinue:true};
}
