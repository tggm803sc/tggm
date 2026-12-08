/**
 * TGG World — Living City production suite.
 *
 * Every task runs against the live deployment named by --base and records real
 * evidence: HTTP status, page title, rendered text, console errors, failed
 * requests, screenshots and content hashes. A task passes only when its
 * assertions ran and held.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { walk } from '../src/fs.mjs';

export const ROUTES = ['/', '/hub', '/world', '/play', '/builder', '/studio', '/forge', '/vault', '/garage', '/career', '/settings', '/arg', '/watch'];
export const SAVE_KEY = 'tgg-world:saves:v1';
const DIST = 'dist';
const SKIP_ASSET = /\.(html|js|css)$/i;
const OPENING_MISSION = 'm1-01-deadline-gate-9';

/**
 * The public site serves clean routes (`/world`), while a static build — the
 * `vite preview` server and the Pages bundle — ships `world.html`. Probing both
 * keeps the same suite honest against either host instead of failing a route
 * that is present under a different filename.
 */
async function resolveServedRoute(baseURL, route) {
  if (route === '/') return route;
  for (const candidate of [route, `${route}.html`]) {
    try {
      const response = await fetch(`${baseURL}${candidate}`, { redirect: 'manual' });
      if (response.status === 200) return candidate;
    } catch {
      // try the next candidate
    }
  }
  return route;
}

/** The game entry, resolved for whichever filename this host actually serves. */
async function worldUrl(baseURL) {
  const root = baseURL.replace(/\/$/, '');
  // On Pages the repo root holds a World *portal* at /world/, while the game is
  // /world/world.html. Probe the game files before falling back to a clean route
  // so the suite can never create a career inside the portal page.
  for (const candidate of [`${root}/world.html`, `${root}/world/world.html`]) {
    try {
      if ((await fetch(candidate, { redirect: 'manual' })).status === 200) return candidate;
    } catch {
      // try the next candidate
    }
  }
  return `${root}${await resolveServedRoute(baseURL, '/world')}`;
}

async function localAssets() {
  const files = (await walk(DIST)).filter((file) => !SKIP_ASSET.test(file));
  const rows = [];
  for (const file of files) {
    const bytes = await readFile(join(DIST, file));
    rows.push({ path: file, url: `/${file}`, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
  }
  return rows.sort((a, b) => a.path.localeCompare(b.path));
}

async function concurrent(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

function mountProbe() {
  return {
    title: document.title,
    text: (document.body.innerText || '').trim().length,
    landmarks: document.querySelectorAll('main, #app, .app, [data-app], header, nav').length,
    canvases: document.querySelectorAll('canvas').length,
    width: window.innerWidth,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  };
}

/** Walk the real creation wizard: name → background → career → profile. */
async function createCareer(session, baseURL, name) {
  const page = session.page;
  await session.goto(`${await worldUrl(baseURL)}#debug`);
  // The entry screen calls it "Start a New Life" and appends a subtitle to the
  // accessible name; "Start career" is only the wizard's final button.
  await page.getByRole('button', { name: /^start a new life/i }).first().click();
  await page.getByLabel('Character name').first().fill(name);
  await page.getByRole('button', { name: /^continue$/i }).first().click();
  for (let step = 0; step < 3; step += 1) {
    // Auto-wait for the card: on the live site the 13 MB avatar can still be
    // loading when a fixed delay expires, leaving Continue disabled.
    await page.locator('.w-card-choice').first().click();
    await page.getByRole('button', { name: /^(continue|start career)$/i }).first().click();
    await page.waitForTimeout(500);
  }
  // The wizard ends on Profile, then a new life picks its first ride before the
  // world exists; the picker is the last gate, not part of the wizard.
  await page.getByRole('button', { name: /^start career$/i }).first().click();
  await page.getByRole('heading', { name: 'Pick a car', exact: true }).waitFor();
  // Selecting a car boots the world in this document; it never navigates. The
  // click used to leave Playwright waiting on a navigation it inferred from the
  // handler, and a cold production bundle could outlive the 20 s action timeout
  // before the engine even started. The readiness wait below is the real gate.
  await page.locator('.w-menu-entry:not(.is-disabled)').first().click({ noWaitAfter: true });
  await page.waitForFunction(() => Boolean(window.__TGG_WORLD__), null, { timeout: 20000 });
  await page.waitForTimeout(1500);
  // A new life opens on the production ident and the Moving Day awakening.
  // Gameplay suites start after the opening, exactly as a returning player
  // does; otherwise the touch layer is intentionally behind the letterbox.
  await page.evaluate(() => window.__TGG_WORLD__?.skipCinematic?.());
  await page.waitForTimeout(350);
}

/** Close the opening mission's dialogue so the simulation loop stops being blocked. */
async function closeDialogue(session) {
  const page = session.page;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const open = await page.evaluate(() => Boolean(window.__TGG_WORLD__?.hud?.dialogueOpen));
    if (!open) return attempt;
    const choice = page.locator('.w-dialogue-choices button').first();
    if (await choice.count()) {
      await choice.click();
      await page.waitForTimeout(450);
      continue;
    }
    const next = page.locator('.w-dialogue .w-btn.primary').first();
    if (!(await next.count())) return attempt;
    await next.click();
    await page.waitForTimeout(450);
  }
  return -1;
}

function readSave(session) {
  return session.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }, SAVE_KEY);
}

