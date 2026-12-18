import { gameConfirm } from './game-dialog.js';
/**
 * New-project template picker (W1-02).
 *
 * Shows the built-in starts with the environment and demo they create before
 * replacing the current scene.
 */
import { listProjectTemplates } from '../core/project-templates.js';
import { newProject } from '../core/project.js';
import { ENV_PRESETS } from '../vfx/environment.js';
import { h, btn } from './dom.js';
import { openModal, closeModal } from './settings.js';
import { toast } from './toast.js';

export function openProjectTemplates() {
  const grid = h('div', { class: 'template-grid' });
  listProjectTemplates().forEach((template) => {
    const environment = ENV_PRESETS[template.environment]?.label || template.environment;
    grid.append(
      h(
        'button',
        {
          type: 'button',
          class: 'template-card',
          onclick: async () => {
            if (!await gameConfirm(`Start “${template.label}”? Save or export the current scene first.`)) return;
            newProject({ name: template.label, environment: template.environment, demo: template.demo });
            closeModal();
            toast(`${template.label} ready · ${environment} environment.`, 'success');
          },
        },
        h('span', { class: 'template-badge', text: template.demo ? 'DEMO SCENE' : 'EMPTY SCENE' }),
        h('strong', { text: template.label }),
        h('span', { class: 'muted tiny', text: template.description }),
        h('span', { class: 'template-meta', text: `${environment} · ${template.tags.join(' · ')}` }),
      ),
    );
  });
  openModal(
    'New project',
    h(
      'div',
      {},
      h('p', { class: 'muted tiny', text: 'Each start sets the environment and whether the demo scene is built. Your current scene is replaced.' }),
      grid,
      h('div', { class: 'row gap wrap' }, btn('Cancel', closeModal)),
    ),
    { wide: true, className: 'template-modal' },
  );
}
