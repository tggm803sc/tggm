const TOKEN_KEY = "tgg_model_cloud_token";

const NAV = [
  { id: "overview", label: "Overview", short: "Overview", icon: "◈" },
  { id: "registry", label: "Registry", short: "Registry", icon: "▤" },
  { id: "lab", label: "Model Lab", short: "Lab", icon: "◉" },
  { id: "jobs", label: "Jobs", short: "Jobs", icon: "⟳" },
  { id: "deploy", label: "Deploy", short: "Deploy", icon: "⬢" },
  { id: "integrations", label: "Integrations", short: "Contracts", icon: "⧉" },
  { id: "security", label: "Security", short: "Security", icon: "⛨" },
];

const WORKFLOW_EXAMPLES = {
  "registry.verify": { model: "example-model", version: "1.0.0" },
  "registry.import": { model: "example-model", path: "/data/models/example.gguf", runtimeHint: "llamacpp" },
  "model.evaluate": { datasetId: "ds_…", mode: "classify" },
  "model.compare": { modelA: "model-a@1.0.0", modelB: "model-b@1.0.0", datasetId: "ds_…" },
  "deploy.promote": { environment: "lab", model: "example-model", version: "1.0.0" },
};

const state = {
  token: localStorage.getItem(TOKEN_KEY) || "",
  principal: null,
  view: "overview",
  snapshot: null,
  models: [],
  datasets: [],
  jobs: [],
  integrations: [],
  workflows: [],
  tokens: [],
  busy: false,
  timer: null,
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function fmtBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  const units = ["KiB", "MiB", "GiB", "TiB"];
  let size = value / 1024;
  for (const unit of units) {
    if (size < 1024) return `${size.toFixed(size < 10 ? 1 : 0)} ${unit}`;
    size /= 1024;
  }
  return `${size.toFixed(1)} PiB`;
}

function fmtWhen(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const diff = Date.now() - date.getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

function embeddingLine(vector, index) {
  const top = vector
    .map((value, position) => ({ value, position }))
    .filter((entry) => Math.abs(entry.value) > 0.0001)
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, 6);
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)).toFixed(3);
  return `[${index}] ${vector.length}d · norm ${norm} · ${top.map((entry) => `${entry.position}:${entry.value.toFixed(3)}`).join(" ") || "all-zero"}`;
}

function shortHash(hash) {
  return typeof hash === "string" && hash.length > 12 ? `${hash.slice(0, 10)}…` : String(hash ?? "—");
}

function tone(status) {
  if (["available", "active", "completed", "verified", "ready", "success", "ok", "healthy"].includes(status)) return "ok";
  if (["pending-infrastructure", "partial", "queued", "running", "registered", "interrupted", "train-on-all"].includes(status)) return "warn";
  if (["failed", "corrupt", "missing", "cancelled", "error", "awaiting-infrastructure"].includes(status)) return "bad";
  return "muted";
}

function badge(text, status) {
  const style = tone(status ?? text);
  const cls = style === "muted" ? "badge" : `badge ${style}`;
  return `<span class="${cls}">${esc(text)}</span>`;
}

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) headers.authorization = `Bearer ${state.token}`;
  const init = { method: options.method || "GET", headers };
  if (options.json !== undefined) {
    headers["content-type"] = "application/json";
    init.body = JSON.stringify(options.json);
  } else if (options.body !== undefined) {
    init.body = options.body;
  }
  const response = await fetch(path, init);
  const text = await response.text();
  let payload = {};
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { error: { message: text.slice(0, 400) } };
    }
  }
  if (!response.ok) {
    if (response.status === 401 && state.principal) {
      signOut("Your session expired. Sign in again.");
    }
    const error = new Error(payload?.error?.message || `HTTP ${response.status}`);
    error.status = response.status;
    error.code = payload?.error?.code;
    error.details = payload?.error?.details;
    throw error;
  }
  return payload;
}

/* ---------- chrome ---------- */

function renderNav() {
  const html = NAV.map(
    (item) =>
      `<button type="button" class="nav-item ${item.id === state.view ? "active" : ""}" data-nav="${item.id}">
        <span class="icon" aria-hidden="true">${item.icon}</span><span>${item.label}</span>
      </button>`,
  ).join("");
  $("#nav").innerHTML = html;
  $("#bottom-nav").innerHTML = NAV.map(
    (item) =>
      `<button type="button" class="bottom-item ${item.id === state.view ? "active" : ""}" data-nav="${item.id}">
        <span class="icon" aria-hidden="true">${item.icon}</span><span>${item.short}</span>
      </button>`,
  ).join("");
  const active = NAV.find((item) => item.id === state.view) || NAV[0];
  $("#view-title").textContent = active.label;
  $("#view-sub").textContent = subtitleFor(active.id);
}

function subtitleFor(id) {
  const map = {
    overview: "Local runtimes, registry health and recent activity at a glance.",
    registry: "Content-addressed artifacts, checksums, versions and labeled datasets.",
    lab: "Inspect, test and compare models against local runtimes only.",
    jobs: "Durable workflows that survive restarts; no work is silently dropped.",
    deploy: "Integrity and runtime health gates before anything goes active.",
    integrations: "Signed contracts for the TGG surfaces, with honest readiness.",
    security: "Tokens, opt-in providers, audit history and secret scanning.",
  };
  return map[id] || "";
}

function showShell() {
  $("#login").hidden = true;
  $("#shell").hidden = false;
  $("#auth-badge").textContent = state.principal ? `${state.principal.name} · ${state.principal.role}` : "";
  $("#auth-badge").className = "pill";
}

function showLogin(message) {
  $("#shell").hidden = true;
  $("#login").hidden = false;
  const error = $("#login-error");
  if (message) {
    error.textContent = message;
    error.hidden = false;
  } else {
    error.hidden = true;
  }
}

function signOut(message) {
  state.token = "";
  state.principal = null;
  localStorage.removeItem(TOKEN_KEY);
  if (state.timer) clearInterval(state.timer);
  showLogin(message || "");
}

function toast(message, bad = false) {
  const element = $("#toast");
  element.textContent = message;
  element.className = bad ? "toast bad" : "toast";
  element.hidden = false;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    element.hidden = true;
  }, 3600);
}

function banner(html, toneName = "bad") {
  const element = $("#banner");
  element.innerHTML = html;
  element.className = `banner ${toneName}`;
  element.hidden = false;
}

function clearBanner() {
  $("#banner").hidden = true;
}

function openModal(title, value) {
  $("#modal-title").textContent = title;
  $("#modal-body").textContent = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  $("#modal").hidden = false;
}

function closeModal() {
  $("#modal").hidden = true;
}

function describeError(error) {
  const parts = [`<strong>${esc(error.message)}</strong>`];
  if (error.code) parts.push(`<span class="mono">${esc(error.code)}</span>`);
  const remediation = error.details?.remediation;
  if (Array.isArray(remediation) && remediation.length > 0) {
    parts.push(`<ul class="small">${remediation.map((step) => `<li>${esc(step)}</li>`).join("")}</ul>`);
  }
  return parts.join(" ");
}

/* ---------- data ---------- */

