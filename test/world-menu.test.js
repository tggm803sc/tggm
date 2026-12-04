import assert from 'node:assert/strict';
import test from 'node:test';

import { installDom } from './fixtures/headless-dom.js';
import { mountMenu } from '../src/world/ui/menu.js';
import { createCareerSave } from '../src/world/save.js';

function makeSave() {
  const created = createCareerSave({
    profile: {
      id: 'menu-test',
      name: 'Menu Player',
      careerId: 'artist',
      careerLabel: 'Artist',
      districtId: 'studio-row',
      cash: 1200,
      reputation: 10,
      xp: 0,
      energy: 90,
      skills: { performance: 3, writing: 2, production: 1, business: 1 },
    },
    now: 10,
  });
  assert.equal(created.ok, true, created.message);
  return created.save;
}

test('the main menu exposes settings before a career exists', () => {
  const dom = installDom();
  try {
    const root = dom.createElement('main');
    mountMenu(root, { save: null, project: null, settings: {} });
    const settings = root.querySelectorAll('button').find((button) => button.textContent === 'Settings');
    assert.ok(settings, 'Settings should be available from the title menu');
    settings.click();
    assert.ok(root.querySelector('.w-menu-settings-overlay'), 'Settings opens an overlay without leaving the menu');
    assert.equal(root.querySelectorAll('.w-menu-setting-toggle').length, 7);
  } finally {
    dom.restore();
  }
});

test('a saved career gets direct Continue and Character Studio actions', () => {
  const dom = installDom();
  try {
    const root = dom.createElement('main');
    mountMenu(root, {
      save: makeSave(),
      project: null,
      settings: {},
      onContinue() {},
      onCharacter() {},
    });
    const labels = root.querySelectorAll('button').map((button) => button.textContent);
    assert.ok(labels.some((label) => label.startsWith('Continue · Menu Player')));
    assert.ok(labels.includes('Character Studio'));
    assert.ok(labels.includes('New career'));
  } finally {
    dom.restore();
  }
});


test('the Profiles menu shows three independent career slots', () => {
  const dom = installDom();
  try {
    const root = dom.createElement('main');
    const save = makeSave();
    let createdSlot = null;
    mountMenu(root, {
      save,
      project: null,
      profiles: [save],
      activeSlot: 'slot-1',
      onSelectProfile() {},
      onCreateInSlot(slot) { createdSlot = slot; },
    });
    const profilesButton = root.querySelectorAll('button').find((button) => button.textContent === 'Profiles');
    assert.ok(profilesButton, 'Profiles should be available from the title menu');
    profilesButton.click();
    assert.ok(root.querySelector('.w-menu-profiles-overlay'));
    assert.equal(root.querySelectorAll('.w-profile-slot').length, 3);
    const createButtons = root.querySelectorAll('button').filter((button) => button.textContent === 'Create career');
    assert.equal(createButtons.length, 2, 'the two unused slots should offer career creation');
    createButtons[0].click();
    assert.equal(createdSlot, 'slot-2');
  } finally {
    dom.restore();
  }
});


test('world services are grouped behind one console menu control', () => {
  const dom = installDom();
  try {
    const root = dom.createElement('main');
    let opened = '';
    mountMenu(root, {
      save: null,
      project: null,
      settings: {},
      onAgency() { opened = 'agency'; },
      onIndustry() { opened = 'industry'; },
      onManagement() { opened = 'management'; },
      onProduction() { opened = 'production'; },
    });
    const toggle = root.querySelectorAll('button').find((button) => button.textContent === 'World Services');
    const panel = root.querySelector('.w-menu-services');
    assert.ok(toggle);
    assert.ok(panel);
    assert.equal(panel.classList.contains('open'), false);
    toggle.click();
    assert.equal(panel.classList.contains('open'), true);
    root.querySelectorAll('button').find((button) => button.textContent === 'Agency HQ').click();
    assert.equal(opened, 'agency');
    assert.equal(panel.classList.contains('open'), false);
  } finally {
    dom.restore();
  }
});

test('story and mission select starts tucked away and opens on demand', () => {
  const dom = installDom();
  try {
    const root = dom.createElement('main');
    mountMenu(root, { save: null, project: null, settings: {} });
    const main = root.querySelector('.w-menu-main');
    const toggle = root.querySelectorAll('button').find((button) => button.textContent === 'Story & missions');
    assert.ok(main);
    assert.ok(toggle);
    assert.equal(main.classList.contains('is-story-open'), false);
    toggle.click();
    assert.equal(main.classList.contains('is-story-open'), true);
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(toggle.textContent, 'Close story select');
    toggle.click();
    assert.equal(main.classList.contains('is-story-open'), false);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  } finally {
    dom.restore();
  }
});


test('graphics quality settings expose device, mobile and PC presets', () => {
  const dom = installDom();
  try {
    const root = dom.createElement('main');
    let changed = null;
    mountMenu(root, {
      save: null,
      project: null,
      settings: { graphicsProfile: 'auto' },
      onSettingsChange(patch) { changed = patch; },
    });
    root.querySelectorAll('button').find((button) => button.textContent === 'Settings').click();
    const quality = root.querySelectorAll('select').find((select) => select.getAttribute('aria-label') === 'Graphics quality');
    assert.ok(quality);
    assert.equal(quality.value, 'auto');
    assert.deepEqual(
      quality.querySelectorAll('option').map((option) => option.value),
      ['auto', 'mobile-low', 'mobile-balanced', 'pc-high', 'pc-ultra'],
    );
    quality.value = 'pc-ultra';
    quality.dispatchEvent({ type: 'change' });
    assert.deepEqual(changed, { graphicsProfile: 'pc-ultra' });
  } finally {
    dom.restore();
  }
});
