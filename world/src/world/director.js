/**
 * AI Director Department engine.
 *
 * Assigns stage work to departments, runs the local generators, records
 * production history, enforces approval gates and supports revision. When an
 * external AI provider is configured it may refine a stage; a provider failure
 * is surfaced and the stage is left untouched rather than filled with pretend
 * output.
 */
import { STAGES, STAGE_BY_ID, GATE_LABELS, stageStatus, generateStageContent, nextRunnableStage } from './pipeline.js';
import { departmentById, DEPARTMENTS } from './departments.js';
import { touchProject } from './schema.js';

const HISTORY_LIMIT = 240;

function record(project, entry, now = Date.now()) {
  const production = project.production;
  production.history.push({ at: now, ...entry });
  if (production.history.length > HISTORY_LIMIT) production.history.splice(0, production.history.length - HISTORY_LIMIT);
  const department = entry.departmentId ? production.departments[entry.departmentId] : null;
  if (department) {
    department.history.push({ at: now, ...entry });
    if (department.history.length > 80) department.history.splice(0, department.history.length - 80);
  }
  touchProject(project, now);
}

function setDepartmentStatus(project, departmentId, status, task = null) {
  const department = project.production.departments[departmentId];
  if (!department) return;
  department.status = status;
  if (task !== null) department.assignedTask = task;
}

function downstreamOf(stageId) {
  const result = new Set();
  const visit = (id) => {
    STAGES.forEach((stage) => {
      if (stage.requires.includes(id) && !result.has(stage.id)) {
        result.add(stage.id);
        visit(stage.id);
      }
    });
  };
  visit(stageId);
  return result;
}

export function runStage(project, stageId, { now = Date.now(), force = false, actor = 'Director desk' } = {}) {
  const stage = STAGE_BY_ID[stageId];
  if (!stage) return { ok: false, message: `Unknown stage ${stageId}.` };
  const status = stageStatus(project, stageId);
  const state = project.production.pipeline[stageId];
  const revisionRerun = status.status === 'complete' && (state.stale || force);
  if (status.status === 'complete' && !revisionRerun) {
    return { ok: false, message: 'This stage is already complete. Request a revision to run it again.' };
  }
  if (status.status === 'blocked') {
    state.status = 'blocked';
    state.error = status.reason;
    record(project, { type: 'stage-blocked', stageId, departmentId: stage.departmentId, message: status.reason, actor }, now);
    return { ok: false, message: status.reason, gate: status.gate || null };
  }
  if (status.status !== 'ready' && !revisionRerun) {
    return { ok: false, message: status.reason || 'Stage is not ready.' };
  }

  state.status = 'active';
  state.error = null;
  state.stale = false;
  setDepartmentStatus(project, stage.departmentId, 'active', stage.output);
  const generated = generateStageContent(project, stageId);
  if (!generated.ok) {
    state.status = 'blocked';
    state.error = generated.message;
    state.attempts = (state.attempts || 0) + 1;
    setDepartmentStatus(project, stage.departmentId, 'blocked', stage.output);
    record(project, { type: 'stage-failed', stageId, departmentId: stage.departmentId, message: generated.message, actor }, now);
    return { ok: false, message: generated.message };
  }

  const previous = project.production.artifacts[stageId];
  const revision = previous ? previous.revision + (revisionRerun ? 1 : 0) : 1;
  const artifact = {
    id: `artifact-${stageId}`,
    stageId,
    title: stage.output,
    departmentId: stage.departmentId,
    revision: Math.max(1, revision),
    generatedBy: 'local-engine',
    reviewed: false,
    approved: false,
    summary: generated.summary,
    content: generated.content,
    createdAt: now,
    previousSummary: previous?.summary || null,
  };
  project.production.artifacts[stageId] = artifact;
  state.status = 'complete';
  state.error = null;
  state.attempts = (state.attempts || 0) + 1;
  state.lastRun = now;
  state.stale = false;
  state.revision = artifact.revision;
  const department = project.production.departments[stage.departmentId];
  if (department) {
    department.completedStages = Array.from(new Set([...department.completedStages, stageId]));
    if (previous) department.revisions += 1;
    setDepartmentStatus(project, stage.departmentId, stage.gate ? 'review' : 'idle', null);
  }
  record(
    project,
    {
      type: 'stage-complete',
      stageId,
      departmentId: stage.departmentId,
      message: `${stage.output} generated (${generated.summary})${revisionRerun ? ' — revised' : ''}.`,
      actor,
      revision: artifact.revision,
    },
    now,
  );
  return { ok: true, artifact, message: `${stage.output} generated.` };
}