async function refreshData({ quiet = false } = {}) {
  if (!state.token) return;
  try {
    const [models, datasets, snapshot, jobs, integrations, meta] = await Promise.all([
      api("/v1/registry/models"),
      api("/v1/registry/datasets"),
      api("/v1/dashboard"),
      api("/v1/jobs?limit=40"),
      api("/v1/integrations"),
      api("/v1/meta"),
    ]);
    state.models = models.models || [];
    state.datasets = datasets.datasets || [];
    state.snapshot = snapshot;
    state.jobs = jobs.jobs || [];
    state.integrations = integrations.integrations || [];
    state.workflows = meta.workflows || [];
    if (!quiet) clearBanner();
    renderRuntimePill();
    const jobForm = document.querySelector('[data-form="create-job"]');
    const editingJob = jobForm && jobForm.contains(document.activeElement);
    if (!editingJob) renderView();
  } catch (error) {
    if (error.status === 401) return;
    banner(describeError(error));
  }
}

function renderRuntimePill() {
  const runtimes = state.snapshot?.runtimes || [];
  const ready = runtimes.filter((runtime) => runtime.status === "available").length;
  const element = $("#runtime-dot");
  element.textContent = `${ready}/${runtimes.length} runtimes ready`;
  element.className = `pill ${ready > 0 ? "ok" : "warn"}`;
}

function startAutoRefresh() {
  if (state.timer) clearInterval(state.timer);
  state.timer = setInterval(() => {
    if (document.hidden || !state.token) return;
    if (state.view === "jobs" || state.view === "overview") {
      refreshData({ quiet: true });
    }
  }, state.view === "jobs" ? 4000 : 15000);
}

/* ---------- views ---------- */

function renderView() {
  renderNav();
  const container = $("#view");
  const map = {
    overview: renderOverview,
    registry: renderRegistry,
    lab: renderLab,
    jobs: renderJobs,
    deploy: renderDeploy,
    integrations: renderIntegrations,
    security: renderSecurity,
  };
  container.innerHTML = (map[state.view] || renderOverview)();
}

function kpi(label, value, foot = "") {
  return `<div class="kpi-card"><div class="kpi-label">${esc(label)}</div><div class="kpi-value">${esc(value)}</div><div class="kpi-foot">${foot}</div></div>`;
}

function runtimeRow(runtime) {
  const toneName = tone(runtime.status);
  const loadedModels = runtime.detail?.loadedModels;
  let resources = "";
  if (runtime.id === "ollama" && runtime.status === "available") {
    const measured = (value) => value === null ? "unknown" : fmtBytes(value);
    const label = Array.isArray(loadedModels)
      ? loadedModels.length
        ? loadedModels.slice(0, 6).map((model) => `${esc(model.name)} · ${esc(measured(model.memoryBytes))} loaded · ${esc(measured(model.vramBytes))} VRAM`).join(" · ")
        : "No models loaded"
      : "Runtime memory usage unavailable";
    resources = `<div class="runtime-reason">${label}</div>`;
  }
  return `<div class="runtime-row">
    <div class="runtime-body">
      <div class="runtime-head">
        <div class="runtime-name">${esc(runtime.label)} <span class="badge">${esc(runtime.id)}</span></div>
        <div class="runtime-controls">
          <span class="pill ${toneName === "muted" ? "muted" : toneName}"><span class="dot"></span>${esc(runtime.status)}</span>
          <button type="button" class="btn small ghost" data-action="probe-runtime" data-id="${esc(runtime.id)}">Probe</button>
        </div>
      </div>
      <div class="runtime-reason">${esc(runtime.reason)}</div>
      ${resources}
      ${runtime.models?.length ? `<div class="mini-meta">${runtime.models.slice(0, 6).map((model) => `<span class="badge violet">${esc(model)}</span>`).join("")}${runtime.models.length > 6 ? `<span class="badge">+${runtime.models.length - 6}</span>` : ""}</div>` : ""}
      ${runtime.install?.steps ? `<details class="panel" style="margin-top:8px"><summary>Install locally</summary><div class="panel-body small muted"><ol>${runtime.install.steps.map((step) => `<li>${esc(step)}</li>`).join("")}</ol><a href="${esc(runtime.install.docs)}" target="_blank" rel="noreferrer">${esc(runtime.install.docs)}</a></div></details>` : ""}
    </div>
  </div>`;
}

function renderOverview() {
  if (!state.snapshot) return `<div class="empty">Loading control plane…</div>`;
  const snap = state.snapshot;
  const registry = snap.registry;
  const readyRuntimes = (snap.runtimes || []).filter((runtime) => runtime.status === "available");
  const activeDeployments = (snap.deployments || []).filter((deployment) => deployment.status === "active");
  const queued = snap.jobs?.stats?.byStatus?.queued || 0;
  const running = snap.jobs?.stats?.byStatus?.running || 0;
  const integrationsReady = (snap.integrations || []).filter((entry) => entry.availability === "ready").length;

  return `
    <div class="grid kpi">
      ${kpi("Models", registry.models, `${registry.versions} version${registry.versions === 1 ? "" : "s"} · ${fmtBytes(registry.totalVersionBytes)}`)}
      ${kpi("Datasets", registry.datasets, "labeled JSONL / CSV")}
      ${kpi("Runtimes ready", `${readyRuntimes.length}/${(snap.runtimes || []).length}`, readyRuntimes.map((runtime) => runtime.id).join(", ") || "none available")}
      ${kpi("Active deployments", activeDeployments.length, `of ${(snap.deployments || []).length} environments`)}
      ${kpi("Jobs in flight", running + queued, `${running} running · ${queued} queued`)}
      ${kpi("Contracts ready", `${integrationsReady}/${(snap.integrations || []).length}`, "integration availability")}
    </div>

    <div class="split">
      <div class="grid">
        <section class="card">
          <div class="card-head">
            <div><h2>Local runtimes</h2><p class="muted small">Probed on this host. Nothing is downloaded or called remotely unless you configure it.</p></div>
          </div>
          ${(snap.runtimes || []).map(runtimeRow).join("") || `<div class="empty">No runtimes registered.</div>`}
        </section>

        <section class="card">
          <div class="card-head"><div><h2>Newest models</h2><p class="muted small">Runtime readiness is resolved per version.</p></div>
            <button type="button" class="btn small ghost" data-nav="registry">Registry</button></div>
          ${(registry.recentModels || []).length === 0
            ? `<div class="empty">No models yet. Register one in the Registry view.</div>`
            : (registry.recentModels || []).map((model) => `
              <div class="runtime-row">
                <div class="runtime-body">
                  <div class="runtime-name">${esc(model.title)} <span class="badge">${esc(model.kind)}</span></div>
                  <div class="runtime-reason">${model.versions.length === 0 ? "No artifact installed yet" : model.versions.map((version) => `${esc(version.version)} · ${esc(version.format)} · ${version.runtime?.ready ? "ready" : esc(version.runtime?.status || "unmapped")}`).join(" — ")}</div>
                </div>
                ${badge(model.versions.length ? "installed" : "catalog-only", model.versions.length ? "available" : "pending-infrastructure")}
              </div>`).join("")}
        </section>
      </div>

      <div class="grid">
        <section class="card">
          <div class="card-head"><div><h2>Deployments</h2><p class="muted small">Health probes gate activation.</p></div>
            <button type="button" class="btn small ghost" data-nav="deploy">Manage</button></div>
          ${(snap.deployments || []).map((deployment) => `
            <div class="runtime-row">
              <div class="runtime-body">
                <div class="runtime-name">${esc(deployment.environment)} ${badge(deployment.status, deployment.status)}</div>
                <div class="runtime-reason">${deployment.model ? `${esc(deployment.model.modelName)}@${esc(deployment.model.version)}` : "nothing active"}</div>
                ${deployment.candidate ? `<div class="small" style="color:var(--amber)">candidate ${esc(deployment.candidate.modelName)}@${esc(deployment.candidate.version)} awaiting health gate</div>` : ""}
              </div>
            </div>`).join("")}
        </section>

        <section class="card">
          <div class="card-head"><div><h2>Recent audit</h2><p class="muted small">Append-only, redacted.</p></div>
            <button type="button" class="btn small ghost" data-nav="security">All</button></div>
          ${(snap.audit || []).length === 0 ? `<div class="empty">No audit entries yet.</div>` : `
          <div class="table-wrap"><table><thead><tr><th>When</th><th>Action</th><th>Outcome</th></tr></thead><tbody>
            ${(snap.audit || []).map((entry) => `<tr><td class="mono nowrap">${esc(fmtWhen(entry.at))}</td><td class="mono truncate">${esc(entry.action)}</td><td>${badge(entry.outcome, entry.outcome)}</td></tr>`).join("")}
          </tbody></table></div>`}
        </section>
      </div>
    </div>`;
}

