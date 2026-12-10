-- CreateTable
CREATE TABLE "ItTicket" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "urgency" TEXT NOT NULL DEFAULT 'media',
    "subject" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'aberto',
    "response" TEXT,
    "handledBy" TEXT,
    "handledAt" DATETIME,
    "resolvedAt" DATETIME,
    "slackError" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ItTicket_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ItTicketFile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ticketId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "storedName" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ItTicketFile_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ItTicket" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ItTicket_employeeId_idx" ON "ItTicket"("employeeId");

-- CreateIndex
CREATE INDEX "ItTicket_status_idx" ON "ItTicket"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ItTicketFile_storedName_key" ON "ItTicketFile"("storedName");

-- CreateIndex
CREATE INDEX "ItTicketFile_ticketId_idx" ON "ItTicketFile"("ticketId");
