import { gamePrompt } from '../../ui/game-dialog.js';
/**
 * TGG World production dashboard.
 *
 * Ten production lanes, all sixteen story stages, the fourteen director
 * departments, the generated deliverables and the opening storyboards — all
 * reading live project state.
 */
import { h } from '../../ui/dom.js';
import { departmentSnapshot, gateSummary, productionHistory } from '../director.js';
import { artifactToText, STAGES, GATE_LABELS } from '../pipeline.js';
import { productionSnapshot, LANES } from '../production.js';
import { panelsForScene, buildShotList, buildAnimatic } from '../storyboard.js';
import { SCENES } from '../data/story.js';
import { CHARACTERS } from '../data/cast.js';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'pipeline', label: 'Story pipeline' },
  { id: 'departments', label: 'AI directors' },
  { id: 'deliverables', label: 'Deliverables' },
  { id: 'boards', label: 'Storyboards' },
  { id: 'tasks', label: 'Tasks' },
];

const statusLabel = {
  verified: 'Verified',
  completed: 'Complete',
  active: 'Active',
  queued: 'Queued',
  blocked: 'Blocked',
  ready: 'Ready',
  complete: 'Complete',
};

function chip(text, tone = '') {
  return h('span', { class: `w-tag ${tone}`, text });
}

function shotSvg(panel) {
  const framing = String(panel.framing || 'MEDIUM').toUpperCase();
  const scale = framing === 'WIDE' ? 0.55 : framing === 'CLOSE' ? 1.55 : framing === 'INSERT' ? 1.9 : 0.9;
  const figure = (x, fill, headOnly = false) =>
    headOnly
      ? `<circle cx="${x}" cy="92" r="${18 * scale}" fill="${fill}"/><rect x="${x - 30 * scale}" y="${112}" width="${60 * scale}" height="${60 * scale}" rx="12" fill="${fill}"/>`
      : `<circle cx="${x}" cy="${104 - 16 * scale}" r="${11 * scale}" fill="${fill}"/>
         <rect x="${x - 13 * scale}" y="${104}" width="${26 * scale}" height="${62 * scale}" rx="8" fill="${fill}"/>`;
  const left = framing === 'OTS' ? figure(120, '#151a21') + figure(222, '#33404c') : figure(120, '#2b3642') + figure(210, '#1a222b');
  return `<svg viewBox="0 0 320 180" class="w-board-svg" role="img" aria-label="Storyboard panel ${panel.shotNumber}">
    <defs>
      <linearGradient id="sky${panel.id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#0c1118"/><stop offset="1" stop-color="#1b2430"/>
      </linearGradient>
    </defs>
    <rect width="320" height="180" fill="url(#sky${panel.id})"/>
    <rect x="0" y="140" width="320" height="40" fill="#0d1218"/>
    <path d="M0 132 L320 128" stroke="#2c3743" stroke-width="2"/>
    <circle cx="268" cy="38" r="12" fill="#f0a35e" opacity="0.35"/>
    <rect x="18" y="46" width="54" height="86" fill="#141b23"/>
    <rect x="24" y="58" width="42" height="5" fill="#f0a35e" opacity="0.5"/>
    <rect x="24" y="68" width="26" height="4" fill="#7cf6c9" opacity="0.35"/>
    ${left}
    <rect x="0" y="0" width="320" height="180" fill="none" stroke="#39434f" stroke-width="2"/>
    <g font-family="Arial, sans-serif" fill="#dfe7ef">
      <rect x="8" y="8" width="76" height="18" fill="#0a0e13" opacity="0.8"/>
      <text x="14" y="21" font-size="10" font-weight="700">${String(panel.shotNumber).padStart(2, '0')} · ${framing}</text>
      <rect x="232" y="8" width="80" height="18" fill="#0a0e13" opacity="0.8"/>
      <text x="238" y="21" font-size="10">${panel.lens}</text>
    </g>
  </svg>`;
}

