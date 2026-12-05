import Link from 'next/link';

export const dynamic = 'force-dynamic';

type Health = { name: string; ok: boolean; detail: string };

async function probe(name: string, baseUrl: string, path: string): Promise<Health> {
  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}${path}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(1800),
      headers: { accept: 'application/json' },
    });
    const payload = await response.json().catch(() => ({}));
    const ok = response.ok && payload?.ok !== false;
    return {
      name,
      ok,
      detail: ok ? 'Live health endpoint responded' : `Health endpoint returned HTTP ${response.status}`,
    };
  } catch (error) {
    return {
      name,
      ok: false,
      detail: error instanceof Error && error.name === 'TimeoutError'
        ? 'Health check timed out'
        : 'Service is unreachable from this TGG App runtime',
    };
  }
}

const systems = [
  { name: 'TGG Source', role: 'Canonical code and repository authority', state: 'Existing TGG service' },
  { name: 'TGG Projects', role: 'Project registry, checkpoints, and event ledger', state: 'Existing TGG service' },
  { name: 'TGG Deploy', role: 'Native hosting, immutable releases, and rollback', state: 'Existing TGG service' },
  { name: 'TGG CI', role: 'Build checks and release certification', state: 'Existing TGG service' },
  { name: 'TGG CONNECT', role: 'Approved provider and Git integrations', state: 'Integration bridge' },
];

const phases = [
  { title: 'Connect source', detail: 'Authorize a repository through the GitHub connection flow. No pasted tokens.', status: 'Next integration' },
  { title: 'Choose hosting', detail: 'Use TGG Native Deploy for TGG-managed releases or Cloudflare Pages for external static hosting.', status: 'Provider setup required' },
  { title: 'Preview first', detail: 'Build from an immutable commit, inspect the preview URL, and run health checks.', status: 'Not yet connected' },
  { title: 'Promote safely', detail: 'Require explicit production promotion and retain rollback history.', status: 'Not yet connected' },
];

export const metadata = {
  title: 'TGG Cloud',
  description: 'TGG-owned hosting and deployment control plane',
};

