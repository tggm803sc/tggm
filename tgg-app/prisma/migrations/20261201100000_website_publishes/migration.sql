CREATE TABLE "TggWebsitePublish" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "releaseId" TEXT NOT NULL,
  "artifactSha256" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TggWebsitePublish_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TggWebsitePublish_releaseId_key" ON "TggWebsitePublish"("releaseId");
CREATE INDEX "TggWebsitePublish_projectId_createdAt_idx" ON "TggWebsitePublish"("projectId", "createdAt");
ALTER TABLE "TggWebsitePublish" ADD CONSTRAINT "TggWebsitePublish_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "TggWebsiteProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;
