/**
 * TGG AI Production Agency — project factories.
 *
 * A factory is a production template: the departments that own each stage, the
 * deliverable it produces and whether the build stage writes runnable code.
 * It does not invent agents or work; `planProject` uses it to create real,
 * namespaced tasks and assign registered agents to them.
 */

export const FACTORY_CATALOGUE = [
  {
    id: 'game',
    label: 'Game Development Factory',
    kind: 'game',
    code: true,
    summary: 'Playable browser game with tested rules, a level brief and a production asset manifest.',
    deliverable: 'A playable game scaffold with pure gameplay rules, executed tests and an asset manifest.',
    stages: {
      research: 'research',
      design: 'gameplay-engineering',
      build: 'game-development',
      asset: '3d-modeling',
      test: 'automated-testing',
      review: 'quality-assurance',
      integrate: 'project-management',
      docs: 'documentation',
      delivery: 'release-management',
    },
  },
  {
    id: 'web',
    label: 'Website Development Factory',
    kind: 'web',
    code: true,
    summary: 'Accessible website scaffold with a tested core, responsive layout and a handover guide.',
    deliverable: 'A static web application with a tested state module, responsive page and usage guide.',
    stages: {
      research: 'research',
      design: 'ui-ux-design',
      build: 'web-development',
      test: 'automated-testing',
      review: 'quality-assurance',
      integrate: 'project-management',
      docs: 'documentation',
      delivery: 'release-management',
    },
  },
  {
    id: 'mobile',
    label: 'Mobile App Factory',
    kind: 'mobile',
    aliases: ['app'],
    code: true,
    summary: 'Installable web app shell with offline state, safe-area layout and a tested reducer.',
    deliverable: 'A mobile app shell with a tested state store, app manifest and release checklist.',
    stages: {
      research: 'research',
      design: 'ui-ux-design',
      build: 'mobile-development',
      asset: 'graphic-design',
      test: 'automated-testing',
      review: 'quality-assurance',
      integrate: 'project-management',
      docs: 'documentation',
      delivery: 'release-management',
    },
  },
  {
    id: 'desktop',
    label: 'Desktop Software Factory',
    kind: 'desktop',
    code: true,
    summary: 'Desktop UI shell with a tested state core and packaging notes for the host framework.',
    deliverable: 'A desktop UI shell with a tested state module, package metadata and handover notes.',
    stages: {
      research: 'research',
      design: 'product-development',
      build: 'app-development',
      test: 'automated-testing',
      review: 'quality-assurance',
      integrate: 'project-management',
      docs: 'documentation',
      delivery: 'release-management',
    },
  },
  {
    id: 'backend',
    label: 'Backend Systems Factory',
    kind: 'backend',
    code: true,
    summary: 'HTTP service with explicit routes, validation and executed contract tests.',
    deliverable: 'A Node HTTP service with a tested router, health route and run instructions.',
    stages: {
      research: 'research',
      design: 'backend-engineering',
      build: 'backend-engineering',
      asset: 'database-engineering',
      test: 'automated-testing',
      review: 'quality-assurance',
      integrate: 'project-management',
      docs: 'documentation',
      delivery: 'release-management',
    },
  },
  {
    id: 'music',
    label: 'Music Production Factory',
    kind: 'music',
    code: false,
    summary: 'Session plan, arrangement, mix notes and a delivery manifest for a released track.',
    deliverable: 'A music production package with arrangement, session manifest, mix checks and release notes.',
    stages: {
      research: 'research',
      design: 'music-production',
      build: 'music-production',
      asset: 'audio-engineering',
      test: 'quality-assurance',
      review: 'quality-assurance',
      integrate: 'project-management',
      docs: 'documentation',
      delivery: 'release-management',
    },
  },
  {
    id: 'film',
    label: 'Video and Film Factory',
    kind: 'film',
    code: false,
    summary: 'Story beats, shot plan, edit notes and a delivery package for a finished film.',
    deliverable: 'A film production package with story beats, shot list, edit notes and delivery manifest.',
    stages: {
      research: 'research',
      design: 'scriptwriting',
      build: 'film-production',
      asset: 'cinematography',
      test: 'quality-assurance',
      review: 'quality-assurance',
      integrate: 'project-management',
      docs: 'documentation',
      delivery: 'release-management',
    },
  },
  {
    id: '3d',
    label: '3D Modeling and Animation Factory',
    kind: '3d',
    code: false,
    summary: 'Model brief, topology plan, animation set and an asset budget for a real-time scene.',
    deliverable: 'A 3D production package with topology plan, animation list, budget checks and export manifest.',
    stages: {
      research: 'research',
      design: '3d-modeling',
      build: '3d-modeling',
      asset: 'animation',
      test: 'quality-assurance',
      review: 'quality-assurance',
      integrate: 'project-management',
      docs: 'documentation',
      delivery: 'release-management',
    },
  },
  {
    id: 'brand',
    label: 'Graphic Design and Branding Factory',
    kind: 'brand',
    code: false,
    summary: 'Positioning, identity system, asset kit and brand usage rules.',
    deliverable: 'A brand package with positioning, identity rules, asset kit and usage guide.',
    stages: {
      research: 'research',
      design: 'brand-development',
      build: 'graphic-design',
      asset: 'brand-development',
      test: 'quality-assurance',
      review: 'quality-assurance',
      integrate: 'project-management',
      docs: 'documentation',
      delivery: 'release-management',
    },
  },
  {
    id: 'client',
    label: 'Client Project Factory',
    kind: 'client',
    code: false,
    summary: 'Discovery, proposal, delivery plan, acceptance record and support handover for a client.',
    deliverable: 'A client delivery package with discovery, proposal, milestones, acceptance and support handover.',
    stages: {
      research: 'research',
      design: 'sales',
      build: 'project-management',
      asset: 'ui-ux-design',
      test: 'quality-assurance',
      review: 'quality-assurance',
      integrate: 'project-management',
      docs: 'documentation',
      delivery: 'customer-support',
    },
  },
];

export const FACTORY_BY_ID = Object.fromEntries(FACTORY_CATALOGUE.map((factory) => [factory.id, factory]));

/** Resolve a project kind to its factory, preserving the legacy `app` kind. */
export function factoryForKind(kind) {
  return FACTORY_CATALOGUE.find((factory) => factory.kind === kind || factory.aliases?.includes(kind)) || null;
}

/** Unique departments a factory assembles, in stage order. */
export function factoryDepartments(factory) {
  return [...new Set(Object.values(factory?.stages || {}))];
}
