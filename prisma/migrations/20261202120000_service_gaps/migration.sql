-- CreateTable
CREATE TABLE "ServiceGap" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeId" TEXT NOT NULL,
    "startDate" DATETIME NOT NULL,
    "endDate" DATETIME NOT NULL,
    "notes" TEXT,
    "createdBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ServiceGap_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ServiceClosing" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "days" INTEGER NOT NULL,
    "computedDays" INTEGER NOT NULL,
    "notes" TEXT,
    "closedBy" TEXT,
    "closedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ServiceClosing_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ServiceGap_employeeId_startDate_idx" ON "ServiceGap"("employeeId", "startDate");

-- CreateIndex
CREATE INDEX "ServiceClosing_month_idx" ON "ServiceClosing"("month");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceClosing_employeeId_month_key" ON "ServiceClosing"("employeeId", "month");

