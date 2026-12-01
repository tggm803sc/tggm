"use client";

import { useEffect, useMemo, useState } from "react";

type SectionKind = "hero" | "feature" | "cta" | "footer";
type BuilderSection = { id: string; kind: SectionKind; title: string; body: string; action: string };
type SiteProject = { name: string; slug: string; accent: string; background: string; sections: BuilderSection[] };

const STORAGE_KEY = "tgg.website-builder.living-city.v1";
const starter: SiteProject = {
  name: "TGG World — Living City",
  slug: "living-city",
  accent: "#c7ff00",
  background: "#080d14",
  sections: [
    { id: "hero", kind: "hero", title: "YOUR CITY. YOUR STORY.", body: "Build your name, shape your career, and make your mark in a living entertainment world.", action: "ENTER LIVING CITY" },
    { id: "world", kind: "feature", title: "A WORLD THAT MOVES WITH YOU", body: "Explore the city, discover venues, meet the people behind the culture, and create your own path.", action: "EXPLORE THE WORLD" },
    { id: "career", kind: "feature", title: "MAKE THE INDUSTRY YOURS", body: "Build a career as an artist, producer, DJ, filmmaker, creator, entrepreneur, or event promoter.", action: "CHOOSE YOUR CAREER" },
    { id: "cta", kind: "cta", title: "THE CITY IS WAITING", body: "Your next chapter starts here.", action: "PLAY NOW" },
    { id: "footer", kind: "footer", title: "TRU GO GETTA", body: "TGG World Living City. An independent TGG experience.", action: "" },
  ],
};

const esc = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);
function renderDocument(project: SiteProject) {
  const sections = project.sections.map((section) => {
    if (section.kind === "footer") return `<footer><b>${esc(section.title)}</b><p>${esc(section.body)}</p></footer>`;
    const className = section.kind === "hero" ? "hero" : section.kind === "cta" ? "cta" : "feature";
    return `<section class="${className}"><div class="eyebrow">TGG WORLD / LIVING CITY</div><h2>${esc(section.title)}</h2><p>${esc(section.body)}</p>${section.action ? `<a href="#enter">${esc(section.action)}</a>` : ""}</section>`;
  }).join("\n");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(project.name)}</title><style>*{box-sizing:border-box}body{margin:0;background:${project.background};color:#f4f7fb;font-family:Inter,system-ui,sans-serif}main{max-width:1180px;margin:auto;padding:24px}section{padding:clamp(40px,8vw,100px) clamp(22px,6vw,72px);margin:16px 0;border:1px solid #273244;border-radius:24px;background:linear-gradient(135deg,#111d2c,#0b111a)}.hero{min-height:70vh;display:flex;flex-direction:column;justify-content:center;background:radial-gradient(circle at 80% 10%,${project.accent}22,transparent 34%),linear-gradient(135deg,#142235,#080d14)}.eyebrow{font-size:11px;letter-spacing:3px;color:${project.accent};font-weight:800}h2{font-size:clamp(34px,7vw,76px);line-height:.98;max-width:900px;margin:18px 0}p{max-width:680px;color:#b8c4d3;font-size:clamp(16px,2vw,20px);line-height:1.65}a{display:inline-block;margin-top:18px;padding:15px 22px;background:${project.accent};color:#080d14;border-radius:8px;text-decoration:none;font-weight:900;letter-spacing:1px}.feature{min-height:300px}.cta{text-align:center;background:linear-gradient(120deg,#1c2c3f,#101923)}.cta h2,.cta p{margin-left:auto;margin-right:auto}footer{padding:36px 12px;color:#aeb9c8}footer p{font-size:14px}</style></head><body><main>${sections}</main></body></html>`;
}

