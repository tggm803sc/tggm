'use client';

import { useEffect, useState, useCallback } from 'react';

const API = '/api/flow';

function fetchJson(path: string, init?: Omit<RequestInit, 'body'> & { body?: unknown }) {
  return fetch(`${API}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers || {}) },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  }).then((r) => r.json().catch(() => ({})));
}

type StatusColor = {
  running: string;
  completed: string;
  failed: string;
  cancelled: string;
  pending: string;
  online: string;
  offline: string;
  degraded: string;
  disconnected: string;
  locked: string;
};

function statusColor(key: string) {
  const map: Partial<StatusColor> = {
    running: '#9ec5ff',
    completed: '#83e3a1',
    failed: '#ff9a9a',
    cancelled: '#c7c7c7',
    pending: '#ffd166',
    online: '#83e3a1',
    offline: '#ff9a9a',
    degraded: '#ffd166',
    disconnected: '#c7c7c7',
    locked: '#ff9a9a',
  };
  return map[key as keyof StatusColor] ?? '#91a0b6';
}

export default function FlowCommandCenter() {
  const [health, setHealth] = useState<any>(null);
  const [definitions, setDefinitions] = useState<any[]>([]);
  const [executions, setExecutions] = useState<any[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [locks, setLocks] = useState<any[]>([]);
  const [dlq, setDlq] = useState<any[]>([]);
  const [projectStatus, setProjectStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [newDefName, setNewDefName] = useState('');
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentType, setNewAgentType] = useState('kilo');
  const [newProjectObjective, setNewProjectObjective] = useState('');
  const [newProjectId, setNewProjectId] = useState('');

  const load = useCallback(async () => {
    try {
      const [h, d, e, a, t, ev, l, dlqItems] = await Promise.all([
        fetchJson('/health'),
        fetchJson('/definitions'),
        fetchJson('/executions'),
        fetchJson('/agents'),
        fetchJson('/tasks'),
        fetchJson('/events'),
        fetchJson('/locks'),
        fetchJson('/dlq?status=queued'),
      ]);
      setHealth(h);
      setDefinitions(d.definitions || []);
      setExecutions(e.executions || []);
      setAgents(a.agents || []);
      setTasks(t.tasks || []);
      setEvents(ev.events || []);
      setLocks(l.locks || []);
      setDlq(dlqItems.items || []);
    } catch {
      // tgg-flow may not be running yet
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [load]);

  const registerAgent = async () => {
    if (!newAgentName) return;
    await fetchJson('/agents', {
      method: 'POST',
      body: { name: newAgentName, agent_type: newAgentType, capabilities: [] },
    });
    setNewAgentName('');
    await load();
  };

  const createDefinition = async () => {
    if (!newDefName) return;
    await fetchJson('/definitions', {
      method: 'POST',
      body: {
        id: 'tgg-flow-def-' + Date.now(),
        name: newDefName,
        version: 1,
        tasks: [],
      },
    });
    setNewDefName('');
    await load();
  };

  const createProject = async () => {
    if (!newProjectObjective) return;
    await fetchJson('/projects', {
      method: 'POST',
      body: {
        objective: newProjectObjective,
        project_id: newProjectId || undefined,
        created_by: 'tgg-flow-command-center',
      },
    });
    setNewProjectObjective('');
    setNewProjectId('');
    await load();
  };

  const claimTask = async (taskId: string, agentId: string) => {
    await fetchJson(`/tasks/${encodeURIComponent(taskId)}/claim`, {
      method: 'POST',
      body: { agent_id: agentId },
    });
    await load();
  };

  const retryTask = async (taskId: string) => {
    await fetchJson(`/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: { status: 'pending', assigned_agent: null, claimed_at: null, error: null },
    });
    await load();
  };

  const replayDlq = async (dlqId: string) => {
    await fetchJson(`/dlq/${encodeURIComponent(dlqId)}/replay`, { method: 'POST' });
    await load();
  };

  const resolveDlq = async (dlqId: string) => {
    await fetchJson(`/dlq/${encodeURIComponent(dlqId)}/resolve`, {
      method: 'POST',
      body: { note: 'resolved from command center' },
    });
    await load();
  };

  const releaseLock = async (resource: string, agentId: string) => {
    await fetchJson('/locks', {
      method: 'POST',
      body: { resource, agent_id: agentId },
    });
    await load();
  };

  const getProjectStatus = async (projectId: string) => {
    const status = await fetchJson(`/projects/${encodeURIComponent(projectId)}/status`);
    setProjectStatus(status);
  };

  const completionTasks = tasks.filter((t: any) => t.status === 'completed');
  const failedTasks = tasks.filter((t: any) => t.status === 'failed');
  const pendingTasks = tasks.filter((t: any) => t.status === 'pending');
  const runningTasks = tasks.filter((t: any) => t.status === 'running');
  const activeLocks = locks.filter((l: any) => l.resource);
  const queuedDlq = dlq.filter((d: any) => d.status === 'queued');

  return (
    <div style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: '#090b10', color: '#f5f7fb', minHeight: '100vh' }}>
      <header style={{ padding: '20px 28px', borderBottom: '1px solid #222b3a', background: '#0e131c', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 8, height: 8, background: health?.ok ? '#83e3a1' : '#ff9a9a', borderRadius: '50%', animation: health?.ok ? 'pulse 2s infinite' : 'none' }}></div>
          <h1 style={{ margin: 0, fontSize: 20 }}>TGG FLOW Command Center</h1>
          <span style={{ fontSize: 12, opacity: 0.6 }}>Autonomous Coordination Backend</span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <a href="/.well-known/tgg-flow.json" style={{ color: '#9ec5ff', fontSize: 12, border: '1px solid #34405a', padding: '4px 10px', borderRadius: 6 }}>Discovery</a>
          <a href="/openapi.json" style={{ color: '#9ec5ff', fontSize: 12, border: '1px solid #34405a', padding: '4px 10px', borderRadius: 6 }}>OpenAPI</a>
          <button onClick={load} style={{ color: '#9ec5ff', fontSize: 12, border: '1px solid #34405a', padding: '4px 10px', borderRadius: 6, background: 'transparent', cursor: 'pointer' }}>Refresh</button>
        </div>
      </header>

      <div style={{ maxWidth: 1400, margin: '0 auto', padding: '24px 28px' }}>
        {!loading && health && (
          <>
            {/* Service Status Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12, marginBottom: 24 }}>
              <div style={{ border: '1px solid #263047', background: '#111824', borderRadius: 12, padding: 16 }}>
                <div style={{ fontSize: 11, opacity: 0.6, textTransform: 'uppercase', letterSpacing: 0.05 }}>Service Status</div>
                <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: health.ok ? '#83e3a1' : '#ff9a9a' }}>
                  {health?.status || 'unknown'}
                </div>
                <div style={{ fontSize: 11, opacity: 0.5, marginTop: 2 }}>tgg-flow · port {health?.port}</div>
              </div>
              <div style={{ border: '1px solid #263047', background: '#111824', borderRadius: 12, padding: 16 }}>
                <div style={{ fontSize: 11, opacity: 0.6, textTransform: 'uppercase', letterSpacing: 0.05 }}>Definitions</div>
                <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: '#9ec5ff' }}>{definitions.length}</div>
              </div>
              <div style={{ border: '1px solid #263047', background: '#111824', borderRadius: 12, padding: 16 }}>
                <div style={{ fontSize: 11, opacity: 0.6, textTransform: 'uppercase', letterSpacing: 0.05 }}>Executions</div>
                <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: '#9ec5ff' }}>{executions.length}</div>
              </div>
              <div style={{ border: '1px solid #263047', background: '#111824', borderRadius: 12, padding: 16 }}>
                <div style={{ fontSize: 11, opacity: 0.6, textTransform: 'uppercase', letterSpacing: 0.05 }}>Agents</div>
                <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: '#9ec5ff' }}>{agents.length}</div>
              </div>
              <div style={{ border: '1px solid #263047', background: '#111824', borderRadius: 12, padding: 16 }}>
                <div style={{ fontSize: 11, opacity: 0.6, textTransform: 'uppercase', letterSpacing: 0.05 }}>Tasks</div>
                <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: '#9ec5ff' }}>{tasks.length}</div>
              </div>
            </div>

            {/* Conflict Alerts Banner */}
            {activeLocks.length > 0 && (
              <div style={{ background: '#7a1f1f', border: '1px solid #9e2a2a', borderRadius: 8, padding: 12, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ fontSize: 11, opacity: 0.9, textTransform: 'uppercase', letterSpacing: 0.05 }}>⚠ Conflict Alerts</div>
                <div style={{ flex: 1, fontSize: 13, opacity: 0.9 }}>
                  {activeLocks.length} active project lock{(activeLocks.length > 1 ? 's' : '')}.{' '}
                  <span style={{ opacity: 0.8 }}>{activeLocks.map((l: any) => l.resource + ' (' + l.locked_by + ')').join(', ')}</span>
                </div>
                {activeLocks.map((lock: any) => (
                  <button
                    key={lock.resource}
                    onClick={() => releaseLock(lock.resource, lock.locked_by)}
                    style={{ padding: '6px 12px', background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.3)', borderRadius: 6, color: '#fff', fontSize: 11, cursor: 'pointer' }}
                  >
                    Release
                  </button>
                ))}
              </div>
            )}

            {/* Dead-Letter Queue Alerts */}
            {queuedDlq.length > 0 && (
              <div style={{ background: '#5c3d1f', border: '1px solid #8a5a1f', borderRadius: 8, padding: 12, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ fontSize: 11, opacity: 0.9, textTransform: 'uppercase', letterSpacing: 0.05 }}>⚠ Dead-Letter Queue</div>
                <div style={{ flex: 1, fontSize: 13, opacity: 0.9 }}>
                  {queuedDlq.length} item{(queuedDlq.length > 1 ? 's' : '')} awaiting recovery
                </div>
                {queuedDlq.map((item: any) => (
                  <button
                    key={item.id}
                    onClick={() => replayDlq(item.id)}
                    style={{ padding: '6px 12px', background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.3)', borderRadius: 6, color: '#fff', fontSize: 11, cursor: 'pointer', marginRight: 6 }}
                  >
                    Replay
                  </button>
                ))}
              </div>
            )}

            {/* Quick Action Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 12, marginBottom: 24 }}>
              <div style={{ border: '1px solid #263047', background: '#111824', borderRadius: 12, padding: 16 }}>
                <h2 style={{ fontSize: 13, margin: '0 0 10px 0', opacity: 0.8, textTransform: 'uppercase', letterSpacing: 0.05 }}>Create Project from Objective</h2>
                <div style={{ display: 'flex', gap: 8, flexDirection: 'column' }}>
                  <input
                    value={newProjectObjective}
                    onChange={(e) => setNewProjectObjective(e.target.value)}
                    placeholder="Objective (e.g. build and deploy tgg-world)"
                    style={{ padding: '8px 12px', background: '#0b1018', border: '1px solid #34405a', borderRadius: 8, color: '#fff', fontSize: 12, marginBottom: 8 }}
                  />
                  <input
                    value={newProjectId}
                    onChange={(e) => setNewProjectId(e.target.value)}
                    placeholder="Project ID (optional)"
                    style={{ padding: '8px 12px', background: '#0b1018', border: '1px solid #34405a', borderRadius: 8, color: '#fff', fontSize: 12, marginBottom: 8 }}
                  />
                  <button onClick={createProject} style={{ padding: '8px 16px', background: '#1c6df2', border: 'none', borderRadius: 8, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                    Create Project
                  </button>
                </div>
              </div>
              <div style={{ border: '1px solid #263047', background: '#111824', borderRadius: 12, padding: 16 }}>
                <h2 style={{ fontSize: 13, margin: '0 0 10px 0', opacity: 0.8, textTransform: 'uppercase', letterSpacing: 0.05 }}>Register Agent</h2>
                <div style={{ display: 'flex', gap: 8, flexDirection: 'column' }}>
                  <input
                    value={newAgentName}
                    onChange={(e) => setNewAgentName(e.target.value)}
                    placeholder="Agent name"
                    style={{ padding: '8px 12px', background: '#0b1018', border: '1px solid #34405a', borderRadius: 8, color: '#fff', fontSize: 12, marginBottom: 8 }}
                  />
                  <select
                    value={newAgentType}
                    onChange={(e) => setNewAgentType(e.target.value)}
                    style={{ padding: '8px 12px', background: '#0b1018', border: '1px solid #34405a', borderRadius: 8, color: '#fff', fontSize: 12, marginBottom: 8 }}
                  >
                    <option value="kilo">Kilo Code</option>
                    <option value="freebuff">FreeBuff</option>
                    <option value="tgg-ai">TGG AI</option>
                    <option value="tgg-vfx">TGG VFX</option>
                    <option value="tgg-creative">TGG Creative</option>
                    <option value="tgg-world">TGG World</option>
                    <option value="future-worker">Future Worker</option>
                  </select>
                  <button onClick={registerAgent} style={{ padding: '8px 16px', background: '#1c6df2', border: 'none', borderRadius: 8, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                    Register
                  </button>
                </div>
              </div>
            </div>

            {/* Project Status Panel */}
            {projectStatus && (
              <div style={{ border: '1px solid #263047', background: '#111824', borderRadius: 12, padding: 16, marginBottom: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h2 style={{ fontSize: 14, margin: 0, opacity: 0.8, textTransform: 'uppercase', letterSpacing: 0.05 }}>Project: {projectStatus.project_id}</h2>
                  <span
                    style={{
                      fontSize: 11,
                      padding: '2px 8px',
                      borderRadius: 4,
                      background: projectStatus.overall_status === 'completed' ? 'rgba(131,227,161,0.2)' : projectStatus.overall_status === 'failed' ? 'rgba(255,154,154,0.2)' : 'rgba(158,211,255,0.2)',
                      color: projectStatus.overall_status === 'completed' ? '#83e3a1' : projectStatus.overall_status === 'failed' ? '#ff9a9a' : '#9ec5ff',
                    }}
                  >
                    {projectStatus.overall_status}
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 12, marginBottom: 12 }}>
                  <div style={{ border: '1px solid #263047', background: '#0b1018', borderRadius: 8, padding: 10 }}>
                    <div style={{ fontSize: 10, opacity: 0.6 }}>Pending</div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: '#ffd166' }}>{projectStatus.task_counts?.pending || 0}</div>
                  </div>
                  <div style={{ border: '1px solid #263047', background: '#0b1018', borderRadius: 8, padding: 10 }}>
                    <div style={{ fontSize: 10, opacity: 0.6 }}>Running</div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: '#9ec5ff' }}>{projectStatus.task_counts?.running || 0}</div>
                  </div>
                  <div style={{ border: '1px solid #263047', background: '#0b1018', borderRadius: 8, padding: 10 }}>
                    <div style={{ fontSize: 10, opacity: 0.6 }}>Completed</div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: '#83e3a1' }}>{projectStatus.task_counts?.completed || 0}</div>
                  </div>
                  <div style={{ border: '1px solid #263047', background: '#0b1018', borderRadius: 8, padding: 10 }}>
                    <div style={{ fontSize: 10, opacity: 0.6 }}>Failed</div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: '#ff9a9a' }}>{projectStatus.task_counts?.failed || 0}</div>
                  </div>
                </div>
                <button
                  onClick={() => getProjectStatus(projectStatus.project_id)}
                  style={{ padding: '6px 12px', background: 'transparent', border: '1px solid #34405a', borderRadius: 6, color: '#9ec5ff', fontSize: 11, cursor: 'pointer' }}
                >
                  Refresh Status
                </button>
              </div>
            )}

            {/* Agents Panel with Workload */}
            <div style={{ border: '1px solid #263047', background: '#111824', borderRadius: 12, padding: 16, marginBottom: 24 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h2 style={{ fontSize: 14, margin: 0, opacity: 0.8, textTransform: 'uppercase', letterSpacing: 0.05 }}>Agent Workload</h2>
                <span style={{ fontSize: 11, opacity: 0.5 }}>{agents.length} registered</span>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #263047', textAlign: 'left' }}>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Name</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Type</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Status</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Current Jobs</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Completed</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Failed</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Capabilities</th>
                    </tr>
                  </thead>
                  <tbody>
                    {agents.map((agent: any) => (
                      <tr key={agent.id} style={{ borderBottom: '1px solid #1a2335' }}>
                        <td style={{ padding: '8px 12px' }}>{agent.name}</td>
                        <td style={{ padding: '8px 12px', opacity: 0.8 }}>{agent.agent_type}</td>
                        <td style={{ padding: '8px 12px' }}>
                          <span style={{ display: 'inline-block', width: 8, height: 8, background: statusColor(agent.status), borderRadius: '50%', marginRight: 6 }}></span>
                          {agent.status}
                        </td>
                        <td style={{ padding: '8px 12px' }}>{agent.current_jobs || 0}</td>
                        <td style={{ padding: '8px 12px' }}>{agent.completed_jobs || 0}</td>
                        <td style={{ padding: '8px 12px' }}>{agent.failed_jobs || 0}</td>
                        <td style={{ padding: '8px 12px', opacity: 0.8 }}>{(agent.capabilities || []).join(', ') || '—'}</td>
                      </tr>
                    ))}
                    {!agents.length && (
                      <tr><td colSpan={7} style={{ padding: '20px', opacity: 0.5, textAlign: 'center' }}>No agents registered yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Task Queue with Dependencies */}
            <div style={{ border: '1px solid #263047', background: '#111824', borderRadius: 12, padding: 16, marginBottom: 24 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h2 style={{ fontSize: 14, margin: 0, opacity: 0.8, textTransform: 'uppercase', letterSpacing: 0.05 }}>Task Queue</h2>
                <span style={{ fontSize: 11, opacity: 0.5 }}>{tasks.length} tasks</span>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #263047', textAlign: 'left' }}>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Task</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Type</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Status</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Agent</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Depends On</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Attempts</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tasks.map((task: any) => (
                      <tr key={task.id} style={{ borderBottom: '1px solid #1a2335' }}>
                        <td style={{ padding: '8px 12px', fontSize: 12 }}>{task.task_name}</td>
                        <td style={{ padding: '8px 12px', opacity: 0.8 }}>{task.task_type}</td>
                        <td style={{ padding: '8px 12px' }}>
                          <span style={{ display: 'inline-block', width: 8, height: 8, background: statusColor(task.status), borderRadius: '50%', marginRight: 6 }}></span>
                          {task.status}
                        </td>
                        <td style={{ padding: '8px 12px', opacity: 0.8 }}>{task.assigned_agent || '—'}</td>
                        <td style={{ padding: '8px 12px', opacity: 0.8, fontSize: 11 }}>{(task.depends_on || []).length > 0 ? (task.depends_on as string[]).join(', ') : '—'}</td>
                        <td style={{ padding: '8px 12px' }}>{task.attempts || 0}</td>
                        <td style={{ padding: '8px 12px' }}>
                          {task.status === 'pending' && agents.length > 0 ? (
                            <select
                              onChange={(e) => claimTask(task.id, e.target.value)}
                              style={{ padding: '4px 8px', background: '#0b1018', border: '1px solid #34405a', borderRadius: 6, color: '#fff', fontSize: 11 }}
                            >
                              <option value="">Claim to…</option>
                              {agents.map((agent: any) => (
                                <option key={agent.id} value={agent.id}>{agent.name} ({agent.agent_type})</option>
                              ))}
                            </select>
                          ) : task.status === 'failed' ? (
                            <button onClick={() => retryTask(task.id)} style={{ padding: '4px 10px', background: '#1c6df2', border: 'none', borderRadius: 6, color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>Retry</button>
                          ) : (
                            <span style={{ opacity: 0.5, fontSize: 11 }}>{task.status}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {!tasks.length && (
                      <tr><td colSpan={7} style={{ padding: '20px', opacity: 0.5, textAlign: 'center' }}>No tasks yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Dead-Letter Queue */}
            <div style={{ border: '1px solid #263047', background: '#111824', borderRadius: 12, padding: 16, marginBottom: 24 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h2 style={{ fontSize: 14, margin: 0, opacity: 0.8, textTransform: 'uppercase', letterSpacing: 0.05 }}>Dead-Letter Queue</h2>
                <span style={{ fontSize: 11, opacity: 0.5 }}>{dlq.length} items</span>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #263047', textAlign: 'left' }}>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Type</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Reason</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Attempts</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Status</th>
                      <th style={{ padding: '8px 12px', opacity: 0.6 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dlq.map((item: any) => (
                      <tr key={item.id} style={{ borderBottom: '1px solid #1a2335' }}>
                        <td style={{ padding: '8px 12px', opacity: 0.8 }}>{item.type}</td>
                        <td style={{ padding: '8px 12px', fontSize: 11 }}>{item.reason}</td>
                        <td style={{ padding: '8px 12px' }}>{item.attempts || 0} / {item.max_attempts || 0}</td>
                        <td style={{ padding: '8px 12px' }}>{item.status}</td>
                        <td style={{ padding: '8px 12px' }}>
                          {item.status === 'queued' && (
                            <button onClick={() => replayDlq(item.id)} style={{ padding: '4px 10px', background: '#1c6df2', border: 'none', borderRadius: 6, color: '#fff', fontSize: 11, cursor: 'pointer', marginRight: 6 }}>Replay</button>
                          )}
                          <button onClick={() => resolveDlq(item.id)} style={{ padding: '4px 10px', background: '#83e3a1', border: 'none', borderRadius: 6, color: '#000', fontSize: 11, cursor: 'pointer' }}>Resolve</button>
                        </td>
                      </tr>
                    ))}
                    {!dlq.length && (
                      <tr><td colSpan={5} style={{ padding: '20px', opacity: 0.5, textAlign: 'center' }}>No dead-letter items.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Events */}
            <div style={{ border: '1px solid #263047', background: '#111824', borderRadius: 12, padding: 16 }}>
              <h2 style={{ fontSize: 14, margin: '0 0 12px 0', opacity: 0.8, textTransform: 'uppercase', letterSpacing: 0.05 }}>Event Timeline</h2>
              <div style={{ maxHeight: 300, overflowY: 'auto' }}>
                {events.slice(0, 30).reverse().map((event: any) => (
                  <div key={event.id} style={{ padding: '8px 12px', borderBottom: '1px solid #1a2335', fontSize: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                      <span style={{ fontWeight: 700, color: '#9ec5ff' }}>{event.title}</span>
                      <span style={{ opacity: 0.5, fontSize: 10 }}>{new Date(event.created_at).toLocaleString()}</span>
                    </div>
                    <div style={{ opacity: 0.6, fontSize: 11 }}>{event.type} · {event.status}</div>
                  </div>
                ))}
                {!events.length && (
                  <div style={{ padding: '20px', opacity: 0.5, textAlign: 'center' }}>No events yet.</div>
                )}
              </div>
            </div>
          </>
        )}
        {loading && (
          <div style={{ padding: 40, textAlign: 'center', opacity: 0.7 }}>Loading TGG FLOW…</div>
        )}
        {!loading && !health && (
          <div style={{ padding: 40, textAlign: 'center' }}>
            <div style={{ fontSize: 14, color: '#ff9a9a', marginBottom: 12 }}>TGG FLOW service not reachable</div>
            <div style={{ opacity: 0.6, fontSize: 12 }}>Start it with: <code>npm run tgg:flow</code></div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
      `}</style>
    </div>
  );
}