-- Termo de uso do Portal Group: versão aceita pelo colaborador e quando.
ALTER TABLE "PortalAccount" ADD COLUMN "termsVersion" TEXT;
ALTER TABLE "PortalAccount" ADD COLUMN "termsAcceptedAt" DATETIME;