export default function WebsiteBuilderPage() {
  const [project, setProject] = useState<SiteProject>(starter);
  const [selected, setSelected] = useState("hero");
  const [saved, setSaved] = useState(false);
  const [tab, setTab] = useState<"design" | "content">("content");
  const [cloudProjects, setCloudProjects] = useState<{id:string;name:string;slug:string;revision:number}[]>([]);
  const [cloudProjectId, setCloudProjectId] = useState("");
  const [cloudRevision, setCloudRevision] = useState(0);
  const [cloudStatus, setCloudStatus] = useState("Checking TGG cloud…");
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudDirty, setCloudDirty] = useState(false);
  const [cloudRevisions, setCloudRevisions] = useState<{revision:number;createdAt:string}[]>([]);
  const [publishHistory, setPublishHistory] = useState<{revision:number;releaseId:string;artifactSha256:string;status:string;createdAt:string}[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SiteProject;
        if (parsed && Array.isArray(parsed.sections) && parsed.sections.length) setProject(parsed);
      }
    } catch { /* Keep the safe starter project if local data is invalid. */ }
    void refreshCloudProjects();
  }, []);

  const active = project.sections.find((section) => section.id === selected) ?? project.sections[0];

  const refreshCloudProjects = async () => {
    try {
      const response = await fetch("/api/websites", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) { setCloudStatus(response.status === 401 ? "Sign in with Steam to use TGG Cloud." : "TGG Cloud is unavailable."); return; }
      setCloudProjects(data.projects ?? []);
      setCloudStatus((data.projects?.length ?? 0) ? "TGG Cloud connected." : "No cloud projects yet. Save this project to create one.");
    } catch { setCloudStatus("Offline — local save and export are still available."); }
  };

  const refreshHistory = async (projectId = cloudProjectId) => {
    if (!projectId) { setCloudRevisions([]); return; }
    try {
      const response = await fetch(`/api/websites/${encodeURIComponent(projectId)}/revisions`, { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (response.ok) setCloudRevisions(data.revisions ?? []);
    } catch { setCloudRevisions([]); }
  };

  const refreshPublishHistory = async (projectId = cloudProjectId) => {
    if (!projectId) { setPublishHistory([]); return; }
    try {
      const response = await fetch(`/api/websites/${encodeURIComponent(projectId)}/publish`, { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (response.ok) setPublishHistory(data.publishes ?? []);
    } catch { setPublishHistory([]); }
  };

  const restoreRevision = async (sourceRevision: number) => {
    if (!cloudProjectId || cloudRevision < 1) return;
    setCloudBusy(true);
    try {
      const response = await fetch(`/api/websites/${encodeURIComponent(cloudProjectId)}/revisions`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sourceRevision, expectedRevision: cloudRevision }),
      });
      const data = await response.json();
      if (!response.ok) {
        setCloudStatus(response.status === 409 ? "Revision conflict — reload the latest project before restoring." : (data.error ?? "Restore failed."));
        return;
      }
      setProject(data.project.document);
      setSelected(data.project.document.sections[0]?.id ?? "hero");
      setCloudRevision(data.project.revision);
      setSaved(false);
      await refreshCloudProjects();
      await refreshHistory();
      setCloudStatus(`Restored revision ${sourceRevision} as new revision ${data.project.revision}.`);
    } catch { setCloudStatus("Restore failed. The current project was not changed locally."); }
    finally { setCloudBusy(false); }
  };

  const loadCloudProject = async () => {
    if (!cloudProjectId) return;
    setCloudBusy(true);
    try {
      const response = await fetch(`/api/websites/${encodeURIComponent(cloudProjectId)}`, { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not load cloud project");
      setProject(data.project.document);
      setSelected(data.project.document.sections[0]?.id ?? "hero");
      setCloudRevision(data.project.revision);
      setCloudStatus(`Loaded cloud revision ${data.project.revision}.`);
      await refreshHistory(cloudProjectId);
      await refreshPublishHistory(cloudProjectId);
      setSaved(false);
      setCloudDirty(false);
    } catch (error) { setCloudStatus(error instanceof Error ? error.message : "Cloud load failed."); }
    finally { setCloudBusy(false); }
  };

  const saveCloudProject = async () => {
    if (cloudProjectId && cloudRevision < 1) { setCloudStatus("Load the selected cloud project before saving changes."); return; }
    setCloudBusy(true);
    try {
      const payload = cloudProjectId ? { ...project, revision: cloudRevision } : project;
      const response = await fetch(cloudProjectId ? `/api/websites/${encodeURIComponent(cloudProjectId)}` : "/api/websites", {
        method: cloudProjectId ? "PUT" : "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409) setCloudStatus("Revision conflict — reload the latest cloud project before saving.");
        else if (response.status === 401) setCloudStatus("Sign in with Steam to save to TGG Cloud.");
        else setCloudStatus(data.error ?? "Cloud save failed.");
        return;
      }
      if (!cloudProjectId) setCloudProjectId(data.project.id);
      setCloudRevision(data.project.revision);
      setCloudDirty(false);
      await refreshCloudProjects();
      await refreshHistory(data.project.id);
      setCloudStatus(`Saved securely to TGG Cloud · revision ${data.project.revision}.`);
    } catch { setCloudStatus("Cloud save failed. Your local project is unchanged."); }
    finally { setCloudBusy(false); }
  };
  const publishCloudProject = async () => {
    if (!cloudProjectId || cloudRevision < 1 || cloudDirty) { setCloudStatus("Save your latest changes to TGG Cloud before publishing."); return; }
    setCloudBusy(true);
    try {
      const response = await fetch("/api/websites/" + encodeURIComponent(cloudProjectId) + "/publish", { method: "POST", credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) { setCloudStatus(data.message || data.error || "TGG Deploy publishing failed."); return; }
      await refreshPublishHistory();
      setCloudStatus("Published release " + data.release.releaseId + " at " + data.publicPath + ".");
    } catch { setCloudStatus("TGG Deploy could not be reached. Your saved project remains unchanged."); }
    finally { setCloudBusy(false); }
  };
  const preview = useMemo(() => renderDocument(project), [project]);
  const updateProject = (patch: Partial<SiteProject>) => { setProject((current) => ({ ...current, ...patch })); setSaved(false); setCloudDirty(true); };
  const updateSection = (patch: Partial<BuilderSection>) => {
    setProject((current) => ({ ...current, sections: current.sections.map((section) => section.id === selected ? { ...section, ...patch } : section) }));
    setSaved(false);
    setCloudDirty(true);
  };
  const save = () => {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project)); setSaved(true); }
    catch { setSaved(false); window.alert("This browser could not save the project. Export the project JSON to keep a backup."); }
  };
  const exportProject = () => {
    const blob = new Blob([JSON.stringify({ schema: "tgg.website-project.v1", project }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${project.slug || "tgg-site"}-project.json`; anchor.click(); URL.revokeObjectURL(url);
  };
  const exportHtml = () => {
    const blob = new Blob([renderDocument(project)], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${project.slug || "tgg-site"}.html`; anchor.click(); URL.revokeObjectURL(url);
  };
  const addSection = (kind: SectionKind) => {
    const id = `${kind}-${Date.now()}`;
    const section: BuilderSection = { id, kind, title: kind === "cta" ? "YOUR NEXT MOVE" : kind === "footer" ? "TGG WORLD" : "NEW SECTION", body: "Add your content here.", action: kind === "footer" ? "" : "LEARN MORE" };
    setProject((current) => ({ ...current, sections: [...current.sections, section] }));
    setSelected(id); setSaved(false); setCloudDirty(true);
  };
  const removeSection = () => {
    if (!active || project.sections.length === 1) return;
    const next = project.sections.filter((section) => section.id !== selected);
    setProject((current) => ({ ...current, sections: next })); setSelected(next[0].id); setSaved(false); setCloudDirty(true);
  };
  const importProject = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const incoming = parsed.project ?? parsed;
      if (!incoming || !Array.isArray(incoming.sections) || !incoming.name) throw new Error("Invalid TGG website project");
      setProject(incoming as SiteProject); setSelected(incoming.sections[0]?.id ?? "hero"); setSaved(false); setCloudDirty(true);
    } catch (error) { window.alert(error instanceof Error ? error.message : "Could not import project"); }
  };

  return (
    <main style={{ minHeight: "100vh", background: "#080b11", color: "#f5f7fb", padding: "22px clamp(14px,3vw,34px)", fontFamily: "system-ui,sans-serif" }}>
      <header style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 14, maxWidth: 1600, margin: "0 auto 22px" }}>
        <div><div style={{ color: "#c7ff00", letterSpacing: 3, fontSize: 11, fontWeight: 900 }}>TGG CREATOR OS / WEB</div><h1 style={{ margin: "5px 0", fontSize: 27 }}>TGG Website Builder</h1><div style={{ color: "#94a3b8", fontSize: 13 }}>Build, preview, save and export TGG websites.</div>\n          <a href="https://raw.githubusercontent.com/tggm803sc/tggm/feat/tgg-website-builder-core/tgg-living-city/website-builder-project.json" target="_blank" rel="noreferrer" style={{ color: "#c7ff00", fontSize: 12, display: "inline-block", marginTop: 8 }}>Download Living City homepage project JSON ↗</a></div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <a href="/" style={buttonStyle}>TGG Hub</a>
          <select aria-label="Cloud website project" value={cloudProjectId} onChange={(event) => { setCloudProjectId(event.target.value); setCloudRevision(0); setCloudRevisions([]); setPublishHistory([]); setCloudDirty(false); }} style={{ ...buttonStyle, maxWidth: 190 }}>
            <option value="">New cloud project</option>
            {cloudProjects.map((item) => <option key={item.id} value={item.id}>{item.name} · r{item.revision}</option>)}
          </select>
          <button onClick={() => void loadCloudProject()} disabled={!cloudProjectId || cloudBusy} style={buttonStyle}>Load cloud</button>
          <button onClick={() => void refreshCloudProjects()} disabled={cloudBusy} style={buttonStyle}>Refresh cloud</button>
          <label style={buttonStyle}>Import JSON<input type="file" accept="application/json,.json" onChange={(event) => void importProject(event.target.files?.[0])} hidden /></label>
          <button onClick={save} style={{ ...buttonStyle, borderColor: saved ? "#477c36" : "#46556a" }}>{saved ? "Saved on this device" : "Save locally"}</button>
          <button onClick={() => void saveCloudProject()} disabled={cloudBusy} style={{ ...buttonStyle, background: "#c7ff00", color: "#10150a", borderColor: "#c7ff00", opacity: cloudBusy ? .6 : 1 }}>{cloudBusy ? "Working…" : "Save to TGG Cloud"}</button>
          <button onClick={() => void publishCloudProject()} disabled={cloudBusy || !cloudProjectId || cloudRevision < 1 || cloudDirty} style={{ ...buttonStyle, borderColor: "#c7ff00", color: "#c7ff00", opacity: cloudBusy || !cloudProjectId || cloudRevision < 1 || cloudDirty ? .45 : 1 }}>Publish saved revision</button>
          <button onClick={exportProject} style={buttonStyle}>Export project</button>
          <button onClick={exportHtml} style={{ ...buttonStyle, background: "#c7ff00", color: "#10150a", borderColor: "#c7ff00", fontWeight: 900 }}>Export HTML</button>
        </div>
      </header>

      <div role="status" aria-live="polite" style={{ maxWidth: 1600, margin: "0 auto 12px", color: "#a5b3c6", fontSize: 12, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <span>{cloudStatus}</span><a href="/api/auth/steam" style={{ color: "#c7ff00" }}>Sign in with Steam for cloud projects</a>
      </div>
      <div style={{ maxWidth: 1600, margin: "0 auto", display: "grid", gridTemplateColumns: "minmax(230px,270px) minmax(280px,390px) minmax(0,1fr)", gap: 14, alignItems: "start" }} className="builder-grid">
        <aside style={panelStyle}>
          <div style={eyebrowStyle}>SITE PROJECT</div>
          <input aria-label="Website name" value={project.name} onChange={(event) => updateProject({ name: event.target.value })} style={fieldStyle} />
          <input aria-label="Project slug" value={project.slug} onChange={(event) => updateProject({ slug: event.target.value.replace(/[^a-z0-9-]/gi, "-").toLowerCase() })} style={fieldStyle} />
          <div style={{ ...eyebrowStyle, marginTop: 22 }}>PAGE STRUCTURE</div>
          {project.sections.map((section, index) => <button key={section.id} onClick={() => setSelected(section.id)} style={{ ...sectionButtonStyle, borderColor: selected === section.id ? "#c7ff00" : "#283446", color: selected === section.id ? "#eaffaa" : "#d7dfeb" }}><span style={{ color: "#8d9bad", marginRight: 8 }}>{String(index + 1).padStart(2, "0")}</span>{section.title || section.kind}</button>)}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7, marginTop: 12 }}>
            <button onClick={() => addSection("feature")} style={buttonStyle}>+ Section</button>
            <button onClick={() => addSection("cta")} style={buttonStyle}>+ CTA</button>
          </div>
          <button onClick={() => addSection("footer")} style={{ ...buttonStyle, width: "100%", marginTop: 7 }}>+ Footer</button>
          <button onClick={removeSection} disabled={project.sections.length === 1} style={{ ...buttonStyle, width: "100%", marginTop: 7, opacity: project.sections.length === 1 ? .4 : 1 }}>Delete selected</button>
          {cloudProjectId && <div style={{ marginTop: 22 }}>
            <div style={eyebrowStyle}>PUBLISHED RELEASES</div>
            <button onClick={() => void refreshPublishHistory()} disabled={cloudBusy} style={{ ...buttonStyle, width: "100%", marginBottom: 8 }}>Refresh releases</button>
            <div style={{ display: "grid", gap: 6, maxHeight: 180, overflowY: "auto" }}>
              {publishHistory.map((item) => <div key={item.releaseId} style={{ border: "1px solid #283446", borderRadius: 8, padding: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 11, color: "#d7e0ec" }}><span>Revision {item.revision}</span><span>{item.status}</span></div>
                <code style={{ display: "block", marginTop: 5, fontSize: 10, color: "#91a0b3", overflowWrap: "anywhere" }}>{item.releaseId}</code>
                <span style={{ display: "block", marginTop: 4, fontSize: 10, color: "#77869a" }}>{new Date(item.createdAt).toLocaleString()} · SHA-256 {item.artifactSha256.slice(0, 12)}…</span>
              </div>)}
              {!publishHistory.length && <span style={{ fontSize: 11, color: "#8795a8" }}>No TGG Deploy releases recorded yet.</span>}
            </div>
          </div>}
          {cloudProjectId && <div style={{ marginTop: 22 }}>
            <div style={eyebrowStyle}>CLOUD REVISION HISTORY</div>
            <button onClick={() => void refreshHistory()} disabled={cloudBusy} style={{ ...buttonStyle, width: "100%", marginBottom: 8 }}>Refresh history</button>
            <div style={{ display: "grid", gap: 6, maxHeight: 220, overflowY: "auto" }}>
              {cloudRevisions.map((item) => <div key={item.revision} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, border: "1px solid #283446", borderRadius: 8, padding: 8 }}>
                <span style={{ fontSize: 11, color: "#cbd5e1" }}>r{item.revision} · {new Date(item.createdAt).toLocaleDateString()}</span>
                <button onClick={() => void restoreRevision(item.revision)} disabled={cloudBusy || item.revision === cloudRevision} style={{ ...buttonStyle, padding: "6px 8px", opacity: item.revision === cloudRevision ? .45 : 1 }}>Restore</button>
              </div>)}
              {!cloudRevisions.length && <span style={{ fontSize: 11, color: "#8795a8" }}>Load a cloud project to view its saved revisions.</span>}
            </div>
          </div>}
        </aside>

        <section style={panelStyle}>
          <div style={{ display: "flex", gap: 8, borderBottom: "1px solid #283446", paddingBottom: 12, marginBottom: 16 }}>
            <button onClick={() => setTab("content")} style={tabStyle(tab === "content")}>Content</button>
            <button onClick={() => setTab("design")} style={tabStyle(tab === "design")}>Design</button>
          </div>
          {tab === "content" && active && <>
            <div style={eyebrowStyle}>SELECTED {active.kind.toUpperCase()}</div>
            <label style={labelStyle}>Heading<input value={active.title} onChange={(event) => updateSection({ title: event.target.value })} style={fieldStyle} /></label>
            <label style={labelStyle}>Body<textarea value={active.body} onChange={(event) => updateSection({ body: event.target.value })} rows={5} style={{ ...fieldStyle, resize: "vertical" }} /></label>
            {active.kind !== "footer" && <label style={labelStyle}>Button label<input value={active.action} onChange={(event) => updateSection({ action: event.target.value })} style={fieldStyle} /></label>}
          </>}
          {tab === "design" && <>
            <div style={eyebrowStyle}>GLOBAL DESIGN</div>
            <label style={labelStyle}>Accent color<div style={{ display: "flex", alignItems: "center", gap: 12 }}><input type="color" value={project.accent} onChange={(event) => updateProject({ accent: event.target.value })} /><code>{project.accent}</code></div></label>
            <label style={labelStyle}>Background color<div style={{ display: "flex", alignItems: "center", gap: 12 }}><input type="color" value={project.background} onChange={(event) => updateProject({ background: event.target.value })} /><code>{project.background}</code></div></label>
            <p style={{ color: "#91a0b3", fontSize: 12, lineHeight: 1.6 }}>Changes apply immediately to the live preview and exported HTML.</p>
          </>}
        </section>

        <section style={{ ...panelStyle, padding: 10, minHeight: 700 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 8px 12px", color: "#9eacbf", fontSize: 12 }}><span>LIVE PREVIEW</span><span>RESPONSIVE PAGE</span></div>
          <iframe title="TGG website live preview" srcDoc={preview} sandbox="" style={{ width: "100%", minHeight: 660, border: "1px solid #283446", borderRadius: 12, background: project.background }} />
        </section>
      </div>
      <style jsx>{`@media(max-width:1050px){.builder-grid{grid-template-columns:1fr!important}.builder-grid iframe{min-height:520px!important}}button,label,a{cursor:pointer}button:focus-visible,input:focus-visible,textarea:focus-visible,a:focus-visible{outline:2px solid #c7ff00;outline-offset:2px}`}</style>
    </main>
  );
}