function modelOptions({ includeAuto = true, onlyInstalled = false } = {}) {
  const options = includeAuto ? [`<option value="">auto — first ready runtime</option>`] : [];
  for (const model of state.models) {
    if (onlyInstalled && model.versions.length === 0) continue;
    for (const version of model.versions) {
      const status = version.runtime?.ready ? "ready" : version.runtime?.status || "unmapped";
      options.push(
        `<option value="${esc(model.name)}@${esc(version.version)}">${esc(model.name)}@${esc(version.version)} · ${esc(version.format)} · ${esc(status)}</option>`,
      );
    }
  }
  return options.join("");
}

function datasetOptions() {
  if (state.datasets.length === 0) return `<option value="">no datasets registered</option>`;
  return state.datasets
    .map((dataset) => `<option value="${esc(dataset.id)}">${esc(dataset.name)} · ${dataset.rows} rows · ${dataset.labels.length} labels</option>`)
    .join("");
}

function versionRows(model) {
  if (model.versions.length === 0) {
    return `<tr><td colspan="7" class="muted">No artifact registered. Upload a file or adopt one from the local model directory.</td></tr>`;
  }
  return model.versions
    .map((version) => `
      <tr>
        <td class="mono">${esc(version.version)}</td>
        <td>${badge(version.status, version.status)}</td>
        <td class="mono">${esc(version.format)}</td>
        <td class="mono">${fmtBytes(version.sizeBytes)}</td>
        <td class="mono" title="${esc(version.sha256)}">${esc(shortHash(version.sha256))}</td>
        <td>${version.runtime ? badge(version.runtime.ready ? "ready" : version.runtime.status, version.runtime.ready ? "available" : version.runtime.status) : badge("unmapped")}
            <div class="small muted truncate" title="${esc(version.runtime?.reason || "")}">${esc(version.runtime?.runtime || "no runtime hint")}</div></td>
        <td class="right nowrap">
          <button type="button" class="btn small ghost" data-action="download-version" data-model="${esc(model.id)}" data-version="${esc(version.version)}" data-filename="${esc(version.filename)}">Download</button>
          <button type="button" class="btn small ghost" data-action="verify-version" data-model="${esc(model.id)}" data-version="${esc(version.version)}">Verify</button>
          <button type="button" class="btn small danger" data-action="delete-version" data-model="${esc(model.id)}" data-version="${esc(version.version)}">Remove</button>
        </td>
      </tr>`)
    .join("");
}

function renderRegistry() {
  return `
    <div class="grid two">
      <details class="panel">
        <summary>Register a model record</summary>
        <form class="panel-body" data-form="create-model">
          <div class="form-grid">
            <label class="field"><span>Name (slug)</span><input name="name" placeholder="llama-3-8b-local" required pattern="[a-z0-9][a-z0-9._-]{1,63}"></label>
            <label class="field"><span>Title</span><input name="title" placeholder="Llama 3 8B (local GGUF)"></label>
            <label class="field"><span>Kind</span>
              <select name="kind">
                <option value="text">text</option><option value="embedding">embedding</option>
                <option value="classification">classification</option><option value="image">image</option>
                <option value="audio">audio</option><option value="multimodal">multimodal</option><option value="other">other</option>
              </select>
            </label>
            <label class="field"><span>License</span><input name="license" placeholder="Apache-2.0 / internal"></label>
            <label class="field wide"><span>Description</span><textarea name="description" rows="2" placeholder="What this model is for, where the weights came from."></textarea></label>
          </div>
          <div class="row"><button class="btn primary" type="submit">Create model record</button><span class="small muted">Records are metadata only — no weights move until you upload or adopt a file.</span></div>
        </form>
      </details>

      <details class="panel">
        <summary>Register a labeled dataset</summary>
        <form class="panel-body" data-form="create-dataset">
          <div class="form-grid">
            <label class="field"><span>Name</span><input name="name" placeholder="support-intents" required></label>
            <label class="field"><span>Format</span><select name="format"><option value="jsonl">jsonl</option><option value="csv">csv</option></select></label>
            <label class="field wide"><span>Rows (JSONL: one object per line with text + label)</span>
              <textarea name="content" rows="5" required placeholder='{"text":"reset my password","label":"account"}
{"text":"the app crashes on launch","label":"bug"}'></textarea>
            </label>
          </div>
          <div class="row"><button class="btn primary" type="submit">Register dataset</button><span class="small muted">Evaluations train locally on these rows.</span></div>
        </form>
      </details>
    </div>

    <section class="card">
      <div class="card-head"><div><h2>Models (${state.models.length})</h2><p class="muted small">SHA-256 addressed blobs, immutable versions.</p></div>
        <button type="button" class="btn small ghost" data-action="discover">Scan local model directory</button></div>
      <div id="discover-result"></div>
      <div class="grid" style="margin-top:6px">
        ${state.models.length === 0 ? `<div class="empty">No models registered yet.</div>` : state.models.map((model) => `
          <div class="card" style="background:var(--panel-2)">
            <div class="card-head">
              <div>
                <h3>${esc(model.title)} <span class="badge">${esc(model.name)}</span> <span class="badge info">${esc(model.kind)}</span></h3>
                <p class="muted small">${esc(model.description || "No description.")}</p>
                <div class="mini-meta">${model.capabilities.map((capability) => `<span class="badge violet">${esc(capability)}</span>`).join("")}${model.tags.map((tag) => `<span class="badge">${esc(tag)}</span>`).join("")}</div>
              </div>
              <button type="button" class="btn small danger" data-action="delete-model" data-id="${esc(model.id)}" data-name="${esc(model.name)}">Delete</button>
            </div>
            <div class="table-wrap"><table><thead><tr><th>Version</th><th>Status</th><th>Format</th><th>Size</th><th>SHA-256</th><th>Runtime</th><th></th></tr></thead><tbody>${versionRows(model)}</tbody></table></div>
            <form class="row" data-form="upload-version" data-id="${esc(model.id)}" style="margin-top:12px">
              <label class="field" style="flex:1 1 220px"><span>Artifact file</span><input type="file" name="file" accept=".gguf,.onnx,.safetensors,.bin,.pt,.pth,.json,.csv" required></label>
              <label class="field"><span>Version</span><input name="version" placeholder="auto" pattern="[A-Za-z0-9][A-Za-z0-9._-]{0,63}"></label>
              <label class="field"><span>Runtime hint</span>
                <select name="runtimeHint">
                  <option value="">unmapped</option><option value="ollama">ollama</option><option value="llamacpp">llamacpp</option>
                  <option value="builtin-embedding">builtin-embedding</option><option value="builtin-classifier">builtin-classifier</option>
                  <option value="external">external (opt-in)</option>
                </select>
              </label>
              <label class="field"><span>Runtime model</span><input name="runtimeModel" placeholder="ollama tag, e.g. llama3.2"></label>
              <button class="btn" type="submit">Upload</button>
            </form>
            <details class="panel" style="margin-top:10px;border-style:dashed">
              <summary>Adopt a file already on this host (never downloads)</summary>
              <form class="panel-body" data-form="import-version" data-id="${esc(model.id)}">
                <div class="form-grid">
                  <label class="field wide"><span>Absolute path inside TGG_MODEL_DIRS</span><input name="path" placeholder="/data/local-models/model.gguf" required></label>
                  <label class="field"><span>Version</span><input name="version" placeholder="auto" pattern="[A-Za-z0-9][A-Za-z0-9._-]{0,63}"></label>
                  <label class="field"><span>Runtime hint</span><select name="runtimeHint"><option value="">unmapped</option><option value="llamacpp">llamacpp</option><option value="ollama">ollama</option><option value="builtin-embedding">builtin-embedding</option></select></label>
                </div>
                <button class="btn" type="submit">Adopt artifact</button>
              </form>
            </details>
          </div>`).join("")}
      </div>
    </section>

    <section class="card">
      <div class="card-head"><div><h2>Datasets (${state.datasets.length})</h2><p class="muted small">Used by local classification and evaluation.</p></div></div>
      ${state.datasets.length === 0 ? `<div class="empty">No datasets registered.</div>` : `
      <div class="table-wrap"><table><thead><tr><th>Name</th><th>Rows</th><th>Labels</th><th>Fields</th><th>SHA-256</th><th></th></tr></thead><tbody>
        ${state.datasets.map((dataset) => `<tr>
          <td>${esc(dataset.name)}<div class="small muted">${esc(dataset.format)} · ${esc(dataset.filename)}</div></td>
          <td class="mono">${dataset.rows}</td>
          <td>${dataset.labels.map((label) => `<span class="badge">${esc(label)}</span>`).join(" ") || `<span class="muted small">none</span>`}</td>
          <td class="small muted truncate">${esc(dataset.fields.join(", "))}</td>
          <td class="mono" title="${esc(dataset.sha256)}">${esc(shortHash(dataset.sha256))}</td>
          <td class="right nowrap"><button type="button" class="btn small ghost" data-action="download-dataset" data-id="${esc(dataset.id)}" data-filename="${esc(dataset.filename)}">Download</button><button type="button" class="btn small ghost" data-action="delete-dataset" data-id="${esc(dataset.id)}">Delete</button></td>
        </tr>`).join("")}
      </tbody></table></div>`}
    </section>`;
}

