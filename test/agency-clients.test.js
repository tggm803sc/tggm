import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CLIENTS_STORAGE_KEY,
  approveQuote,
  authorize,
  clientProgress,
  completeOnboarding,
  createClient,
  createClientRegistry,
  createChangeRequest,
  createEstimate,
  createInvoice,
  createQuote,
  decideChangeRequest,
  loadClients,
  openTicket,
  prepareExternalAction,
  recordDelivery,
  resetClients,
  saveClients,
  setInvoiceStatus,
  setRequirements,
  updateIntake,
  updateMilestone,
  updateTicket,
  addMilestone,
  validateClientRegistry,
} from '../src/agency/clients.js';
import { createAgency, createProject, runProject } from '../src/agency/workflow.js';
import { loadAgency, saveAgency } from '../src/agency/store.js';

const BRIEF =
  'Deliver the Crown Records launch kit for Meridian. It must include a scope, working files, tests and a handover guide. Keep every claim demonstrable and leave no placeholder text.';

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

function newClient(registry = createClientRegistry(), extra = {}) {
  const created = createClient(registry, { name: 'Crown Records', company: 'Crown', email: 'ops@crown.example', source: 'referral', ...extra });
  assert.equal(created.ok, true, created.message);
  return { registry, client: created.client };
}

function deliveredProject(state, id = 'proj-client-delivery') {
  const created = createProject(state, { id, name: 'Crown launch kit', brief: BRIEF, kind: 'web', client: 'Crown Records' });
  assert.equal(created.ok, true, created.message);
  assert.equal(runProject(state, id).ok, true);
  return created.project;
}

// ------------------------------------------------------------- intake ---

test('client intake and onboarding are explicit, recorded steps', () => {
  const { registry, client } = newClient();
  assert.equal(client.stage, 'intake');
  assert.equal(client.email, 'ops@crown.example');
  assert.ok(client.audit.some((entry) => entry.type === 'client-created'));
  assert.equal(completeOnboarding(registry, client.id).ok, false, 'onboarding needs a checklist');

  const intake = updateIntake(registry, client.id, {
    source: 'Referral from Studio 808',
    notes: 'Needs a launch kit for two artists.',
    checklist: ['signed scope', 'brand assets received', 'kickoff booked'],
    owner: 'Producer',
  });
  assert.equal(intake.ok, true);
  assert.equal(client.intake.checklist.length, 3);

  const onboarded = completeOnboarding(registry, client.id, { actor: 'Producer' });
  assert.equal(onboarded.ok, true, onboarded.message);
  assert.equal(client.stage, 'requirements');
  assert.ok(client.intake.completedAt);
  assert.ok(client.audit.some((entry) => entry.type === 'onboarding-complete'));
  assert.equal(client.email, 'ops@crown.example', 'the address is a record; nothing was sent');
});

test('client records are isolated and duplicate names are refused', () => {
  const registry = createClientRegistry();
  newClient(registry);
  const duplicate = createClient(registry, { name: 'Crown Records', company: 'Crown' });
  assert.equal(duplicate.ok, false);
  assert.equal(createClient(registry, { name: 'A' }).ok, false);
  assert.equal(createClientRegistry().clients.length, 0);
});

// ---------------------------------------------- requirements and estimates ---

test('requirements, estimates and quotes carry real, checkable numbers', () => {
  const { registry, client } = newClient();
  setRequirements(registry, client.id, {
    summary: 'A launch kit for two artists with a tested web hub.',
    scope: ['landing page', 'artist bios', 'download links'],
    nonGoals: ['no paid media'],
    acceptance: ['loads under 2 s on 3G', 'every link resolves'],
  });
  assert.equal(client.requirements.scope.length, 3);

  const estimate = createEstimate(registry, client.id, {
    currency: 'USD',
    lines: [
      { label: 'Design', quantity: 20, unitPrice: 75 },
      { label: 'Build', quantity: 30, unitPrice: 80 },
    ],
    contingencyPct: 10,
  });
  assert.equal(estimate.ok, true, estimate.message);
  const created = estimate.estimate;
  assert.equal(created.subtotal, 3900);
  assert.equal(created.contingency, 390);
  assert.equal(created.total, 4290);

  const quote = createQuote(registry, client.id, { estimateId: created.id, validUntil: '2026-12-31' });
  assert.equal(quote.ok, true);
  assert.equal(quote.quote.amount, 4290);
  assert.equal(quote.quote.status, 'draft');
  assert.equal(client.stage, 'proposal');
  assert.ok(client.audit.some((entry) => entry.type === 'quote-drafted' && /not sent/i.test(entry.message)));
});