export function mountDashboard(root, { project, aiStatus, initialTab = 'overview', initialArtifact = null, actions = {}, message = '' }) {
  const snapshot = productionSnapshot(project);
  const departments = departmentSnapshot(project);
  const gates = gateSummary(project);
  const activeTab = TABS.some((tab) => tab.id === initialTab) ? initialTab : 'overview';
  let selectedArtifact = initialArtifact && project.production.artifacts[initialArtifact] ? initialArtifact : STAGES[0].id;

  const screen = h('div', { class: 'w-screen w-dash' });
  const header = h(
    'header',
    { class: 'w-dash-head' },
    h('button', { class: 'w-btn ghost', type: 'button', text: '← Back to menu', onclick: () => actions.back?.() }),
    h(
      'div',
      { class: 'w-dash-title' },
      h('span', { class: 'w-kicker', text: 'TGG WORLD · PRODUCTION' }),
      h('h1', { text: 'Production dashboard' }),
    ),
    h(
      'div',
      { class: 'w-dash-meta' },
      h('span', { class: `w-tag ${snapshot.readiness.status}` }, snapshot.readiness.status === 'release-candidate' ? 'Release candidate' : 'In production'),
      h('span', { class: 'w-dash-ai', title: aiStatus?.detail || '' }, aiStatus?.label || 'Local engine'),
      h('button', { class: 'w-btn', type: 'button', text: 'Run next stage', disabled: !snapshot.pipeline.ready, onclick: () => actions.runReady?.() }),
      h('button', { class: 'w-btn ghost', type: 'button', text: 'Reset production', onclick: () => actions.reset?.() }),
    ),
  );

  if (message) header.appendChild(h('div', { class: 'w-dash-message', text: message }));

  const tabs = h(
    'nav',
    { class: 'w-dash-tabs' },
    TABS.map((tab) =>
      h('button', { class: `w-dash-tab ${tab.id === activeTab ? 'active' : ''}`, type: 'button', text: tab.label, onclick: () => actions.navigate?.(tab.id, selectedArtifact) }),
    ),
  );

  const content = h('main', { class: 'w-dash-content' });

  if (activeTab === 'overview') {
    const laneCards = snapshot.lanes.map((lane) =>
      h(
        'div',
        { class: 'w-lane' },
        h('div', { class: 'w-lane-head' }, h('span', { class: 'w-lane-icon', text: lane.icon }), h('strong', { text: lane.label }), h('span', { class: 'w-lane-total', text: `${lane.counts.verified}/${lane.total}` })),
        h(
          'div',
          { class: 'w-lane-bar' },
          ['verified', 'completed', 'active', 'queued', 'blocked'].map((status) =>
            lane.counts[status] ? h('i', { class: `w-lane-seg ${status}`, style: { flex: String(lane.counts[status]) }, title: `${lane.counts[status]} ${status}` }) : null,
          ),
        ),
        h(
          'div',
          { class: 'w-lane-counts' },
          ['verified', 'completed', 'active', 'queued', 'blocked'].map((status) =>
            h('span', { class: `w-count ${status}` }, h('b', { text: String(lane.counts[status] || 0) }), h('em', { text: status })),
          ),
        ),
      ),
    );

    content.append(
      h(
        'section',
        { class: 'w-readiness' },
        h(
          'div',
          { class: 'w-readiness-score' },
          h('span', { class: 'w-kicker', text: 'BUILD READINESS' }),
          h('strong', { text: `${snapshot.readiness.score}%` }),
          h('div', { class: 'w-bar' }, h('i', { style: { width: `${snapshot.readiness.score}%` } })),
          h('p', { text: snapshot.readiness.summary }),
        ),
        h(
          'div',
          { class: 'w-readiness-counts' },
          ['verified', 'completed', 'active', 'queued', 'blocked'].map((status) =>
            h('div', { class: `w-bigcount ${status}` }, h('strong', { text: String(snapshot.counts[status] || 0) }), h('span', { text: statusLabel[status] })),
          ),
        ),
        h(
          'div',
          { class: 'w-blockers' },
          h('h3', { text: 'Release blockers' }),
          snapshot.blockers.length
            ? h('ul', {}, snapshot.blockers.slice(0, 8).map((blocker) => h('li', { text: blocker })))
            : h('p', { class: 'w-fineprint', text: 'No tracked blockers. Human and device acceptance are still tracked as tasks.' }),
        ),
      ),
      h(
        'section',
        { class: 'w-panel' },
        h('div', { class: 'w-panel-head' }, h('h2', { text: 'Pipeline' }), h('span', { class: 'w-fineprint', text: `${snapshot.pipeline.complete}/${snapshot.pipeline.total} stages · ${snapshot.pipeline.gates.approved}/${snapshot.pipeline.gates.total} gates approved` })),
        h('div', { class: 'w-bar big' }, h('i', { style: { width: `${snapshot.pipeline.percent}%` } })),
        h(
          'div',
          { class: 'w-stage-strip' },
          snapshot.pipeline.stages.map((stage) =>
            h('span', {
              class: `w-stage-dot ${stage.status} ${stage.gateApproved ? 'approved' : ''}`,
              title: `${stage.index}. ${stage.title} — ${statusLabel[stage.status] || stage.status}${stage.gate ? ` · gate ${stage.gateApproved ? 'approved' : 'open'}` : ''}`,
            }),
          ),
        ),
      ),
      h('section', { class: 'w-panel' }, h('div', { class: 'w-panel-head' }, h('h2', { text: 'Production lanes' }), h('span', { class: 'w-fineprint', text: `${snapshot.total} tracked tasks` })), h('div', { class: 'w-lanes' }, laneCards)),
      h(
        'section',
        { class: 'w-panel' },
        h('div', { class: 'w-panel-head' }, h('h2', { text: 'Approval gates' }), h('span', { class: 'w-fineprint', text: 'Major creative decisions require a human signature.' })),
        h(
          'div',
          { class: 'w-gate-list' },
          gates.map((gate) =>
            h(
              'div',
              { class: `w-gate ${gate.approved ? 'approved' : 'open'}` },
              h('div', {}, h('strong', { text: GATE_LABELS[gate.id] || gate.id }), h('span', { class: 'w-fineprint', text: `${gate.stageTitle}${gate.by ? ` · ${gate.by}` : ''}` })),
              h('div', { class: 'w-gate-actions' },
                gate.approved
                  ? h('button', { class: 'w-btn small', type: 'button', text: 'Withdraw', onclick: () => actions.withdraw?.(gate.id) })
                  : h('button', { class: 'w-btn small primary', type: 'button', text: 'Approve', onclick: () => actions.approve?.(gate.id) }),
              ),
            ),
          ),
        ),
      ),
      h(
        'section',
        { class: 'w-panel' },
        h('div', { class: 'w-panel-head' }, h('h2', { text: 'Recent production history' })),
        h(
          'ul',
          { class: 'w-history' },
          productionHistory(project, 12).map((entry) =>
            h('li', {}, h('span', { class: 'w-history-time', text: new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }), h('span', { text: entry.message })),
          ),
        ),
      ),
    );
  }

  if (activeTab === 'pipeline') {
    content.appendChild(
      h(
        'section',
        { class: 'w-panel' },
        h('div', { class: 'w-panel-head' }, h('h2', { text: 'Sixteen-stage story pipeline' }), h('span', { class: 'w-fineprint', text: 'A stage cannot run until its dependencies are complete and their gates are approved.' })),
        h(
          'div',
          { class: 'w-pipeline' },
          snapshot.pipeline.stages.map((stage) => {
            const artifact = project.production.artifacts[stage.id];
            const gate = stage.gate ? project.production.gates[stage.gate] : null;
            return h(
              'article',
              { class: `w-stage ${stage.status} ${stage.stale ? 'stale' : ''}` },
              h(
                'div',
                { class: 'w-stage-main' },
                h('span', { class: 'w-stage-index', text: String(stage.index).padStart(2, '0') }),
                h(
                  'div',
                  { class: 'w-stage-copy' },
                  h('strong', { text: stage.title }),
                  h('span', { class: 'w-fineprint', text: `${stage.departmentId.replace(/-/g, ' ')} · ${stage.output}` }),
                  artifact ? h('p', { class: 'w-stage-summary', text: artifact.summary }) : h('p', { class: 'w-stage-summary muted', text: stage.reason || 'Not generated yet.' }),
                  stage.stale ? h('span', { class: 'w-tag warn', text: 'Upstream revision — regenerate' }) : null,
                ),
                h('div', { class: 'w-stage-side' },
                  chip(statusLabel[stage.status] || stage.status, stage.status),
                  gate ? chip(gate.approved ? 'Gate approved' : 'Gate open', gate.approved ? 'good' : 'warn') : null,
                ),
              ),
              h(
                'div',
                { class: 'w-stage-actions' },
                stage.status === 'ready' || stage.status === 'complete'
                  ? h('button', {
                      class: 'w-btn small primary',
                      type: 'button',
                      text: stage.status === 'complete' ? 'Regenerate' : 'Run stage',
                      onclick: () => actions.runStage?.(stage.id),
                    })
                  : null,
                stage.status === 'blocked' && stage.gate
                  ? h('button', { class: 'w-btn small', type: 'button', text: 'Approve blocking gate', onclick: () => actions.approve?.(stage.gate) })
                  : null,
                stage.gate && stage.status === 'complete' && !gate?.approved
                  ? h('button', { class: 'w-btn small accent', type: 'button', text: 'Approve gate', onclick: () => actions.approve?.(stage.gate) })
                  : null,
                stage.gate && gate?.approved
                  ? h('button', { class: 'w-btn small', type: 'button', text: 'Withdraw gate', onclick: () => actions.withdraw?.(stage.gate) })
                  : null,
                stage.status === 'complete'
                  ? h('button', {
                      class: 'w-btn small',
                      type: 'button',
                      text: 'Request revision',
                      onclick: async () => {
                        const notes = await gamePrompt('Revision notes for the department:', 'Tighten the dialogue and keep the ordering.');
                        if (notes !== null) actions.revise?.(stage.id, notes);
                      },
                    })
                  : null,
                aiStatus?.ready && aiStatus.provider !== 'local'
                  ? h('button', { class: 'w-btn small ghost', type: 'button', text: 'Refine with AI', onclick: () => actions.refine?.(stage.id) })
                  : null,
                artifact
                  ? h('button', { class: 'w-btn small ghost', type: 'button', text: 'Open deliverable', onclick: () => actions.navigate?.('deliverables', stage.id) })
                  : null,
              ),
            );
          }),
        ),
      ),
    );
  }

  if (activeTab === 'departments') {
    content.appendChild(
      h(
        'section',
        { class: 'w-panel' },
        h('div', { class: 'w-panel-head' }, h('h2', { text: 'AI Director Department' }), h('span', { class: 'w-fineprint', text: `${departments.length} departments with mandates, inputs, outputs, review criteria, gates and history.` })),
        h(
          'div',
          { class: 'w-departments' },
          departments.map((department) =>
            h(
              'article',
              { class: 'w-department' },
              h(
                'div',
                { class: 'w-department-head' },
                h('span', { class: 'w-department-icon', text: department.icon }),
                h('div', {}, h('strong', { text: department.title }), h('span', { class: 'w-fineprint', text: `${department.stages.length} stage${department.stages.length === 1 ? '' : 's'} · ${department.revisions} revision${department.revisions === 1 ? '' : 's'}` })),
                h('span', { class: `w-tag ${department.status}` }, department.status),
              ),
              h('p', { class: 'w-department-mandate', text: department.mandate }),
              h(
                'div',
                { class: 'w-department-grid' },
                h('div', {}, h('h4', { text: 'Responsibilities' }), h('ul', {}, department.responsibilities.map((item) => h('li', { text: item })))),
                h('div', {}, h('h4', { text: 'Inputs' }), h('ul', {}, department.inputs.map((item) => h('li', { text: item }))), h('h4', { text: 'Outputs' }), h('ul', {}, department.outputs.map((item) => h('li', { text: item })))),
                h('div', {}, h('h4', { text: 'Review criteria' }), h('ul', {}, department.reviewCriteria.map((item) => h('li', { text: item }))), h('h4', { text: 'Gate' }), h('p', { class: 'w-fineprint', text: department.stages.find((stage) => stage.gate)?.gate ? `${GATE_LABELS[department.stages.find((stage) => stage.gate).gate]} · ${department.gateApproved ? 'approved' : 'open'}` : 'No gate owned.' })),
              ),
              department.stages.length
                ? h('div', { class: 'w-department-stages' }, department.stages.map((stage) => h('span', { class: `w-chip-status ${stage.status.status}`, text: `${stage.title}: ${statusLabel[stage.status.status] || stage.status.status}` })))
                : null,
              department.history.length
                ? h('details', { class: 'w-history-details' }, h('summary', { text: 'Production history' }), h('ul', {}, department.history.map((entry) => h('li', { text: `${new Date(entry.at).toLocaleString()} — ${entry.message}` }))))
                : h('p', { class: 'w-fineprint', text: 'No production history yet.' }),
            ),
          ),
        ),
      ),
    );
  }

  if (activeTab === 'deliverables') {
    const list = [...STAGES].sort((a, b) => a.index - b.index);
    const artifact = project.production.artifacts[selectedArtifact];
    content.appendChild(
      h(
        'section',
        { class: 'w-deliverables' },
        h(
          'aside',
          { class: 'w-deliverable-list' },
          list.map((stage) => {
            const exists = !!project.production.artifacts[stage.id];
            return h(
              'button',
              {
                type: 'button',
                class: `w-deliverable-item ${stage.id === selectedArtifact ? 'active' : ''} ${exists ? '' : 'missing'}`,
                onclick: () => actions.navigate?.('deliverables', stage.id),
              },
              h('span', { class: 'w-deliverable-index', text: String(stage.index).padStart(2, '0') }),
              h('span', { text: stage.output }),
              exists ? h('span', { class: 'w-deliverable-check', text: '●' }) : null,
            );
          }),
        ),
        h(
          'div',
          { class: 'w-deliverable-view' },
          artifact
            ? h(
                'div',
                { class: 'w-deliverable-doc' },
                h(
                  'div',
                  { class: 'w-deliverable-head' },
                  h('div', {}, h('span', { class: 'w-kicker', text: `STAGE ${STAGES.find((stage) => stage.id === selectedArtifact).index} · ${artifact.departmentId.replace(/-/g, ' ')}` }), h('h2', { text: artifact.title }), h('p', { class: 'w-fineprint', text: `Revision ${artifact.revision} · ${artifact.generatedBy} · ${new Date(artifact.createdAt).toLocaleString()}${artifact.approved ? ' · approved' : ''}` })),
                  h(
                    'div',
                    { class: 'w-deliverable-actions' },
                    h('button', { class: 'w-btn small', type: 'button', text: 'Copy', onclick: () => actions.copy?.(artifactToText(artifact)) }),
                    h('button', { class: 'w-btn small', type: 'button', text: 'Download JSON', onclick: () => actions.download?.(artifact) }),
                  ),
                ),
                h('p', { class: 'w-deliverable-summary', text: artifact.summary }),
                artifact.content?.text
                  ? h('pre', { class: 'w-script', text: artifact.content.text })
                  : h('pre', { class: 'w-json', text: JSON.stringify(artifact.content, null, 2) }),
              )
            : h('div', { class: 'w-empty' }, h('h3', { text: 'Not generated' }), h('p', { text: 'Run this stage from the pipeline to generate its deliverable.' })),
        ),
      ),
    );
  }

  if (activeTab === 'boards') {
    const animatic = buildAnimatic(SCENES.filter((scene) => panelsForScene(scene.id).length));
    content.appendChild(
      h(
        'section',
        { class: 'w-panel' },
        h('div', { class: 'w-panel-head' }, h('h2', { text: 'Opening storyboards' }), h('span', { class: 'w-fineprint', text: `${animatic.sceneCount} boards · ${animatic.totalDuration}s animatic · generated from the approved screenplay` })),
        SCENES.filter((scene) => panelsForScene(scene.id).length).map((scene) => {
          const panels = panelsForScene(scene.id);
          const list = buildShotList(panels);
          return h(
            'div',
            { class: 'w-board-scene' },
            h('div', { class: 'w-board-head' }, h('div', {}, h('strong', { text: scene.slug }), h('span', { class: 'w-fineprint', text: `${panels.length} panels · ${list.totalDuration}s · ${scene.synopsis}` }))),
            h('div', { class: 'w-board-grid' }, panels.map((panel) => h(
              'figure',
              { class: 'w-board' },
              h('div', { class: 'w-board-art', html: shotSvg(panel) }),
              h('figcaption', {}, h('strong', { text: `${String(panel.shotNumber).padStart(2, '0')} · ${panel.framing} ${panel.lens}` }), h('span', { text: panel.camera }), panel.dialogue?.[0] ? h('em', { text: `“${panel.dialogue[0]}”` }) : null),
            ))),
            h(
              'details',
              { class: 'w-shotlist' },
              h('summary', { text: 'Shot list and camera directions' }),
              h(
                'table',
                {},
                h('thead', {}, h('tr', {}, ['#', 'Framing', 'Lens', 'Camera', 'Blocking', 'Time', 'Cut'].map((label) => h('th', { text: label })))),
                h('tbody', {}, list.shots.map((shot) => h('tr', {}, h('td', { text: String(shot.shotNumber).padStart(2, '0') }), h('td', { text: shot.framing }), h('td', { text: shot.lens }), h('td', { text: shot.camera }), h('td', { text: shot.blocking }), h('td', { text: `${shot.start}–${shot.end}s` }), h('td', { text: shot.transition })))),
              ),
            ),
          );
        }),
      ),
    );
  }

  if (activeTab === 'tasks') {
    content.appendChild(
      h(
        'section',
        { class: 'w-panel' },
        h('div', { class: 'w-panel-head' }, h('h2', { text: 'Task board' }), h('span', { class: 'w-fineprint', text: `${snapshot.total} tasks · statuses are derived from the pipeline where a task is stage-linked.` })),
        h(
          'div',
          { class: 'w-task-grid' },
          LANES.map((lane) => {
            const laneTasks = snapshot.tasks.filter((task) => task.lane === lane.id);
            return h(
              'div',
              { class: 'w-task-lane' },
              h('div', { class: 'w-task-lane-head' }, h('strong', { text: `${lane.icon} ${lane.label}` }), h('span', { text: String(laneTasks.length) })),
              laneTasks.map((task) =>
                h(
                  'article',
                  { class: `w-task ${task.status}` },
                  h('div', { class: 'w-task-top' }, h('span', { class: 'w-task-title', text: task.title }), h('span', { class: `w-tag ${task.status}`, text: statusLabel[task.status] || task.status })),
                  h('p', { text: task.detail }),
                  h('span', { class: 'w-task-dept', text: task.departmentId.replace(/-/g, ' ') }),
                ),
              ),
            );
          }),
        ),
      ),
    );
  }

  screen.append(header, tabs, content);
  root.appendChild(screen);

  return {
    selectArtifact(stageId) {
      selectedArtifact = stageId;
    },
  };
}

export { CHARACTERS };
