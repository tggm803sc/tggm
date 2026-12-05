/**
 * Evidence report writer.
 *
 * A report is generated only from executed task results. It keeps the raw
 * per-step verdicts, console errors, failed requests, HTTP statuses and
 * screenshot references so a reader can audit every claim.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

export class EvidenceReport {
  constructor({ title, baseURL, evidenceDir, runId, environment = {} }) {
    this.title = title;
    this.baseURL = baseURL;
    this.evidenceDir = evidenceDir;
    this.runId = runId;
    this.environment = environment;
    this.tasks = [];
    this.startedAt = Date.now();
  }

  add(result) {
    this.tasks.push(result);
    return result;
  }

  summary() {
    const counts = { tasks: this.tasks.length, passed: 0, failed: 0, steps: 0, passedSteps: 0, failedSteps: 0 };
    for (const task of this.tasks) {
      if (task.status === 'passed') counts.passed += 1;
      else counts.failed += 1;
      for (const step of task.steps) {
        counts.steps += 1;
        if (step.status === 'passed' || step.status === 'optional') counts.passedSteps += 1;
        if (step.status === 'failed') counts.failedSteps += 1;
      }
    }
    counts.durationMs = Date.now() - this.startedAt;
    return counts;
  }

  async write() {
    await mkdir(this.evidenceDir, { recursive: true });
    const summary = this.summary();
    const json = {
      title: this.title,
      runId: this.runId,
      baseURL: this.baseURL,
      environment: this.environment,
      generatedAt: new Date().toISOString(),
      summary,
      tasks: this.tasks,
    };
    const jsonPath = join(this.evidenceDir, `${this.runId}.json`);
    await writeFile(jsonPath, JSON.stringify(json, null, 2), 'utf8');
    const markdown = this.markdown(summary);
    const markdownPath = join(this.evidenceDir, `${this.runId}.md`);
    await writeFile(markdownPath, markdown, 'utf8');
    const htmlPath = join(this.evidenceDir, `${this.runId}.html`);
    await writeFile(htmlPath, this.html(summary), 'utf8');
    return { jsonPath, markdownPath, htmlPath, summary, json };
  }

  markdown(summary) {
    const lines = [];
    lines.push(`# ${this.title}`);
    lines.push('');
    lines.push(`- Target: ${this.baseURL}`);
    lines.push(`- Run: \`${this.runId}\``);
    lines.push(`- Generated: ${new Date().toISOString()}`);
    if (Object.keys(this.environment).length) {
      lines.push(`- Environment: ${Object.entries(this.environment).map(([key, value]) => `${key}=${value}`).join(' · ')}`);
    }
    lines.push('');
    lines.push(`## Result: ${summary.failed === 0 ? 'PASS' : 'FAIL'} — ${summary.passed}/${summary.tasks} tasks, ${summary.passedSteps}/${summary.steps} steps`);
    lines.push('');
    lines.push('| Task | Viewport | Status | Steps | Console errors | Failed requests |');
    lines.push('|---|---|---|---|---|---|');
    for (const task of this.tasks) {
      const passed = task.steps.filter((step) => step.status === 'passed' || step.status === 'optional').length;
      lines.push(`| ${task.name} | ${task.viewport} | ${task.status.toUpperCase()} | ${passed}/${task.steps.length} | ${task.evidence.consoleErrors.length} | ${task.evidence.failedRequests.length} |`);
    }
    for (const task of this.tasks) {
      lines.push('');
      lines.push(`### ${task.name} — ${task.status.toUpperCase()}`);
      lines.push('');
      if (task.failure) lines.push(`Failure: ${task.failure}`);
      lines.push('');
      lines.push('| # | Action | Status | Detail |');
      lines.push('|---|---|---|---|');
      for (const step of task.steps) {
        lines.push(`| ${step.index + 1} | ${step.action}${step.label ? ` (${step.label})` : ''} | ${step.status} | ${String(step.detail ?? step.error ?? '').replace(/\|/g, '\\|').slice(0, 300)} |`);
      }
      if (task.evidence.consoleErrors.length) {
        lines.push('');
        lines.push('Console errors:');
        for (const entry of task.evidence.consoleErrors.slice(0, 10)) lines.push(`- ${entry.text.slice(0, 300)}`);
      }
      if (task.evidence.failedRequests.length) {
        lines.push('');
        lines.push('Failed requests:');
        for (const entry of task.evidence.failedRequests.slice(0, 10)) lines.push(`- ${entry.method} ${entry.url} — ${entry.error}`);
      }
      if (task.evidence.badResponses.length) {
        lines.push('');
        lines.push('HTTP errors:');
        for (const entry of task.evidence.badResponses.slice(0, 10)) lines.push(`- ${entry.status} ${entry.url}`);
      }
      if (task.screenshots.length) {
        lines.push('');
        for (const file of task.screenshots) lines.push(`![${basename(file)}](${basename(file)})`);
      }
      if (task.video) lines.push(`\nRecording: \`${basename(task.video)}\``);
    }
    return lines.join('\n') + '\n';
  }

  html(summary) {
    const rows = this.tasks.map((task) => {
      const steps = task.steps.map((step) => `<tr><td>${step.index + 1}</td><td>${escapeHtml(step.action)}</td><td class="${step.status}">${step.status}</td><td>${escapeHtml(String(step.detail ?? step.error ?? '').slice(0, 400))}</td></tr>`).join('');
      const shots = task.screenshots.map((file) => `<figure><img src="${escapeHtml(basename(file))}" alt=""><figcaption>${escapeHtml(basename(file))}</figcaption></figure>`).join('');
      const errors = task.evidence.consoleErrors.map((entry) => `<li>${escapeHtml(entry.text.slice(0, 300))}</li>`).join('');
      const failed = task.evidence.failedRequests.map((entry) => `<li>${escapeHtml(entry.method)} ${escapeHtml(entry.url)} — ${escapeHtml(entry.error)}</li>`).join('');
      return `<section class="task ${task.status}">
        <h2>${escapeHtml(task.name)} <span class="badge">${task.status}</span> <small>${escapeHtml(task.viewport)} · ${task.durationMs} ms</small></h2>
        ${task.failure ? `<p class="failure">${escapeHtml(task.failure)}</p>` : ''}
        <table><thead><tr><th>#</th><th>Action</th><th>Status</th><th>Detail</th></tr></thead><tbody>${steps}</tbody></table>
        ${errors ? `<h3>Console errors</h3><ul>${errors}</ul>` : '<p class="ok">No console errors.</p>'}
        ${failed ? `<h3>Failed requests</h3><ul>${failed}</ul>` : ''}
        ${shots ? `<div class="shots">${shots}</div>` : ''}
      </section>`;
    }).join('\n');
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(this.title)}</title>
<style>
 body{font:14px/1.5 system-ui,sans-serif;margin:32px;background:#0b0d12;color:#e8ecf4}
 h1{font-size:24px;margin:0 0 4px} .meta{color:#93a0b8;margin-bottom:20px}
 .task{border:1px solid #232a3a;border-radius:10px;padding:16px;margin:18px 0;background:#111522}
 .task.failed{border-color:#7a2a33}
 .badge{padding:2px 8px;border-radius:99px;background:#1c4d34;font-size:12px;vertical-align:middle}
 .task.failed .badge{background:#5c1f27}
 table{width:100%;border-collapse:collapse;margin:10px 0} th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #202737;vertical-align:top}
 td.passed{color:#6ee7a8} td.failed{color:#ff9aa2}
 .shots{display:flex;gap:12px;flex-wrap:wrap} figure{margin:0;max-width:420px} img{max-width:100%;border:1px solid #2a3347;border-radius:6px}
 figcaption{color:#93a0b8;font-size:12px} .ok{color:#6ee7a8}
 code{background:#1a2030;padding:2px 5px;border-radius:4px}
</style></head><body>
<h1>${escapeHtml(this.title)}</h1>
<div class="meta">${escapeHtml(this.baseURL)} · ${escapeHtml(this.runId)} · ${new Date().toISOString()} · ${summary.passed}/${summary.tasks} tasks passed in ${summary.durationMs} ms</div>
${rows}
</body></html>`;
  }
}
