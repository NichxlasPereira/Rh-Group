-- CreateTable
CREATE TABLE "InterviewSlot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME NOT NULL,
    "jobId" TEXT,
    "interviewer" TEXT,
    "location" TEXT,
    "createdBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InterviewSlot_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "JobOpening" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InterviewLink" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jobId" TEXT,
    "title" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InterviewLink_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "JobOpening" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InterviewBooking" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slotId" TEXT,
    "candidateId" TEXT NOT NULL,
    "linkId" TEXT,
    "accessHash" TEXT,
    "canceledAt" DATETIME,
    "canceledStart" DATETIME,
    "createdBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "InterviewBooking_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "InterviewSlot" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InterviewBooking_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "JobCandidate" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "InterviewBooking_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "InterviewLink" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "InterviewSlot_startsAt_idx" ON "InterviewSlot"("startsAt");

-- CreateIndex
CREATE INDEX "InterviewSlot_jobId_idx" ON "InterviewSlot"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "InterviewLink_tokenHash_key" ON "InterviewLink"("tokenHash");

-- CreateIndex
CREATE INDEX "InterviewLink_jobId_idx" ON "InterviewLink"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "InterviewBooking_slotId_key" ON "InterviewBooking"("slotId");

-- CreateIndex
CREATE UNIQUE INDEX "InterviewBooking_accessHash_key" ON "InterviewBooking"("accessHash");

-- CreateIndex
CREATE INDEX "InterviewBooking_candidateId_idx" ON "InterviewBooking"("candidateId");

-- CreateIndex
CREATE INDEX "InterviewBooking_linkId_idx" ON "InterviewBooking"("linkId");