function modelLabOptions() {
  const items = state.models.filter((model) => model.versions.length > 0);
  if (items.length === 0) return `<option value="">no installed versions</option>`;
  return modelOptions({ includeAuto: true });
}

function renderLab() {
  return `
    <div class="grid two">
      <section class="card">
        <div class="card-head"><div><h2>Text generation</h2><p class="muted small">Routed only to a local runtime. Unavailable means no output, never fake output.</p></div></div>
        <form data-form="run-text" class="stack">
          <label class="field"><span>Model</span><select name="model">${modelLabOptions()}</select></label>
          <label class="field"><span>Prompt</span><textarea name="prompt" rows="4" required placeholder="Describe the next mission beat for The Vault."></textarea></label>
          <div class="row">
            <label class="field"><span>Max tokens</span><input name="maxTokens" type="number" min="1" max="4096" value="256"></label>
            <label class="field"><span>Temperature</span><input name="temperature" type="number" min="0" max="2" step="0.1" value="0.2"></label>
            <button class="btn primary" type="submit">Generate locally</button>
          </div>
        </form>
        <div id="text-result" class="stack" style="margin-top:12px"></div>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>Embeddings</h2><p class="muted small">Built-in lexical embedder is real local arithmetic, clearly labelled.</p></div></div>
        <form data-form="run-embed" class="stack">
          <label class="field"><span>Inputs (one per line)</span><textarea name="input" rows="4" required placeholder="the vault is sealed
studio 808 is online"></textarea></label>
          <label class="field"><span>Model</span><select name="model">${modelLabOptions()}</select></label>
          <div class="row"><button class="btn primary" type="submit">Embed locally</button></div>
        </form>
        <div id="embed-result" class="stack" style="margin-top:12px"></div>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>Classification</h2><p class="muted small">Trains a hashed-centroid classifier on a registered labeled dataset.</p></div></div>
        <form data-form="run-classify" class="stack">
          <label class="field"><span>Dataset</span><select name="datasetId" required>${datasetOptions()}</select></label>
          <label class="field"><span>Text</span><textarea name="text" rows="3" required placeholder="my login keeps failing after the update"></textarea></label>
          <div class="row"><button class="btn primary" type="submit">Classify locally</button></div>
        </form>
        <div id="classify-result" class="stack" style="margin-top:12px"></div>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>Evaluation</h2><p class="muted small">Deterministic holdout split; small datasets are flagged as train-on-all.</p></div></div>
        <form data-form="run-eval" class="stack">
          <label class="field"><span>Dataset</span><select name="datasetId" required>${datasetOptions()}</select></label>
          <label class="field"><span>Mode</span><select name="mode"><option value="classify">classification accuracy</option><option value="embed">embedding separation</option></select></label>
          <div class="row"><button class="btn primary" type="submit">Run evaluation</button></div>
        </form>
        <div id="eval-result" class="stack" style="margin-top:12px"></div>
      </section>
    </div>

    <section class="card">
      <div class="card-head"><div><h2>Compare two versions</h2><p class="muted small">Runs the durable <code>model.compare</code> workflow on one dataset and reports the delta.</p></div></div>
      <form data-form="run-compare" class="row">
        <label class="field"><span>Version A</span><select name="modelA" required>${modelLabOptions()}</select></label>
        <label class="field"><span>Version B</span><select name="modelB" required>${modelLabOptions()}</select></label>
        <label class="field"><span>Dataset</span><select name="datasetId" required>${datasetOptions()}</select></label>
        <button class="btn primary" type="submit">Queue comparison</button>
      </form>
    </section>`;
}

function jobSteps(job) {
  return `<div class="steps">${job.steps.map((step) => {
    const cls = step.status === "completed" ? "done" : step.status === "running" ? "active" : step.status === "failed" ? "failed" : "";
    return `<span class="step-chip ${cls}" title="${esc(step.error || step.label)}">${esc(step.id)}</span>`;
  }).join("")}</div>`;
}