const buttonStyle: React.CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "10px 12px", border: "1px solid #344256", borderRadius: 9, background: "#131c29", color: "#e8eef7", textDecoration: "none", fontSize: 12, fontWeight: 700 };
const panelStyle: React.CSSProperties = { background: "#101722", border: "1px solid #273447", borderRadius: 14, padding: 16 };
const eyebrowStyle: React.CSSProperties = { color: "#a5b3c6", fontSize: 10, letterSpacing: 2, fontWeight: 900, marginBottom: 12 };
const fieldStyle: React.CSSProperties = { width: "100%", marginTop: 7, marginBottom: 14, padding: "11px 12px", border: "1px solid #344256", borderRadius: 8, background: "#080e17", color: "#f5f7fb", font: "inherit", fontSize: 13 };
const labelStyle: React.CSSProperties = { display: "block", color: "#c8d2df", fontSize: 12, fontWeight: 700, marginBottom: 14 };
const sectionButtonStyle: React.CSSProperties = { width: "100%", textAlign: "left", padding: "10px 9px", border: "1px solid", borderRadius: 8, background: "#0b121c", marginBottom: 6, fontSize: 12 };
const tabStyle = (active: boolean): React.CSSProperties => ({ border: 0, borderBottom: active ? "2px solid #c7ff00" : "2px solid transparent", background: "transparent", color: active ? "#f5f7fb" : "#94a3b8", padding: "8px 10px", fontWeight: 800, cursor: "pointer" });
