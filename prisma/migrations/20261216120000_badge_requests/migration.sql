-- CreateTable
CREATE TABLE "BadgeRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "notes" TEXT,
    "chargeAcknowledged" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'solicitado',
    "handledBy" TEXT,
    "handledAt" DATETIME,
    "slackError" TEXT,
    "slackMessages" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BadgeRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "BadgeRequest_employeeId_idx" ON "BadgeRequest"("employeeId");

-- CreateIndex
CREATE INDEX "BadgeRequest_status_idx" ON "BadgeRequest"("status");