function renderJobs() {
  const stats = state.snapshot?.jobs?.stats || { byStatus: {} };
  return `
    <div class="grid kpi">
      ${kpi("Total jobs", stats.total || 0, "durable on disk")}
      ${kpi("Running", stats.byStatus?.running || 0, "serial worker")}
      ${kpi("Queued", stats.byStatus?.queued || 0, "survives restarts")}
      ${kpi("Failed", stats.byStatus?.failed || 0, "inspect logs")}
    </div>

    <details class="panel">
      <summary>Run a durable workflow</summary>
      <form class="panel-body" data-form="create-job">
        <div class="form-grid">
          <label class="field"><span>Workflow</span>
            <select name="workflow" id="workflow-select">
              ${state.workflows.map((workflow) => `<option value="${esc(workflow.kind)}">${esc(workflow.kind)}</option>`).join("")}
            </select>
          </label>
          <label class="field wide"><span>Input (JSON)</span><textarea name="input" id="workflow-input" rows="5" required>${esc(JSON.stringify(WORKFLOW_EXAMPLES[state.workflows[0]?.kind] ?? {}, null, 2))}</textarea></label>
        </div>
        <p class="small muted" id="workflow-help">${esc((state.workflows[0]?.steps ?? []).map((step) => step.label).join(" → "))}</p>
        <div class="row"><button class="btn primary" type="submit">Queue workflow</button></div>
      </form>
    </details>

    <section class="card">
      <div class="card-head"><div><h2>Jobs</h2><p class="muted small">Steps are resumable; an interrupted job resumes from the first incomplete step.</p></div>
        <button type="button" class="btn small ghost" data-action="refresh">Refresh</button></div>
      ${state.jobs.length === 0 ? `<div class="empty">No jobs yet.</div>` : `
      <div class="table-wrap"><table>
        <thead><tr><th>Workflow</th><th>Status</th><th>Progress</th><th>Steps</th><th>Created</th><th></th></tr></thead>
        <tbody>${state.jobs.map((job) => `<tr>
          <td><div class="mono">${esc(job.workflow)}</div><div class="small muted">${esc(job.id)}${job.resumeCount ? ` · resumed ${job.resumeCount}×` : ""}</div></td>
          <td>${badge(job.status, job.status)}${job.error ? `<div class="small" style="color:var(--danger);max-width:260px">${esc(job.error)}</div>` : ""}</td>
          <td style="min-width:120px"><div class="progress"><span style="width:${Math.round((job.progress || 0) * 100)}%"></span></div><div class="small muted mono">${Math.round((job.progress || 0) * 100)}%</div></td>
          <td>${jobSteps(job)}</td>
          <td class="small muted nowrap">${esc(fmtWhen(job.createdAt))}</td>
          <td class="right nowrap">
            <button type="button" class="btn small ghost" data-action="view-job-logs" data-id="${esc(job.id)}">Logs</button>
            ${["queued", "running", "interrupted"].includes(job.status) ? `<button type="button" class="btn small danger" data-action="cancel-job" data-id="${esc(job.id)}">Cancel</button>` : ""}
          </td>
        </tr>`).join("")}</tbody>
      </table></div>`}
    </section>`;
}

function deploymentCard(deployment) {
  const health = deployment.health;
  return `<div class="card" style="background:var(--panel-2)">
    <div class="card-head">
      <div><h3 style="text-transform:capitalize">${esc(deployment.environment)}</h3>
        <p class="muted small">${deployment.model ? `active: ${esc(deployment.model.modelName)}@${esc(deployment.model.version)} · ${esc(deployment.model.format)}` : "nothing active"}</p>
        ${deployment.candidate ? `<p class="small" style="color:var(--amber)">candidate awaiting health gate: ${esc(deployment.candidate.modelName)}@${esc(deployment.candidate.version)}</p>` : ""}</div>
      ${badge(deployment.status, deployment.status)}
    </div>
    <form class="row" data-form="promote" data-environment="${esc(deployment.environment)}">
      <label class="field" style="flex:1 1 100%"><span>Promote a version</span><select name="ref" required>${modelOptions({ includeAuto: false })}</select></label>
      <button class="btn primary" type="submit">Promote with health gate</button>
      <button type="button" class="btn ghost" data-action="health" data-environment="${esc(deployment.environment)}">Re-probe</button>
      <button type="button" class="btn ghost" data-action="rollback" data-environment="${esc(deployment.environment)}" ${deployment.previous ? "" : "disabled"}>Rollback</button>
    </form>
    ${deployment.candidate ? `<div class="callout warn small" style="margin-top:10px">Traffic still uses the active version. <strong>${esc(deployment.candidate.modelName)}@${esc(deployment.candidate.version)}</strong> is recorded as a candidate and does not serve until a promotion passes every required check. Re-run promote after installing the runtime.</div>` : ""}
    ${health ? `<div style="margin-top:12px">
      ${health.checks.map((check) => `<div class="runtime-row" style="padding:7px 0">
        <span class="pill ${check.ok ? "ok" : check.required ? "bad" : "warn"}"><span class="dot"></span>${check.ok ? "pass" : "fail"}</span>
        <div class="runtime-body"><div class="small">${esc(check.label)}${check.required ? "" : " <span class='badge'>advisory</span>"}</div><div class="small muted">${esc(check.detail)}</div></div>
      </div>`).join("")}
      <div class="small muted mono">checked ${esc(fmtWhen(health.checkedAt))}</div>
    </div>` : `<div class="empty">No health report yet.</div>`}
    ${deployment.history?.length ? `<details class="panel" style="margin-top:10px"><summary>History (${deployment.history.length})</summary><div class="panel-body">
      ${deployment.history.slice(-6).reverse().map((entry) => `<div class="small"><span class="mono">${esc(fmtWhen(entry.at))}</span> · ${esc(entry.action)} · ${esc(entry.status)} · ${esc(entry.by)}<div class="muted">${esc(entry.note)}</div></div>`).join("")}
    </div></details>` : ""}
  </div>`;
}

function renderDeploy() {
  const deployments = state.snapshot?.deployments || [];
  return `
    <div class="callout"><strong>Deployment gate.</strong> A version goes active only when its artifact checksum re-verifies and a local runtime can serve it. Otherwise it is stored as <code>pending-infrastructure</code> with the exact failing checks — nothing pretends to be live.</div>
    <div class="grid two">${deployments.map(deploymentCard).join("") || `<div class="empty">No environments initialized.</div>`}</div>`;
}

function renderIntegrations() {
  return `
    <div class="callout"><strong>Signed contracts.</strong> Each handshake is Ed25519-signed over the contract and its current availability. Capabilities without a local runtime report <code>awaiting-infrastructure</code>.</div>
    <div class="grid two">
      ${state.integrations.map((entry) => {
        const availability = entry.availability;
        return `<section class="card">
          <div class="card-head">
            <div><h3>${esc(entry.contract.name)} <span class="badge">${esc(entry.contract.app)}</span></h3>
              <p class="muted small">${esc(entry.contract.description)}</p></div>
            ${badge(availability.mode, availability.mode === "ready" ? "available" : availability.mode === "partial" ? "pending-infrastructure" : "awaiting-infrastructure")}
          </div>
          <div class="small muted">Contract ${esc(entry.contract.contractVersion)} · ${availability.readyCapabilities}/${availability.totalCapabilities} required capabilities ready</div>
          <div class="stack" style="margin-top:10px;display:grid;gap:7px">
            ${availability.capabilities.map((capability) => `<div class="runtime-row" style="padding:6px 0">
              <span class="pill ${capability.ready ? "ok" : "warn"}"><span class="dot"></span>${capability.ready ? "ready" : "awaiting"}</span>
              <div class="runtime-body"><div class="mono small">${esc(capability.capability)} <span class="muted">${capability.required ? "required" : "optional"}</span></div><div class="small muted">${esc(capability.reason)}</div></div>
            </div>`).join("")}
          </div>
          <div class="row" style="margin-top:10px">
            <button type="button" class="btn small" data-action="handshake" data-app="${esc(entry.contract.app)}">Sign handshake</button>
            <span class="small muted mono">${esc(entry.handshakePath)}</span>
          </div>
        </section>`;
      }).join("") || `<div class="empty">No integration contracts loaded.</div>`}
    </div>
    <section class="card">
      <div class="card-head"><div><h2>Verification key</h2><p class="muted small">Consumers verify a handshake without calling this service again.</p></div>
        <button type="button" class="btn small ghost" data-action="show-public-key">Show public key</button></div>
      <p class="small muted">Key id: <span class="mono">${esc(state.snapshot?.security?.signingKeyId || "—")}</span></p>
    </section>`;
}

