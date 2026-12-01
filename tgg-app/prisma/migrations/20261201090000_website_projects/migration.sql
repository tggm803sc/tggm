CREATE TABLE "TggWebsiteProject" ("id" TEXT NOT NULL,"ownerId" TEXT NOT NULL,"slug" TEXT NOT NULL,"name" TEXT NOT NULL,"revision" INTEGER NOT NULL DEFAULT 1,"document" JSONB NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "TggWebsiteProject_pkey" PRIMARY KEY ("id"));
CREATE TABLE "TggWebsiteRevision" ("id" TEXT NOT NULL,"projectId" TEXT NOT NULL,"editorId" TEXT NOT NULL,"revision" INTEGER NOT NULL,"document" JSONB NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "TggWebsiteRevision_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "TggWebsiteProject_ownerId_slug_key" ON "TggWebsiteProject"("ownerId","slug");
CREATE INDEX "TggWebsiteProject_ownerId_updatedAt_idx" ON "TggWebsiteProject"("ownerId","updatedAt");
CREATE UNIQUE INDEX "TggWebsiteRevision_projectId_revision_key" ON "TggWebsiteRevision"("projectId","revision");
CREATE INDEX "TggWebsiteRevision_projectId_createdAt_idx" ON "TggWebsiteRevision"("projectId","createdAt");
ALTER TABLE "TggWebsiteProject" ADD CONSTRAINT "TggWebsiteProject_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "TggPlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TggWebsiteRevision" ADD CONSTRAINT "TggWebsiteRevision_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "TggWebsiteProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;
