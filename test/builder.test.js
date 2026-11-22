import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_TARGETS,
  PROJECT_TYPES,
  QUALITY_PROFILES,
  detectDeviceProfile,
  profileReport,
  projectTypeById,
  qualityById,
} from '../src/builder/catalog.js';
import { buildPlan, dimensionForBrief, projectTypeForBrief, titleFromBrief } from '../src/builder/planner.js';
import {
  createQueue,
  finishTask,
  nextReadyTask,
  previewRequiresWebgl,
  queueComplete,
  recordBrowserCheck,
  startTask,
  taskProgress,
} from '../src/builder/queue.js';

const BRIEF = 'A time-responsive 4D city at night with streets, signal rings, weather, traffic, reactive lights, spatial audio and touch controls';

test('catalog covers every requested project family and device target', () => {
  assert.equal(PROJECT_TYPES.length, 13);
  assert.ok(PROJECT_TYPES.some((type) => type.family === 'immersive'));
  assert.ok(PROJECT_TYPES.some((type) => type.family === 'canvas'));
  assert.ok(PROJECT_TYPES.some((type) => type.family === 'api'));
  assert.ok(PROJECT_TYPES.some((type) => type.family === 'branding'));
  assert.ok(PROJECT_TYPES.some((type) => type.family === 'media'));
  assert.deepEqual(DEVICE_TARGETS.map((device) => device.id), ['auto', 'android', 'tablet', 'desktop', 'pc', 'vr', 'ar']);
  assert.equal(QUALITY_PROFILES.length, 5);
  assert.equal(qualityById('immersive').timeScale, 2);
});

test('brief analysis detects the 4D immersive family and title', () => {
  const type = projectTypeForBrief(BRIEF);
  assert.equal(type.family, 'immersive');
  assert.equal(dimensionForBrief(BRIEF, null, type.id), '4d');
  assert.match(titleFromBrief(BRIEF), /Time|Responsive|City/);
  assert.equal(projectTypeById('website').dimensions[0], '2d');
});

test('17-stage plan has real files, owners, specialist team and independent reviewer', () => {
  const plan = buildPlan({ brief: BRIEF, projectId: 'test-4d', projectTypeId: 'experience-4d', dimension: '4d', deviceId: 'desktop', qualityId: 'immersive' });
  assert.equal(plan.tasks.length, 17);
  assert.equal(plan.dimension, '4d');
  assert.ok(plan.requirements.some((entry) => entry.id === 'weather' && entry.required));
  assert.ok(plan.requirements.some((entry) => entry.id === 'events' && entry.required));
  assert.ok(plan.requirements.some((entry) => entry.id === 'collision' && entry.required));
  assert.ok(plan.requirements.some((entry) => entry.id === 'touch' && entry.required));
  assert.ok(Object.keys(plan.files).includes('src/world.js'));
  assert.ok(Object.keys(plan.files).includes('src/scene.js'));
  assert.ok(Object.values(plan.files).every(Boolean));
  assert.equal(plan.assignment.team.length >= 4, true);
  assert.ok(plan.assignment.reviewer);
  assert.ok(plan.assignment.reviewer.id !== plan.assignment.lead.id);
  assert.ok(!plan.assignment.builders.some((member) => member.id === plan.assignment.reviewer.id));
  assert.equal(plan.spatialRoles.length, 13);
  assert.ok(plan.spatialRoles.every((role) => role.specialist));
  assert.equal(plan.assignment.workOrder.phases.length, 5);
});

test('2D web plan uses the web family without claiming 3D requirements', () => {
  const plan = buildPlan({ brief: 'A responsive client booking portal', projectTypeId: 'business', dimension: '2d', deviceId: 'tablet' });
  assert.equal(plan.projectType.family, 'web');
  assert.equal(plan.dimension, '2d');
  assert.ok(!plan.requirements.some((entry) => entry.id === 'webgl'));
  assert.ok(Object.keys(plan.files).includes('src/model.js'));
});