export function approveGate(project, gateId, { by = 'Producer', notes = '', now = Date.now() } = {}) {
  const gate = project.production.gates[gateId];
  if (!gate) return { ok: false, message: `Unknown gate ${gateId}.` };
  const stage = STAGES.find((entry) => entry.gate === gateId);
  if (!stage) return { ok: false, message: 'Gate is not attached to a stage.' };
  const status = stageStatus(project, stage.id);
  if (status.status !== 'complete') {
    return { ok: false, message: `“${stage.output}” must be generated before its gate can be approved.` };
  }
  gate.approved = true;
  gate.by = by;
  gate.at = now;
  gate.notes = notes || 'Approved.';
  const artifact = project.production.artifacts[stage.id];
  if (artifact) {
    artifact.approved = true;
    artifact.reviewed = true;
  }
  const department = project.production.departments[stage.departmentId];
  if (department) {
    department.gateApproved = true;
    department.status = 'idle';
  }
  record(
    project,
    {
      type: 'gate-approved',
      stageId: stage.id,
      departmentId: stage.departmentId,
      gateId,
      message: `${GATE_LABELS[gateId] || gateId} approved by ${by}.`,
      actor: by,
      notes,
    },
    now,
  );
  return { ok: true, gate, message: `${GATE_LABELS[gateId] || gateId} approved.` };
}

export function withdrawGate(project, gateId, { by = 'Producer', notes = '', now = Date.now() } = {}) {
  const gate = project.production.gates[gateId];
  if (!gate) return { ok: false, message: `Unknown gate ${gateId}.` };
  gate.approved = false;
  gate.by = by;
  gate.at = now;
  gate.notes = notes || 'Approval withdrawn.';
  const stage = STAGES.find((entry) => entry.gate === gateId);
  if (stage) {
    const artifact = project.production.artifacts[stage.id];
    if (artifact) artifact.approved = false;
    const department = project.production.departments[stage.departmentId];
    if (department) department.gateApproved = false;
    record(project, { type: 'gate-withdrawn', stageId: stage.id, departmentId: stage.departmentId, gateId, message: `${GATE_LABELS[gateId]} withdrawn.`, actor: by }, now);
  }
  return { ok: true, message: 'Approval withdrawn. Dependent stages are blocked again.' };
}

/**
 * Re-run a completed stage with reviewer notes and mark every dependent stage
 * stale so nothing downstream is presented as fresh.
 */
export function requestRevision(project, stageId, notes = '', { now = Date.now(), actor = 'Producer' } = {}) {
  const stage = STAGE_BY_ID[stageId];
  if (!stage) return { ok: false, message: `Unknown stage ${stageId}.` };
  const status = stageStatus(project, stageId);
  if (status.status !== 'complete') return { ok: false, message: 'Only a completed stage can be revised.' };
  if (stage.gate) withdrawGate(project, stage.gate, { by: actor, notes: `Revision requested: ${notes || 'no notes'}`, now });
  const result = runStage(project, stageId, { now, force: true, actor });
  if (!result.ok) return result;
  const stale = downstreamOf(stageId);
  stale.forEach((id) => {
    const entry = project.production.pipeline[id];
    if (entry?.status === 'complete') {
      entry.stale = true;
      entry.staleReason = `${stage.output} was revised; regenerate this stage.`;
    }
  });
  const artifact = project.production.artifacts[stageId];
  if (artifact) {
    artifact.revisionNote = notes || 'Revision requested.';
    artifact.reviewed = false;
    artifact.approved = false;
  }
  record(project, { type: 'revision', stageId, departmentId: stage.departmentId, message: `Revision ${artifact?.revision || '?'}: ${notes || 'no notes'}`, actor, notes }, now);
  return { ok: true, artifact, stale: [...stale], message: `Revised ${stage.output}. ${stale.size} downstream stage(s) marked stale.` };
}

