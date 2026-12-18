import { createHash } from "node:crypto";
import { chmod, mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requirePlayer } from "@/lib/world/auth";
import { parseWebsiteDocument } from "@/lib/websites/project";
import { renderWebsiteHtml } from "@/lib/websites/render";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const headers = { "cache-control": "no-store" };
type Context = { params: Promise<{ projectId: string }> };

export async function GET(request: NextRequest, context: Context) {
  const player = await requirePlayer(request);
  if (!player) return NextResponse.json({ error: "unauthenticated" }, { status: 401, headers });
  const { projectId } = await context.params;
  try {
    const owned = await db.tggWebsiteProject.findFirst({
      where: { id: projectId, ownerId: player.id },
      select: { id: true },
    });
    if (!owned) return NextResponse.json({ error: "not_found" }, { status: 404, headers });
    const publishes = await db.tggWebsitePublish.findMany({
      where: { projectId },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { revision: true, releaseId: true, artifactSha256: true, status: true, createdAt: true },
    });
    return NextResponse.json({ ok: true, publishes }, { headers });
  } catch {
    return NextResponse.json({ error: "database_unavailable" }, { status: 503, headers });
  }
}

export async function POST(request: NextRequest, context: Context) {
  const player = await requirePlayer(request);
  if (!player) return NextResponse.json({ error: "unauthenticated" }, { status: 401, headers });
  const deployUrl = process.env.TGG_DEPLOY_URL;
  const deployToken = process.env.TGG_DEPLOY_TOKEN;
  const artifactRoot = process.env.TGG_WEBSITE_ARTIFACT_ROOT || "/var/lib/tgg-deploy-artifacts";
  if (!deployUrl || !deployToken) {
    return NextResponse.json({ error: "publishing_not_configured", message: "TGG Deploy publishing is not configured on this host." }, { status: 503, headers });
  }

  const { projectId } = await context.params;
  try {
    const project = await db.tggWebsiteProject.findFirst({
      where: { id: projectId, ownerId: player.id },
      select: { id: true, slug: true, name: true, revision: true, document: true },
    });
    if (!project) return NextResponse.json({ error: "not_found" }, { status: 404, headers });
    const parsed = parseWebsiteDocument(project.document);
    if (!parsed.ok) return NextResponse.json({ error: "stored_project_invalid" }, { status: 409, headers });

    const root = path.resolve(artifactRoot);
    const stagingRoot = path.join(root, "website-projects");
    await mkdir(stagingRoot, { recursive: true });
    const staging = await mkdtemp(path.join(stagingRoot, project.id + "-r" + project.revision + "-"));
    try {
      await chmod(staging, 0o755);
      const html = Buffer.from(renderWebsiteHtml(parsed.value), "utf8");
      await writeFile(path.join(staging, "index.html"), html, { flag: "wx", mode: 0o644 });
      const digest = createHash("sha256")
        .update("index.html").update("\0")
        .update(String(html.length)).update("\0")
        .update(html).update("\0")
        .digest("hex");
      const artifactPath = path.relative(root, staging).split(path.sep).join("/");
      const deployProject = ("tgg-site-" + project.id).toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(0, 64);
      const response = await fetch(new URL("/v1/deploy", deployUrl), {
        method: "POST",
        headers: { authorization: "Bearer " + deployToken, "content-type": "application/json" },
        body: JSON.stringify({
          artifactPath,
          project: deployProject,
          expectedSha256: digest,
          label: "website:" + project.slug + ":r" + project.revision,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      });
      const result = await response.json().catch(() => ({})) as { ok?: boolean; release?: { releaseId?: string; artifactSha256?: string; createdAt?: string }; error?: string };
      if (!response.ok || !result.release?.releaseId) {
        return NextResponse.json({ error: "publish_failed", detail: result.error || "TGG Deploy returned HTTP " + response.status }, { status: 502, headers });
      }
      try {
        await db.tggWebsitePublish.create({
          data: {
            projectId: project.id,
            revision: project.revision,
            releaseId: result.release.releaseId,
            artifactSha256: result.release.artifactSha256 || digest,
            status: "PUBLISHED",
          },
        });
      } catch {
        return NextResponse.json({
          ok: true,
          warning: "release_active_audit_record_failed",
          release: result.release,
          deployProject,
          publicPath: "/sites/" + deployProject + "/",
        }, { status: 201, headers });
      }
      return NextResponse.json({ ok: true, release: result.release, deployProject, publicPath: "/sites/" + deployProject + "/" }, { status: 201, headers });
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown_error";
    return NextResponse.json({ error: "publish_unavailable", detail: message.slice(0, 240) }, { status: 502, headers });
  }
}
