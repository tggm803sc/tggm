import Link from 'next/link';

export const dynamic = 'force-dynamic';

type ServiceResult<T> = { ok: boolean; detail: string; data: T | null };
type Project = { id: string; name: string; status?: string; purpose?: string; branch?: string; build?: string };
type ProjectsPayload = { ok?: boolean; owner?: string; primary_repository?: string; projects?: Project[] };
type DeployProject = {
  project: string;
  current?: { releaseId?: string; artifactSha256?: string; createdAt?: string; label?: string; state?: string } | null;
  releaseCount?: number;
};
type DeployPayload = { projects?: DeployProject[]; defaultProject?: string };
type EventItem = { id?: string; type?: string; title?: string; status?: string; project_id?: string; created_at?: string };
type EventsPayload = { events?: EventItem[] };
type SavePayload = { manifest?: { id?: string; manifest_sha256?: string; created_at?: string }; snapshot?: { id?: string } };

async function readService<T>(name: string, baseUrl: string, pathname: string, token?: string): Promise<ServiceResult<T>> {
  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}${pathname}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
      headers: { accept: 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    });
    const data = await response.json().catch(() => null) as T | null;
    const payload = data as unknown as { ok?: boolean } | null;
    const ok = response.ok && data !== null && payload?.ok !== false;
    return { ok, detail: ok ? 'Live service data received' : `HTTP ${response.status}`, data: ok ? data : null };
  } catch (error) {
    return {
      ok: false,
      detail: error instanceof Error && error.name === 'TimeoutError'
        ? 'Service request timed out'
        : 'Service is unreachable from this TGG App runtime',
      data: null,
    };
  }
}

const systems = [
  { name: 'TGG Source', role: 'Canonical code and repository authority' },
  { name: 'TGG Projects', role: 'Canonical project registry, checkpoints, assets, and event ledger' },
  { name: 'TGG Deploy', role: 'Native hosting, immutable releases, and rollback' },
  { name: 'TGG CI', role: 'Build checks and release certification' },
  { name: 'TGG CONNECT', role: 'Approved provider and Git integrations' },
];

export const metadata = {
  title: 'TGG Cloud',
  description: 'TGG-owned hosting and deployment control plane',
};

