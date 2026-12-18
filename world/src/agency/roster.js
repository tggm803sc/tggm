/**
 * TGG AI Production Agency — agent registry.
 *
 * Builds the five-level organization from the department table:
 *
 *   Level 1  Executive command        7
 *   Level 2  Department directors    50
 *   Level 3  Team leads             150
 *   Level 4  Specialist workforce   900
 *   Level 5  Automated pipelines    (workflow.js)
 *
 * 1,107 registered configurations. A configuration is a role definition, not
 * a running model session: every entry names its responsibility, capabilities,
 * instructions, required inputs, output format, completion criteria, manager
 * and execution limits. Nothing here claims an agent has run.
 */

import { DEPARTMENTS, EXECUTIVES, LEAD_TRACKS, managerForDepartment } from './departments.js';

export const AGENT_LEVELS = [
  { level: 1, id: 'executive', label: 'Executive command' },
  { level: 2, id: 'director', label: 'Department directors' },
  { level: 3, id: 'lead', label: 'Team leads' },
  { level: 4, id: 'specialist', label: 'Specialist workforce' },
];

export const AGENT_STATUSES = ['available', 'assigned', 'working', 'waiting', 'reviewing', 'blocked', 'completed', 'failed'];

export const SPECIALIST_TIERS = [
  { id: 'specialist', label: 'Specialist', level: 1 },
  { id: 'senior', label: 'Senior', level: 2 },
  { id: 'principal', label: 'Principal', level: 3 },
];

const titleCase = (value) =>
  String(value || '')
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

function baseAgent(seed) {
  return {
    level: 0,
    rank: 'specialist',
    managerId: null,
    projectId: null,
    taskId: null,
    status: 'available',
    priority: 'normal',
    dependencies: [],
    context: { files: [], notes: [] },
    artifacts: [],
    history: [],
    testResults: [],
    qualityScore: null,
    reviews: [],
    provider: 'local',
    model: 'local-deterministic',
    executionLimits: { maxConcurrentTasks: 1, maxMinutesPerTask: 30 },
    usage: { tasksCompleted: 0, reviewPasses: 0, modelCalls: 0, costUsd: 0 },
    createdAt: null,
    ...seed,
  };
}

function executiveAgents() {
  return EXECUTIVES.map((entry) =>
    baseAgent({
      id: entry.id,
      name: entry.title,
      title: entry.title,
      departmentId: 'executive-command',
      departmentTitle: 'Executive Command',
      level: 1,
      rank: 'executive',
      managerId: entry.manager,
      reportsTo: entry.manager ? EXECUTIVES.find((exec) => exec.id === entry.manager)?.title || entry.manager : 'Board',
      icon: entry.icon,
      responsibility: entry.mandate,
      capabilities: [...entry.capabilities],
      skills: [...entry.capabilities],
      instructions: `Act as ${entry.title}. ${entry.mandate} Approve only work with recorded evidence; never claim a deliverable exists because a task was created.`,
      inputs: ['portfolio brief', 'project status', 'delivery evidence'],
      outputs: entry.outputs,
      outputFormat: 'Structured decision record: decision, owner, evidence, date.',
      completionCriteria: ['decision recorded with an owner', 'evidence linked', 'affected projects named'],
      executionLimits: { maxConcurrentTasks: 4, maxMinutesPerTask: 20 },
    }),
  );
}

function directorAgents() {
  return DEPARTMENTS.map((entry) => {
    const manager = managerForDepartment(entry);
    return baseAgent({
      id: `dir-${entry.id}`,
      name: entry.directorTitle,
      title: entry.directorTitle,
      departmentId: entry.id,
      departmentTitle: entry.title,
      level: 2,
      rank: 'director',
      managerId: manager,
      reportsTo: EXECUTIVES.find((exec) => exec.id === manager)?.title || manager,
      icon: entry.icon,
      responsibility: entry.mandate,
      capabilities: [...entry.capabilities],
      skills: [...entry.capabilities],
      instructions: `Run the ${entry.title} department. ${entry.mandate} Break approved briefs into work packages that name an owner, inputs, outputs and acceptance checks. Reject work that fails the review criteria instead of passing it on.`,
      inputs: entry.inputs,
      outputs: entry.outputs,
      outputFormat: 'Work package: goal, owner, inputs, output, acceptance checks, dependencies.',
      completionCriteria: entry.reviewCriteria.map((criterion) => `Review: ${criterion}`),
      reviewCriteria: entry.reviewCriteria,
      specialties: entry.specialties,
      executionLimits: { maxConcurrentTasks: 3, maxMinutesPerTask: 25 },
    });
  });
}