function renderSecurity() {
  const snap = state.snapshot;
  const security = snap?.security || {};
  return `
    <div class="grid kpi">
      ${kpi("Auth", security.authRequired ? "required" : "open", `${security.tokens || 0} token(s)`)}
      ${kpi("Simulated output", security.simulatedOutputEnabled ? "enabled" : "off", "TGG_ENABLE_SIMULATED")}
      ${kpi("External providers", security.externalProvidersConfigured || 0, `${security.externalProvidersEnabled || 0} enabled`)}
      ${kpi("Signing key", security.signingKeyId || "—", "ed25519 contract key")}
    </div>

    <div class="grid two">
      <section class="card">
        <div class="card-head"><div><h2>Access tokens</h2><p class="muted small">Hashed with a server pepper; values are shown once at creation.</p></div></div>
        <div class="table-wrap"><table><thead><tr><th>Name</th><th>Role</th><th>Created</th><th>Last used</th></tr></thead><tbody>
          ${state.tokens.map((token) => `<tr><td>${esc(token.name)}</td><td>${badge(token.role)}</td><td class="small muted">${esc(fmtWhen(token.createdAt))}</td><td class="small muted">${esc(token.lastUsedAt ? fmtWhen(token.lastUsedAt) : "never")}</td></tr>`).join("") || `<tr><td colspan="4" class="muted">Token list loads on demand.</td></tr>`}
        </tbody></table></div>
        <form class="row" data-form="create-token" style="margin-top:12px">
          <label class="field"><span>Name</span><input name="name" placeholder="ci-operator" required></label>
          <label class="field"><span>Role</span><select name="role"><option value="viewer">viewer</option><option value="operator" selected>operator</option><option value="admin">admin</option></select></label>
          <button class="btn" type="submit">Mint token</button>
        </form>
        <div class="row" style="margin-top:10px">
          <button type="button" class="btn small ghost" data-action="load-tokens">Load token metadata</button>
          <button type="button" class="btn small" data-action="scan">Scan for secrets</button>
        </div>
        <div id="scan-result" style="margin-top:10px"></div>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>Provider posture</h2><p class="muted small">External inference is opt-in and empty by default.</p></div></div>
        <div class="callout">External providers configured: <strong>${security.externalProvidersConfigured || 0}</strong>. Set entries in <code>data/providers.json</code> with <code>enabled: true</code> and the API key in its env var if you explicitly want one. Model Cloud never ships keys.</div>
        <div class="callout" style="margin-top:10px">Simulated fallback: <strong>${security.simulatedOutputEnabled ? "enabled" : "disabled"}</strong>. When disabled, missing infrastructure returns <code>503 awaiting_infrastructure</code>.</div>
        <button type="button" class="btn ghost small" style="margin-top:10px" data-action="view-logs">Recent service logs</button>
      </section>
    </div>

    <section class="card">
      <div class="card-head"><div><h2>Audit history</h2><p class="muted small">Every mutation, denial and inference call is appended to JSONL.</p></div>
        <button type="button" class="btn small ghost" data-action="load-audit">Load 100</button></div>
      <div id="audit-table">${snap?.audit?.length ? `<div class="table-wrap"><table><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Target</th><th>Outcome</th></tr></thead><tbody>
        ${snap.audit.map((entry) => `<tr><td class="small muted nowrap">${esc(fmtWhen(entry.at))}</td><td>${esc(entry.actor)}</td><td class="mono small">${esc(entry.action)}</td><td class="small muted truncate">${esc(entry.target || "—")}</td><td>${badge(entry.outcome, entry.outcome)}</td></tr>`).join("")}
      </tbody></table></div>` : `<div class="empty">No audit entries loaded.</div>`}</div>
    </section>`;
}

/* ---------- actions ---------- */

async function downloadFile(url, filename) {
  if (!state.token) throw new Error("Sign in before downloading artifacts");
  const response = await fetch(url, { headers: { authorization: `Bearer ${state.token}` } });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload?.error?.message || `Download failed with HTTP ${response.status}`);
  }
  const blob = await response.blob();
  const link = document.createElement("a");
  const href = URL.createObjectURL(blob);
  link.href = href;
  link.download = filename || "artifact.bin";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}

async function withBusy(button, task) {
  const original = button?.innerHTML;
  if (button) {
    button.disabled = true;
    button.innerHTML = `<span class="spin"></span>`;
  }
  try {
    return await task();
  } finally {
    if (button) {
      button.disabled = false;
      button.innerHTML = original;
    }
  }
}

function formValues(form) {
  const data = {};
  for (const element of form.elements) {
    if (!element.name) continue;
    if (element.type === "file") {
      data[element.name] = element.files?.[0] ?? null;
    } else {
      data[element.name] = element.value;
    }
  }
  return data;
}