export const livingCity = {
  id: 'living-city',
  title: 'TGG World — Living City · production verification',
  async run({ agent, report, baseURL, evidenceDir, only, video }) {
    const enabled = (id) => !only || only.includes(id);
    const assets = enabled('assets') ? await localAssets() : [];

    if (enabled('routes')) {
      const steps = [];
      for (const route of ROUTES) {
        const served = await resolveServedRoute(baseURL, route);
        steps.push({
          label: route,
          goto: served,
          expectStatus: 200,
          check: async ({ session }) => {
            const probe = await session.evaluate(new Function(`return (${mountProbe.toString()})()`));
            if (!probe.title) throw new Error(`${route} has no document title`);
            if (probe.text < 200) throw new Error(`${route} rendered only ${probe.text} characters`);
            if (probe.landmarks === 0) throw new Error(`${route} has no landmark/app root`);
            if (session.pageErrors.length) throw new Error(`${route} raised ${session.pageErrors[0].message}`);
            // Navigation cancels the analytics beacon (and any in-flight request)
            // with ERR_ABORTED. Those are recorded, but only real failures fail.
            const realFailures = session.failedRequests.filter((entry) => !/ERR_ABORTED/.test(entry.error));
            if (realFailures.length) throw new Error(`${route} failed ${realFailures[0].url} (${realFailures[0].error})`);
            return `${probe.title} · ${probe.text} chars · ${probe.landmarks} landmarks · overflow ${probe.overflow}px`;
          },
        });
      }
      steps.push({ label: 'network audit', check: async ({ session }) => {
        const real = session.failedRequests.filter((entry) => !/ERR_ABORTED/.test(entry.error));
        if (real.length) throw new Error(`${real.length} real request failure(s); first ${real[0].url}`);
        const aborted = session.failedRequests.length - real.length;
        return `${session.requests} requests · 0 real failures · ${aborted} navigation-cancelled (ERR_ABORTED, analytics beacons)`;
      } });
      steps.push({ label: 'home screenshot', screenshot: 'routes-home', fullPage: false });
      report.add(await agent.run({ name: 'routes-13', viewport: 'desktop', steps }));
    }

    if (enabled('assets')) {
      report.add(await agent.run({
        name: `assets-${assets.length}`,
        viewport: 'desktop',
        steps: [{
          goto: '/',
          check: async ({ session }) => {
            const checked = await concurrent(assets, 6, async (asset) => {
              const response = await fetch(`${baseURL}${asset.url}`, { redirect: 'follow' });
              const body = Buffer.from(await response.arrayBuffer());
              const sha256 = createHash('sha256').update(body).digest('hex');
              return {
                path: asset.path,
                status: response.status,
                expectedBytes: asset.bytes,
                bytes: body.length,
                contentType: response.headers.get('content-type'),
                expectedSha256: asset.sha256,
                sha256,
                ok: response.status === 200 && body.length === asset.bytes && sha256 === asset.sha256 && !/text\/html/.test(response.headers.get('content-type') || ''),
              };
            });
            const failed = checked.filter((row) => !row.ok);
            await session.saveText('asset-rows', JSON.stringify(checked, null, 2));
            const totalBytes = checked.reduce((sum, row) => sum + row.bytes, 0);
            if (failed.length) {
              throw new Error(`${failed.length}/${checked.length} assets differ; first: ${failed[0].path} (${failed[0].status}, ${failed[0].bytes}B, ${failed[0].contentType})`);
            }
            return `${checked.length} assets byte-identical · ${totalBytes} bytes · types and SHA-256 match the build`;
          },
        }],
      }));
    }

    if (enabled('career')) {
      report.add(await agent.run({
        name: 'career-profile',
        viewport: 'desktop',
        video,
        steps: [
          { label: 'create career', check: async ({ session }) => {
            const name = 'QA Runner';
            await createCareer(session, baseURL, name);
            const save = await readSave(session);
            if (!save) throw new Error('no career save was written');
            const text = JSON.stringify(save);
            if (!text.includes(name)) throw new Error(`save does not contain ${name}`);
            const state = await session.evaluate(() => ({
              world: Boolean(window.__TGG_WORLD__),
              canvases: document.querySelectorAll('canvas').length,
              profile: window.__TGG_WORLD__?.save?.profile?.name || null,
              cash: window.__TGG_WORLD__?.save?.profile?.cash ?? null,
            }));
            if (!state.world) throw new Error('game runtime did not start after creation');
            if (state.profile !== name) throw new Error(`runtime profile is ${state.profile}`);
            if (!(state.cash > 0)) throw new Error('career has no starting cash');
            await session.screenshot('career-created');
            return `${name} · $${state.cash} · ${state.canvases} canvases · save ${Buffer.byteLength(JSON.stringify(save))} bytes`;
          } },
          { label: 'reload persistence', check: async ({ session }) => {
            await session.goto(await worldUrl(baseURL));
            const save = await readSave(session);
            if (!save) throw new Error('save disappeared after reload');
            if (!JSON.stringify(save).includes('QA Runner')) throw new Error('name missing after reload');
            await session.screenshot('career-reloaded');
            return 'career survived a full reload';
          } },
        ],
      }));
    }

    if (enabled('mission')) {
      report.add(await agent.run({
        name: 'mission-rewards-android',
        viewport: 'pixel7',
        video,
        setup: async ({ session }) => { await createCareer(session, baseURL, 'Mission QA'); },
        steps: [
          { label: 'play mission to completion', check: async ({ session }) => {
            const result = await session.evaluate((missionId) => {
              const world = window.__TGG_WORLD__;
              world.hud.setPaused(false);
              world.debugStartMission(missionId);
              const before = { cash: world.save.profile.cash, xp: world.save.profile.xp, completed: world.save.progress.missionsCompleted.length };
              const events = [];
              for (let index = 0; index < 20 && world.session.progress.done < world.session.progress.total; index += 1) {
                const current = world.session.objective;
                let event = null;
                const probe = world.session.debugDispatch('__probe__');
                const expected = /Expected “(.+?)”/.exec(probe?.reason || '');
                if (expected) event = expected[1];
                else event = current;
                const out = world.session.debugDispatch(event);
                events.push({ event, ok: Boolean(out?.ok), objective: world.session.objective, done: world.session.progress.done });
                if (!out?.ok) break;
              }
              world.persistSave();
              return {
                events,
                missionId: world.session.missionId,
                progress: world.session.progress,
                before,
                after: { cash: world.save.profile.cash, xp: world.save.profile.xp, completed: world.save.progress.missionsCompleted.length },
                completedIds: world.save.progress.missionsCompleted,
              };
            }, OPENING_MISSION);
            await session.saveText('mission-events', JSON.stringify(result, null, 2));
            if (result.progress.done !== result.progress.total || result.progress.total === 0) {
              throw new Error(`mission stopped at ${result.progress.done}/${result.progress.total}: ${JSON.stringify(result.events.slice(-2))}`);
            }
            if (!result.completedIds.includes(OPENING_MISSION)) throw new Error('mission not recorded in the save');
            if (!(result.after.cash > result.before.cash)) throw new Error(`cash did not increase (${result.before.cash} → ${result.after.cash})`);
            if (!(result.after.xp > result.before.xp)) throw new Error(`xp did not increase (${result.before.xp} → ${result.after.xp})`);
            await session.screenshot('mission-complete');
            return `${result.progress.done}/${result.progress.total} objectives · $${result.before.cash} → $${result.after.cash} · xp ${result.before.xp} → ${result.after.xp} · ${result.events.length} events`;
          } },
          { label: 'rewards survive reload', check: async ({ session }) => {
            await session.goto(await worldUrl(baseURL));
            const save = await readSave(session);
            const text = JSON.stringify(save || {});
            if (!text.includes(OPENING_MISSION)) throw new Error('completed mission missing from persisted save');
            await session.screenshot('mission-reloaded');
            return 'mission reward is in the persisted save after reload';
          } },
        ],
      }));
    }

    if (enabled('interiors')) {
      /**
       * Real interior evidence. The three flagship rooms are entered through the
       * game's own QA hooks (debugEnterVenue / the studio mission), never by
       * mounting a room in isolation, so what is captured is what the player sees.
       */
      /** Leave a mission scene and stand in the district, ready for a venue door. */
      const toFreeRoam = async (session) => {
        const state = await session.evaluate(() => {
          const world = window.__TGG_WORLD__;
          world.hud.setPaused(false);
          world.session.start('free-roam');
          return world.session.debugScene();
        });
        await session.page.waitForTimeout(3000);
        return state;
      };

      const enter = async (session, action, label) => {
        const before = await session.evaluate(() => document.querySelectorAll('canvas').length);
        const entered = await session.evaluate(new Function('return (' + action.toString() + ')()'));
        await session.page.waitForTimeout(2500);
        const state = await session.evaluate(() => ({
          ...(window.__TGG_WORLD__?.session?.debugScene?.() || {}),
          canvases: document.querySelectorAll('canvas').length,
        }));
        await session.screenshot(`interior-${label}`);
        return { entered, before, ...state };
      };

      report.add(await agent.run({
        name: 'interiors-signature',
        viewport: 'desktop',
        video,
        setup: async ({ session }) => { await createCareer(session, baseURL, 'Interior QA'); },
        steps: [
          { label: 'close the gate conversation', check: async ({ session }) => {
            const clicks = await closeDialogue(session);
            const paused = await session.evaluate(() => {
              window.__TGG_WORLD__.hud.setPaused(false);
              return window.__TGG_WORLD__.hud.paused;
            });
            if (paused) throw new Error('pause overlay could not be closed');
            return `simulation unpaused after ${clicks} click(s)`;
          } },
          { label: 'studio 808 interior', check: async ({ session }) => {
            const result = await enter(session, () => {
              // The mission is gated behind the gate-9 deadline, so the QA hook
              // starts it directly; this is the same scene the player loads.
              window.__TGG_WORLD__.debugStartMission('m1-02-the-room');
              window.__TGG_WORLD__.hud.setPaused(false);
              return 'scene-studio';
            }, 'studio-808');
            if (!result.signature) throw new Error('studio has no signature equipment attached');
            if (result.props < 20) throw new Error(`studio signature group has only ${result.props} props`);
            if (!(result.meshes > 120)) throw new Error(`studio rendered ${result.meshes} meshes`);
            return `scene-studio · ${result.meshes} meshes · ${result.props} signature props`;
          } },
          { label: 'the vault interior', check: async ({ session }) => {
            const street = await toFreeRoam(session);
            if (street.venue) throw new Error(`still inside ${street.venue} after returning to free roam`);
            const result = await enter(session, () => window.__TGG_WORLD__.session.debugEnterVenue('the-vault'), 'the-vault');
            if (result.venue !== 'the-vault') throw new Error(`entered ${result.venue || 'nothing'} instead of the vault`);
            if (!result.signature) throw new Error('the vault has no signature equipment attached');
            if (!(result.props > 40)) throw new Error(`vault signature group has only ${result.props} props`);
            return `the-vault · ${result.meshes} meshes · ${result.props} signature props`;
          } },
          { label: 'the vault safe door in frame', check: async ({ session }) => {
            // The safe door is the room's namesake and used to stand inside the
            // bar; this frames it where the player can actually see it and then
            // raycasts the centre pixel, so a shot that misses fails the step
            // instead of being filed as evidence.
            await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              world.hud.setPaused(false);
              // Stand the avatar behind the lens so it cannot block the door.
              world.session.debugTeleport(2.4, 6.4, 0);
              world.session.debugObserve({ x: -6.2, y: 2.1, z: -3.4, tx: -9.4, ty: 1.95, tz: -8.45 });
            });
            await session.page.waitForTimeout(700);
            const hits = await session.evaluate(() => window.__TGG_WORLD__.session.debugPick({ x: 0.5, y: 0.5 }));
            await session.screenshot('vault-safe-door');
            // Light beams and other additive volumes are not what the frame is
            // showing; the nearest solid surface is.
            const hit = hits.find((entry) => !entry.additive) || null;
            const trail = hit?.trail || [];
            if (!trail.includes('vault-safe-door')) {
              throw new Error(`centre of frame is ${trail.join(' > ') || 'empty'}, not the safe door`);
            }
            return `safe door centred · hit ${hit.name || hit.geometry} at ${hit.point.x}, ${hit.point.y}, ${hit.point.z}`;
          } },
          { label: 'the crown interior', check: async ({ session }) => {
            const result = await enter(session, () => {
              window.__TGG_WORLD__.session.debugLeaveVenue?.();
              return window.__TGG_WORLD__.session.debugEnterVenue('the-crown');
            }, 'the-crown');
            if (result.venue !== 'the-crown') throw new Error(`entered ${result.venue || 'nothing'} instead of the crown`);
            if (!result.signature) throw new Error('the crown has no signature equipment attached');
            return `the-crown · ${result.meshes} meshes · ${result.props} signature props`;
          } },
          { label: 'the crown DJ booth in frame', check: async ({ session }) => {
            // The booth moved to the clear house-left floor; frame it from the
            // dance floor and prove the centre pixel is the booth, not crowd.
            await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              world.hud.setPaused(false);
              world.session.debugTeleport(2.0, 8.5, 0);
              world.session.debugObserve({ x: -7.4, y: 2.4, z: -1.4, tx: -13.4, ty: 0.9, tz: -4.0 });
            });
            await session.page.waitForTimeout(700);
            const hits = await session.evaluate(() => window.__TGG_WORLD__.session.debugPick({ x: 0.5, y: 0.5 }));
            await session.screenshot('crown-dj-booth');
            const hit = hits.find((entry) => !entry.additive) || null;
            const trail = hit?.trail || [];
            if (!trail.includes('crown-dj-booth')) {
              throw new Error(`centre of frame is ${trail.join(' > ') || 'empty'}, not the DJ booth`);
            }
            return `DJ booth centred · hit ${hit.name || hit.geometry} at ${hit.point.x}, ${hit.point.y}, ${hit.point.z}`;
          } },
        ],
      }));
    }

    if (enabled('characters')) {
      /**
       * Character evidence. A closeup is only evidence when the camera is in
       * front of the face, so the pose is derived from the live mesh: forward is
       * (sin h, cos h) for a body rotated by h, and the lens sits 1.35 m along
       * it at eye height. The centre pixel is raycast afterwards and has to be
       * the head, not a wall behind it.
       */
      const faceOf = async (session, id, label) => {
        const head = await session.evaluate((actorId) => window.__TGG_WORLD__.session.debugHead(actorId), id);
        if (!head) throw new Error(`no body for ${id || 'the player'}`);
        // 0.85 m along the face normal, at the head's own height. The ray then
        // looks back at the head, so the centre pixel is the face.
        const from = { x: head.x + head.fx * 0.85, y: head.y + head.fy * 0.85, z: head.z + head.fz * 0.85 };
        await session.evaluate((args) => {
          const world = window.__TGG_WORLD__;
          world.hud.setPaused(false);
          world.session.debugObserve({ x: args.from.x, y: args.from.y, z: args.from.z, tx: args.head.x, ty: args.head.y, tz: args.head.z });
        }, { from, head });
        await session.page.waitForTimeout(650);
        const hits = await session.evaluate(() => window.__TGG_WORLD__.session.debugPick({ x: 0.5, y: 0.5 }));
        await session.screenshot(label);
        await session.saveText(`${label}-pick`, JSON.stringify(hits, null, 2));
        // A scene marker can share the centre pixel with the head, so the head
        // has to be among the intersections rather than necessarily the first.
        const onHead = (name) => name === 'studio-head-group' || name.startsWith('studio-character') || name === 'player-identity';
        const hit = hits.find((entry) => (entry.trail || []).some(onHead)) || null;
        if (!hit) throw new Error(`centre of frame is ${(hits[0]?.trail || []).join(' > ') || 'empty'}, not a head`);
        return `${head.name} face centred · head hit ${hit.geometry} at y ${hit.point.y} · lens ${from.x.toFixed(2)}, ${from.y.toFixed(2)}, ${from.z.toFixed(2)}`;
      };

      report.add(await agent.run({
        name: 'characters-signature',
        viewport: 'desktop',
        video,
        setup: async ({ session }) => { await createCareer(session, baseURL, 'Character QA'); },
        steps: [
          { label: 'close the gate conversation', check: async ({ session }) => {
            const clicks = await closeDialogue(session);
            await session.evaluate(() => window.__TGG_WORLD__.hud.setPaused(false));
            return `simulation unpaused after ${clicks} click(s)`;
          } },
          { label: 'the opening cast', check: async ({ session }) => {
            const cast = await session.evaluate(() => window.__TGG_WORLD__.session.debugNpcs());
            await session.saveText('character-cast', JSON.stringify(cast, null, 2));
            if (!cast.length) throw new Error('no cast on the opening floor');
            const tariq = cast.find((npc) => /tariq/i.test(npc.name));
            if (!tariq) throw new Error(`Tariq is not on the floor (${cast.map((npc) => npc.name).join(', ')})`);
            return await faceOf(session, tariq.id, 'character-tariq');
          } },
          { label: 'the player closeup', check: async ({ session }) => {
            await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              const spot = world.session.debugPosition;
              world.session.debugTeleport(spot.x, spot.z, 0);
            });
            return await faceOf(session, null, 'character-player');
          } },
          { label: 'Maya closeup in Studio 808', check: async ({ session }) => {
            await session.evaluate(() => {
              window.__TGG_WORLD__.debugStartMission('m1-02-the-room');
              window.__TGG_WORLD__.hud.setPaused(false);
            });
            await session.page.waitForTimeout(2500);
            const cast = await session.evaluate(() => window.__TGG_WORLD__.session.debugNpcs());
            const maya = cast.find((npc) => /maya/i.test(npc.name));
            if (!maya) throw new Error(`Maya is not in the room (${cast.map((npc) => npc.name).join(', ')})`);
            return await faceOf(session, maya.id, 'character-maya');
          } },
        ],
      }));
    }

    if (enabled('vehicle')) {
      report.add(await agent.run({
        name: 'vehicle-controls',
        viewport: 'desktop',
        video,
        setup: async ({ session }) => { await createCareer(session, baseURL, 'Driver QA'); },
        steps: [
          { label: 'enter the city unpaused', check: async ({ session }) => {
            const clicks = await closeDialogue(session);
            const state = await session.evaluate(() => {
              window.__TGG_WORLD__.hud.setPaused(false);
              return {
                paused: window.__TGG_WORLD__.hud.paused,
                dialogueOpen: window.__TGG_WORLD__.hud.dialogueOpen,
                mode: window.__TGG_WORLD__.session.debugDriveState().mode,
                canvases: document.querySelectorAll('canvas').length,
              };
            });
            if (state.paused) throw new Error('pause overlay could not be closed');
            if (state.dialogueOpen) throw new Error('a dialogue is blocking the simulation');
            return `gate conversation closed after ${clicks} click(s) · ${state.canvases} canvases · mode ${state.mode}`;
          } },
          { label: 'seat the driver', check: async ({ session }) => {
            const state = await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              world.session.debugEnterVehicle('driver');
              for (let index = 0; index < 240; index += 1) {
                if (world.session.debugDriveState().canDrive) break;
                world.session.debugTick(1 / 60);
              }
              return { ...world.session.debugDriveState(), vehicle: world.session.debugVehicle() };
            });
            await session.saveText('vehicle-seat', JSON.stringify(state, null, 2));
            if (!state.canDrive) throw new Error(`seat entry did not finish (entering=${state.entering}, progress=${state.entryProgress})`);
            if (!state.vehicle?.inScene) throw new Error('vehicle mesh is not in the scene');
            return `${state.vehicle.name} · ${state.vehicle.meshCount} meshes · seated ${state.seated}`;
          } },
          { label: 'keyboard drive', check: async ({ session }) => {
            const page = session.page;
            const before = await session.evaluate(() => window.__TGG_WORLD__.session.debugDriveState());
            await page.keyboard.down('w');
            const after = await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              for (let index = 0; index < 180; index += 1) world.session.debugTick(1 / 60);
              return world.session.debugDriveState();
            });
            await page.keyboard.up('w');
            const distance = Math.hypot(after.x - before.x, after.z - before.z);
            await session.saveText('vehicle-drive', JSON.stringify({ before, after, distance }, null, 2));
            if (!(distance > 0.5)) throw new Error(`vehicle moved only ${distance.toFixed(2)} m`);
            if (!(after.speed > 0)) throw new Error(`speed stayed ${after.speed}`);
            await session.screenshot('vehicle-driving');
            return `W held · ${distance.toFixed(2)} m travelled · speed ${after.speed} m/s`;
          } },
          { label: 'brake and camera', check: async ({ session }) => {
            const page = session.page;
            const before = await session.evaluate(() => window.__TGG_WORLD__.session.debugDriveState());
            await page.keyboard.down('s');
            const braked = await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              for (let index = 0; index < 120; index += 1) world.session.debugTick(1 / 60);
              return world.session.debugDriveState();
            });
            await page.keyboard.up('s');
            await page.keyboard.press('c');
            const camera = await page.evaluate(() => window.__TGG_WORLD__.session.debugDriveState().mode);
            if (camera !== 'vehicle') throw new Error('camera key left vehicle mode');
            return `speed ${before.speed} → ${braked.speed} · camera cycled in vehicle mode`;
          } },
          { label: 'cockpit detail', check: async ({ session }) => {
            // The batch-3 cockpit work (reverse screen, lit gauges, wipers, grab
            // handles) is only visible from inside, so acceptance photographs
            // the lens the player actually drives with instead of the chase cam.
            const state = await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              const camera = world.session.debugSetVehicleCamera('cockpit');
              for (let index = 0; index < 30; index += 1) world.session.debugTick(1 / 60);
              return { camera, vehicle: world.session.debugVehicle() };
            });
            await session.screenshot('vehicle-cockpit');
            await session.saveText('vehicle-cockpit', JSON.stringify(state, null, 2));
            if (state.camera?.mode !== 'cockpit') throw new Error(`camera is ${state.camera?.mode}`);
            if (state.camera?.active !== true) throw new Error('cockpit camera is not active while driving');
            return `cockpit lens · ${state.vehicle?.name || 'vehicle'} · collision ${state.camera.collision}`;
          } },
        ],
      }));
    }

    if (enabled('physics')) {
      report.add(await agent.run({
        name: 'physics',
        viewport: 'desktop',
        video,
        setup: async ({ session }) => { await createCareer(session, baseURL, 'Physics QA'); },
        steps: [
          { label: 'capsule stands on its surface', check: async ({ session }) => {
            // A new career opens at the airport. The kerb and the pavement only
            // exist in the district, so enter free roam first.
            await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              if (world.session.debugScene?.().sceneId !== 'scene-district') world.debugStartMission?.('free-roam');
            });
            for (let attempt = 0; attempt < 40; attempt += 1) {
              await session.page.waitForTimeout(400);
              const sceneId = await session.evaluate(() => window.__TGG_WORLD__.session.debugScene().sceneId);
              if (sceneId === 'scene-district') break;
            }
            await closeDialogue(session);
            let state = null;
            for (let attempt = 0; attempt < 30; attempt += 1) {
              state = await session.evaluate(() => {
                const world = window.__TGG_WORLD__;
                world.hud.setPaused(false);
                const foot = world.session.debugFoot();
                return { foot, scene: world.session.debugScene(), ground: world.session.debugGroundAt(foot.x, foot.z) };
              });
              if (state.foot.surfaces) break;
              await session.page.waitForTimeout(500);
            }
            await session.saveText('capsule', JSON.stringify(state, null, 2));
            if (!state.foot.surfaces) {
              throw new Error(`no walkable surfaces in ${state.scene?.sceneId} (meshes ${state.scene?.meshes})`);
            }
            if (!state.foot.grounded) throw new Error('the capsule starts airborne');
            if (state.ground && Math.abs(state.foot.y - state.ground.top) > 0.06) {
              throw new Error(`feet at ${state.foot.y} but the ${state.ground.kind} is at ${state.ground.top}`);
            }
            return `${state.foot.surfaces} surfaces · standing on ${state.ground?.kind} at ${state.foot.y} m`;
          } },
          { label: 'kerb is a step, not a wall', check: async ({ session }) => {
            const transition = await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              // The avenue runs north-south with the footway at x ±14.2, so scan
              // across it at a block middle and find where road becomes pavement.
              for (let z = -80; z <= 80; z += 2) {
                for (let x = -40; x <= 40; x += 0.5) {
                  const here = world.session.debugGroundAt(x, z);
                  const next = world.session.debugGroundAt(x + 0.5, z);
                  if (here?.kind === 'road' && next?.kind === 'footway') {
                    return { x, z, from: here.top, to: next.top, heading: Math.PI / 2 };
                  }
                }
              }
              return null;
            });
            if (!transition) throw new Error('no road-to-pavement transition found');
            await session.evaluate((point) => {
              window.__TGG_WORLD__.session.debugTeleport(point.x - 2.5, point.z, point.heading);
            }, transition);
            await session.page.keyboard.down('w');
            const run = await session.evaluate((point) => {
              const world = window.__TGG_WORLD__;
              const samples = [];
              for (let index = 0; index < 180; index += 1) {
                world.session.debugTick(1 / 60);
                const foot = world.session.debugFoot();
                samples.push(foot.y);
                if (foot.x > point.x + 1.4) break;
              }
              return { samples, foot: world.session.debugFoot() };
            }, transition);
            await session.page.keyboard.up('w');
            await session.screenshot('physics-footway');
            const climbed = run.samples.some((y) => Math.abs(y - transition.to) < 1e-6);
            const sank = run.samples.some((y) => y < transition.from - 0.01);
            const jumped = run.samples.some((y) => y > transition.to + 0.35);
            await session.saveText('kerb-step', JSON.stringify({ transition, ...run }, null, 2));
            if (sank) throw new Error('the capsule sank below the road while stepping up the kerb');
            if (jumped) throw new Error('the capsule popped above the footway');
            if (!climbed) throw new Error(`never reached the ${transition.to} m footway (ended ${run.foot.y})`);
            return `road ${transition.from} → footway ${transition.to} over ${run.samples.length} ticks`;
          } },
          { label: 'a wall stops a sprint', check: async ({ session }) => {
            await session.page.keyboard.down('w');
            const result = await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              const colliders = world.session.debugColliders.filter((box) => box.tag && (box.maxX - box.minX) * (box.maxZ - box.minZ) > 12);
              const wall = colliders.find((box) => box.tag.includes('building') || box.tag.includes('store') || box.tag.includes('wall'));
              if (!wall) return null;
              const x = (wall.minX + wall.maxX) / 2;
              world.session.debugTeleport(x, wall.minZ - 1.6, 0);
              const inside = [];
              let blocked = false;
              for (let index = 0; index < 90; index += 1) {
                world.session.debugTick(1 / 60);
                const foot = world.session.debugFoot();
                blocked = blocked || foot.blocked;
                const hit = world.session.debugPointBlocked(foot.x, foot.z);
                if (hit) inside.push({ tick: index, ...hit });
              }
              return { wall, tag: wall.tag, foot: world.session.debugFoot(), blocked, inside };
            });
            await session.page.keyboard.up('w');
            if (!result) throw new Error('no tagged building collider to walk into');
            await session.saveText('wall-stop', JSON.stringify(result, null, 2));
            if (result.inside.length) throw new Error(`the capsule ended inside ${result.inside[0].tag}`);
            if (!result.blocked) throw new Error('the solver never reported the wall');
            if (result.foot.z > result.wall.minZ + 0.05) throw new Error(`walked to z=${result.foot.z}, wall face ${result.wall.minZ}`);
            return `${result.tag} stopped the walker at z=${result.foot.z} · blocked reported`;
          } },
          { label: 'a 100 ms hitch cannot tunnel', check: async ({ session }) => {
            await session.page.keyboard.down('Shift');
            await session.page.keyboard.down('w');
            const result = await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              const colliders = world.session.debugColliders.filter((box) => box.tag && (box.maxX - box.minX) * (box.maxZ - box.minZ) > 12);
              const wall = colliders.find((box) => box.tag.includes('building') || box.tag.includes('store') || box.tag.includes('wall'));
              const x = (wall.minX + wall.maxX) / 2;
              world.session.debugTeleport(x, wall.minZ - 1.6, 0);
              const inside = [];
              let maxY = 0;
              for (let index = 0; index < 40; index += 1) {
                // A 100 ms frame at sprint speed is 58 cm in one tick: the case
                // the old single-step solver passed straight through.
                world.session.debugTick(0.1);
                const foot = world.session.debugFoot();
                maxY = Math.max(maxY, Math.abs(foot.y));
                const hit = world.session.debugPointBlocked(foot.x, foot.z);
                if (hit) inside.push({ tick: index, ...hit });
              }
              return { foot: world.session.debugFoot(), inside, maxY };
            });
            await session.page.keyboard.up('w');
            await session.page.keyboard.up('Shift');
            await session.saveText('hitch', JSON.stringify(result, null, 2));
            if (result.inside.length) throw new Error(`tunnelled into ${result.inside[0].tag} on tick ${result.inside[0].tick}`);
            if (!(result.maxY < 1)) throw new Error(`height went to ${result.maxY}`);
            return `40 sprint hitches · never inside a solid · max |y| ${result.maxY.toFixed(2)}`;
          } },
          { label: 'closed doors are solid, open doors pass', check: async ({ session }) => {
            await session.evaluate(() => window.__TGG_WORLD__.session.debugEnterVenue('the-vault'));
            let door = null;
            for (let attempt = 0; attempt < 20; attempt += 1) {
              await session.page.waitForTimeout(400);
              const doors = await session.evaluate(() => window.__TGG_WORLD__.session.debugDoorStates());
              door = doors.find((entry) => entry.kind === 'interior') || null;
              if (door) break;
            }
            if (!door) throw new Error('the interior published no door');
            const result = await session.evaluate((leaf) => {
              const world = window.__TGG_WORLD__;
              const centreX = leaf.x + Math.cos(leaf.heading) * (leaf.width / 2);
              const centreZ = leaf.z + Math.sin(leaf.heading) * (leaf.width / 2);
              const startZ = leaf.z - 2.2;
              world.session.debugSetDoor(leaf.id, 0, { auto: false });
              const shutProbe = world.session.debugWalkProbe({ x: centreX, z: startZ, heading: 0, seconds: 1.6 });
              const shutPoint = world.session.debugPointBlocked(centreX, centreZ);
              const shutDoors = world.session.debugDoorStates();
              world.session.debugSetDoor(leaf.id, 1, { auto: false });
              const openProbe = world.session.debugWalkProbe({ x: centreX, z: startZ, heading: 0, seconds: 1.6 });
              const openPoint = world.session.debugPointBlocked(centreX, centreZ);
              const openDoors = world.session.debugDoorStates();
              return { centre: { x: centreX, z: centreZ }, startZ, shutProbe, openProbe, shutPoint, openPoint, shutDoors, openDoors };
            }, door);
            await session.saveText('doors.json', JSON.stringify(result, null, 2));
            const shut = result.shutDoors.find((entry) => entry.id === door.id);
            const open = result.openDoors.find((entry) => entry.id === door.id);
            if (!shut?.solid) throw new Error('a door set to 0 is not reported solid');
            if (!result.shutPoint?.tag?.includes('door')) throw new Error(`a shut door does not block its doorway (${JSON.stringify(result.shutPoint)})`);
            if (!(result.shutProbe.z < result.centre.z - 0.2)) throw new Error(`the capsule walked through a shut door to z=${result.shutProbe.z}`);
            if (open?.solid) throw new Error('a door set to 1 is still reported solid');
            if (result.openPoint) throw new Error(`an open door still blocks its doorway (${JSON.stringify(result.openPoint)})`);
            if (!(result.openProbe.z > result.centre.z + 0.2)) throw new Error(`the capsule could not pass an open door (z=${result.openProbe.z})`);
            // Leave the interior before the pavement soak: the route and the
            // authored walkers only exist in the district.
            await session.evaluate(() => window.__TGG_WORLD__.debugStartMission?.('free-roam'));
            for (let attempt = 0; attempt < 20; attempt += 1) {
              await session.page.waitForTimeout(400);
              const sceneId = await session.evaluate(() => window.__TGG_WORLD__.session.debugScene?.().sceneId);
              if (sceneId === 'scene-district') break;
            }
            return `door ${door.id}: shut stops at ${result.shutProbe.z}, open passes to ${result.openProbe.z}`;
          } },
          { label: 'pavement route and cast soak', check: async ({ session }) => {
            // The authored cast loads four ~1 MB outfits; wait for walkers before
            // sampling them, or the soak measures an empty street.
            let walkers = 0;
            for (let attempt = 0; attempt < 45; attempt += 1) {
              walkers = await session.evaluate(() => window.__TGG_WORLD__.session.debugCastFigures().filter((entry) => entry.kind === 'walker').length);
              if (walkers > 0) break;
              await session.page.waitForTimeout(1000);
            }
            const route = await session.evaluate(() => window.__TGG_WORLD__.session.debugPavementRoute({ minLength: 30 }));
            if (!route) throw new Error('the district published no pavement route');
            await session.evaluate((points) => window.__TGG_WORLD__.session.debugTeleport(points[0].x, points[0].z, 0), route.points);
            await session.page.keyboard.down('Shift');
            await session.page.keyboard.down('w');
            const soak = await session.evaluate((line) => {
              const world = window.__TGG_WORLD__;
              const before = world.session.debugNpcs();
              const castBefore = world.session.debugCastFigures();
              const inside = [];
              const heights = new Set();
              const legs = [];
              let minY = Infinity;
              let maxY = -Infinity;
              let target = 1 % line.points.length;
              let heading = 0;
              // 30 s at a 30 Hz fixed step: the walker follows the authored
              // pavement polyline, turning at each node, instead of a straight
              // line across an apron.
              for (let index = 0; index < 900; index += 1) {
                const foot = world.session.debugFoot();
                const node = line.points[target];
                const dx = node.x - foot.x;
                const dz = node.z - foot.z;
                if (Math.hypot(dx, dz) < 1.1) {
                  legs.push({ index, node: target });
                  target = (target + 1) % line.points.length;
                } else {
                  heading = Math.atan2(dx, dz);
                  world.session.debugFace(heading);
                }
                world.session.debugTick(1 / 30);
                if (index % 10) continue;
                const next = world.session.debugFoot();
                minY = Math.min(minY, next.y);
                maxY = Math.max(maxY, next.y);
                heights.add(Number(next.y.toFixed(3)));
                const hit = world.session.debugPointBlocked(next.x, next.z);
                if (hit) inside.push({ tick: index, ...hit });
              }
              return {
                route: line.id,
                before,
                castBefore,
                legs,
                inside,
                minY,
                maxY,
                heights: [...heights],
                foot: world.session.debugFoot(),
                report: world.session.debugQc(before, castBefore),
              };
            }, route);
            await session.page.keyboard.up('w');
            await session.page.keyboard.up('Shift');
            await session.saveText('soak.json', JSON.stringify({ ...soak, report: undefined }, null, 2));
            await session.saveText('soak-report.json', JSON.stringify(soak.report, null, 2));
            const cast = soak.report.results.find((check) => check.check === 'cast-soak');
            const npc = soak.report.results.find((check) => check.check === 'npc-soak');
            const transforms = soak.report.results.find((check) => check.check === 'invalid-transforms');
            if (soak.inside.length) throw new Error(`walked inside ${soak.inside[0].tag} after ${soak.inside[0].tick} ticks`);
            if (!Number.isFinite(soak.foot.y) || soak.foot.y < 0) throw new Error(`feet ended at ${soak.foot.y}`);
            if (transforms?.status === 'fail') throw new Error(`soak produced invalid transforms: ${JSON.stringify(transforms.samples)}`);
            if (npc?.status === 'fail') throw new Error(`room NPC soak failed: ${JSON.stringify(npc.samples)}`);
            if (cast?.status === 'fail') throw new Error(`cast soak failed: ${JSON.stringify(cast.samples)}`);
            if (cast?.status === 'skipped') throw new Error(`cast soak could not sample walkers: ${cast.reason}`);
            return `${soak.legs.length} route nodes · ${soak.heights.length} heights (${soak.minY.toFixed(2)}–${soak.maxY.toFixed(2)}) · ${cast.moved}/${cast.walkers} walkers moved ${cast.metres} m · ${cast.insideSolids} inside solids`;
          } },
          { label: 'supervisor report', check: async ({ session }) => {
            const before = await session.evaluate(() => window.__TGG_WORLD__.session.debugNpcs());
            // Measure pacing over idle frames only: the soak above ran hundreds of
            // ticks inside one evaluate, which is not a frame time.
            await session.evaluate(() => window.__TGG_WORLD__.session.debugResetFrames());
            // Live textures decode over the network; give the inspector a settled
            // scene instead of calling a mid-decode image "missing".
            await session.page.waitForTimeout(6000);
            const report = await session.evaluate((sample) => window.__TGG_WORLD__.session.debugQc(sample), before);
            await session.saveText('qc-report.json', JSON.stringify(report, null, 2));
            const byName = Object.fromEntries(report.results.map((check) => [check.check, check]));
            const critical = ['invalid-transforms', 'duplicate-geometry', 'missing-textures', 'skeleton-integrity', 'collision-coverage', 'camera-depth'];
            const failed = critical.filter((name) => byName[name]?.status === 'fail');
            if (failed.length) {
              throw new Error(`${failed.join(', ')} failed: ${JSON.stringify(failed.map((name) => byName[name].samples || byName[name]))}`);
            }
            const pacing = byName['frame-pacing'];
            return `${report.checks} checks · ${report.failed} failed · ${report.skipped} skipped · p95 ${pacing?.p95Ms ?? '?'} ms`;
          } },
        ],
      }));
    }

    if (enabled('mobile')) {
      report.add(await agent.run({
        name: 'mobile-touch',
        viewport: 'pixel7',
        video,
        setup: async ({ session }) => { await createCareer(session, baseURL, 'Touch QA'); },
        steps: [
          { label: 'touch layer', check: async ({ session }) => {
            await closeDialogue(session);
            const probe = await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              world.hud.setPaused(false);
              const layer = document.querySelector('.w-touch-controls');
              return {
                touchControls: Boolean(layer),
                visible: layer ? getComputedStyle(layer).display !== 'none' : false,
                buttons: [...document.querySelectorAll('.w-touch-btn')].map((button) => button.textContent.trim()),
                joystick: Boolean(document.querySelector('.w-touch-controls .w-stick, .w-touch-controls [class*="stick"]')),
                width: window.innerWidth,
              };
            });
            if (!probe.touchControls || !probe.visible) throw new Error('mobile touch controls are not rendered');
            if (probe.buttons.length < 3) throw new Error(`expected ACT/BRAKE/CAM, found ${probe.buttons.join(',')}`);
            await session.screenshot('mobile-touch');
            return `${probe.width}px · buttons ${probe.buttons.join('/')} · joystick ${probe.joystick}`;
          } },
          { label: 'tap controls', check: async ({ session }) => {
            const before = await session.evaluate(() => window.__TGG_WORLD__.hud.interactHeld ?? null);
            const act = session.page.locator('.w-touch-btn.interact').first();
            if (await act.count()) await act.tap();
            const brake = session.page.locator('.w-touch-btn.brake').first();
            if (await brake.count()) await brake.tap();
            const state = await session.evaluate(() => ({
              errors: window.__tggErrors || [],
              mode: window.__TGG_WORLD__.session.debugDriveState().mode,
              interact: window.__TGG_WORLD__.session.inputState?.touch ?? null,
            }));
            if (state.errors.length) throw new Error(state.errors[0]);
            await session.screenshot('mobile-after-taps');
            return `tapped ACT and BRAKE · mode ${state.mode} · interact held ${before} → ${state.interact}`;
          } },
          { label: 'drive with the gas pedal and release it', check: async ({ session }) => {
            // A Chester life opens inside the family home; step outside into the
            // district before asking the session for a driver seat.
            await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              world.hud.setPaused(false);
              world.session.start('free-roam');
            });
            await session.page.waitForTimeout(3000);
            const before = await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              world.session.debugEnterVehicle('driver');
              for (let index = 0; index < 240 && !world.session.debugDriveState().canDrive; index += 1) {
                world.session.debugTick(1 / 60);
              }
              return world.session.debugDriveState();
            });
            if (!before.canDrive) throw new Error('could not enter the driver seat');
            const page = session.page;
            const gas = page.locator('.w-touch-btn.gas');
            await gas.waitFor({ state: 'visible' });
            const pedal = await gas.boundingBox();
            if (!pedal) throw new Error('gas pedal is not visible');
            const touch = await page.context().newCDPSession(page);
            const point = { x: pedal.x + pedal.width / 2, y: pedal.y + pedal.height / 2 };
            let driven;
            try {
              await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
              driven = await session.evaluate(() => {
                const world = window.__TGG_WORLD__;
                for (let index = 0; index < 120; index += 1) world.session.debugTick(1 / 60);
                return { throttle: world.hud.state.touch.y, ...world.session.debugDriveState() };
              });
            } finally {
              try {
                await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
              } finally {
                await touch.detach();
              }
            }
            const throttle = await session.evaluate(() => window.__TGG_WORLD__.hud.state.touch.y);
            const distance = Math.hypot(driven.x - before.x, driven.z - before.z);
            if (driven.throttle >= 0 || distance <= 0.5) throw new Error('holding GAS did not drive the vehicle');
            if (throttle !== 0) throw new Error(`throttle stuck at ${throttle} after touch release`);
            return `GAS moved the vehicle ${distance.toFixed(2)} m · throttle returned to neutral`;
          } },
          { label: 'emulated mobile frame pacing evidence', check: async ({ session }) => {
            // Never time debugTick: the GAS check above advances synthetic frames.
            // Settle the actual renderer, then sample live animation callbacks.
            await session.page.waitForTimeout(3000);
            const evidence = await session.evaluate(async () => {
              const intervals = [];
              const durationMs = 6000;
              const start = performance.now();
              let last = null;
              let frame = null;
              await new Promise((resolve) => {
                const sample = (now) => {
                  if (last !== null) intervals.push(now - last);
                  last = now;
                  frame = requestAnimationFrame(sample);
                };
                frame = requestAnimationFrame(sample);
                setTimeout(() => {
                  cancelAnimationFrame(frame);
                  resolve();
                }, durationMs);
              });
              const sorted = intervals.filter((ms) => Number.isFinite(ms) && ms > 0).sort((a, b) => a - b);
              const percentile = (p) => sorted.length ? sorted[Math.ceil(sorted.length * p) - 1] : null;
              return {
                schema: 'tgg.mobile-frame-evidence.v1',
                environment: 'emulated-mobile-browser-not-physical-android',
                scene: window.__TGG_WORLD__.session.debugPose().scene,
                viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
                requestedDurationMs: durationMs,
                elapsedMs: performance.now() - start,
                sampleCount: sorted.length,
                p50Ms: percentile(0.5),
                p95Ms: percentile(0.95),
                p99Ms: percentile(0.99),
                maxMs: sorted.at(-1) ?? null,
                frameIntervalsMs: intervals,
                runtimePerf: window.__TGG_WORLD__.perf(),
              };
            });
            await session.saveText('mobile-frame-evidence.json', JSON.stringify(evidence, null, 2));
            if (evidence.sampleCount < 2) throw new Error('mobile frame evidence has fewer than two live intervals');
            return `emulated mobile only · ${evidence.sampleCount} intervals · p95 ${evidence.p95Ms.toFixed(1)} ms`;
          } },
        ],
      }));
    }

    if (enabled('regressions')) {
      // The bug this guards: start() cancels the Gate 9 call, its promise
      // resolves null, and the old handler treated that as "deferred" and tore
      // the live game down while the destroyed HUD still reported dialogueOpen.
      report.add(await agent.run({
        name: 'regressions',
        viewport: 'desktop',
        setup: async ({ session }) => { await createCareer(session, baseURL, 'Regression QA'); },
        steps: [
          { label: 'mission start mid-dialogue', check: async ({ session }) => {
            const result = await session.evaluate(async (missionId) => {
              const before = {
                dialogueOpen: window.__TGG_WORLD__.hud.dialogueOpen,
                overlayVisible: !document.querySelector('.w-dialogue')?.hidden,
              };
              window.__TGG_WORLD__.debugStartMission(missionId);
              // The old teardown ran in the cancelled promise's microtask.
              await new Promise((resolve) => setTimeout(resolve, 500));
              const world = window.__TGG_WORLD__;
              const overlay = document.querySelector('.w-dialogue');
              return {
                before,
                alive: Boolean(document.querySelector('.w-game')),
                playing: document.body.classList.contains('world-playing'),
                missionId: world?.session?.debugState?.missionId ?? null,
                dialogueOpen: Boolean(world?.hud?.dialogueOpen),
                overlayVisible: overlay ? !overlay.hidden : false,
                progress: world?.session?.progress ?? null,
              };
            }, OPENING_MISSION);
            if (!result.alive || !result.playing) throw new Error('switching missions mid-dialogue tore the game down');
            if (result.missionId !== OPENING_MISSION) throw new Error(`session is on ${result.missionId}`);
            if (result.dialogueOpen !== result.overlayVisible) {
              throw new Error(`dialogue state and UI disagree (open=${result.dialogueOpen}, visible=${result.overlayVisible})`);
            }
            return `dialogue ${result.before.dialogueOpen} → ${result.dialogueOpen} · UI ${result.overlayVisible ? 'visible' : 'hidden'} · game alive on ${result.missionId}`;
          } },
          { label: 'dialogue completion advances the mission', check: async ({ session }) => {
            const before = await session.evaluate(() => ({ ...window.__TGG_WORLD__.session.progress }));
            const clicks = await closeDialogue(session);
            await session.page.waitForTimeout(600);
            const result = await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              return {
                after: { ...world.session.progress },
                dialogueOpen: world.hud.dialogueOpen,
                overlayVisible: !document.querySelector('.w-dialogue')?.hidden,
              };
            });
            if (result.dialogueOpen || result.overlayVisible) throw new Error('dialogue stayed open after completion');
            if (!(result.after.done > before.done)) {
              throw new Error(`closing the dialogue did not advance the objective (${before.done} → ${result.after.done})`);
            }
            return `${clicks} lines · objective ${before.done} → ${result.after.done}/${result.after.total} via dialogue-complete`;
          } },
          { label: 'simulation ticks after dialogue', check: async ({ session }) => {
            const page = session.page;
            await session.evaluate(() => window.__TGG_WORLD__.debugStartMission('free-roam'));
            await page.waitForTimeout(400);
            const before = await session.evaluate(() => {
              window.__TGG_WORLD__.hud.setPaused(false);
              return { position: window.__TGG_WORLD__.session.debugPosition, dialogue: window.__TGG_WORLD__.hud.dialogueOpen };
            });
            await page.keyboard.down('w');
            const after = await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              const first = world.session.debugTick(1 / 60);
              for (let index = 0; index < 119; index += 1) world.session.debugTick(1 / 60);
              const last = world.session.debugTick(1 / 60);
              return { position: world.session.debugPosition, first, last };
            });
            await page.keyboard.up('w');
            const distance = Math.hypot(after.position.x - before.position.x, after.position.z - before.position.z);
            if (before.dialogue) throw new Error('free roam started blocked by a dialogue');
            if (!(after.last.elapsed > after.first.elapsed)) throw new Error('the tick clock did not advance');
            if (!(distance > 0.2)) throw new Error(`simulation did not tick (moved ${distance.toFixed(2)} m)`);
            return `W · ${distance.toFixed(2)} m in 120 ticks · clock ${after.first.elapsed} → ${after.last.elapsed} · mode ${after.position.mode}`;
          } },
          { label: 'vehicle entry after mission switch', check: async ({ session }) => {
            const state = await session.evaluate(() => {
              const world = window.__TGG_WORLD__;
              world.session.debugEnterVehicle('driver');
              for (let index = 0; index < 240; index += 1) {
                if (world.session.debugDriveState().canDrive) break;
                world.session.debugTick(1 / 60);
              }
              return { drive: world.session.debugDriveState(), dialogue: world.hud.dialogueOpen };
            });
            if (state.dialogue) throw new Error('dialogue reopened during vehicle entry');
            if (!state.drive.canDrive) throw new Error(`vehicle entry stopped at ${JSON.stringify(state.drive)}`);
            return `seated ${state.drive.seated} · mode ${state.drive.mode} · canDrive`;
          } },
        ],
      }));
    }

    if (enabled('builder')) {
      report.add(await agent.run({
        name: 'builder-api',
        viewport: 'desktop',
        steps: [{
          goto: '/builder',
          check: async ({ session }) => {
            const call = async (path, options) => {
              const response = await fetch(`${baseURL}/builder-api${path}`, options);
              let body = null;
              try { body = await response.json(); } catch { body = null; }
              return { status: response.status, body };
            };
            const health = await call('/health');
            if (health.status !== 200 || !health.body?.ok) throw new Error(`health ${health.status}`);
            if (!health.body.capabilities?.plan) throw new Error('hosted builder cannot plan');
            const created = await call('/projects', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ brief: 'Automation engine production builder check', projectTypeId: 'website' }),
            });
            if (created.status !== 201) throw new Error(`create ${created.status}: ${JSON.stringify(created.body).slice(0, 200)}`);
            const id = created.body.project.id;
            const stepped = await call(`/projects/${id}/step`, { method: 'POST' });
            if (stepped.status !== 200 || !stepped.body?.task) throw new Error(`step ${stepped.status}`);
            if (stepped.body.task.status !== 'passed') throw new Error(`first stage was ${stepped.body.task.status}`);
            const fetched = await call(`/projects/${id}`);
            if (fetched.status !== 200 || fetched.body.queue.tasks.brief.status !== 'passed') throw new Error('plan did not persist');
            const listed = await call('/projects');
            if (!listed.body.projects.some((project) => project.id === id)) throw new Error('project missing from the hosted list');
            await session.saveText('builder-api', JSON.stringify({ health: health.body, created: created.body.project, firstTask: stepped.body.task, listed: listed.body.projects.length }, null, 2));
            return `health ok · project ${id} · first stage passed · persisted list ${listed.body.projects.length}`;
          },
        }],
      }));
    }

    return { assets, routes: ROUTES, evidenceDir };
  },
};
