import './dashboard.css';
import {
  SPECIALISTS,
  SPECIALIST_DEPARTMENTS,
  SPECIALIST_DEMO_TASK,
  departmentById,
} from './definitions.js';
import { assignTeam } from './assign.js';

const app = document.getElementById('specialist-app');

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'onclick') node.addEventListener('click', value);
    else if (key === 'oninput') node.addEventListener('input', value);
    else if (key === 'onchange') node.addEventListener('change', value);
    else if (key === 'value') node.value = value;
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function clear(node) {
  node.replaceChildren();
}

function iconFor(departmentId) {
  return departmentById(departmentId)?.icon || '◇';
}

function memberRoleLabel(role) {
  return role === 'lead' ? 'Lead' : role === 'reviewer' ? 'Independent reviewer' : 'Builder';
}

function skillTags(member, limit = 3) {
  const source = member.matches?.length
    ? member.matches.map((match) => match.phrase)
    : member.skills.slice(0, limit);
  return el(
    'div',
    { class: 'tag-row' },
    source.slice(0, limit).map((skill) =>
      el('span', { class: member.role === 'reviewer' ? 'tag amber' : 'tag mint', text: skill }),
    ),
  );
}

function renderAssignment(result) {
  clear(assignmentHost);
  if (!result) {
    assignmentHost.append(
      el(
        'div',
        { class: 'assignment-empty' },
        el('div', {},
          el('strong', { text: 'Describe a task to assign a team.' }),
          el('p', { text: 'The engine scores all 27 specialists against declared task keywords and skills, then adds an independent reviewer.' }),
        ),
      ),
    );
    return;
  }

  const resultHead = el(
    'div',
    { class: 'result-head' },
    el(
      'div',
      { class: 'result-headline' },
      el('span', { class: 'result-icon', text: result.ready ? '✓' : '!' }),
      el('div', { style: 'min-width:0' },
        el('strong', { text: `${result.team.length}-person team assigned` }),
        el('span', { text: result.task }),
      ),
    ),
    el('div', { class: 'confidence' },
      el('strong', { text: `${Math.round(result.confidence * 100)}%` }),
      el('span', { text: 'match confidence' }),
    ),
  );

  const teamList = el('div', { class: 'team-list' });
  result.team.forEach((member) => {
    teamList.append(
      el(
        'article',
        { class: `member ${member.role}` },
        el('span', { class: 'member-icon', text: iconFor(member.department) }),
        el(
          'div',
          { class: 'member-copy' },
          el(
            'div',
            { class: 'member-title' },
            el('strong', { text: member.name }),
            el('span', { text: `· ${member.title}` }),
            el('span', { class: `badge ${member.role === 'reviewer' ? 'amber' : 'mint'}`, text: memberRoleLabel(member.role) }),
          ),
          el('p', { class: 'member-reason', text: member.reason }),
          skillTags(member),
        ),
        el('span', { class: 'member-score' }, el('b', { text: member.score.toFixed(1) }), 'MATCH'),
      ),
    );
  });

  const matched = el(
    'div',
    { class: 'tag-row', style: 'margin-top:12px' },
    result.matchedSkills.slice(0, 10).map((skill) => el('span', { class: 'tag', text: skill })),
  );

  const phases = el('div', { class: 'work-order' },
    el('div', { class: 'mini-head' },
      el('h3', { text: 'Coordinated work order' }),
      el('span', { class: `badge ${result.workOrder.ready ? 'mint' : 'amber'}`, text: result.workOrder.ready ? 'Ready' : 'Needs review' }),
    ),
    result.workOrder.phases.map((phase, index) => {
      const owners = phase.ownerIds
        .map((id) => result.team.find((member) => member.id === id))
        .filter(Boolean)
        .map((member) => `${member.name} (${member.title})`)
        .join(', ');
      return el(
        'div',
        { class: 'phase' },
        el('span', { class: 'phase-index', text: String(index + 1).padStart(2, '0') }),
        el('div', { class: 'phase-copy' },
          el('strong', { text: phase.label }),
          el('div', { class: 'phase-owner', text: owners || 'No owner' }),
          el('p', { text: phase.output }),
          el('p', { text: `Exit: ${phase.exitCheck}` }),
        ),
      );
    }),
  );

  const checks = el(
    'div',
    { class: 'gate-checks' },
    result.workOrder.checks.map((check) =>
      el('div', { class: `gate-check ${check.pass ? '' : 'fail'}` },
        el('i', { text: check.pass ? '✓' : '✕' }),
        el('span', { text: check.label }),
      ),
    ),
  );

  assignmentHost.append(
    resultHead,
    teamList,
    matched,
    phases,
    checks,
    el('div', { class: 'notice', text: 'This is a deterministic assignment and coordination plan. The specialists declare capabilities; they do not run as autonomous agents or spend model credits.' }),
  );
}

