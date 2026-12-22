-- Só acréscimos: horários semanais e link permanente. Horários, links e agendamentos atuais ficam como estão.

-- CreateTable
CREATE TABLE "InterviewWeekly" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "weekday" INTEGER NOT NULL,
    "time" TEXT NOT NULL,
    "jobId" TEXT,
    "location" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "InterviewWeekly_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "JobOpening" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- AlterTable
ALTER TABLE "InterviewLink" ADD COLUMN "token" TEXT;

-- AlterTable
ALTER TABLE "InterviewSlot" ADD COLUMN "weeklyId" TEXT CONSTRAINT "InterviewSlot_weeklyId_fkey" REFERENCES "InterviewWeekly" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "InterviewSlot" ADD COLUMN "skipped" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "InterviewWeekly_weekday_time_key" ON "InterviewWeekly"("weekday", "time");

-- CreateIndex
CREATE INDEX "InterviewWeekly_jobId_idx" ON "InterviewWeekly"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "InterviewSlot_weeklyId_startsAt_key" ON "InterviewSlot"("weeklyId", "startsAt");
