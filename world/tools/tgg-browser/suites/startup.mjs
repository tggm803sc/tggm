/**
 * TGG World — startup and gameplay smoke suite.
 *
 * This is the fast gate for the development loop. It loads the shipped entry
 * page, boots the real world through the career wizard, and checks the things
 * a regression breaks first: a page error during boot, a dead animation loop,
 * no canvas, a stopped simulation, and a phone layout that overflows. Frame
 * numbers come from the session's own measured pacing (`perf()`), not from a
 * budget guess.
 *
 * It also proves the rig recovery in the build under test: a shipped bundle
 * must report a missing Head bone and keep playing.
 *
 * Usage: node tools/tgg-browser/run.mjs --suite startup --base http://127.0.0.1:4177
 */
import { createCareer } from './living-city.mjs';

/** Entry-page timing and content, read from the document itself. */
function entryMetrics() {
  const nav = performance.getEntriesByType('navigation')[0] || null;
  const paints = performance.getEntriesByType('paint').map((entry) => ({ name: entry.name, startTime: Math.round(entry.startTime) }));
  return {
    title: document.title,
    path: location.pathname,
    nav: nav ? { domContentLoaded: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd) } : null,
    paints,
    buttons: [...document.querySelectorAll('button, a[role="button"]')]
      .slice(0, 12)
      .map((node) => (node.textContent || '').trim())
      .filter(Boolean),
    canvases: document.querySelectorAll('canvas').length,
  };
}

/** Measured frame pacing plus what the renderer is drawing. */
function sample() {
  const world = window.__TGG_WORLD__;
  const graphics = world?.graphics?.() || null;
  return {
    perf: world?.perf?.() || null,
    profile: graphics?.profile || null,
    label: graphics?.label || null,
    renderScale: graphics?.renderScale ?? null,
    pixelRatio: graphics?.pixelRatio ?? null,
    drawDistance: graphics?.drawDistance ?? null,
    drawCalls: graphics?.stats?.drawCalls ?? null,
    triangles: graphics?.stats?.triangles ?? null,
    renderer: graphics?.renderer || null,
    scene: world?.session?.debugPose?.().scene || null,
    canvases: document.querySelectorAll('canvas').length,
  };
}

/** Moving Day progress, the entry stage and the live scene. */
function journeyState() {
  const world = window.__TGG_WORLD__;
  const entry = world?.save?.world?.entry || {};
  return {
    scene: world?.session?.debugPose?.().scene || null,
    mode: entry.mode || null,
    stage: entry.stage || null,
    done: entry.movingDay?.done ? [...entry.movingDay.done] : [],
    cash: world?.save?.profile?.cash ?? null,
  };
}

/**
 * Walk to an interaction anchor and press E, the way a player does.
 *
 * `debugTick` runs the same objective pass the frame loop runs, so the anchor
 * has to see the player standing inside its radius; the objective is read back
 * from the save, not assumed from the press.
 */
async function interactAt(session, x, z, key = 'e') {
  await session.evaluate((point) => {
    const world = window.__TGG_WORLD__;
    world.hud.setPaused(false);
    world.session.debugTeleport(point.x, point.z, 0);
    world.session.debugTick(1 / 60);
  }, { x, z });
  await session.page.keyboard.press(key);
  return session.evaluate(() => {
    const world = window.__TGG_WORLD__;
    for (let index = 0; index < 8; index += 1) world.session.debugTick(1 / 60);
    return window.__TGG_WORLD__.save.world.entry.movingDay.done;
  });
}

/** Count real animation frames in the page over a window. */
function countFrames(duration) {
  return new Promise((resolve) => {
    let frames = 0;
    const start = performance.now();
    const step = (now) => {
      frames += 1;
      if (now - start < duration) requestAnimationFrame(step);
      else resolve({ frames, ms: Math.round(now - start), fps: Number((frames / ((now - start) / 1000)).toFixed(1)) });
    };
    requestAnimationFrame(step);
  });
}

