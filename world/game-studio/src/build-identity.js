const SHA = /^[0-9a-f]{40}$/;
const RUN = /^[1-9][0-9]{0,19}$/;

export function buildIdentityReceipt(metadata, expected = null) {
  const actual = typeof metadata?.commit === 'string' && SHA.test(metadata.commit) ? metadata.commit : null;
  const pin = typeof expected === 'string' && SHA.test(expected) ? expected : null;
  const status = expected !== null && !pin ? 'invalid-pin' : !actual ? 'unavailable'
    : !pin ? 'reported' : actual === pin ? 'match' : 'mismatch';
  return { schema: 'tgg.studio-build-identity.v1', source: 'package-metadata', status, commit: actual,
    expectedCommit: pin, run: typeof metadata?.run === 'string' && RUN.test(metadata.run) ? metadata.run : null };
}

export function mountBuildIdentity(root = document) {
  const section = root.getElementById('studio-build-identity');
  if (!section) return;
  const browser = root.defaultView;
  const output = section.querySelector('output');
  const download = section.querySelector('button');
  const expected = new URL(browser.location.href).searchParams.get('build');
  const path = new URL('../tgg-preview-build.json', browser.location.href);
  let receipt;
  download.disabled = true;

  function display(metadata) {
    receipt = buildIdentityReceipt(metadata, expected);
    const prefix = { reported: 'Package reports', match: 'Matches pinned commit:',
      mismatch: 'Does not match pinned commit. Package reports', unavailable: 'Build identity unavailable.',
      'invalid-pin': 'Invalid build pin; use the full 40-character commit.' }[receipt.status];
    output.textContent = receipt.commit ? prefix + ' ' + receipt.commit : prefix;
    download.disabled = !receipt.commit;
  }

  download.addEventListener('click', () => {
    if (!receipt?.commit) return;
    const url = browser.URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2) + '\n'], { type: 'application/json' }));
    const link = root.createElement('a');
    link.href = url;
    link.download = 'tgg-studio-build-identity.json';
    section.append(link);
    link.click();
    link.remove();
    browser.setTimeout(() => browser.URL.revokeObjectURL(url), 1000);
  });

  void (async () => {
    try {
      if (!['http:', 'https:'].includes(path.protocol)) return display(null);
      const response = await browser.fetch(path, { mode: 'same-origin', credentials: 'omit',
        cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(4000) });
      display(response.ok && response.headers.get('content-type')?.includes('application/json') ? await response.json() : null);
    } catch {
      display(null);
    }
  })();
}