// ------------------------------------------------------- authorization ---

test('a quote cannot be approved without explicit authorization', () => {
  const { registry, client } = newClient();
  createEstimate(registry, client.id, { lines: [{ label: 'Discovery', quantity: 1, unitPrice: 1200 }] });
  const quote = createQuote(registry, client.id).quote;

  const refused = approveQuote(registry, client.id, quote.id, { authorized: false, actor: 'Producer' });
  assert.equal(refused.ok, false);
  assert.match(refused.message, /explicit authorization/i);
  assert.equal(quote.status, 'draft');
  assert.ok(client.audit.some((entry) => entry.type === 'authorization-refused'));
  assert.equal(client.authorizations.length, 0);

  const noActor = approveQuote(registry, client.id, quote.id, { authorized: true, actor: '' });
  assert.equal(noActor.ok, false);
  assert.match(noActor.message, /named actor/i);

  const approved = approveQuote(registry, client.id, quote.id, { authorized: true, actor: 'Producer', note: 'Verbal approval on the call.' });
  assert.equal(approved.ok, true, approved.message);
  assert.equal(quote.status, 'approved');
  assert.equal(client.stage, 'approved');
  assert.equal(client.authorizations.length, 1);
  assert.equal(client.authorizations[0].action, 'approve-quote');
  assert.equal(client.authorizations[0].actor, 'Producer');
  assert.equal(client.authorizations[0].externalEffect, 'none');
  assert.equal(client.approvals[0].kind, 'quote');
  assert.equal(approveQuote(registry, client.id, quote.id, { authorized: true, actor: 'Producer' }).ok, false, 'a quote is approved once');
});

test('change requests need authorization to approve but not to decline', () => {
  const { registry, client } = newClient();
  const change = createChangeRequest(registry, client.id, {
    title: 'Add a second artist page',
    detail: 'The second artist needs the same layout.',
    impact: { hours: 6, cost: 450 },
    requestedBy: 'Crown Records',
  });
  assert.equal(change.ok, true);
  assert.equal(change.request.status, 'proposed');
  assert.equal(client.changeRequests.length, 1);

  assert.equal(decideChangeRequest(registry, client.id, change.request.id, { decision: 'approved', authorized: false, actor: 'Producer' }).ok, false);
  assert.equal(change.request.status, 'proposed');
  const approved = decideChangeRequest(registry, client.id, change.request.id, { decision: 'approved', authorized: true, actor: 'Producer', note: 'Budget approved.' });
  assert.equal(approved.ok, true, approved.message);
  assert.equal(change.request.status, 'approved');
  assert.equal(approved.request.authorizationId, client.authorizations[0].id);

  const declinedChange = createChangeRequest(registry, client.id, { title: 'Add a billboard' }).request;
  const declined = decideChangeRequest(registry, client.id, declinedChange.id, { decision: 'declined', actor: 'Producer' });
  assert.equal(declined.ok, true);
  assert.equal(declinedChange.status, 'declined');
  assert.equal(client.authorizations.length, 1, 'declining costs nothing and needs no financial authorization');
});

test('an unknown or non-financial action cannot be authorized', () => {
  const { registry, client } = newClient();
  const unknown = authorize(registry, client.id, { action: 'wire-transfer', authorized: true, actor: 'Producer' });
  assert.equal(unknown.ok, false);
  assert.match(unknown.message, /Unknown authorized action/);
  assert.equal(authorize(registry, 'client-missing', { action: 'contact-client', authorized: true, actor: 'Producer' }).ok, false);
});

// ---------------------------------------------------- invoices and progress ---