export default async function TGGCloudPage() {
  const [source, projects, deploy, connect] = await Promise.all([
    probe('TGG Source', process.env.TGG_SOURCE_URL ?? 'http://127.0.0.1:10030', '/health'),
    probe('TGG Projects', process.env.TGG_PROJECTS_URL ?? 'http://127.0.0.1:10020', '/health'),
    probe('TGG Deploy', process.env.TGG_DEPLOY_URL ?? 'http://127.0.0.1:8788', '/v1/health'),
    probe('TGG CONNECT', process.env.TGG_CONNECT_URL ?? 'http://127.0.0.1:10050', '/health'),
  ]);
  const liveServices = [source, projects, deploy, connect];
  const healthyCount = liveServices.filter((service) => service.ok).length;

  return (
    <main style={{ minHeight: '100vh', background: '#080d14', color: '#f4f7fb', padding: '24px clamp(16px,4vw,48px) 56px', fontFamily: 'system-ui,sans-serif' }}>
      <div style={{ maxWidth: 1180, margin: '0 auto' }}>
        <header style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 28 }}>
          <div>
            <div style={{ color: '#c7ff00', fontSize: 11, fontWeight: 900, letterSpacing: 3 }}>TRU GO GETTA / INFRASTRUCTURE</div>
            <h1 style={{ fontSize: 'clamp(34px,6vw,58px)', lineHeight: 1, margin: '12px 0' }}>TGG Cloud</h1>
            <p style={{ color: '#aab7c8', maxWidth: 680, lineHeight: 1.65, margin: 0 }}>One control room for TGG projects, releases, hosting providers, domains, and edge services.</p>
          </div>
          <nav style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <Link href="/" style={navStyle}>TGG Hub</Link>
            <a href="https://dash.cloudflare.com/" target="_blank" rel="noreferrer" style={{ ...navStyle, background: '#c7ff00', color: '#11170a', borderColor: '#c7ff00' }}>Open Cloudflare ↗</a>
          </nav>
        </header>

        <section style={{ border: '1px solid #344256', borderRadius: 18, padding: '20px clamp(16px,3vw,28px)', background: 'linear-gradient(120deg,#152335,#0c131e)', marginBottom: 18 }}>
          <div style={{ color: '#c7ff00', fontSize: 10, letterSpacing: 2, fontWeight: 900 }}>PLATFORM STATUS</div>
          <h2 style={{ fontSize: 25, margin: '9px 0' }}>Control plane foundation</h2>
          <p style={{ color: '#b5c1d0', lineHeight: 1.6, margin: 0 }}>TGG Cloud is being built on existing TGG services. Live checks below run from the TGG App server; an unreachable endpoint is not treated as connected.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
            <span style={pill}>TGG-owned workflow</span><span style={pill}>Provider-neutral design</span><span style={pill}>Preview before production</span>
          </div>
        </section>

        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 12, marginBottom: 24 }}>
          <Metric label="Native deployment" value="TGG Deploy" detail="Existing release engine" />
          <Metric label="External hosting" value="Cloudflare" detail="Connection not verified" />
          <Metric label="Source authority" value="TGG Source" detail="GitHub remains bootstrap path" />
          <Metric label="Live service checks" value={`${healthyCount}/4 healthy`} detail="Server-side checks · current page load" />
        </section>

        <section style={{ marginBottom: 26 }}>
          <SectionTitle eyebrow="LIVE SERVICE HEALTH" title="TGG infrastructure reachability" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 10 }}>
            {liveServices.map((service) => <article key={service.name} style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <h3 style={{ margin: 0, fontSize: 17 }}>{service.name}</h3>
                <span style={{ ...statusPill, borderColor: service.ok ? '#477a52' : '#80504b', color: service.ok ? '#a9e6b4' : '#ffb6aa' }}>{service.ok ? 'HEALTHY' : 'UNREACHABLE'}</span>
              </div>
              <p style={{ color: '#aab7c8', fontSize: 13, lineHeight: 1.5, margin: '10px 0 0' }}>{service.detail}</p>
            </article>)}
          </div>
          <p style={{ color: '#8291a5', fontSize: 11, marginTop: 9 }}>These checks verify only the public health response from this server runtime. They do not certify project data, deployment history, or write permissions.</p>
        </section>

        <section style={{ marginBottom: 26 }}>
          <SectionTitle eyebrow="TGG PLATFORM" title="Connected service architecture" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))', gap: 10 }}>
            {systems.map((system) => <article key={system.name} style={cardStyle}>
              <div style={{ color: '#c7ff00', fontSize: 11, fontWeight: 900, letterSpacing: 1 }}>{system.state.toUpperCase()}</div>
              <h3 style={{ margin: '9px 0 5px', fontSize: 18 }}>{system.name}</h3>
              <p style={{ color: '#aab7c8', fontSize: 13, lineHeight: 1.5, margin: 0 }}>{system.role}</p>
            </article>)}
          </div>
        </section>

        <section style={{ marginBottom: 26 }}>
          <SectionTitle eyebrow="DEPLOYMENT WORKFLOW" title="From repository to live app" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 10 }}>
            {phases.map((phase, index) => <article key={phase.title} style={cardStyle}>
              <div style={{ color: '#c7ff00', fontSize: 11, fontWeight: 900 }}>STEP 0{index + 1} · {phase.status.toUpperCase()}</div>
              <h3 style={{ margin: '10px 0 6px', fontSize: 17 }}>{phase.title}</h3>
              <p style={{ color: '#aab7c8', fontSize: 13, lineHeight: 1.55, margin: 0 }}>{phase.detail}</p>
            </article>)}
          </div>
        </section>

        <section style={{ ...cardStyle, marginBottom: 24 }}>
          <SectionTitle eyebrow="FIRST REFERENCE PROJECT" title="TGG CUT STUDIO" />
          <p style={{ color: '#b5c1d0', lineHeight: 1.6 }}>The first Cloudflare Pages candidate is the TGG CUT STUDIO release branch. Its build is <code>npm run build</code> and its output folder is <code>dist</code>. Start with a preview deployment; do not replace the existing FreeBuff deployment or promote to production automatically.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 9, marginTop: 14 }}>
            <a href="https://github.com/tggm803sc/tgg-studio/tree/freebuff/tgg-cut-studio-release" target="_blank" rel="noreferrer" style={navStyle}>Open release branch ↗</a>
            <a href="https://developers.cloudflare.com/pages/get-started/git-integration/" target="_blank" rel="noreferrer" style={navStyle}>Cloudflare Git setup ↗</a>
          </div>
        </section>

        <footer style={{ color: '#8291a5', fontSize: 12, lineHeight: 1.6, borderTop: '1px solid #273447', paddingTop: 16 }}>
          TGG Cloud currently provides this control-console foundation and server-side health probes. It does not yet operate its own global CDN, DNS network, WAF, or independent edge compute. Provider capabilities will be labeled only after real integration tests.
        </footer>
      </div>
    </main>
  );
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <article style={cardStyle}><div style={{ color: '#8797aa', fontSize: 11, letterSpacing: 1, fontWeight: 800 }}>{label.toUpperCase()}</div><div style={{ fontSize: 23, fontWeight: 850, margin: '8px 0 3px' }}>{value}</div><div style={{ color: '#aab7c8', fontSize: 12 }}>{detail}</div></article>;
}
function SectionTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return <div style={{ marginBottom: 13 }}><div style={{ color: '#c7ff00', fontSize: 10, fontWeight: 900, letterSpacing: 2 }}>{eyebrow}</div><h2 style={{ fontSize: 25, margin: '6px 0' }}>{title}</h2></div>;
}
const cardStyle: React.CSSProperties = { border: '1px solid #2a394c', borderRadius: 14, padding: 16, background: '#101925' };
const navStyle: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '11px 14px', border: '1px solid #394a60', borderRadius: 9, color: '#e9f0f8', background: '#111c29', fontSize: 12, fontWeight: 800, textDecoration: 'none' };
const pill: React.CSSProperties = { border: '1px solid #45586c', borderRadius: 999, padding: '6px 10px', color: '#cbd6e3', fontSize: 11, fontWeight: 700 };
const statusPill: React.CSSProperties = { border: '1px solid', borderRadius: 999, padding: '5px 8px', fontSize: 10, fontWeight: 900, letterSpacing: 0.5 };