const taskInput = el('textarea', {
  class: 'task-input',
  id: 'task-input',
  'aria-label': 'Task to assign',
  spellcheck: 'false',
});
taskInput.value = SPECIALIST_DEMO_TASK;

const assignmentHost = el('div', { 'aria-live': 'polite' });

const examples = [
  SPECIALIST_DEMO_TASK,
  'Fix the venue payout exploit and add a same-day lock regression',
  'Build a responsive specialist dashboard with keyboard access',
  'Measure and improve the game build performance on low-end phones',
  'Design a save schema migration without breaking old saves',
];

const exampleRow = el(
  'div',
  { class: 'examples' },
  examples.map((example) =>
    el('button', {
      class: 'example-btn',
      type: 'button',
      title: example,
      text: example.length > 44 ? `${example.slice(0, 42)}…` : example,
      onclick: () => {
        taskInput.value = example;
        runAssignment();
      },
    }),
  ),
);

const runButton = el('button', {
  class: 'primary-btn',
  type: 'button',
  text: 'Assign team →',
  onclick: () => runAssignment(),
});

const consolePanel = el(
  'section',
  { class: 'panel' },
  el(
    'div',
    { class: 'panel-inner' },
    el('div', { class: 'panel-head' },
      el('div', {},
        el('h2', { text: 'Task assignment' }),
        el('p', { text: 'Write the work. Selection uses declared keywords and skills, then fills lead, build and independent review roles.' }),
      ),
      el('span', { class: 'badge mint', text: 'executable' }),
    ),
    el('label', { class: 'field-label', for: 'task-input', text: 'Task brief' }),
    taskInput,
    el('div', { class: 'console-actions' }, runButton),
    exampleRow,
  ),
);

const resultPanel = el(
  'section',
  { class: 'panel' },
  el('div', { class: 'panel-inner' }, assignmentHost),
);

const directorySearch = el('input', {
  class: 'search',
  type: 'search',
  placeholder: 'Filter specialists or skills…',
  'aria-label': 'Filter specialists',
  oninput: () => renderDirectory(),
});

const departmentSelect = el(
  'select',
  { class: 'select', 'aria-label': 'Filter by department', onchange: () => renderDirectory() },
  el('option', { value: '', text: 'All departments' }),
  SPECIALIST_DEPARTMENTS.map((department) => el('option', { value: department.id, text: department.label })),
);

const directoryHost = el('div', {});

function renderDirectory() {
  clear(directoryHost);
  const query = directorySearch.value.trim().toLowerCase();
  const department = departmentSelect.value;
  const filtered = SPECIALISTS.filter((specialist) => {
    if (department && specialist.department !== department) return false;
    if (!query) return true;
    return [specialist.name, specialist.title, specialist.summary, ...specialist.skills, ...specialist.taskKeywords]
      .join(' ')
      .toLowerCase()
      .includes(query);
  });

  if (!filtered.length) {
    directoryHost.append(
      el('div', { class: 'assignment-empty' },
        el('div', {},
          el('strong', { text: 'No specialist matches that filter.' }),
          el('p', { text: 'Try a broader skill such as “test”, “save”, “UI”, “security” or “performance”.' }),
        ),
      ),
    );
    return;
  }

  for (const departmentMeta of SPECIALIST_DEPARTMENTS) {
    const members = filtered.filter((specialist) => specialist.department === departmentMeta.id);
    if (!members.length) continue;
    const grid = el('div', { class: 'specialist-grid' });
    members.forEach((specialist) => {
      grid.append(
        el('article', { class: 'specialist-card' },
          el('div', { class: 'card-top' },
            el('span', { class: 'card-icon', text: specialist.icon }),
            el('div', { class: 'card-name' },
              el('strong', { text: specialist.name }),
              el('span', { text: specialist.title }),
            ),
            specialist.canReview ? el('span', { class: 'review-flag', text: 'REVIEW' }) : null,
          ),
          el('p', { text: specialist.summary }),
          el('div', { class: 'tag-row' }, specialist.skills.slice(0, 3).map((skill) => el('span', { class: 'tag', text: skill }))),
        ),
      );
    });
    directoryHost.append(
      el('div', { class: 'department-block' },
        el('div', { class: 'department-title' },
          el('span', { text: departmentMeta.icon }),
          el('span', { text: departmentMeta.label }),
          el('span', { class: 'department-count', text: `${members.length} specialist${members.length === 1 ? '' : 's'}` }),
        ),
        grid,
      ),
    );
  }
}