test('invoices are records with authorization gates and no charge', () => {
  const { registry, client } = newClient();
  const invoice = createInvoice(registry, client.id, { amount: 2500, currency: 'USD', dueDate: '2026-12-15', notes: 'First milestone.' });
  assert.equal(invoice.ok, true, invoice.message);
  assert.equal(invoice.invoice.number, 'INV-0001');
  assert.equal(invoice.invoice.status, 'draft');
  assert.equal(invoice.invoice.amount, 2500);

  assert.equal(setInvoiceStatus(registry, client.id, invoice.invoice.id, 'paid', { authorized: true, actor: 'Producer' }).ok, false, 'draft cannot jump to paid');
  assert.equal(setInvoiceStatus(registry, client.id, invoice.invoice.id, 'sent', { authorized: false, actor: 'Producer' }).ok, false);
  assert.equal(invoice.invoice.status, 'draft');

  const sent = setInvoiceStatus(registry, client.id, invoice.invoice.id, 'sent', { authorized: true, actor: 'Producer' });
  assert.equal(sent.ok, true, sent.message);
  assert.equal(invoice.invoice.status, 'sent');
  assert.ok(invoice.invoice.sentAt);

  const paid = setInvoiceStatus(registry, client.id, invoice.invoice.id, 'paid', { authorized: true, actor: 'Producer' });
  assert.equal(paid.ok, true, paid.message);
  assert.equal(invoice.invoice.status, 'paid');
  assert.ok(invoice.invoice.paidAt);
  assert.ok(client.audit.some((entry) => entry.type === 'invoice-paid' && /no payment was captured/i.test(entry.message)));
  assert.equal(client.invoices[0].authorizationId, client.authorizations[client.authorizations.length - 1].id);

  const second = createInvoice(registry, client.id, { amount: 1200 });
  assert.equal(second.invoice.number, 'INV-0002');
  assert.equal(createInvoice(registry, client.id, { amount: 0 }).ok, false);

  assert.equal(clientProgress(client).paid, 2500);
  assert.equal(clientProgress(client).outstanding, 0);
});

test('milestones drive progress without inventing completion', () => {
  const { registry, client } = newClient();
  const first = addMilestone(registry, client.id, { title: 'Design approved', dueDate: '2026-11-30', amount: 1500 }).milestone;
  const second = addMilestone(registry, client.id, { title: 'Build delivered', dueDate: '2026-12-20' }).milestone;
  assert.equal(clientProgress(client).percent, 0);
  assert.equal(updateMilestone(registry, client.id, first.id, { status: 'complete', notes: 'Signed off.' }).ok, true);
  assert.equal(clientProgress(client).percent, 50);
  assert.equal(updateMilestone(registry, client.id, second.id, { status: 'blocked' }).ok, true);
  assert.equal(clientProgress(client).percent, 50);
  assert.equal(clientProgress(client).milestones, 2);
  assert.equal(updateMilestone(registry, client.id, second.id, { status: 'nonsense' }).ok, false);
});

// ------------------------------------------ delivery, handoff and support ---

test('a delivery record needs a real delivered project and authorization', () => {
  const project = deliveredProject(createAgency());
  const { registry, client } = clientForProject(project);

  const refused = recordDelivery(registry, client.id, { project, actor: 'Producer', authorized: false });
  assert.equal(refused.ok, false);
  assert.equal(client.deliveries.length, 0);

  const recorded = recordDelivery(registry, client.id, { project, actor: 'Producer', authorized: true, notes: 'Handover call booked.' });
  assert.equal(recorded.ok, true, recorded.message);
  assert.equal(recorded.delivery.projectId, project.id);
  assert.equal(recorded.delivery.version, project.delivery.version);
  assert.equal(recorded.delivery.artifacts, project.integration.artifacts.length);
  assert.ok(recorded.delivery.rollback.includes(project.namespace));
  assert.equal(client.stage, 'delivery');
  assert.equal(client.authorizations[0].action, 'handoff-delivery');

  const missing = recordDelivery(registry, client.id, { project: null, authorized: true, actor: 'Producer' });
  assert.equal(missing.ok, false);
  assert.match(missing.message, /actually been delivered/i);
});

test('a client linked to one project refuses another project delivery', () => {
  const firstState = createAgency();
  const first = deliveredProject(firstState, 'proj-client-one');
  const { registry, client } = clientForProject(first);
  const second = deliveredProject(createAgency(), 'proj-client-two');
  const refused = recordDelivery(registry, client.id, { project: second, authorized: true, actor: 'Producer' });
  assert.equal(refused.ok, false);
  assert.match(refused.message, /linked to/i);
});