/**
 * Run every stage that is ready, stopping at the first open approval gate.
 * This is the safe automatic mode: creative gates are never bypassed.
 */
export function runReadyStages(project, { max = 6, now = Date.now(), actor = 'Director desk' } = {}) {
  const results = [];
  for (let index = 0; index < max; index += 1) {
    const next = nextRunnableStage(project);
    if (!next) break;
    const result = runStage(project, next.id, { now, actor });
    results.push({ stageId: next.id, ...result });
    if (!result.ok) break;
  }
  if (!results.length) {
    const waiting = STAGES.map((stage) => ({ stage, status: stageStatus(project, stage.id) })).find(
      (entry) => entry.status.status === 'blocked' && entry.status.gate,
    );
    return {
      ok: false,
      results,
      message: waiting?.status.gate
        ? `Waiting on approval: ${GATE_LABELS[waiting.status.gate] || waiting.status.gate}.`
        : 'No stage is ready to run.',
      gate: waiting?.status.gate || null,
    };
  }
  return { ok: true, results, message: `${results.filter((entry) => entry.ok).length} stage(s) generated.` };
}

/**
 * Founding pass: generate all sixteen deliverables and record each gate as
 * approved by the signed-off production brief. Used once, when the project is
 * created. The dashboard still allows withdrawing any gate.
 */
export function seedFoundingPass(project, { now = Date.now(), by = 'Founding brief' } = {}) {
  const results = [];
  for (const stage of STAGES) {
    const status = stageStatus(project, stage.id);
    if (status.status === 'complete') {
      if (stage.gate && !project.production.gates[stage.gate].approved) {
        approveGate(project, stage.gate, { by, notes: 'Recorded from the signed-off TGG World production brief.', now });
      }
      continue;
    }
    if (status.status === 'blocked' && status.gate) {
      approveGate(project, status.gate, { by, notes: 'Recorded from the signed-off TGG World production brief.', now });
    }
    const result = runStage(project, stage.id, { now, actor: by });
    results.push({ stageId: stage.id, ...result });
    if (!result.ok) {
      return { ok: false, results, message: `Founding pass stopped at ${stage.output}: ${result.message}`, failedStage: stage.id };
    }
    if (stage.gate) {
      approveGate(project, stage.gate, { by, notes: 'Recorded from the signed-off TGG World production brief.', now });
    }
  }
  // Every department must carry production history, including the ones whose
  // work is review or platform oversight rather than a pipeline stage.
  DEPARTMENTS.forEach((department) => {
    const state = project.production.departments[department.id];
    if (state && state.history.length === 0) {
      record(
        project,
        {
          type: 'department-briefed',
          departmentId: department.id,
          message: `${department.title} briefed on the opening chapter: ${department.mandate}`,
          actor: by,
        },
        now,
      );
    }
  });
  project.production.bootstrap = { at: now, by, stages: STAGES.length, note: 'Founding deliverables generated and gates recorded.' };
  record(project, { type: 'bootstrap', message: `Founding pass generated ${STAGES.length} deliverables; gates recorded by ${by}.`, actor: by }, now);
  return { ok: true, results, message: 'Founding pass complete: all sixteen deliverables generated.' };
}