function runAssignment() {
  const task = taskInput.value.trim();
  if (!task) {
    assignmentHost.replaceChildren(
      el('div', { class: 'assignment-empty' },
        el('div', {},
          el('strong', { text: 'The brief is empty.' }),
          el('p', { text: 'Describe a change, test, design, migration or review before assigning a team.' }),
        ),
      ),
    );
    return;
  }
  renderAssignment(assignTeam(task));
}

const shell = el(
  'main',
  { class: 'shell' },
  el(
    'header',
    { class: 'topbar' },
    el('a', { class: 'brand', href: './index.html' },
      el('span', { class: 'brand-mark', text: 'TGG' }),
      el('span', { class: 'brand-copy' },
        el('strong', { text: 'FREEBUFF SPECIALIST SKILLS' }),
        el('span', { text: 'REUSABLE CAPABILITY LAYER' }),
      ),
    ),
    el('div', { class: 'top-actions' },
      el('a', { class: 'ghost-link', href: './builder.html', text: 'Auto Builder' }),
      el('a', { class: 'ghost-link', href: './world.html', text: 'Open TGG World' }),
      el('a', { class: 'ghost-link', href: './index.html', text: 'Creative Universe' }),
    ),
  ),
  el(
    'section',
    { class: 'hero' },
    el('div', {},
      el('span', { class: 'eyebrow', text: '27 specialists · one assignment engine' }),
      el('h1', {}, 'The right team, ', el('em', { text: 'every time.' })),
      el('p', { text: 'A reusable specialist layer for FreeBuff work: 27 declared capabilities, deterministic task selection, coordinated work orders and a reviewer who did not build the change. No hidden agents, no fabricated execution.' }),
    ),
    el(
      'div',
      { class: 'hero-stats' },
      el('div', { class: 'hero-stat' }, el('strong', { text: String(SPECIALISTS.length) }), el('span', { text: 'Specialists' })),
      el('div', { class: 'hero-stat' }, el('strong', { text: String(SPECIALIST_DEPARTMENTS.length) }), el('span', { text: 'Departments' })),
      el('div', { class: 'hero-stat' }, el('strong', { text: '5' }), el('span', { text: 'Work phases' })),
      el('div', { class: 'hero-stat' }, el('strong', { text: '1' }), el('span', { text: 'Independent review' })),
    ),
  ),
  el('section', { class: 'console' }, consolePanel, resultPanel),
  el(
    'section',
    { class: 'directory' },
    el('div', { class: 'directory-head' },
      el('div', {},
        el('h2', { text: 'Specialist directory' }),
        el('p', { text: 'Nine departments, three specialists each. Select any task to inspect the declared skills behind an assignment.' }),
      ),
      el('div', { class: 'directory-tools' }, directorySearch, departmentSelect),
    ),
    directoryHost,
  ),
  el('footer', { class: 'footer' },
    el('span', { text: 'FreeBuff Specialist Skills · assignment engine + dashboard · verified by node --test' }),
    el('span', { text: 'Plans are executable data, not claims that autonomous agents ran.' }),
  ),
);

app.append(shell);
renderDirectory();
runAssignment();
