import { mountPaintReflectionLab } from './paint-reflection-lab.js';
import { makeBuildBrief, readDraftBuild } from './build-brief.mjs';
import { mountCandidateReviewBoard } from './candidate-review-board.js';

const messages = {
  'not-found': 'No matching pull-request build is visible for this exact head yet.',
  running: 'The latest matching preview build has not finished.',
  'not-passing': 'The latest matching run did not pass. An older success will not be shown as current.',
  moved: 'The draft changed while checking. Check again against the new head.',
  'no-artifact': 'The build passed, but there is no unexpired preview artifact visible.',
  'artifact-found': 'GitHub lists a passing preview build and an unexpired artifact for this draft head. The game has not been played or published by this check.',
};

export function mountBuildDesk(root = document) {
  const workspaces = root.querySelector('[aria-labelledby="production-workspaces"]');
  if (!workspaces || root.getElementById('ai-build-desk')) return;
  const desk = root.createElement('section');
  desk.id = 'ai-build-desk';
  desk.className = 'panel';
  desk.setAttribute('aria-labelledby', 'ai-build-title');
  desk.innerHTML = `
    <div class="section-head"><div><span class="eyebrow">TGG WORLD · DRAFT PRODUCTION</span>
      <h2 id="ai-build-title">AI Director &amp; Build Desk</h2>
      <p>Send one playable change through writing, building and independent review. This desk does not start agents, make model calls or publish releases.</p>
    </div></div>
    <nav class="actions" aria-label="Director workspaces">
      <a class="button secondary" href="https://tggm803sc.github.io/tgg-os/#production" target="_blank" rel="noopener">TGG Headquarters</a>
      <a class="button secondary" href="../world.html" target="_blank" rel="noopener">Open TGG World · More → Agency HQ</a>
      <a class="button secondary" href="#candidate-review">Review a candidate</a>
      <a class="button secondary" href="https://github.com/tggm803sc/tggm/actions/workflows/tgg-live-preview.yml" target="_blank" rel="noopener">GitHub preview builds</a>
    </nav>
    <form id="director-brief-form">
      <h3>1. Brief the team</h3>
      <p>Director sets the scope. Scriptwriter prepares the beat. Final assets and code go to the builder; a supervisor checks the exact build.</p>
      <label>Area<select name="area">
        <option value="audio">Audio</option><option value="characters">Characters</option><option value="environment">World and environments</option>
        <option value="missions">Story and missions</option><option value="controls">Controls and accessibility</option>
        <option value="performance">Performance</option><option value="studio">Creation tools</option>
      </select></label>
      <label>What should change?<textarea name="goal" required minlength="8" maxlength="700" rows="3" placeholder="Example: Add a quiet box set-down cue when the player first moves into 2B."></textarea></label>
      <label>How should we prove it worked?<textarea name="done" required minlength="8" maxlength="500" rows="2" placeholder="Example: It plays once and respects mute; reloading Continue does not replay it."></textarea></label>
      <button class="button primary" type="submit">Prepare AI build brief</button>
      <label>Copy to your AI builder<textarea id="director-brief-output" rows="8" readonly></textarea></label>
      <p class="note" id="director-brief-status" role="status"></p>
    </form>
    <form id="director-build-form">
      <h3>2. Check a draft build</h3>
      <label>GitHub draft PR number<input name="number" inputmode="numeric" pattern="[1-9][0-9]{0,8}" maxlength="9" required placeholder="e.g. 537"></label>
      <button class="button secondary" type="submit">Check exact draft</button>
      <p class="note" id="director-build-status" role="status" aria-live="polite"></p>
      <div class="actions" id="director-build-links"></div>
    </form>`;
  workspaces.after(desk);
  mountPaintReflectionLab(root,desk);
  const reviewBoard=mountCandidateReviewBoard(root,desk);
  const $ = selector => desk.querySelector(selector);
  const brief = $('#director-brief-form');
  brief.addEventListener('submit', event => {
    event.preventDefault();
    try {
      const record = makeBuildBrief(Object.fromEntries(new FormData(brief)));
      $('#director-brief-output').value = JSON.stringify(record, null, 2);
      $('#director-brief-status').textContent = 'Brief ready to copy. No job has been submitted.';
    } catch (error) {
      $('#director-brief-output').value = '';
      $('#director-brief-status').textContent = error.message;
    }
  });
  const builds = $('#director-build-form');
  let lastRequest = 0;
  builds.addEventListener('submit', async event => {
    event.preventDefault();
    const output = $('#director-build-status');
    const links = $('#director-build-links');
    if (Date.now() - lastRequest < 3000) {
      output.textContent = 'Wait a few seconds before checking again.';
      return;
    }
    lastRequest = Date.now();
    const button = builds.querySelector('button[type=submit]');
    const number = new FormData(builds).get('number');
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), 12000);
    button.disabled = true;
    links.replaceChildren();
    output.textContent = 'Checking public GitHub evidence…';
    try {
      const result = await readDraftBuild(number, { signal: timeout.signal });
      reviewBoard.recordBuild(result);
      output.textContent = result.head.slice(0, 7) + ' · ' + messages[result.state];
      for (const [text, href] of [['Draft PR', result.prUrl], ['Build run', result.runUrl], ['Build artifact details', result.artifactUrl]]) {
        if (!href) continue;
        const link = root.createElement('a');
        link.className = 'button secondary';
        link.href = href;
        link.textContent = text;
        link.target = '_blank';
        link.rel = 'noopener';
        links.append(link);
      }
    } catch (error) {
      reviewBoard.recordBuild(null);
      output.textContent = error.name === 'AbortError' ? 'GitHub did not respond in time.' : error.message;
    } finally {
      clearTimeout(timer);
      button.disabled = false;
    }
  });
  return reviewBoard;
}
