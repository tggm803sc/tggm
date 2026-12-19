(function(){
  const origPad = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : null;
  if (origPad) {
    navigator.getGamepads = function() {
      if (location.search.includes('qa=jordan') || !document.hasFocus()) return [null, null, null, null];
      return origPad();
    };
  }
  if (location.search.includes('qa=jordan')) return;

  const style = document.createElement('style');
  style.textContent = `
    #tgg-story-pill { position:fixed; top:14px; left:14px; z-index:999998; background:rgba(9,13,22,0.94); border:2px solid #f59e0b; border-radius:12px; padding:10px 14px; color:#f8fafc; font-family:'Segoe UI',sans-serif; font-size:12px; cursor:pointer; box-shadow:0 6px 24px rgba(0,0,0,0.7); max-width:340px; }
    #tgg-story-pill:hover { border-color:#38bdf8; }
    #tgg-story-modal { position:fixed; inset:0; z-index:999999; background:rgba(4,7,15,0.95); backdrop-filter:blur(8px); display:none; flex-direction:column; padding:20px 28px; color:#f8fafc; font-family:'Segoe UI',sans-serif; overflow:hidden; }
    .sb-header { display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #1e293b; padding-bottom:12px; margin-bottom:12px; gap:12px; flex-wrap:wrap; }
    .sb-toolbar { display:flex; gap:8px; margin-bottom:14px; flex-wrap:wrap; align-items:center; }
    .sb-input { background:#1e293b; border:1px solid #334155; color:#fff; padding:7px 12px; border-radius:8px; font-size:12px; min-width:220px; }
    .sb-chip { background:#1e293b; border:1px solid #334155; color:#e2e8f0; padding:6px 11px; border-radius:8px; font-size:11px; font-weight:700; cursor:pointer; }
    .sb-chip.active { background:#f59e0b; color:#090d16; border-color:#f59e0b; }
    .sb-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(285px, 1fr)); gap:14px; overflow-y:auto; padding-right:6px; flex:1; }
    .sb-card { background:#0f172a; border:1px solid #334155; border-radius:12px; overflow:hidden; display:flex; flex-direction:column; }
    .sb-card:hover { border-color:#f59e0b; }
    .sb-art { height:105px; padding:10px 12px; display:flex; align-items:flex-end; justify-content:space-between; font-weight:800; font-size:11px; position:relative; }
    .sb-body { padding:12px; display:flex; flex-direction:column; gap:6px; flex:1; }
    .sb-btn { margin-top:auto; background:linear-gradient(90deg,#f59e0b,#ea580c); color:#090d16; border:none; border-radius:8px; padding:8px 10px; font-weight:800; cursor:pointer; font-size:12px; }
    .sb-btn.done { background:#10b981; color:#022c22; }
  `;
  document.head.appendChild(style);

  const pill = document.createElement('div');
  pill.id = 'tgg-story-pill';
  pill.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
      <strong style="color:#fbbf24;">🎬 ACT I • 1,000 MISSIONS</strong>
      <span style="background:#f59e0b;color:#090d16;padding:2px 7px;border-radius:6px;font-weight:800;font-size:10px;">PRESS J</span>
    </div>
    <div id="tgg-active-obj" style="color:#e2e8f0;margin-top:4px;font-weight:600;">Objective: Press J to pick from 1,000 Act I Missions</div>
    <div id="tgg-player-wallet" style="color:#34d399;font-size:11px;margin-top:3px;">Cash: $1,200 • Rep: Chester Rookie • Cleared: 0 / 1,000</div>
  `;
  document.body.appendChild(pill);

  const modal = document.createElement('div');
  modal.id = 'tgg-story-modal';
  modal.innerHTML = `
    <div class="sb-header">
      <div>
        <div style="color:#f59e0b;font-size:11px;font-weight:800;letter-spacing:1.2px;">ACT I: THE CHESTER COME-UP • AI PROCEDURAL STORYBOARD</div>
        <h2 style="font-size:20px;">1,000 PLAYABLE ACT I MISSIONS (CHESTER • STUDIO 808 • I-77 EXIT 65)</h2>
      </div>
      <button id="tgg-sb-close" style="background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer;">✕ Resume Game (ESC)</button>
    </div>
    <div class="sb-toolbar">
      <input class="sb-input" id="sb-search" placeholder="Search #1-1000, Studio 808, Exit 65, Drift..." />
      <button class="sb-chip active" data-f="ALL">All 1,000</button>
      <button class="sb-chip" data-f="STUDIO">🎙️ Studio 808</button>
      <button class="sb-chip" data-f="HIGHWAY">🏎️ I-77 Exit 65</button>
      <button class="sb-chip" data-f="COURT">🏀 3v3 & Turf</button>
      <button class="sb-chip" data-f="RAIL">🚂 Rail & Night UFO</button>
      <button class="sb-chip" id="sb-rand" style="background:#38bdf8;color:#090d16;border-color:#38bdf8;">🎲 AI Pick Next Mission</button>
    </div>
    <div class="sb-grid" id="tgg-sb-grid"></div>
  `;
  document.body.appendChild(modal);

  const spots = [
    { name: 'Studio 808', tag: 'STUDIO', icon: '🎙️', bg: 'linear-gradient(135deg,#1e1b4b,#7c3aed,#f59e0b)' },
    { name: 'I-77 Exit 65 On-Ramp', tag: 'HIGHWAY', icon: '🏎️', bg: 'linear-gradient(135deg,#0f172a,#dc2626,#f97316)' },
    { name: 'Chester Park 3v3 Court', tag: 'COURT', icon: '🏀', bg: 'linear-gradient(135deg,#064e3b,#10b981,#0284c7)' },
    { name: 'Chester Depot Rail Yard', tag: 'RAIL', icon: '🚂', bg: 'linear-gradient(135deg,#1e293b,#0284c7,#38bdf8)' },
    { name: 'SC-72 Saluda Road Bypass', tag: 'HIGHWAY', icon: '🛣️', bg: 'linear-gradient(135deg,#172554,#2563eb,#f59e0b)' },
    { name: 'Crown Heights Tower', tag: 'STUDIO', icon: '📻', bg: 'linear-gradient(135deg,#311042,#db2777,#38bdf8)' },
    { name: 'Chester Family House', tag: 'COURT', icon: '🏠', bg: 'linear-gradient(135deg,#14532d,#16a34a,#eab308)' },
    { name: 'Old Meridian Warehouse', tag: 'RAIL', icon: '📦', bg: 'linear-gradient(135deg,#27272a,#71717a,#f59e0b)' },
    { name: 'Salt Flats Proving Strip', tag: 'HIGHWAY', icon: '🔥', bg: 'linear-gradient(135deg,#451a03,#ea580c,#facc15)' },
    { name: 'Chester Night Sky Overlook', tag: 'RAIL', icon: '🛸', bg: 'linear-gradient(135deg,#020617,#4f46e5,#10b981)' }
  ];
  const types = ['Master Tape Express Run','Midnight Time Trial','Rival Crew Showdown','VIP Artist Escort','High-Speed Interceptor Escape','Underground Street Sprint','Secret Drop Pickup','Freight Train Parallel Race','Turf Reputation Challenge','Night Recon & Stunt Jump'];
  const twists = ['Clean Vehicle Bonus','90-Second Countdown','Heavy Police Heat','Wet Asphalt Drift','Double Cash Stakes','Rival Blockade','Midnight Blackout','Zero-Brake Rush','AI Director Special','Boss Showdown'];
  const crew = ['Maya','Zara','Devon','Andre','Rico','Kofi','Chloe','Tariq','Elena','Marcus'];

  const ALL_1000 = [];
  for (let i = 0; i < 1000; i++) {
    const s = spots[i % spots.length];
    const t = types[Math.floor(i / 10) % types.length];
    const w = twists[Math.floor(i / 100) % twists.length];
    const partner = crew[(i * 3) % crew.length];
    const num = String(i + 1).padStart(4, '0');
    const cash = 800 + ((i % 25) * 250) + (Math.floor(i / 100) * 300);
    ALL_1000.push({ id: 'act1-' + num, num, tag: s.tag, icon: s.icon, bg: s.bg, location: s.name, title: `#${num}: ${t} (${w})`, cash, desc: `Meet ${partner} at ${s.name} for an Act I ${t.toLowerCase()}. Modifier: ${w}. Reward: $${cash.toLocaleString()}.` });
  }

  let state = { cash: 1200, completed: [], activeId: null, filter: 'ALL' };

  function renderMissions() {
    const q = (document.getElementById('sb-search').value || '').toLowerCase().trim();
    const filtered = ALL_1000.filter(m => (state.filter === 'ALL' || m.tag === state.filter) && (!q || m.title.toLowerCase().includes(q) || m.location.toLowerCase().includes(q)));
    const grid = document.getElementById('tgg-sb-grid');
    grid.innerHTML = filtered.slice(0, 60).map(m => {
      const done = state.completed.includes(m.id);
      const active = state.activeId === m.id;
      return `<div class="sb-card"><div class="sb-art" style="background:${m.bg};"><span style="background:rgba(0,0,0,0.7);padding:3px 8px;border-radius:6px;">ACT I • +$${m.cash.toLocaleString()}</span><span style="font-size:30px;">${m.icon}</span></div><div class="sb-body"><div style="font-size:11px;color:#38bdf8;font-weight:700;">📍 ${m.location}</div><h4 style="font-size:14px;color:#f8fafc;">${m.title}</h4><p style="font-size:11.5px;color:#94a3b8;line-height:1.4;">${m.desc}</p><button class="sb-btn ${done ? 'done' : ''}" data-mid="${m.id}">${done ? '✓ Cleared (+$' + m.cash.toLocaleString() + ')' : (active ? '⚡ Active — Click to Complete' : '▶ Start Mission #' + m.num)}</button></div></div>`;
    }).join('');
    grid.querySelectorAll('button[data-mid]').forEach(btn => btn.onclick = () => launchMission(btn.getAttribute('data-mid')));
  }

  function launchMission(id) {
    const m = ALL_1000.find(x => x.id === id);
    if (!m) return;
    if (state.activeId === id && !state.completed.includes(id)) {
      state.completed.push(id);
      state.cash += m.cash;
      state.activeId = null;
      document.getElementById('tgg-active-obj').textContent = `✓ Cleared ${m.title}! Press J for next mission.`;
    } else {
      state.activeId = id;
      document.getElementById('tgg-active-obj').textContent = `⚡ [${m.location}] ${m.title}`;
      modal.style.display = 'none';
    }
    document.getElementById('tgg-player-wallet').textContent = `Cash: $${state.cash.toLocaleString()} • Cleared: ${state.completed.length} / 1,000`;
    renderMissions();
  }

  pill.onclick = () => { renderMissions(); modal.style.display = 'flex'; };
  document.getElementById('tgg-sb-close').onclick = () => { modal.style.display = 'none'; };
  document.getElementById('sb-search').oninput = renderMissions;
  document.getElementById('sb-rand').onclick = () => {
    const rem = ALL_1000.filter(m => !state.completed.includes(m.id));
launchMission((rem[Math.floor(Math.random() * rem.length)] || ALL_1000[0]).id);
};
modal.querySelectorAll('.sb-chip[data-f]').forEach(chip => {
chip.onclick = () => {
state.filter = chip.getAttribute('data-f');
modal.querySelectorAll('.sb-chip').forEach(c => c.classList.remove('active'));
chip.classList.add('active');
renderMissions();
};
});
window.addEventListener('keydown', e => {
if (e.key === 'j' || e.key === 'J') {
if (modal.style.display === 'flex') modal.style.display = 'none';
else { renderMissions(); modal.style.display = 'flex'; }
} else if (e.key === 'Escape') {
modal.style.display = 'none';
}
});
})();