/** Department view with its stage work and recent history. */
export function departmentSnapshot(project) {
  const stagesByDepartment = DEPARTMENTS.map((department) => {
    const stages = STAGES.filter((stage) => stage.departmentId === department.id);
    const state = project.production.departments[department.id];
    return {
      ...department,
      status: state?.status || 'idle',
      gateApproved: !!state?.gateApproved,
      revisions: state?.revisions || 0,
      completedStages: state?.completedStages || [],
      history: (state?.history || []).slice(-8).reverse(),
      stages: stages.map((stage) => ({
        id: stage.id,
        title: stage.title,
        output: stage.output,
        gate: stage.gate,
        status: stageStatus(project, stage.id),
      })),
    };
  });
  return stagesByDepartment;
}

export function productionHistory(project, limit = 30) {
  return [...(project.production.history || [])].slice(-limit).reverse();
}

/**
 * Optional AI refinement. The local generator is always computed as a
 * baseline and to validate the stage exists; the provider result replaces the
 * artifact only when it parses as an object. Failures never modify the project.
 */
export async function refineStageWithProvider(project, stageId, { completeFn, providerLabel = 'external provider', now = Date.now(), actor = 'AI refinement' } = {}) {
  const stage = STAGE_BY_ID[stageId];
  if (!stage) return { ok: false, message: `Unknown stage ${stageId}.` };
  if (typeof completeFn !== 'function') return { ok: false, message: 'No AI provider is configured.' };
  const baseline = project.production.artifacts[stageId];
  if (!baseline) return { ok: false, message: 'Generate the stage locally before refining it with AI.' };
  const prompt = [
    `You are the ${departmentById(stage.departmentId)?.title || stage.departmentId} for TGG World, an open-world entertainment career simulator.`,
    `Refine the deliverable “${stage.output}”. Keep all names, mission order and the airport-before-studio rule intact.`,
    'Return a JSON object only. Do not invent characters or locations that are not in the baseline.',
    'Baseline document:',
    JSON.stringify(baseline.content).slice(0, 12000),
  ].join('\n\n');
  try {
    const refined = await completeFn(prompt, { json: true, system: 'You are a production director. Return valid JSON only.' });
    if (!refined || typeof refined !== 'object' || Array.isArray(refined)) {
      return { ok: false, message: 'The provider returned no usable JSON. The local deliverable was kept.' };
    }
    const artifact = {
      ...baseline,
      revision: baseline.revision + 1,
      generatedBy: providerLabel,
      reviewed: false,
      approved: false,
      content: refined,
      summary: `AI-refined by ${providerLabel} — review required.`,
      createdAt: now,
      previousSummary: baseline.summary,
    };
    project.production.artifacts[stageId] = artifact;
    const entry = project.production.pipeline[stageId];
    entry.revision = artifact.revision;
    entry.stale = true;
    const department = project.production.departments[stage.departmentId];
    if (department) department.revisions += 1;
    record(project, {
      type: 'ai-refinement',
      stageId,
      departmentId: stage.departmentId,
      message: `${stage.output} refined by ${providerLabel}; human review required.`,
      actor,
    }, now);
    return { ok: true, artifact, message: `Refined by ${providerLabel}. Review before approving.` };
  } catch (error) {
    record(project, {
      type: 'ai-failed',
      stageId,
      departmentId: stage.departmentId,
      message: `${providerLabel} failed: ${error.message}. Local deliverable kept.`,
      actor,
    }, now);
    return { ok: false, message: `${providerLabel} failed: ${error.message}. The local deliverable was kept.` };
  }
}

export function gateSummary(project) {
  return STAGES.filter((stage) => stage.gate).map((stage) => ({
    id: stage.gate,
    label: GATE_LABELS[stage.gate],
    stageId: stage.id,
    stageTitle: stage.title,
    ...project.production.gates[stage.gate],
  }));
}
