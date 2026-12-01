import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePlayer } from "@/lib/world/auth";
import { parseWebsiteDocument } from "@/lib/websites/project";

export const dynamic = "force-dynamic";
const headers = { "cache-control": "no-store" };
type Context = { params: Promise<{ projectId: string }> };

// Revision metadata is owner-scoped; document snapshots are returned only for restore.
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
    const revisions = await db.tggWebsiteRevision.findMany({
      where: { projectId },
      orderBy: { revision: "desc" },
      take: 50,
      select: { revision: true, createdAt: true, editorId: true },
    });
    return NextResponse.json({ ok: true, revisions }, { headers });
  } catch {
    return NextResponse.json({ error: "database_unavailable" }, { status: 503, headers });
  }
}

// Restore creates a new revision from an older immutable snapshot; it never rewinds history.
export async function POST(request: NextRequest, context: Context) {
  const player = await requirePlayer(request);
  if (!player) return NextResponse.json({ error: "unauthenticated" }, { status: 401, headers });
  const { projectId } = await context.params;
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "invalid_json" }, { status: 400, headers }); }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "invalid_request" }, { status: 400, headers });
  const input = body as { sourceRevision?: unknown; expectedRevision?: unknown };
  if (!Number.isInteger(input.sourceRevision) || (input.sourceRevision as number) < 1 ||
      !Number.isInteger(input.expectedRevision) || (input.expectedRevision as number) < 1) {
    return NextResponse.json({ error: "invalid_revision" }, { status: 400, headers });
  }
  try {
    const current = await db.tggWebsiteProject.findFirst({
      where: { id: projectId, ownerId: player.id },
      select: { revision: true },
    });
    if (!current) return NextResponse.json({ error: "not_found" }, { status: 404, headers });
    if (current.revision !== input.expectedRevision) {
      return NextResponse.json({ error: "stale_revision", revision: current.revision }, { status: 409, headers });
    }
    const source = await db.tggWebsiteRevision.findFirst({
      where: { projectId, revision: input.sourceRevision as number },
      select: { document: true },
    });
    if (!source) return NextResponse.json({ error: "revision_not_found" }, { status: 404, headers });
    const parsed = parseWebsiteDocument(source.document);
    if (!parsed.ok) return NextResponse.json({ error: "stored_revision_invalid" }, { status: 409, headers });
    const nextRevision = current.revision + 1;
    const restored = await db.$transaction(async (tx) => {
      const changed = await tx.tggWebsiteProject.updateMany({
        where: { id: projectId, ownerId: player.id, revision: current.revision },
        data: {
          name: parsed.value.name,
          slug: parsed.value.slug,
          document: parsed.value as Prisma.InputJsonValue,
          revision: nextRevision,
        },
      });
      if (changed.count !== 1) return null;
      await tx.tggWebsiteRevision.create({
        data: {
          projectId,
          editorId: player.id,
          revision: nextRevision,
          document: parsed.value as Prisma.InputJsonValue,
        },
      });
      return tx.tggWebsiteProject.findFirst({
        where: { id: projectId, ownerId: player.id },
        select: { id: true, slug: true, name: true, revision: true, document: true, updatedAt: true },
      });
    });
    if (!restored) {
      const latest = await db.tggWebsiteProject.findFirst({
        where: { id: projectId, ownerId: player.id },
        select: { revision: true },
      });
      return NextResponse.json({ error: "stale_revision", revision: latest?.revision }, { status: 409, headers });
    }
    return NextResponse.json({ ok: true, project: restored, restoredFrom: input.sourceRevision }, { headers });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      return NextResponse.json({ error: "slug_already_exists" }, { status: 409, headers });
    }
    return NextResponse.json({ error: "database_unavailable" }, { status: 503, headers });
  }
}