async function handleAction(action, element) {
  const dataset = element.dataset;
  switch (action) {
    case "probe-runtime": {
      const result = await api(`/v1/runtimes/${encodeURIComponent(dataset.id)}/probe`, { method: "POST" });
      toast(`${dataset.id}: ${result.runtime.status}`);
      await refreshData({ quiet: true });
      break;
    }
    case "download-version": {
      await downloadFile(
        `/v1/registry/models/${encodeURIComponent(dataset.model)}/versions/${encodeURIComponent(dataset.version)}/download`,
        dataset.filename,
      );
      toast("Artifact download started");
      break;
    }
    case "download-dataset": {
      await downloadFile(`/v1/registry/datasets/${encodeURIComponent(dataset.id)}/download`, dataset.filename);
      toast("Dataset download started");
      break;
    }
    case "verify-version": {
      const result = await api(
        `/v1/registry/models/${encodeURIComponent(dataset.model)}/versions/${encodeURIComponent(dataset.version)}/verify`,
        { method: "POST" },
      );
      toast(`Checksum ${result.version.status}`, result.version.status !== "verified");
      await refreshData({ quiet: true });
      break;
    }
    case "delete-version": {
      if (!confirm(`Remove version ${dataset.version}? The blob is deleted when unreferenced.`)) return;
      await api(`/v1/registry/models/${encodeURIComponent(dataset.model)}/versions/${encodeURIComponent(dataset.version)}`, { method: "DELETE" });
      toast("Version removed");
      await refreshData({ quiet: true });
      break;
    }
    case "delete-model": {
      if (!confirm(`Delete model "${dataset.name}" and all its versions?`)) return;
      await api(`/v1/registry/models/${encodeURIComponent(dataset.id)}`, { method: "DELETE" });
      toast("Model deleted");
      await refreshData({ quiet: true });
      break;
    }
    case "delete-dataset": {
      if (!confirm("Delete this dataset?")) return;
      await api(`/v1/registry/datasets/${encodeURIComponent(dataset.id)}`, { method: "DELETE" });
      toast("Dataset deleted");
      await refreshData({ quiet: true });
      break;
    }
    case "discover": {
      const result = await api("/v1/registry/discover");
      const host = $("#discover-result");
      if (host) {
        host.innerHTML = result.files.length === 0
          ? `<div class="callout" style="margin:8px 0">No local model files found in ${result.roots.map((root) => `<code>${esc(root)}</code>`).join(", ")}. Nothing is downloaded automatically.</div>`
          : `<div class="callout ok" style="margin:8px 0"><strong>${result.files.length} local artifact(s)</strong><div class="table-wrap" style="margin-top:8px"><table><thead><tr><th>File</th><th>Format</th><th>Size</th><th>Status</th></tr></thead><tbody>
              ${result.files.map((file) => `<tr><td class="mono small truncate">${esc(file.path)}</td><td>${esc(file.format)}</td><td class="mono">${fmtBytes(file.sizeBytes)}</td><td>${file.alreadyRegistered ? badge(`${file.registeredModel}@${file.registeredVersion}`, "available") : badge(file.registrationCheck === "unverified" ? "checksum unavailable" : "available to adopt")}</td></tr>`).join("")}
            </tbody></table></div></div>`;
      }
      toast(`${result.files.length} local artifact(s) found`);
      break;
    }
    case "view-job-logs": {
      const result = await api(`/v1/jobs/${encodeURIComponent(dataset.id)}/logs?limit=400`);
      openModal(`Job ${dataset.id}`, result.logs.map((line) => `${line.at}  ${line.level.toUpperCase()}  ${line.message}${line.meta ? `  ${JSON.stringify(line.meta)}` : ""}`).join("\n") || "No log lines.");
      break;
    }
    case "cancel-job": {
      await api(`/v1/jobs/${encodeURIComponent(dataset.id)}/cancel`, { method: "POST" });
      toast("Cancellation requested");
      await refreshData({ quiet: true });
      break;
    }
    case "refresh": {
      await refreshData();
      toast("Refreshed");
      break;
    }
    case "health": {
      const result = await api(`/v1/deployments/${encodeURIComponent(dataset.environment)}/health`);
      toast(`Health: ${result.health.ok ? "pass" : "fail"}`, !result.health.ok);
      await refreshData({ quiet: true });
      break;
    }
    case "rollback": {
      if (!confirm(`Roll ${dataset.environment} back to the previous deployment?`)) return;
      const result = await api(`/v1/deployments/${encodeURIComponent(dataset.environment)}/rollback`, { method: "POST" });
      toast(`Rolled back to ${result.deployment.model?.modelName || "previous"} (${result.deployment.status})`);
      await refreshData({ quiet: true });
      break;
    }
    case "handshake": {
      const result = await api(`/v1/integrations/${encodeURIComponent(dataset.app)}/handshake`, { method: "POST" });
      openModal(`${dataset.app} · signed handshake`, result.handshake);
      break;
    }
    case "show-public-key": {
      const result = await api("/v1/integrations/public-key");
      openModal("Ed25519 public key", result);
      break;
    }
    case "scan": {
      const result = await api("/v1/security/scan", { method: "POST" });
      $("#scan-result").innerHTML = result.clean
        ? `<div class="callout ok">Scanned ${result.filesScanned} file(s): no credential patterns found.</div>`
        : `<div class="callout bad"><strong>${result.findings.length} finding(s)</strong>${result.findings.map((finding) => `<div class="small">${esc(finding.file)} · ${esc(finding.rule)} · ${finding.count}×</div>`).join("")}</div>`;
      toast(result.clean ? "Secret scan clean" : "Secret patterns found", !result.clean);
      break;
    }
    case "load-audit": {
      const result = await api("/v1/audit?limit=100");
      $("#audit-table").innerHTML = `<div class="table-wrap"><table><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Target</th><th>Outcome</th></tr></thead><tbody>
        ${result.entries.map((entry) => `<tr><td class="small muted nowrap">${esc(fmtWhen(entry.at))}</td><td>${esc(entry.actor)}</td><td class="mono small">${esc(entry.action)}</td><td class="small muted truncate">${esc(entry.target || "—")}</td><td>${badge(entry.outcome, entry.outcome)}</td></tr>`).join("") || `<tr><td colspan="5" class="muted">No entries.</td></tr>`}
      </tbody></table></div>`;
      break;
    }
    case "load-tokens": {
      const result = await api("/v1/auth/tokens");
      state.tokens = result.tokens;
      renderView();
      break;
    }
    case "view-logs": {
      const result = await api("/v1/logs?limit=150");
      openModal("Service logs", result.logs.map((line) => `${line.at}  ${line.level.toUpperCase()}  ${line.message}${line.fields ? `  ${JSON.stringify(line.fields)}` : ""}`).join("\n") || "No log lines.");
      break;
    }
    default:
      break;
  }
}