export const startup = {
  id: 'startup',
  title: 'TGG World — startup smoke · entry, boot, phone viewport, Moving Day journey, rig recovery',
  async run({ agent, report, baseURL, only }) {
    const enabled = (id) => !only || only.includes(id);

    if (enabled('entry')) {
      report.add(await agent.run({
        name: 'entry-page',
        viewport: 'desktop',
        steps: [
          {
            label: 'world.html serves and boots',
            goto: '/world.html',
            expectStatus: 200,
            check: async ({ session }) => {
              const metrics = await session.evaluate(new Function(`return (${entryMetrics.toString()})()`));
              await session.saveText('entry-metrics', JSON.stringify(metrics, null, 2));
              if (session.pageErrors.length) throw new Error(`the entry page raised ${session.pageErrors[0].message}`);
              const realFailures = session.failedRequests.filter((entry) => !/ERR_ABORTED/.test(entry.error));
              if (realFailures.length) throw new Error(`the entry page failed ${realFailures[0].url} (${realFailures[0].error})`);
              if (!(await session.page.getByRole('button', { name: /start a new life/i }).count())) {
                throw new Error('the entry page has no start button');
              }
              return `${metrics.title} · load ${metrics.nav?.load ?? 'n/a'} ms · first paint ${metrics.paints[0]?.startTime ?? 'n/a'} ms`;
            },
          },
          {
            label: 'the animation loop runs on the entry page',
            check: async ({ session }) => {
              const counted = await session.evaluate(new Function(`return (${countFrames.toString()})(1200)`));
              await session.saveText('entry-frames', JSON.stringify(counted, null, 2));
              if (counted.frames < 10) throw new Error(`the entry page drew ${counted.frames} frames in ${counted.ms} ms`);
              return `${counted.frames} frames in ${counted.ms} ms · ${counted.fps} fps`;
            },
          },
          { label: 'entry screenshot', screenshot: 'entry' },
        ],
      }));
    }

    if (enabled('boot')) {
      report.add(await agent.run({
        name: 'world-boot-desktop',
        viewport: 'desktop',
        steps: [
          {
            label: 'create a career and boot the world',
            check: async ({ session }) => {
              const startedAt = Date.now();
              await createCareer(session, baseURL, 'Startup QA');
              const bootMs = Date.now() - startedAt;
              const state = await session.evaluate(new Function(`return (${sample.toString()})()`));
              await session.saveText('boot', JSON.stringify({ bootMs, ...state }, null, 2));
              if (session.pageErrors.length) throw new Error(`the boot raised ${session.pageErrors[0].message}`);
              if (!state.canvases) throw new Error('the world booted with no canvas');
              if (!(state.perf?.fps > 0)) throw new Error('the session reported no measured frame rate');
              return `booted in ${bootMs} ms · ${state.scene || 'no scene'} · ${state.canvases} canvas`;
            },
          },
          {
            label: 'frame pacing settles',
            check: async ({ session }) => {
              await session.page.waitForTimeout(2500);
              const counted = await session.evaluate(new Function(`return (${countFrames.toString()})(2000)`));
              const state = await session.evaluate(new Function(`return (${sample.toString()})()`));
              await session.saveText('frames', JSON.stringify({ counted, ...state }, null, 2));
              await session.screenshot('world');
              // A software renderer is slow by design; this step proves the loop
              // is alive, and the number it prints is the measurement.
              if (counted.frames < 5) throw new Error(`the world drew ${counted.frames} frames in ${counted.ms} ms`);
              if (!(state.perf?.deviceP50Ms > 0)) throw new Error('no wall-clock frame pacing was measured');
              return `device ${state.perf.deviceFps} fps · p50 ${state.perf.deviceP50Ms} ms · p95 ${state.perf.deviceP95Ms} ms · cadence ${state.perf.fps} fps · ${state.drawCalls} draws · ${state.triangles} triangles · ${state.profile}`;
            },
          },
          {
            label: 'the player walks',
            check: async ({ session }) => {
              const before = await session.evaluate(() => window.__TGG_WORLD__.session.debugPose().player);
              await session.page.keyboard.down('w');
              const after = await session.evaluate(() => {
                const world = window.__TGG_WORLD__;
                for (let index = 0; index < 90; index += 1) world.session.debugTick(1 / 60);
                return world.session.debugPose().player;
              });
              await session.page.keyboard.up('w');
              const distance = Math.hypot(after.x - before.x, after.z - before.z);
              await session.saveText('walk', JSON.stringify({ before, after, distance }, null, 2));
              if (!(distance > 0.2)) throw new Error(`W moved the player ${distance.toFixed(2)} m`);
              return `W moved the player ${distance.toFixed(2)} m · speed ${after.speed} m/s`;
            },
          },
        ],
      }));
    }

    if (enabled('mobile')) {
      report.add(await agent.run({
        name: 'world-boot-pixel7',
        viewport: 'pixel7',
        steps: [
          {
            label: 'boot on a phone viewport',
            check: async ({ session }) => {
              await createCareer(session, baseURL, 'Phone QA');
              await session.page.waitForTimeout(2000);
              const counted = await session.evaluate(new Function(`return (${countFrames.toString()})(2000)`));
              const state = await session.evaluate(new Function(`return (${sample.toString()})()`));
              const layout = await session.evaluate(() => ({
                width: window.innerWidth,
                height: window.innerHeight,
                overflow: document.documentElement.scrollWidth - window.innerWidth,
                touch: matchMedia('(pointer: coarse)').matches,
              }));
              await session.saveText('mobile', JSON.stringify({ counted, state, layout }, null, 2));
              await session.screenshot('mobile-world');
              if (session.pageErrors.length) throw new Error(`the phone boot raised ${session.pageErrors[0].message}`);
              if (!state.canvases) throw new Error('the phone boot drew no canvas');
              if (layout.overflow > 1) throw new Error(`${layout.overflow}px of horizontal overflow`);
              if (counted.frames < 5) throw new Error(`only ${counted.frames} frames in ${counted.ms} ms`);
              return `${layout.width}x${layout.height} · device ${state.perf?.deviceFps} fps · p50 ${state.perf?.deviceP50Ms} ms · ${state.profile} · ${state.pixelRatio} px ratio · ${state.drawCalls} draws · overflow ${layout.overflow}px`;
            },
          },
        ],
      }));
    }

    if (enabled('journey')) {
      report.add(await agent.run({
        name: 'going-to-charlotte',
        viewport: 'desktop',
        setup: async ({ session }) => { await createCareer(session, baseURL, 'Journey QA'); },
        steps: [
          {
            label: 'wake up, dress, pack, talk, eat',
            check: async ({ session }) => {
              const start = await session.evaluate(new Function(`return (${journeyState.toString()})()`));
              if (start.scene !== 'scene-family-home') throw new Error(`the new life opened in ${start.scene || 'no scene'}`);
              const rows = [
                ['wake', -6, -4.4],
                ['dress', -7.6, -3.2],
                ['pack', -6.0, -0.9],
                ['gear', -3.9, -4.6],
                ['family', 5.2, 3.4],
                ['breakfast', 7.2, 3.0],
              ];
              const reached = [];
              for (const [id, x, z] of rows) {
                const done = await interactAt(session, x, z);
                if (!done.includes(id)) throw new Error(`E at ${id} did not tick it (done: ${done.join(', ')})`);
                reached.push(id);
              }
              await session.saveText('home-objectives', JSON.stringify(await session.evaluate(new Function(`return (${journeyState.toString()})()`)), null, 2));
              await session.screenshot('home-packed');
              return `${reached.length} objectives by walking and pressing E: ${reached.join(', ')}`;
            },
          },
          {
            label: 'check the phone',
            check: async ({ session }) => {
              await session.evaluate(() => window.__TGG_WORLD__.hud.setPaused(false));
              await session.page.keyboard.press('p');
              const done = await session.evaluate(() => {
                const world = window.__TGG_WORLD__;
                for (let index = 0; index < 10; index += 1) world.session.debugTick(1 / 60);
                return window.__TGG_WORLD__.save.world.entry.movingDay.done;
              });
              await session.page.keyboard.press('p');
              if (!done.includes('phone')) throw new Error(`opening the phone did not tick it (done: ${done.join(', ')})`);
              return `phone checked · ${done.length} objectives done`;
            },
          },
          {
            label: 'leave the house through the front door',
            check: async ({ session }) => {
              const done = await interactAt(session, 0, 6.6);
              await session.page.waitForTimeout(1500);
              const now = await session.evaluate(new Function(`return (${journeyState.toString()})()`));
              await session.saveText('left-home', JSON.stringify(now, null, 2));
              if (!done.includes('leave')) throw new Error('the front door did not tick Leave home');
              if (now.stage !== 'chester') throw new Error(`the entry stage is ${now.stage} after leaving home`);
              if (now.scene !== 'scene-neighborhood') throw new Error(`the door loaded ${now.scene}`);
              await session.screenshot('street');
              return `left home · stage ${now.stage} · scene ${now.scene}`;
            },
          },
          {
            label: 'load the car and drive out of Chester',
            check: async ({ session }) => {
              const loaded = await session.evaluate(() => {
                const world = window.__TGG_WORLD__;
                world.hud.setPaused(false);
                world.homeAction('drive', 'scene-neighborhood');
                for (let index = 0; index < 180; index += 1) world.session.debugTick(1 / 60);
                return { drive: world.session.debugDriveState(), done: window.__TGG_WORLD__.save.world.entry.movingDay.done };
              });
              if (!loaded.done.includes('load')) throw new Error(`the car was not loaded (done: ${loaded.done.join(', ')})`);
              if (!loaded.drive.canDrive) throw new Error(`the driver never seated (entering ${loaded.drive.entering})`);
              await session.page.keyboard.down('w');
              const crossing = await session.evaluate(() => {
                const world = window.__TGG_WORLD__;
                for (let index = 0; index < 1800; index += 1) {
                  world.session.debugTick(1 / 60);
                  if (world.session.debugPose().scene !== 'scene-neighborhood') break;
                }
                return { scene: world.session.debugPose().scene, car: world.session.debugDriveState(), done: window.__TGG_WORLD__.save.world.entry.movingDay.done };
              });
              await session.page.keyboard.up('w');
              await session.saveText('crossing', JSON.stringify(crossing, null, 2));
              if (crossing.scene !== 'scene-corridor') throw new Error(`driving east reached ${crossing.scene}`);
              if (!crossing.done.includes('leave')) throw new Error(`driving did not tick Leave home (done: ${crossing.done.join(', ')})`);
              await session.screenshot('interstate');
              return `car loaded · crossed onto I-77 at ${crossing.car.speed} m/s`;
            },
          },
          {
            label: 'drive I-77 and arrive at 721 East',
            check: async ({ session }) => {
              const gate = await session.evaluate(() => window.__TGG_WORLD__.session.debugArrival());
              if (!gate.arrival) throw new Error(`the ${gate.sceneId} published no arrival anchor`);
              // Press again in the scene that just became current: a held key from
              // the previous scene is not guaranteed to be in this scene's input.
              await session.page.keyboard.down('w');
              await session.page.waitForTimeout(200);
              const drive = await session.evaluate((arrival) => {
                const world = window.__TGG_WORLD__;
                const trace = [];
                let closest = Infinity;
                for (let index = 0; index < 9000; index += 1) {
                  world.session.debugTick(1 / 60);
                  const car = world.session.debugDriveState();
                  const scene = world.session.debugPose().scene;
                  const gap = Math.hypot(car.x - arrival.x, car.z - arrival.z);
                  closest = Math.min(closest, gap);
                  if (index % 500 === 0) trace.push({ tick: index, scene, mode: car.mode, x: Math.round(car.x), z: Math.round(car.z), speed: Math.round(car.speed) });
                  // The gate ends the leg: crossing it moves the player into 721 East.
                  if (scene !== 'scene-corridor') {
                    return { reached: true, ticks: index, scene, car, trace, closest };
                  }
                  if (gap <= arrival.radius * 0.5) {
                    return { reached: false, atGate: true, ticks: index, scene, car, trace, closest };
                  }
                }
                return { reached: false, ticks: 9000, scene: world.session.debugPose().scene, car: world.session.debugDriveState(), trace, closest };
              }, gate.arrival);
              await session.page.keyboard.up('w');
              await session.saveText('corridor-drive', JSON.stringify({ gate, drive }, null, 2));
              if (!drive.reached && !drive.atGate) {
                throw new Error(`the car stopped ${Math.round(drive.closest)} m from the gate after ${drive.ticks} ticks (at ${drive.car.x}, ${drive.car.z})`);
              }
              if (drive.atGate) {
                // Stop, then press E at the gate: the arrival is an interaction.
                await session.page.keyboard.down('s');
                await session.evaluate(() => {
                  const world = window.__TGG_WORLD__;
                  for (let index = 0; index < 240; index += 1) world.session.debugTick(1 / 60);
                });
                await session.page.keyboard.up('s');
                await session.page.keyboard.press('e');
              }
              await session.page.waitForTimeout(2500);
              const now = await session.evaluate(new Function(`return (${journeyState.toString()})()`));
              await session.saveText('arrived', JSON.stringify(now, null, 2));
              await session.screenshot('charlotte');
              if (now.scene !== 'scene-apartments') throw new Error(`the gate sent the player to ${now.scene}`);
              return `drove ${drive.ticks} ticks along I-77 · closest ${Math.round(drive.closest)} m · arrived at 721 East · step ${now.stage}`;
            },
          },
          {
            label: 'sign for 2B and set up the studio',
            check: async ({ session }) => {
              const result = await session.evaluate(() => {
                const world = window.__TGG_WORLD__;
                const apartment = () => world.save.world?.life?.apartment || {};
                const acts = ['office', 'unit', 'boxes', 'bed', 'kitchen', 'studio'];
                const rows = [];
                for (const action of acts) {
                  world.homeAction(action, 'scene-apartments');
                  rows.push({ action, apartment: apartment() });
                }
                return { rows, apartment: apartment(), stage: world.save.world?.entry?.stage || null, cash: world.save.profile.cash };
              });
              await session.saveText('apartment', JSON.stringify(result, null, 2));
              const final = result.apartment || {};
              if (!final.lease) throw new Error('the lease was not signed in the office');
              if (!final.keys) throw new Error('the keys were not collected');
              for (const step of ['boxes', 'bed', 'kitchen', 'studio']) {
                if (!(final.movedIn || []).includes(step)) throw new Error(`move-in step ${step} is missing (${(final.movedIn || []).join(', ')})`);
              }
              if (!final.studio) throw new Error('the recording corner was not set up');
              await session.screenshot('apartment-2b');
              return `2B leased · keys · moved in: ${final.movedIn.join(', ')} · studio live · $${result.cash}`;
            },
          },
        ],
      }));
    }

    if (enabled('recovery')) {
      report.add(await agent.run({
        name: 'production-rig-recovery',
        viewport: 'desktop',
        setup: async ({ session }) => { await createCareer(session, baseURL, 'Recovery QA'); },
        steps: [
          {
            label: 'the build recovers from a rig with no Head bone',
            check: async ({ session }) => {
              const result = await session.evaluate(() => window.__TGG_WORLD__.session.debugRigRecovery());
              await session.saveText('rig-recovery', JSON.stringify(result, null, 2));
              if (!result.production) throw new Error('this is not a production build, so its recovery path cannot be proven here');
              if (!result.ok) throw new Error(`recovery threw: ${result.message || result.reason}`);
              if (!result.recovered) throw new Error('the missing Head bone was not reported as recovered');
              if (!result.refused.length) throw new Error('the fault was not reported');
              return `recovered · fault reported · ${result.bones} other bones · head was present: ${result.hadHead}`;
            },
          },
          {
            label: 'the world keeps running after the fault',
            check: async ({ session }) => {
              await session.page.waitForTimeout(1200);
              const counted = await session.evaluate(new Function(`return (${countFrames.toString()})(6000)`));
              const state = await session.evaluate(() => ({
                paused: Boolean(window.__TGG_WORLD__?.hud?.paused),
                perf: window.__TGG_WORLD__?.perf?.() || null,
              }));
              await session.saveText('after-recovery', JSON.stringify({ counted, state }, null, 2));
              if (session.pageErrors.length) throw new Error(`the fault crashed the page: ${session.pageErrors[0].message}`);
              if (counted.frames < 2) throw new Error(`the animation loop stopped after the fault (${counted.frames} frames)`);
              return `still rendering · ${counted.frames} frames · ${state.perf?.fps} fps · paused ${state.paused}`;
            },
          },
        ],
      }));
    }
  },
};