test('support tickets move through their real lifecycle', () => {
  const { registry, client } = newClient();
  const ticket = openTicket(registry, client.id, { subject: 'Broken download link', detail: 'The second artist page 404s.', priority: 'high' }).ticket;
  assert.equal(ticket.status, 'open');
  assert.equal(ticket.priority, 'high');
  assert.equal(updateTicket(registry, client.id, ticket.id, { status: 'in-progress', notes: 'Reproduced on Chrome.' }).ok, true);
  assert.equal(clientProgress(client).ticketsOpen, 1);
  assert.equal(updateTicket(registry, client.id, ticket.id, { status: 'resolved' }).ok, true);
  assert.ok(ticket.resolvedAt);
  assert.equal(clientProgress(client).ticketsOpen, 0);
  assert.equal(updateTicket(registry, client.id, ticket.id, { status: 'bogus' }).ok, false);
  assert.equal(openTicket(registry, client.id, { subject: '' }).ok, false);
});

test('an external contact action is recorded but honestly not performed', () => {
  const { registry, client } = newClient();
  const refused = prepareExternalAction(registry, client.id, { action: 'contact-client', actor: 'Producer', authorized: false });
  assert.equal(refused.ok, false);
  const prepared = prepareExternalAction(registry, client.id, { action: 'contact-client', actor: 'Producer', authorized: true, note: 'Send the kickoff note.' });
  assert.equal(prepared.ok, true, prepared.message);
  assert.equal(prepared.performed, false);
  assert.match(prepared.message, /nothing was sent/i);
  assert.ok(client.audit.some((entry) => entry.type === 'external-action-prepared'));
  assert.equal(client.authorizations[0].externalEffect, 'none');
});

function clientForProject(project) {
  const registry = createClientRegistry();
  const created = createClient(registry, { name: `Crown ${project.id}`, company: 'Crown', projectId: project.id });
  assert.equal(created.ok, true, created.message);
  return { registry, client: created.client };
}

// ----------------------------------------------------------- persistence ---

test('client records persist in their own key and never touch the agency store', () => {
  const storage = memoryStorage();
  const { registry, client } = newClient();
  setRequirements(registry, client.id, { summary: 'Scope', scope: ['one'], nonGoals: [], acceptance: ['works'] });
  addMilestone(registry, client.id, { title: 'Kickoff' });
  createInvoice(registry, client.id, { amount: 500 });
  assert.equal(saveClients(registry, storage).ok, true);
  assert.ok(storage.getItem(CLIENTS_STORAGE_KEY));
  assert.equal(storage.getItem('tgg-agency:hq:v1'), null, 'client records never write agency state');
  assert.equal(storage.getItem('tgg-world:saves:v1'), null);

  const agency = createAgency();
  saveAgency(agency, storage);
  assert.ok(storage.getItem('tgg-agency:hq:v1'));
  assert.equal(JSON.parse(storage.getItem('tgg-agency:hq:v1')).clients, undefined, 'agency state has no client blob');
  assert.equal(loadAgency(storage).ok, true);
  assert.equal(loadClients(storage).ok, true, 'client records survive alongside the agency');

  const loaded = loadClients(storage);
  const reloaded = loaded.registry.clients[0];
  assert.equal(reloaded.name, 'Crown Records');
  assert.equal(reloaded.milestones.length, 1);
  assert.equal(reloaded.invoices.length, 1);
  assert.ok(reloaded.audit.length >= 4);
  assert.deepEqual(validateClientRegistry(loaded.registry).errors, []);

  storage.setItem(CLIENTS_STORAGE_KEY, '{ broken');
  const corrupt = loadClients(storage);
  assert.equal(corrupt.ok, false);
  assert.equal(corrupt.corrupt, true);
  assert.equal(corrupt.registry.clients.length, 0);

  const foreign = createClientRegistry();
  foreign.version = 99;
  assert.equal(validateClientRegistry(foreign).ok, false);
  assert.equal(resetClients(storage).clients.length, 0);
});