async function handleForm(form) {
  const kind = form.dataset.form;
  const values = formValues(form);
  const submit = form.querySelector('button[type="submit"]');

  switch (kind) {
    case "create-model": {
      await withBusy(submit, async () => {
        await api("/v1/registry/models", {
          method: "POST",
          json: {
            name: values.name,
            title: values.title || values.name,
            kind: values.kind,
            description: values.description,
            license: values.license,
          },
        });
      });
      toast(`Model ${values.name} registered`);
      form.reset();
      await refreshData({ quiet: true });
      break;
    }
    case "create-dataset": {
      const result = await withBusy(submit, () =>
        api("/v1/registry/datasets", {
          method: "POST",
          json: { name: values.name, format: values.format, content: values.content, filename: `dataset.${values.format}` },
        }),
      );
      toast(`Dataset registered: ${result.dataset.rows} rows`);
      form.reset();
      await refreshData({ quiet: true });
      break;
    }
    case "upload-version": {
      const modelId = form.dataset.id;
      const file = values.file;
      if (!file) return;
      const query = new URLSearchParams({ filename: file.name });
      if (values.version) query.set("version", values.version);
      if (values.runtimeHint) query.set("runtimeHint", values.runtimeHint);
      if (values.runtimeModel) query.set("runtimeModel", values.runtimeModel);
      const result = await withBusy(submit, () =>
        api(`/v1/registry/models/${encodeURIComponent(modelId)}/versions/${encodeURIComponent(values.version || "auto")}?${query.toString()}`, {
          method: "PUT",
          body: file,
          headers: { "content-type": "application/octet-stream" },
        }),
      );
      toast(`Uploaded ${result.version.filename} (${shortHash(result.version.sha256)})`);
      form.reset();
      await refreshData({ quiet: true });
      break;
    }
    case "import-version": {
      const result = await withBusy(submit, () =>
        api(`/v1/registry/models/${encodeURIComponent(form.dataset.id)}/versions/import`, {
          method: "POST",
          json: { path: values.path, version: values.version || undefined, runtimeHint: values.runtimeHint || undefined },
        }),
      );
      toast(`Adopted ${result.version.filename}`);
      form.reset();
      await refreshData({ quiet: true });
      break;
    }
    case "run-text": {
      const host = $("#text-result");
      host.innerHTML = `<div class="callout">Running local generation…</div>`;
      try {
        const result = await withBusy(submit, () =>
          api("/v1/text/generate", {
            method: "POST",
            json: {
              prompt: values.prompt,
              model: values.model || undefined,
              maxTokens: Number(values.maxTokens) || 256,
              temperature: Number(values.temperature),
            },
          }),
        );
        host.innerHTML = `<div class="callout ok"><div class="row" style="justify-content:space-between"><span>${badge(result.adapter, "available")} ${result.simulated ? badge("SIMULATED", "warn") : ""}</span><span class="small muted mono">${result.latencyMs}ms · ${esc(result.model || "auto")}</span></div>
          <div class="output-box" style="margin-top:10px">${esc(result.output.text)}</div>
          <div class="small muted" style="margin-top:8px">${esc(result.note || "Local runtime output. Not simulated.")}</div></div>`;
      } catch (error) {
        host.innerHTML = `<div class="callout bad">${describeError(error)}</div>`;
      }
      break;
    }
    case "run-embed": {
      const host = $("#embed-result");
      try {
        const result = await withBusy(submit, () =>
          api("/v1/embeddings", {
            method: "POST",
            json: { input: values.input.split("\n").map((line) => line.trim()).filter(Boolean), model: values.model || undefined },
          }),
        );
        host.innerHTML = `<div class="callout ok">${badge(result.adapter, "available")} <span class="small muted mono">${result.output.dimensions}d · ${result.latencyMs}ms</span>
          <div class="output-box" style="margin-top:10px">${result.output.embeddings.map(embeddingLine).join("\n")}</div>
          <div class="small muted" style="margin-top:8px">${esc(result.note || "")}</div></div>`;
      } catch (error) {
        host.innerHTML = `<div class="callout bad">${describeError(error)}</div>`;
      }
      break;
    }
    case "run-classify": {
      const host = $("#classify-result");
      try {
        const result = await withBusy(submit, () =>
          api("/v1/classify", { method: "POST", json: { datasetId: values.datasetId, text: values.text } }),
        );
        host.innerHTML = `<div class="callout ok"><div class="row" style="justify-content:space-between"><span>${badge(result.output.label, "available")} <span class="small muted mono">confidence ${(result.output.confidence * 100).toFixed(1)}%</span></span><span class="small muted mono">${result.latencyMs}ms · ${result.output.trainingRows} rows</span></div>
          <div style="margin-top:10px" class="grid">
            ${result.output.scores.slice(0, 6).map((score) => `<div class="score-row"><span>${esc(score.label)}</span><div class="score-bar"><span style="width:${(score.score * 100).toFixed(1)}%"></span></div><span>${(score.score * 100).toFixed(1)}%</span></div>`).join("")}
          </div>
          <div class="small muted" style="margin-top:8px">${esc(result.note || "")}</div></div>`;
      } catch (error) {
        host.innerHTML = `<div class="callout bad">${describeError(error)}</div>`;
      }
      break;
    }
    case "run-eval": {
      const host = $("#eval-result");
      try {
        const result = await withBusy(submit, () =>
          api("/v1/eval", { method: "POST", json: { datasetId: values.datasetId, mode: values.mode } }),
        );
        const evaluation = result.evaluation;
        host.innerHTML = `<div class="callout ${evaluation.split.strategy === "train-on-all" ? "warn" : "ok"}">
          <div class="row" style="justify-content:space-between"><strong>${esc(evaluation.mode)}</strong>${badge(evaluation.split.strategy, "pending-infrastructure")}</div>
          <div class="grid kpi" style="margin-top:10px">${Object.entries(evaluation.metrics).map(([key, value]) => kpi(key, value)).join("")}</div>
          ${evaluation.perLabel.length ? `<div class="table-wrap" style="margin-top:10px"><table><thead><tr><th>Label</th><th>Support</th><th>Correct</th><th>Accuracy</th></tr></thead><tbody>${evaluation.perLabel.map((row) => `<tr><td>${esc(row.label)}</td><td class="mono">${row.support}</td><td class="mono">${row.correct}</td><td class="mono">${(row.accuracy * 100).toFixed(1)}%</td></tr>`).join("")}</tbody></table></div>` : ""}
          <div class="small muted" style="margin-top:8px">${esc(evaluation.note)}</div></div>`;
      } catch (error) {
        host.innerHTML = `<div class="callout bad">${describeError(error)}</div>`;
      }
      break;
    }
    case "run-compare": {
      const result = await withBusy(submit, () =>
        api("/v1/jobs", {
          method: "POST",
          json: {
            workflow: "model.compare",
            input: { modelA: values.modelA, modelB: values.modelB, datasetId: values.datasetId },
          },
        }),
      );
      toast(`Comparison queued: ${result.job.id}`);
      state.view = "jobs";
      await refreshData({ quiet: true });
      startAutoRefresh();
      break;
    }
    case "create-job": {
      let parsed;
      try {
        parsed = JSON.parse(values.input);
      } catch {
        throw new Error("Workflow input must be valid JSON");
      }
      const result = await withBusy(submit, () =>
        api("/v1/jobs", { method: "POST", json: { workflow: values.workflow, input: parsed } }),
      );
      toast(`Job queued: ${result.job.id}`);
      form.reset();
      const input = $("#workflow-input");
      if (input) input.value = JSON.stringify(WORKFLOW_EXAMPLES[values.workflow] || {}, null, 2);
      await refreshData({ quiet: true });
      break;
    }
    case "promote": {
      const environment = form.dataset.environment;
      const [model, version] = values.ref.split("@");
      const result = await withBusy(submit, () =>
        api(`/v1/deployments/${encodeURIComponent(environment)}/promote`, {
          method: "POST",
          json: { model, version },
        }),
      );
      toast(`${environment}: ${result.deployment.status}`, result.deployment.status !== "active");
      await refreshData({ quiet: true });
      break;
    }
    case "create-token": {
      const result = await withBusy(submit, () =>
        api("/v1/auth/tokens", { method: "POST", json: { name: values.name, role: values.role } }),
      );
      openModal("New token (shown once)", { token: result.token, record: result.record });
      form.reset();
      break;
    }
    default:
      break;
  }
}

/* ---------- wiring ---------- */

document.addEventListener("click", async (event) => {
  const navButton = event.target.closest("[data-nav]");
  if (navButton) {
    state.view = navButton.dataset.nav;
    clearBanner();
    renderView();
    startAutoRefresh();
    if (state.view === "jobs") await refreshData({ quiet: true });
    return;
  }
  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) return;
  try {
    await handleAction(actionButton.dataset.action, actionButton);
  } catch (error) {
    banner(describeError(error));
    toast(error.message, true);
  }
});

document.addEventListener("submit", async (event) => {
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault();
  try {
    clearBanner();
    await handleForm(form);
  } catch (error) {
    banner(describeError(error));
    toast(error.message, true);
  }
});

$("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const token = $("#token").value.trim();
  if (!token) return;
  const button = $("#login-btn");
  button.disabled = true;
  button.textContent = "Checking…";
  try {
    const response = await fetch("/v1/auth/me", { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(response.status === 401 ? "That token was not accepted." : `HTTP ${response.status}`);
    const payload = await response.json();
    state.token = token;
    state.principal = payload.principal;
    localStorage.setItem(TOKEN_KEY, token);
    $("#login-error").hidden = true;
    $("#token").value = "";
    showShell();
    await refreshData();
    startAutoRefresh();
  } catch (error) {
    const box = $("#login-error");
    box.textContent = error.message;
    box.hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = "Enter control plane";
  }
});

$("#logout").addEventListener("click", () => signOut(""));
$("#refresh").addEventListener("click", () => refreshData());
$("#modal-close").addEventListener("click", closeModal);
$("#modal").addEventListener("click", (event) => {
  if (event.target.id === "modal") closeModal();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeModal();
});

document.addEventListener("change", (event) => {
  if (event.target.id !== "workflow-select") return;
  const input = $("#workflow-input");
  if (input) input.value = JSON.stringify(WORKFLOW_EXAMPLES[event.target.value] || {}, null, 2);
  const help = $("#workflow-help");
  if (help) {
    const workflow = state.workflows.find((entry) => entry.kind === event.target.value);
    help.textContent = workflow ? workflow.steps.map((step) => step.label).join(" → ") : "";
  }
});

async function boot() {
  renderNav();
  if (!state.token) {
    showLogin("");
    return;
  }
  try {
    const me = await api("/v1/auth/me");
    state.principal = me.principal;
    showShell();
    await refreshData();
    startAutoRefresh();
    const input = $("#workflow-input");
    if (input) input.value = JSON.stringify(WORKFLOW_EXAMPLES["registry.verify"], null, 2);
  } catch {
    signOut("Your saved token was rejected. Sign in again.");
  }
}

void boot();
