import type { WebsiteDocument } from "./project";

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char] || char));

export function renderWebsiteHtml(project: WebsiteDocument): string {
  const accent = /^#[0-9a-fA-F]{6}$/.test(project.accent) ? project.accent : "#c7ff00";
  const background = /^#[0-9a-fA-F]{6}$/.test(project.background) ? project.background : "#080d14";
  const sections = project.sections.map((section) => {
    const title = escapeHtml(section.title);
    const body = escapeHtml(section.body);
    const action = escapeHtml(section.action);
    if (section.kind === "footer") return "<footer><b>" + title + "</b><p>" + body + "</p></footer>";
    const kind = section.kind === "hero" ? "hero" : section.kind === "cta" ? "cta" : "feature";
    return '<section class="' + kind + '"><div class="eyebrow">TGG WORLD / LIVING CITY</div><h2>' + title + "</h2><p>" + body + "</p>" + (action ? '<a href="#enter">' + action + "</a>" : "") + "</section>";
  }).join("\n");
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="generator" content="TGG Website Builder"><title>' + escapeHtml(project.name) + '</title><style>' +
    '*{box-sizing:border-box}body{margin:0;background:' + background + ';color:#f4f7fb;font-family:Inter,system-ui,sans-serif}' +
    'main{max-width:1180px;margin:auto;padding:24px}section{padding:clamp(40px,8vw,100px) clamp(22px,6vw,72px);margin:16px 0;border:1px solid #273244;border-radius:24px;background:linear-gradient(135deg,#111d2c,#0b111a)}' +
    '.hero{min-height:70vh;display:flex;flex-direction:column;justify-content:center;background:radial-gradient(circle at 80% 10%,' + accent + '22,transparent 34%),linear-gradient(135deg,#142235,#080d14)}' +
    '.eyebrow{font-size:11px;letter-spacing:3px;color:' + accent + ';font-weight:800}h2{font-size:clamp(34px,7vw,76px);line-height:.98;max-width:900px;margin:18px 0}' +
    'p{max-width:680px;color:#b8c4d3;font-size:clamp(16px,2vw,20px);line-height:1.65}a{display:inline-block;margin-top:18px;padding:15px 22px;background:' + accent + ';color:#080d14;border-radius:8px;text-decoration:none;font-weight:900;letter-spacing:1px}' +
    '.feature{min-height:300px}.cta{text-align:center;background:linear-gradient(120deg,#1c2c3f,#101923)}.cta h2,.cta p{margin-left:auto;margin-right:auto}footer{padding:36px 12px;color:#aeb9c8}footer p{font-size:14px}' +
    '</style></head><body><main>' + sections + '</main></body></html>';
}