export default async function TGGCloudPage() {
  const sourceUrl = process.env.TGG_SOURCE_URL ?? 'http://127.0.0.1:10030';
  const projectsUrl = process.env.TGG_PROJECTS_URL ?? 'http://127.0.0.1:10020';
  const deployUrl = process.env.TGG_DEPLOY_URL ?? 'http://127.0.0.1:8788';
  const connectUrl = process.env.TGG_CONNECT_URL ?? 'http://127.0.0.1:10050';
  const projectsToken = process.env.TGG_PROJECTS_INTERNAL_TOKEN;
  const deployToken = process.env.TGG_DEPLOY_TOKEN;

  const [source, projects, deploy, connect, projectRecords, deployments, events, latestSave] = await Promise.all([
    readService('TGG Source', sourceUrl, '/health'),
    readService('TGG Projects', projectsUrl, '/health'),
    readService('TGG Deploy', deployUrl, '/v1/health'),
    readService('TGG CONNECT', connectUrl, '/health'),
    readService<ProjectsPayload>('TGG Projects registry', projectsUrl, '/v1/projects', projectsToken),
    readService<DeployPayload>('TGG Deploy projects', deployUrl, '/v1/projects', deployToken),
    readService<EventsPayload>('TGG Projects events', projectsUrl, '/v1/events?limit=12', projectsToken),
    readService<SavePayload>('TGG Projects latest save', projectsUrl, '/v1/save-manifests/latest', projectsToken),
  ]);

  const health = [source, projects, deploy, connect];
  const healthyCount = health.filter((service) => service.ok).length;
  const records = projectRecords.data?.projects ?? [];
  const deployed = deployments.data?.projects ?? [];
  const recentEvents = events.data?.events ?? [];
  const saveManifest = latestSave.data?.manifest;
  const providerConnected = false;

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
          <h2 style={{ fontSize: 25, margin: '9px 0' }}>Live service integration</h2>
          <p style={{ color: '#b5c1d0', lineHeight: 1.6, margin: 0 }}>The console reads canonical project records and native deployment metadata directly from their owning TGG services. It does not create duplicate project or release records.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
            <span style={pill}>Read-only integration</span><span style={pill}>Preview before production</span><span style={pill}>No browser-held credentials</span>
          </div>
        </section>

        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 12, marginBottom: 24 }}>
          <Metric label="Canonical projects" value={projectRecords.ok ? String(records.length) : 'Unavailable'} detail={projectRecords.ok ? 'From TGG Projects registry' : projectRecords.detail} />
          <Metric label="Native deploy projects" value={deployments.ok ? String(deployed.length) : 'Unavailable'} detail={deployments.ok ? 'From TGG Deploy runtime' : deployments.detail} />
          <Metric label="Cloudflare" value={providerConnected ? 'Connected' : 'Not connected'} detail="Authorization and test deployment pending" />
          <Metric label="Live service checks" value={`${healthyCount}/4 healthy`} detail="Server-side checks · current page load" />
        </section>

        <section style={{ marginBottom: 26 }}>
          <SectionTitle eyebrow="LIVE SERVICE HEALTH" title="TGG infrastructure reachability" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 10 }}>
            {health.map((service, index) => <article key={systems[index].name} style={cardStyle}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <h3 style={{ margin: 0, fontSize: 17 }}>{systems[index].name}</h3>
                <span style={{ ...statusPill, borderColor: service.ok ? '#477a52' : '#80504b', color: service.ok ? '#a9e6b4' : '#ffb6aa' }}>{service.ok ? 'HEALTHY' : 'UNREACHABLE'}</span>
              </div>
              <p style={{ color: '#aab7c8', fontSize: 13, lineHeight: 1.5, margin: '10px 0 0' }}>{service.detail}</p>
            </article>)}
          </div>
          <p style={{ color: '#8291a5', fontSize: 11, marginTop: 9 }}>Health proves reachability only. Registry and deployment cards below require successful read-only data responses.</p>
        </section>

        <section style={{ marginBottom: 26 }}>
          <SectionTitle eyebrow="CANONICAL REGISTRY" title="TGG Projects" />
          {projectRecords.ok ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 10 }}>
            {records.map((project) => <article key={project.id} style={cardStyle}>
              <div style={{ color: '#c7ff00', fontSize: 10, fontWeight: 900, letterSpacing: 1 }}>{project.id}</div>
              <h3 style={{ margin: '8px 0 5px', fontSize: 18 }}>{project.name}</h3>
              <div style={{ color: '#a9e6b4', fontSize: 11, fontWeight: 800 }}>{project.status ?? 'Registered'}</div>
              <p style={{ color: '#aab7c8', fontSize: 13, lineHeight: 1.5, margin: '9px 0 0' }}>{project.purpose ?? 'Canonical TGG project record'}</p>
              {project.branch ? <p style={{ color: '#8291a5', fontSize: 11, marginBottom: 0 }}>Branch: {project.branch}</p> : null}
            </article>)}
          </div> : <Unavailable detail={projectRecords.detail} />}
          <p style={{ color: '#8291a5', fontSize: 11, marginTop: 9 }}>Registry owner: {projectRecords.data?.owner ?? 'not verified'} · Primary repository: {projectRecords.data?.primary_repository ?? 'not available'}</p>
        </section>

        <section style={{ marginBottom: 26 }}>
          <SectionTitle eyebrow="NATIVE RELEASE ENGINE" title="TGG Deploy releases" />
          {deployments.ok ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 10 }}>
            {deployed.map((item) => <article key={item.project} style={cardStyle}>
              <div style={{ color: '#c7ff00', fontSize: 10, fontWeight: 900, letterSpacing: 1 }}>TGG NATIVE HOSTING</div>
              <h3 style={{ margin: '8px 0 5px', fontSize: 18 }}>{item.project}</h3>
              <div style={{ color: item.current ? '#a9e6b4' : '#ffcf91', fontSize: 11, fontWeight: 800 }}>{item.current?.state ?? 'NO ACTIVE RELEASE'}</div>
              <p style={{ color: '#aab7c8', fontSize: 12, lineHeight: 1.5, overflowWrap: 'anywhere' }}>{item.current?.releaseId ?? 'No release is currently active'}</p>
              <div style={{ color: '#8291a5', fontSize: 11 }}>Releases: {item.releaseCount ?? 0}</div>
              {item.current?.artifactSha256 ? <div style={{ color: '#8291a5', fontSize: 10, marginTop: 7, overflowWrap: 'anywhere' }}>SHA-256: {item.current.artifactSha256}</div> : null}
              {item.current?.createdAt ? <div style={{ color: '#8291a5', fontSize: 10, marginTop: 5 }}>Activated: {item.current.createdAt}</div> : null}
            </article>)}
            {deployed.length === 0 ? <article style={cardStyle}><p style={{ color: '#aab7c8', margin: 0 }}>TGG Deploy is reachable, but it has not reported any deployed projects.</p></article> : null}
          </div> : <Unavailable detail={deployments.detail} />}
          <p style={{ color: '#8291a5', fontSize: 11, marginTop: 9 }}>Read-only runtime inventory. Deploy, rollback, and production promotion are intentionally not exposed here yet.</p>
        </section>

        <section style={{ marginBottom: 26 }}>
          <SectionTitle eyebrow="PROJECT ACTIVITY" title="Recent TGG events" />
          {events.ok ? <div style={cardStyle}>
            {recentEvents.length ? recentEvents.map((event, index) => <div key={event.id ?? `${event.type}-${index}`} style={{ padding: '10px 0', borderBottom: index === recentEvents.length - 1 ? 0 : '1px solid #273447' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
                <strong style={{ fontSize: 13 }}>{event.title ?? event.type ?? 'TGG event'}</strong>
                <span style={{ color: '#aab7c8', fontSize: 11 }}>{event.status ?? 'recorded'}</span>
              </div>
              <div style={{ color: '#8291a5', fontSize: 11, marginTop: 4 }}>{event.project_id ?? 'TGG'} · {event.created_at ?? 'timestamp unavailable'}</div>
            </div>) : <p style={{ color: '#aab7c8', margin: 0 }}>No events have been recorded yet.</p>}
          </div> : <Unavailable detail={events.detail} />}
        </section>

        <section style={{ marginBottom: 26 }}>
          <SectionTitle eyebrow="BACKUP INTEGRITY" title="Latest Save Everything checkpoint" />
          <article style={cardStyle}>
            <div style={{ color: saveManifest?.id ? '#a9e6b4' : '#ffcf91', fontSize: 11, fontWeight: 900 }}>{saveManifest?.id ? 'MANIFEST FOUND' : 'NO MANIFEST REPORTED'}</div>
            <h3 style={{ margin: '8px 0', fontSize: 17 }}>{saveManifest?.id ?? 'Awaiting TGG Projects data'}</h3>
            <p style={{ color: '#aab7c8', fontSize: 12, overflowWrap: 'anywhere' }}>{saveManifest?.manifest_sha256 ?? (latestSave.ok ? 'No manifest checksum returned' : latestSave.detail)}</p>
            <p style={{ color: '#8291a5', fontSize: 11, marginBottom: 0 }}>This view reads the latest manifest metadata; it does not run a new verification or create a backup.</p>
          </article>
        </section>

        <section style={{ marginBottom: 26 }}>
          <SectionTitle eyebrow="CONNECTED SERVICE ARCHITECTURE" title="Platform responsibilities" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))', gap: 10 }}>
            {systems.map((system) => <article key={system.name} style={cardStyle}>
              <div style={{ color: '#c7ff00', fontSize: 11, fontWeight: 900, letterSpacing: 1 }}>TGG SERVICE</div>
              <h3 style={{ margin: '9px 0 5px', fontSize: 18 }}>{system.name}</h3>
              <p style={{ color: '#aab7c8', fontSize: 13, lineHeight: 1.5, margin: 0 }}>{system.role}</p>
            </article>)}
          </div>
        </section>

        <section style={{ ...cardStyle, marginBottom: 24 }}>
          <SectionTitle eyebrow="FIRST EXTERNAL HOSTING PROJECT" title="TGG CUT STUDIO" />
          <p style={{ color: '#b5c1d0', lineHeight: 1.6 }}>The first Cloudflare Pages candidate is the TGG CUT STUDIO release branch. Build: <code>npm run build</code>; output: <code>dist</code>. Start with a preview deployment. The existing FreeBuff deployment remains untouched, and production promotion remains manual.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 9, marginTop: 14 }}>
            <a href="https://github.com/tggm803sc/tgg-studio/tree/freebuff/tgg-cut-studio-release" target="_blank" rel="noreferrer" style={navStyle}>Open release branch ↗</a>
            <a href="https://developers.cloudflare.com/pages/get-started/git-integration/" target="_blank" rel="noreferrer" style={navStyle}>Cloudflare Git setup ↗</a>
          </div>
        </section>

        <footer style={{ color: '#8291a5', fontSize: 12, lineHeight: 1.6, borderTop: '1px solid #273447', paddingTop: 16 }}>
          TGG Cloud composes existing TGG services and external providers. It does not yet operate its own global CDN, DNS network, WAF, or independent edge compute. Cloudflare authorization, preview deployment, domain/TLS automation, and production promotion are not yet verified.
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
function Unavailable({ detail }: { detail: string }) {
  return <article style={cardStyle}><div style={{ color: '#ffb6aa', fontSize: 11, fontWeight: 900 }}>DATA UNAVAILABLE</div><p style={{ color: '#aab7c8', margin: '8px 0 0' }}>{detail}</p></article>;
}
const cardStyle: React.CSSProperties = { border: '1px solid #2a394c', borderRadius: 14, padding: 16, background: '#101925' };
const navStyle: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '11px 14px', border: '1px solid #394a60', borderRadius: 9, color: '#e9f0f8', background: '#111c29', fontSize: 12, fontWeight: 800, textDecoration: 'none' };
const pill: React.CSSProperties = { border: '1px solid #45586c', borderRadius: 999, padding: '6px 10px', color: '#cbd6e3', fontSize: 11, fontWeight: 700 };
const statusPill: React.CSSProperties = { border: '1px solid', borderRadius: 999, padding: '5px 8px', fontSize: 10, fontWeight: 900, letterSpacing: 0.5 };