function leadAgents() {
  const leads = [];
  DEPARTMENTS.forEach((entry) => {
    LEAD_TRACKS.forEach((track, index) => {
      leads.push(
        baseAgent({
          id: `lead-${entry.id}-${track.id}`,
          name: `${titleCase(entry.title)} ${track.title}`,
          title: `${titleCase(entry.title)} ${track.title}`,
          departmentId: entry.id,
          departmentTitle: entry.title,
          level: 3,
          rank: 'lead',
          managerId: `dir-${entry.id}`,
          reportsTo: entry.directorTitle,
          icon: entry.icon,
          responsibility: `${track.focus} for ${entry.title}.`,
          capabilities: [...track.capabilities, ...entry.capabilities.slice(0, 2)],
          skills: [...track.capabilities, ...entry.capabilities.slice(0, 2)],
          instructions: `As ${track.title} in ${entry.title}, ${track.focus}. Assign specialists by matching required skills, keep independent work parallel, and hand reviewed deliverables to the director with evidence.`,
          inputs: entry.inputs,
          outputs: entry.outputs,
          outputFormat: 'Assignment: agent, task, inputs, acceptance checks, review plan.',
          completionCriteria: ['every assigned task has an owner and acceptance checks', 'review is scheduled before integration'],
          executionLimits: { maxConcurrentTasks: 2, maxMinutesPerTask: 25 },
          track: track.id,
          teamSlot: index,
        }),
      );
    });
  });
  return leads;
}

function specialistAgents() {
  const agents = [];
  DEPARTMENTS.forEach((entry) => {
    entry.specialties.forEach((specialty, specialtyIndex) => {
      SPECIALIST_TIERS.forEach((tier, tierIndex) => {
        const track = LEAD_TRACKS[(specialtyIndex + tierIndex) % LEAD_TRACKS.length];
        const label = `${titleCase(entry.title)} ${titleCase(specialty)}`;
        agents.push(
          baseAgent({
            id: `spec-${entry.id}-${specialty}-${tier.id}`,
            name: `${tier.label} ${label} Specialist`,
            title: `${tier.label} ${label} Specialist`,
            departmentId: entry.id,
            departmentTitle: entry.title,
            level: 4,
            rank: 'specialist',
            managerId: `lead-${entry.id}-${track.id}`,
            reportsTo: `${titleCase(entry.title)} ${track.title}`,
            icon: entry.icon,
            responsibility: `Own ${titleCase(specialty)} work inside ${entry.title}.`,
            capabilities: [specialty, ...entry.capabilities.slice(0, 3)],
            skills: [specialty, ...entry.capabilities.slice(0, 3)],
            instructions: `Work only on ${entry.title} tasks assigned to you. Focus: ${titleCase(specialty)} at ${tier.label.toLowerCase()} level. Read the task inputs before starting, stay inside the files the task lists, and return the output in the required format with a check for every acceptance criterion. Do not edit another project's files.`,
            inputs: entry.inputs,
            outputs: entry.outputs,
            outputFormat: 'Artifact in the task output format, plus a checklist of acceptance results.',
            completionCriteria: [
              'every acceptance criterion has an explicit pass or fail',
              'only files listed on the task were written',
              'output format matches the task contract',
            ],
            specialty,
            tier: tier.id,
            seniority: tier.level,
            executionLimits: { maxConcurrentTasks: 1, maxMinutesPerTask: 30 },
          }),
        );
      });
    });
  });
  return agents;
}

/**
 * Build the full registry. Deterministic: the same inputs always produce the
 * same IDs, so tasks and history survive a reload.
 */
export function createRoster({ now = null } = {}) {
  const agents = [...executiveAgents(), ...directorAgents(), ...leadAgents(), ...specialistAgents()];
  return agents.map((agent) => ({ ...agent, createdAt: now }));
}

export const ROSTER = createRoster();

export const AGENT_BY_ID = Object.fromEntries(ROSTER.map((agent) => [agent.id, agent]));

export function agentById(id) {
  return AGENT_BY_ID[id] || null;
}

export function rosterStats(agents = ROSTER) {
  const byLevel = {};
  const byDepartment = {};
  const byStatus = {};
  agents.forEach((agent) => {
    byLevel[agent.level] = (byLevel[agent.level] || 0) + 1;
    byDepartment[agent.departmentId] = (byDepartment[agent.departmentId] || 0) + 1;
    byStatus[agent.status] = (byStatus[agent.status] || 0) + 1;
  });
  return {
    total: agents.length,
    byLevel,
    byDepartment,
    byStatus,
    departments: DEPARTMENTS.length,
    specialists: byLevel[4] || 0,
    leads: byLevel[3] || 0,
    directors: byLevel[2] || 0,
    executives: byLevel[1] || 0,
  };
}

/**
 * Validate that every configuration is real enough to be assigned work.
 * Used by tests and by the health panel in Agency HQ.
 */
