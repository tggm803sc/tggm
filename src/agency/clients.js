/**
 * TGG AI Production Agency — client production operations.
 *
 * Builds on agency projects and their delivery records, but owns its own state
 * and its own storage key. A client record links to a project by id; it never
 * mutates the project or its evidence.
 *
 * Honesty rules enforced here:
 *  - every financial or external step needs an explicit authorization record
 *    naming an actor. Without it the state change is refused;
 *  - nothing is ever sent, charged, emailed or paid. Invoices are records, and
 *    `prepareExternalAction` states plainly that no integration performed it;
 *  - a delivery record can only quote a project's real delivery, not invent one.
 */

export const CLIENTS_VERSION = 1;
export const CLIENTS_STORAGE_KEY = 'tgg-agency:clients:v1';

export const CLIENT_STAGES = ['intake', 'requirements', 'proposal', 'approved', 'production', 'delivery', 'support', 'closed'];
export const INVOICE_STATUSES = ['draft', 'sent', 'paid', 'void'];
export const MILESTONE_STATUSES = ['planned', 'active', 'complete', 'blocked'];
export const TICKET_STATUSES = ['open', 'in-progress', 'resolved', 'closed'];
export const CHANGE_REQUEST_STATUSES = ['proposed', 'approved', 'declined', 'implemented'];

/** Actions that change money, scope or the client relationship. */
export const AUTHORIZED_ACTIONS = [
  'approve-quote',
  'approve-change',
  'send-invoice',
  'mark-invoice-paid',
  'handoff-delivery',
  'contact-client',
];

const nowId = () => Math.random().toString(36).slice(2, 8);
const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;
const list = (value) => (Array.isArray(value) ? value : String(value || '').split('\n').map((line) => line.trim()).filter(Boolean));

export function createClientRegistry({ now = Date.now() } = {}) {
  return { version: CLIENTS_VERSION, createdAt: now, updatedAt: now, clients: [], sequence: 0 };
}

function audit(client, entry, at = Date.now()) {
  client.audit.push({ at, ...entry });
  if (client.audit.length > 300) client.audit.splice(0, client.audit.length - 300);
}

function find(registry, clientId) {
  return (registry?.clients || []).find((client) => client.id === clientId) || null;
}

function ok(client, message, extra = {}) {
  return { ok: true, client, message, ...extra };
}

function fail(message) {
  return { ok: false, message };
}

/* ------------------------------------------------------------ authorization --- */

/**
 * Record explicit consent for a financial or external action. This is the only
 * path to those state changes, and it performs no external effect.
 */