test('queue gates tasks on real dependencies and browser evidence', () => {
  const plan = buildPlan({ brief: BRIEF, projectId: 'queue-test', projectTypeId: 'experience-4d', dimension: '4d', deviceId: 'desktop', qualityId: 'immersive' });
  let queue = createQueue(plan);
  assert.equal(nextReadyTask(queue).id, 'brief');
  assert.equal(startTask(queue, 'tests').ok, false);
  queue = startTask(queue, 'brief').queue;
  queue = finishTask(queue, 'brief', { output: 'brief recorded' }).queue;
  assert.equal(nextReadyTask(queue).id, 'analyze');
  assert.equal(queueComplete(queue), false);

  while (true) {
    const task = nextReadyTask(queue);
    if (!task) break;
    if (task.id === 'browser') {
      queue = recordBrowserCheck(queue, { ready: false, webgl: false, blocked: ['WebGL unavailable'] });
      break;
    }
    queue = finishTask(startTask(queue, task.id).queue, task.id, { status: 'passed', output: `${task.id} passed` }).queue;
  }
  assert.equal(queue.tasks.browser.status, 'blocked');
  assert.equal(nextReadyTask(queue), null);
  assert.equal(queue.status, 'blocked');
  assert.ok(taskProgress(queue).passed >= 10);

  queue = recordBrowserCheck(queue, { ready: true, webgl: true, fps: 60, quality: 'immersive' });
  assert.equal(queue.tasks.browser.status, 'passed');
  const repair = nextReadyTask(queue);
  assert.equal(repair.id, 'repair');
  queue = finishTask(startTask(queue, 'repair').queue, 'repair', { status: 'passed', output: 'rerun passed' }).queue;
  for (const id of ['review', 'package', 'report', 'commit']) {
    const next = nextReadyTask(queue);
    assert.equal(next.id, id);
    queue = finishTask(startTask(queue, id).queue, id, { status: 'passed', output: `${id} passed` }).queue;
  }
  assert.equal(queueComplete(queue), true);
  assert.equal(queue.status, 'complete');
});

test('only immersive 3D/4D projects require WebGL for the browser check', () => {
  const webPlan = buildPlan({ brief: 'A responsive booking website', projectTypeId: 'website', dimension: '2d', deviceId: 'desktop' });
  let webQueue = createQueue(webPlan);
  assert.equal(previewRequiresWebgl(webQueue), false);
  webQueue = recordBrowserCheck(webQueue, { ready: true, webgl: false, fps: 0 });
  assert.equal(webQueue.tasks.browser.status, 'passed');
  assert.match(webQueue.tasks.browser.output, /2D runtime/);

  const scenePlan = buildPlan({ brief: BRIEF, projectTypeId: 'experience-4d', dimension: '4d', deviceId: 'desktop' });
  let sceneQueue = createQueue(scenePlan);
  assert.equal(previewRequiresWebgl(sceneQueue), true);
  sceneQueue = recordBrowserCheck(sceneQueue, { ready: true, webgl: false, fps: 0 });
  assert.equal(sceneQueue.tasks.browser.status, 'blocked');
  assert.match(sceneQueue.tasks.browser.error, /WebGL/);
});

test('device profiles and compatibility checks report blocked VR honestly', () => {
  const mobile = detectDeviceProfile({ userAgent: 'Android Mobile', hardwareConcurrency: 4, deviceMemory: 3, screen: { width: 390, height: 844 } }, null);
  assert.equal(mobile.device, 'android');
  assert.equal(mobile.recommendedQuality, 'mobile');
  const vr = profileReport({ deviceId: 'vr', qualityId: 'ultra', profile: { webgl2: true, touch: false, xr: false }, dimension: '3d' });
  assert.ok(vr.blocked.some((check) => check.id === 'xr'));
  const desktop = profileReport({ deviceId: 'desktop', qualityId: 'high', profile: { webgl2: true, touch: false }, dimension: '3d' });
  assert.equal(desktop.blocked.length, 0);
});