export function validateRoster(agents = ROSTER) {
  const errors = [];
  const ids = new Set();
  agents.forEach((agent) => {
    if (!agent.id || ids.has(agent.id)) errors.push(`Duplicate or missing agent id: ${agent.id}`);
    ids.add(agent.id);
    ['name', 'title', 'departmentId', 'responsibility', 'outputFormat'].forEach((field) => {
      if (!agent[field]) errors.push(`${agent.id} is missing ${field}`);
    });
    if (!Array.isArray(agent.capabilities) || agent.capabilities.length === 0) errors.push(`${agent.id} has no capabilities`);
    if (!Array.isArray(agent.inputs) || agent.inputs.length === 0) errors.push(`${agent.id} has no inputs`);
    if (!Array.isArray(agent.outputs) || agent.outputs.length === 0) errors.push(`${agent.id} has no outputs`);
    if (!Array.isArray(agent.completionCriteria) || agent.completionCriteria.length === 0) errors.push(`${agent.id} has no completion criteria`);
    if (!agent.instructions || agent.instructions.length < 40) errors.push(`${agent.id} instructions are too thin`);
    if (!agent.executionLimits || !(agent.executionLimits.maxConcurrentTasks > 0)) errors.push(`${agent.id} has no concurrency limit`);
    if (!AGENT_STATUSES.includes(agent.status)) errors.push(`${agent.id} has an unknown status ${agent.status}`);
    if (agent.managerId && !ids.has(agent.managerId)) {
      // Reports are built top-down, so a missing manager is a real hierarchy bug.
      errors.push(`${agent.id} reports to missing manager ${agent.managerId}`);
    }
  });
  return { ok: errors.length === 0, errors };
}

/** Find the best available agents for a set of required skills. */
export function rankAgents(requiredSkills = [], { departmentId = null, agents = ROSTER, exclude = [] } = {}) {
  const wanted = requiredSkills.map((skill) => String(skill).toLowerCase());
  const excluded = new Set(exclude);
  return agents
    .filter((agent) => !excluded.has(agent.id))
    .filter((agent) => (departmentId ? agent.departmentId === departmentId : true))
    .map((agent) => {
      const skills = agent.skills.map((skill) => String(skill).toLowerCase());
      const hits = wanted.filter((skill) => skills.some((owned) => owned.includes(skill) || skill.includes(owned))).length;
      // Prefer the specialist closest to the work; leads and directors stay
      // available for oversight and as fallback when no specialist matches.
      const depth = agent.level === 4 ? 3 : agent.level === 3 ? 2 : 1;
      return { agent, score: hits * 10 + depth + (agent.status === 'available' ? 3 : 0) };
    })
    .filter((entry) => (wanted.length ? entry.score >= 10 : true))
    .sort((a, b) => b.score - a.score || a.agent.id.localeCompare(b.agent.id));
}

export function findAgentForSkills(requiredSkills, options) {
  return rankAgents(requiredSkills, options)[0]?.agent || null;
}

/** Organization chart for the HQ view. */
export function orgChart(agents = ROSTER) {
  const byManager = {};
  agents.forEach((agent) => {
    const key = agent.managerId || 'root';
    (byManager[key] ||= []).push(agent);
  });
  const build = (id, depth = 0) => {
    const agent = id === 'root' ? null : agents.find((entry) => entry.id === id);
    const children = (byManager[id] || [])
      .sort((a, b) => a.level - b.level || a.title.localeCompare(b.title))
      .map((child) => build(child.id, depth + 1));
    return { id, title: agent?.title || 'TGG AI Production Agency', level: agent?.level || 0, departmentTitle: agent?.departmentTitle || '', children };
  };
  return build('root');
}

/** Human-readable pipeline catalogue (Level 5): reusable production systems. */
export const PIPELINES = [
  { id: 'research', title: 'Research pipeline', steps: ['frame question', 'gather evidence', 'synthesise', 'state limitations'], departments: ['research'], output: 'Research brief' },
  { id: 'design', title: 'Design pipeline', steps: ['brief', 'flows', 'spec', 'design review'], departments: ['product-development', 'ui-ux-design', 'graphic-design'], output: 'Design spec' },
  { id: 'asset', title: 'Asset creation pipeline', steps: ['concept', 'blockout', 'final asset', 'optimisation check'], departments: ['3d-modeling', 'environment-art', 'animation'], output: 'Asset package' },
  { id: 'code', title: 'Coding pipeline', steps: ['contract', 'implementation', 'unit tests', 'integration'], departments: ['backend-engineering', 'frontend-engineering', 'automated-testing'], output: 'Reviewed code change' },
  { id: 'test', title: 'Testing pipeline', steps: ['plan', 'execute', 'record evidence', 'triage blockers'], departments: ['quality-assurance', 'automated-testing'], output: 'Test report' },
  { id: 'integration', title: 'Integration pipeline', steps: ['merge manifest', 'dependency check', 'regression', 'sign-off'], departments: ['project-management', 'release-management'], output: 'Integration manifest' },
  { id: 'documentation', title: 'Documentation pipeline', steps: ['outline', 'draft', 'verify commands', 'publish'], departments: ['documentation'], output: 'Guide' },
  { id: 'delivery', title: 'Delivery pipeline', steps: ['gate check', 'release notes', 'handover', 'rollback plan'], departments: ['release-management'], output: 'Delivery record' },
];