export function authorize(registry, clientId, { action, actor = '', note = '', authorized = false, at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  if (!AUTHORIZED_ACTIONS.includes(action)) return fail(`Unknown authorized action: ${action}.`);
  if (authorized !== true) {
    audit(client, { type: 'authorization-refused', action, message: `${action} refused: explicit authorization was not given.` }, at);
    return fail(`${action} needs explicit authorization from the operator.`);
  }
  if (!String(actor || '').trim()) return fail('An authorization needs a named actor.');
  const record = { id: `auth-${client.id}-${client.authorizations.length + 1}`, action, actor: String(actor).trim(), note: String(note || ''), at, externalEffect: 'none' };
  client.authorizations.push(record);
  audit(client, { type: 'authorized', action, actor: record.actor, authorizationId: record.id, message: `${record.actor} authorized ${action}. Nothing was sent or charged by this record.` }, at);
  return { ok: true, client, authorization: record, message: `${action} authorized by ${record.actor}.` };
}

/* ------------------------------------------------------------------- intake --- */

export function createClient(registry, {
  name,
  company = '',
  email = '',
  phone = '',
  source = '',
  projectId = null,
  notes = '',
  now = Date.now(),
} = {}) {
  const clean = String(name || '').trim();
  if (clean.length < 2) return fail('A client needs a name.');
  if (registry.clients.some((client) => client.name.toLowerCase() === clean.toLowerCase() && client.company === company)) {
    return fail(`${clean} already has a client record.`);
  }
  const client = {
    id: `client-${nowId()}`,
    name: clean,
    company: String(company || '').trim(),
    email: String(email || '').trim(),
    phone: String(phone || '').trim(),
    projectId: projectId || null,
    stage: 'intake',
    intake: { source: String(source || '').trim(), notes: String(notes || '').trim(), receivedAt: now, completedAt: null, checklist: [] },
    requirements: { summary: '', scope: [], nonGoals: [], acceptance: [] },
    estimates: [],
    quotes: [],
    changeRequests: [],
    milestones: [],
    invoices: [],
    deliveries: [],
    tickets: [],
    approvals: [],
    authorizations: [],
    audit: [],
    createdAt: now,
    updatedAt: now,
  };
  registry.clients.push(client);
  registry.updatedAt = now;
  audit(client, { type: 'client-created', message: `${client.name}${client.company ? ` (${client.company})` : ''} entered intake. No message was sent.` }, now);
  return ok(client, `${client.name} created in intake.`);
}

export function updateIntake(registry, clientId, { source, notes, checklist, owner, dueDate, at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  if (source != null) client.intake.source = String(source).trim();
  if (notes != null) client.intake.notes = String(notes).trim();
  if (checklist != null) client.intake.checklist = list(checklist);
  if (owner != null) client.intake.owner = String(owner).trim();
  if (dueDate != null) client.intake.dueDate = String(dueDate).trim();
  client.updatedAt = at;
  audit(client, { type: 'intake-updated', message: `Intake updated: ${client.intake.checklist.length} onboarding item(s).` }, at);
  return ok(client, 'Intake saved.');
}

export function completeOnboarding(registry, clientId, { actor = 'Producer', at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  if (!client.intake.checklist.length) return fail('Onboarding needs at least one checklist item before it can be completed.');
  client.intake.completedAt = at;
  client.stage = 'requirements';
  client.updatedAt = at;
  audit(client, { type: 'onboarding-complete', actor, message: `${actor} completed onboarding with ${client.intake.checklist.length} item(s).` }, at);
  return ok(client, `${client.name} onboarded.`);
}

export function setStage(registry, clientId, stage, { actor = 'Producer', at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  if (!CLIENT_STAGES.includes(stage)) return fail(`Unknown client stage: ${stage}.`);
  const previous = client.stage;
  client.stage = stage;
  client.updatedAt = at;
  audit(client, { type: 'stage-changed', actor, message: `${previous} → ${stage} by ${actor}.` }, at);
  return ok(client, `${client.name} moved to ${stage}.`);
}

/* ---------------------------------------------------- requirements and scope --- */

export function setRequirements(registry, clientId, { summary, scope, nonGoals, acceptance, at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  if (summary != null) client.requirements.summary = String(summary).trim();
  if (scope != null) client.requirements.scope = list(scope);
  if (nonGoals != null) client.requirements.nonGoals = list(nonGoals);
  if (acceptance != null) client.requirements.acceptance = list(acceptance);
  client.updatedAt = at;
  if (client.stage === 'intake' && client.requirements.summary) client.stage = 'requirements';
  audit(client, { type: 'requirements-updated', message: `Requirements saved: ${client.requirements.scope.length} scope item(s), ${client.requirements.acceptance.length} acceptance check(s).` }, at);
  return ok(client, 'Requirements and scope saved.');
}

/* ------------------------------------------------- estimates and proposals --- */

export function createEstimate(registry, clientId, { currency = 'USD', lines = [], contingencyPct = 0, notes = '', at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  const priced = list(lines).map((line) => (typeof line === 'string'
    ? { label: line, quantity: 1, unitPrice: 0 }
    : { label: String(line.label || 'Line item'), quantity: Number(line.quantity) || 1, unitPrice: round2(line.unitPrice) }))
    .filter((line) => line.label);
  if (!priced.length) return fail('An estimate needs at least one line item.');
  const subtotal = round2(priced.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0));
  const contingency = round2(subtotal * (Math.max(0, Number(contingencyPct) || 0) / 100));
  const estimate = {
    id: `estimate-${client.id}-${client.estimates.length + 1}`,
    currency,
    lines: priced,
    subtotal,
    contingencyPct: Math.max(0, Number(contingencyPct) || 0),
    contingency,
    total: round2(subtotal + contingency),
    notes: String(notes || ''),
    createdAt: at,
  };
  client.estimates.push(estimate);
  client.updatedAt = at;
  audit(client, { type: 'estimate-created', message: `Estimate ${estimate.id}: ${priced.length} line(s), ${currency} ${estimate.total.toFixed(2)}.` }, at);
  return ok(client, `Estimate recorded at ${currency} ${estimate.total.toFixed(2)}.`, { estimate });
}

export function createQuote(registry, clientId, { estimateId = null, scope = [], exclusions = [], validUntil = '', notes = '', at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  const estimate = estimateId ? client.estimates.find((entry) => entry.id === estimateId) : client.estimates[client.estimates.length - 1];
  if (!estimate) return fail('A quote needs an estimate. Create the estimate first.');
  const quote = {
    id: `quote-${client.id}-${client.quotes.length + 1}`,
    estimateId: estimate.id,
    currency: estimate.currency,
    amount: estimate.total,
    scope: list(scope).length ? list(scope) : client.requirements.scope.slice(),
    exclusions: list(exclusions),
    validUntil: String(validUntil || ''),
    notes: String(notes || ''),
    status: 'draft',
    createdAt: at,
  };
  client.quotes.push(quote);
  client.stage = 'proposal';
  client.updatedAt = at;
  audit(client, { type: 'quote-drafted', message: `Quote ${quote.id} drafted for ${quote.currency} ${quote.amount.toFixed(2)}. Not sent.` }, at);
  return ok(client, `Quote drafted for ${quote.currency} ${quote.amount.toFixed(2)}. Nothing was sent.`, { quote });
}

export function approveQuote(registry, clientId, quoteId, { authorized = false, actor = '', note = '', at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  const quote = client.quotes.find((entry) => entry.id === quoteId);
  if (!quote) return fail(`Unknown quote ${quoteId}.`);
  if (quote.status !== 'draft') return fail(`Quote ${quoteId} is already ${quote.status}.`);
  const permission = authorize(registry, clientId, { action: 'approve-quote', actor, note, authorized, at });
  if (!permission.ok) return permission;
  quote.status = 'approved';
  quote.approvedAt = at;
  quote.authorizationId = permission.authorization.id;
  client.approvals.push({ id: `approval-${client.id}-${client.approvals.length + 1}`, kind: 'quote', quoteId, actor: permission.authorization.actor, at });
  client.stage = 'approved';
  client.updatedAt = at;
  audit(client, { type: 'quote-approved', actor: permission.authorization.actor, message: `Quote ${quoteId} approved by ${permission.authorization.actor}. No external confirmation was sent.` }, at);
  return ok(client, `Quote ${quoteId} approved.`, { quote, authorization: permission.authorization });
}

export function createChangeRequest(registry, clientId, { title, detail = '', impact = {}, requestedBy = '', at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  const clean = String(title || '').trim();
  if (!clean) return fail('A change request needs a title.');
  const request = {
    id: `change-${client.id}-${client.changeRequests.length + 1}`,
    title: clean,
    detail: String(detail || '').trim(),
    impact: { hours: Number(impact.hours) || 0, cost: round2(impact.cost) },
    requestedBy: String(requestedBy || '').trim(),
    status: 'proposed',
    createdAt: at,
  };
  client.changeRequests.push(request);
  client.updatedAt = at;
  audit(client, { type: 'change-requested', message: `Change request ${request.id}: ${clean}.` }, at);
  return ok(client, 'Change request recorded.', { request });
}

export function decideChangeRequest(registry, clientId, requestId, { decision = 'declined', authorized = false, actor = '', note = '', at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  const request = client.changeRequests.find((entry) => entry.id === requestId);
  if (!request) return fail(`Unknown change request ${requestId}.`);
  if (request.status !== 'proposed') return fail(`Change request ${requestId} is already ${request.status}.`);
  if (!['approved', 'declined'].includes(decision)) return fail('A change decision must be approved or declined.');
  let authorization = null;
  if (decision === 'approved') {
    const permission = authorize(registry, clientId, { action: 'approve-change', actor, note, authorized, at });
    if (!permission.ok) return permission;
    authorization = permission.authorization;
  }
  request.status = decision;
  request.decidedAt = at;
  request.decidedBy = authorization?.actor || String(actor || 'Producer');
  request.authorizationId = authorization?.id || null;
  client.updatedAt = at;
  audit(client, { type: `change-${decision}`, actor: request.decidedBy, message: `Change request ${requestId} ${decision} by ${request.decidedBy}.` }, at);
  return ok(client, `Change request ${decision}.`, { request, authorization });
}

/* ---------------------------------------------------- milestones and progress --- */

export function addMilestone(registry, clientId, { title, dueDate = '', amount = null, at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  const clean = String(title || '').trim();
  if (!clean) return fail('A milestone needs a title.');
  const milestone = {
    id: `milestone-${client.id}-${client.milestones.length + 1}`,
    title: clean,
    dueDate: String(dueDate || ''),
    amount: amount == null ? null : round2(amount),
    status: 'planned',
    notes: '',
    createdAt: at,
    updatedAt: at,
  };
  client.milestones.push(milestone);
  client.updatedAt = at;
  audit(client, { type: 'milestone-added', message: `Milestone ${milestone.id}: ${clean}.` }, at);
  return ok(client, 'Milestone added.', { milestone });
}

export function updateMilestone(registry, clientId, milestoneId, { status = null, notes = null, at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  const milestone = client.milestones.find((entry) => entry.id === milestoneId);
  if (!milestone) return fail(`Unknown milestone ${milestoneId}.`);
  if (status != null) {
    if (!MILESTONE_STATUSES.includes(status)) return fail(`Unknown milestone status: ${status}.`);
    milestone.status = status;
  }
  if (notes != null) milestone.notes = String(notes).trim();
  milestone.updatedAt = at;
  client.updatedAt = at;
  if (client.milestones.length && client.milestones.every((entry) => entry.status === 'complete') && client.stage === 'approved') client.stage = 'production';
  audit(client, { type: 'milestone-updated', message: `Milestone ${milestoneId} is ${milestone.status}.` }, at);
  return ok(client, 'Milestone updated.', { milestone });
}

export function clientProgress(client) {
  const milestones = client?.milestones || [];
  const complete = milestones.filter((entry) => entry.status === 'complete').length;
  const invoices = client?.invoices || [];
  const outstanding = round2(invoices.filter((invoice) => invoice.status === 'sent').reduce((sum, invoice) => sum + invoice.amount, 0));
  const paid = round2(invoices.filter((invoice) => invoice.status === 'paid').reduce((sum, invoice) => sum + invoice.amount, 0));
  const ticketsOpen = (client?.tickets || []).filter((ticket) => ['open', 'in-progress'].includes(ticket.status)).length;
  return {
    milestones: milestones.length,
    complete,
    percent: milestones.length ? Math.round((complete / milestones.length) * 100) : 0,
    outstanding,
    paid,
    ticketsOpen,
    approvedQuotes: (client?.quotes || []).filter((quote) => quote.status === 'approved').length,
    pendingChanges: (client?.changeRequests || []).filter((request) => request.status === 'proposed').length,
  };
}

/* ---------------------------------------------------------- invoices and pay --- */

export function createInvoice(registry, clientId, { quoteId = null, lines = [], amount = null, currency = 'USD', dueDate = '', notes = '', at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  const quote = quoteId ? client.quotes.find((entry) => entry.id === quoteId) : null;
  if (quoteId && !quote) return fail(`Unknown quote ${quoteId}.`);
  const priced = list(lines).map((line) => ({ label: String(line.label || 'Line item'), quantity: Number(line.quantity) || 1, unitPrice: round2(line.unitPrice) })).filter((line) => line.label);
  const total = priced.length ? round2(priced.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)) : round2(amount ?? quote?.amount ?? 0);
  if (total <= 0) return fail('An invoice needs a positive amount.');
  registry.sequence += 1;
  const invoice = {
    id: `invoice-${client.id}-${client.invoices.length + 1}`,
    number: `INV-${String(registry.sequence).padStart(4, '0')}`,
    quoteId: quote?.id || null,
    currency: quote?.currency || currency,
    lines: priced,
    amount: total,
    dueDate: String(dueDate || ''),
    notes: String(notes || ''),
    status: 'draft',
    createdAt: at,
    sentAt: null,
    paidAt: null,
  };
  client.invoices.push(invoice);
  client.updatedAt = at;
  audit(client, { type: 'invoice-created', message: `Invoice ${invoice.number} recorded for ${invoice.currency} ${total.toFixed(2)}. No charge was made.` }, at);
  return ok(client, `Invoice ${invoice.number} recorded. Nothing was charged.`, { invoice });
}

export function setInvoiceStatus(registry, clientId, invoiceId, status, { authorized = false, actor = '', note = '', at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  const invoice = client.invoices.find((entry) => entry.id === invoiceId);
  if (!invoice) return fail(`Unknown invoice ${invoiceId}.`);
  if (!INVOICE_STATUSES.includes(status)) return fail(`Unknown invoice status: ${status}.`);
  const allowed = {
    draft: ['sent', 'void'],
    sent: ['paid', 'void'],
    paid: [],
    void: [],
  }[invoice.status] || [];
  if (!allowed.includes(status)) return fail(`Invoice ${invoice.number} cannot move from ${invoice.status} to ${status}.`);
  let authorization = null;
  if (status === 'sent' || status === 'paid') {
    const permission = authorize(registry, clientId, {
      action: status === 'sent' ? 'send-invoice' : 'mark-invoice-paid',
      actor,
      note,
      authorized,
      at,
    });
    if (!permission.ok) return permission;
    authorization = permission.authorization;
  }
  invoice.status = status;
  invoice.authorizationId = authorization?.id || null;
  if (status === 'sent') invoice.sentAt = at;
  if (status === 'paid') invoice.paidAt = at;
  client.updatedAt = at;
  audit(client, {
    type: `invoice-${status}`,
    actor: authorization?.actor || String(actor || 'Producer'),
    message: status === 'paid'
      ? `Invoice ${invoice.number} marked paid by ${invoice.authorizationId ? 'authorized record' : 'operator'}. This is a record only; no payment was captured.`
      : `Invoice ${invoice.number} is ${status}. Nothing was transmitted by this agency.`,
  }, at);
  return ok(client, `Invoice ${invoice.number} is ${status}. No payment was captured.`, { invoice, authorization });
}

/* ------------------------------------------------- delivery, handoff, support --- */

export function recordDelivery(registry, clientId, { project = null, version = null, notes = '', authorized = false, actor = '', at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  if (!project?.delivery) return fail('A delivery record needs a project that has actually been delivered by the agency.');
  if (client.projectId && client.projectId !== project.id) {
    return fail(`${client.name} is linked to ${client.projectId}, not ${project.id}.`);
  }
  const permission = authorize(registry, clientId, { action: 'handoff-delivery', actor, note: notes, authorized, at });
  if (!permission.ok) return permission;
  const delivery = {
    id: `delivery-${client.id}-${client.deliveries.length + 1}`,
    projectId: project.id,
    version: version || project.delivery.version,
    deliveredAt: project.delivery.at,
    recordedAt: at,
    artifacts: project.integration?.artifacts?.length || 0,
    files: project.integration?.files?.length || 0,
    evidence: project.delivery.evidence?.length || 0,
    rollback: project.delivery.rollback,
    authorizationId: permission.authorization.id,
    notes: String(notes || ''),
  };
  if (!client.projectId) client.projectId = project.id;
  client.deliveries.push(delivery);
  client.stage = 'delivery';
  client.updatedAt = at;
  audit(client, { type: 'delivery-recorded', actor: permission.authorization.actor, message: `${project.name} v${delivery.version} recorded as delivered to ${client.name}. Nothing was transmitted externally.` }, at);
  return ok(client, `${project.name} delivery recorded for ${client.name}.`, { delivery, authorization: permission.authorization });
}

export function openTicket(registry, clientId, { subject, detail = '', priority = 'normal', at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  const clean = String(subject || '').trim();
  if (!clean) return fail('A support ticket needs a subject.');
  const ticket = {
    id: `ticket-${client.id}-${client.tickets.length + 1}`,
    subject: clean,
    detail: String(detail || '').trim(),
    priority: ['low', 'normal', 'high'].includes(priority) ? priority : 'normal',
    status: 'open',
    notes: '',
    createdAt: at,
    updatedAt: at,
  };
  client.tickets.push(ticket);
  client.stage = client.stage === 'delivery' ? 'support' : client.stage;
  client.updatedAt = at;
  audit(client, { type: 'ticket-opened', message: `Support ticket ${ticket.id}: ${clean} (${ticket.priority}).` }, at);
  return ok(client, 'Support ticket opened.', { ticket });
}

export function updateTicket(registry, clientId, ticketId, { status = null, notes = null, at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  const ticket = client.tickets.find((entry) => entry.id === ticketId);
  if (!ticket) return fail(`Unknown ticket ${ticketId}.`);
  if (status != null) {
    if (!TICKET_STATUSES.includes(status)) return fail(`Unknown ticket status: ${status}.`);
    ticket.status = status;
    if (status === 'resolved') ticket.resolvedAt = at;
    if (status === 'closed') ticket.closedAt = at;
  }
  if (notes != null) ticket.notes = String(notes).trim();
  ticket.updatedAt = at;
  client.updatedAt = at;
  audit(client, { type: 'ticket-updated', message: `Support ticket ${ticketId} is ${ticket.status}.` }, at);
  return ok(client, 'Support ticket updated.', { ticket });
}

/**
 * Prepare an external action (email, call, portal handoff). It records consent
 * and then reports honestly that no integration sent anything.
 */
export function prepareExternalAction(registry, clientId, { action = 'contact-client', actor = '', note = '', authorized = false, at = Date.now() } = {}) {
  const client = find(registry, clientId);
  if (!client) return fail(`Unknown client ${clientId}.`);
  const permission = authorize(registry, clientId, { action, actor, note, authorized, at });
  if (!permission.ok) return permission;
  audit(client, { type: 'external-action-prepared', message: `${action} prepared for ${client.name}. No email, message or charge was performed.` }, at);
  return {
    ok: true,
    client,
    authorization: permission.authorization,
    performed: false,
    message: `${action} authorized and recorded. Nothing was sent: no email, message or payment integration is connected to this agency.`,
  };
}

/* ------------------------------------------------------------ persistence --- */

export function validateClientRegistry(registry) {
  const errors = [];
  if (!registry || typeof registry !== 'object') return { ok: false, errors: ['No client registry.'] };
  if (registry.version !== CLIENTS_VERSION) errors.push(`Unsupported client registry version ${registry.version}.`);
  if (!Array.isArray(registry.clients)) errors.push('Clients must be an array.');
  (registry.clients || []).forEach((client) => {
    if (!client.id || !client.name) errors.push('A client record is missing an id or name.');
    ['estimates', 'quotes', 'changeRequests', 'milestones', 'invoices', 'deliveries', 'tickets', 'approvals', 'authorizations', 'audit'].forEach((field) => {
      if (!Array.isArray(client[field])) errors.push(`${client.id} is missing ${field}.`);
    });
  });
  return { ok: errors.length === 0, errors };
}

export function normaliseClientRegistry(registry) {
  if (!registry.version) registry.version = CLIENTS_VERSION;
  if (!Array.isArray(registry.clients)) registry.clients = [];
  if (typeof registry.sequence !== 'number') registry.sequence = registry.clients.reduce((sum, client) => sum + (client.invoices?.length || 0), 0);
  registry.clients.forEach((client) => {
    ['estimates', 'quotes', 'changeRequests', 'milestones', 'invoices', 'deliveries', 'tickets', 'approvals', 'authorizations', 'audit'].forEach((field) => {
      if (!Array.isArray(client[field])) client[field] = [];
    });
    if (!client.intake) client.intake = { source: '', notes: '', receivedAt: client.createdAt || null, completedAt: null, checklist: [] };
    if (!Array.isArray(client.intake.checklist)) client.intake.checklist = [];
    if (!client.requirements) client.requirements = { summary: '', scope: [], nonGoals: [], acceptance: [] };
    if (!client.stage || !CLIENT_STAGES.includes(client.stage)) client.stage = 'intake';
  });
  return registry;
}

export function loadClients(storage) {
  const store = storage || defaultStorage();
  try {
    const raw = store.getItem(CLIENTS_STORAGE_KEY);
    if (!raw) return { ok: true, registry: createClientRegistry(), fresh: true };
    const parsed = JSON.parse(raw);
    const check = validateClientRegistry(parsed);
    if (!check.ok) return { ok: false, registry: createClientRegistry(), message: check.errors.join(' '), corrupt: true };
    return { ok: true, registry: normaliseClientRegistry(parsed), fresh: false };
  } catch (error) {
    return { ok: false, registry: createClientRegistry(), message: `Could not read client records: ${error.message}`, corrupt: true };
  }
}

export function saveClients(registry, storage) {
  const store = storage || defaultStorage();
  const check = validateClientRegistry(registry);
  if (!check.ok) return { ok: false, message: check.errors.join(' ') };
  try {
    registry.updatedAt = Date.now();
    store.setItem(CLIENTS_STORAGE_KEY, JSON.stringify(registry));
    return { ok: true, message: 'Client records saved.' };
  } catch (error) {
    return { ok: false, message: `Could not save client records: ${error.message}` };
  }
}

export function resetClients(storage) {
  const store = storage || defaultStorage();
  try {
    store.removeItem(CLIENTS_STORAGE_KEY);
  } catch {
    // storage blocked: a fresh registry is still returned
  }
  return createClientRegistry();
}

function defaultStorage() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
  } catch {
    // blocked
  }
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
