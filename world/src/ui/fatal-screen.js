/**
 * Fatal boot screen (W1-10).
 *
 * The screen is plain markup with the error and a diagnostics JSON block. The
 * error text is escaped, so a thrown message cannot inject markup.
 */
const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export function fatalScreenHtml(error, { diagnostics = null } = {}) {
  const message = escapeHtml(error?.message || error || 'Unknown error');
  const json = diagnostics ? escapeHtml(JSON.stringify(diagnostics, null, 2)) : '';
  return `
    <div class="fatal-card">
      <span class="fatal-mark">TGG</span>
      <h1>The studio could not start.</h1>
      <p class="fatal-message">${message}</p>
      <div class="row gap wrap">
        <button type="button" data-fatal-reload>Reload studio</button>
        ${diagnostics ? '<button type="button" data-fatal-copy>Copy diagnostics</button>' : ''}
      </div>
      ${json ? `<details><summary>Diagnostics</summary><pre class="fatal-diagnostics">${json}</pre></details>` : ''}
      <small>WebGL 2 and a modern browser are required. Check the console for the full trace.</small>
    </div>`;
}
