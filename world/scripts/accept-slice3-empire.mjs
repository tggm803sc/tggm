import assert from 'node:assert/strict';

/** Uses only the disposable profile supplied by the integrated smoke suite.
 * Debug scene/clock staging avoids retesting the drive; writes go through
 * the ordinary Label phone UI and career save callback.
 */
export async function exerciseEmpire({ page, resume }) {
  const label = page.locator('[data-label-desk]');
  const action = (name) => label.locator(`[data-label-action="${name}"]`);
  const app = () => page.evaluate(() => window.__TGG_WORLD__.hud.togglePhone(true, 'mogul'));
  const close = () => page.evaluate(() => window.__TGG_WORLD__.hud.togglePhone(false));
  const row = (id) => label.locator(`[data-label-artist="${id}"]`);
  const snapshot = () => page.evaluate(() => ({
    cash: window.__TGG_WORLD__.save.profile.cash,
    mogul: window.__TGG_WORLD__.save.world.mogul,
  }));
  const call = (kind, options) => page.evaluate(({ kind, options }) => {
    const result = window.__TGG_WORLD__.session.phoneAction('mogul', { kind, ...options });
    return { ok: result?.ok, reason: result?.reason };
  }, { kind, options });
  const stage = async ({ scene = 'scene-neighborhood', hour, day = 10, spawn } = {}) => {
    await close();
    await page.evaluate(({ scene, hour, day, spawn }) => {
      const { session } = window.__TGG_WORLD__;
      session.enterScene(scene, { spawn });
      session.debugSetHour(hour);
      session.debugSetDay(day);
    }, { scene, hour, day, spawn });
    await app();
  };

  await stage({ hour: 19.1 });
  await label.waitFor();
  for (const artist of ['echo-vale', 'marlo-flint']) {
    await row(artist).locator('[data-label-action="scout"]').click();
    await row(artist).locator('[data-label-action="sign"]').click();
  }
  await label.locator('select[name="studioArtist"]').selectOption('echo-vale');
  await label.locator('select[name="studioDay"]').selectOption('10:20');
  await action('reserve-studio').click();
  assert.match((await call('reserve-studio', { artistId: 'marlo-flint', day: 10, hour: 20 })).reason, /already booked/);
  assert.ok(!(await label.locator('select[name="studioDay"] option[value="10:20"]').count()), 'Taken room removed from the picker');

  await label.locator('select[name="studioArtist"]').selectOption('score');
  await label.locator('select[name="studioDay"]').selectOption('10:21');
  await action('reserve-studio').click();
  await stage({ scene: 'scene-venue-studio-808', hour: 20.2, spawn: { x: 0, z: -6.2, heading: 0 } });
  await action('master-session').click();
  await label.getByText(/#1 · Afterimage · Echo Vale/).waitFor();
  await stage({ scene: 'scene-venue-studio-808', hour: 21.2, spawn: { x: 0, z: -6.2, heading: 0 } });
  await label.locator('select[name="cue0"]').selectOption('rail');
  await action('audition').click();
  await label.getByText(/Playing the three original cues/).waitFor();
  await page.waitForFunction(() => Number(document.querySelector('.mogul-picture')?.dataset.frame || 0) >= 1);
  await action('master-score').click();
  await label.getByText(/#1 · Last Light on Trade Street · /).waitFor();
  assert.deepEqual((await snapshot()).mogul.film.cues, ['rail', 'rail', 'soft']);
  await action('radio-play').click();
  await label.getByText(/Playing original station cues/).waitFor();
  await action('radio-stop').click();

  await stage({ scene: 'scene-district', hour: 19.5, day: 11 });
  const faces = await page.evaluate(() => {
    const { session } = window.__TGG_WORLD__;
    return ['mogul-chart-billboard', 'mogul-release-poster'].map((name) => session.debugHide({ name, visible: true }));
  });
  assert.deepEqual(faces, [1, 1], 'District has one chart billboard and one Crown Records poster');
  await label.locator('select[name="tourArtist"]').selectOption('echo-vale');
  await label.locator('select[name="tourVenue"]').selectOption('neon-room');
  await label.locator('select[name="tourDay"]').selectOption('11');
  const before = (await snapshot()).cash;
  await action('book-tour').click();
  assert.equal((await snapshot()).cash, before - 70);
  assert.equal(await action('settle-tour').isDisabled(), true);
  await stage({ hour: 23.1, day: 11 });
  await action('settle-tour').click();
  const paid = await snapshot();
  assert.equal(paid.cash, before - 70 + 215);
  const tour = paid.mogul.agenda.find((entry) => entry.kind === 'tour');
  assert.equal(tour.status, 'settled');
  assert.equal(tour.paid.id, tour.id);
  assert.equal((await call('settle-tour', { id: tour.id })).ok, false);

  if (resume) {
    await resume();
    await app();
    assert.deepEqual(await snapshot(), paid, 'Roster, cue sheet, releases and settlement persist through Continue');
    assert.equal((await call('settle-tour', { id: tour.id })).ok, false);
    assert.equal((await snapshot()).cash, paid.cash);
  }
  await close();
  return 'PASS: label scouting, Studio 808 conflicts/session and film score, chart/billboard/poster/radio, and single tour settlement';
}
