import Link from 'next/link';

const systems = [
  { name: 'TGG Source', role: 'Canonical code and repository authority', state: 'Existing TGG service', href: '/' },
  { name: 'TGG Projects', role: 'Project registry, checkpoints, and event ledger', state: 'Existing TGG service', href: '/' },
  { name: 'TGG Deploy', role: 'Native hosting, immutable releases, and rollback', state: 'Existing TGG service', href: '/' },
  { name: 'TGG CI', role: 'Build checks and release certification', state: 'Existing TGG service', href: '/' },
  { name: 'TGG CONNECT', role: 'Approved provider and Git integrations', state: 'Integration bridge', href: '/' },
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

export default function TGGCloudPage() {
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
          <p style={{ color: '#b5c1d0', lineHeight: 1.6, margin: 0 }}>TGG Cloud is being built on existing TGG services. External hosting authorization and deployment verification are still required before any app can be marked live here.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
            <span style={pill}>TGG-owned workflow</span><span style={pill}>Provider-neutral design</span><span style={pill}>Preview before production</span>
          </div>
        </section>

        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 12, marginBottom: 24 }}>
          <Metric label="Native deployment" value="TGG Deploy" detail="Existing release engine" />
          <Metric label="External hosting" value="Cloudflare" detail="Connection not verified" />
          <Metric label="Source authority" value="TGG Source" detail="GitHub remains bootstrap path" />
          <Metric label="Production state" value="Not deployed" detail="No live claim until verified" />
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
          TGG Cloud currently provides this control-console foundation and documented workflow. It does not yet operate its own global CDN, DNS network, WAF, or independent edge compute. Provider capabilities will be labeled only after real integration tests.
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
