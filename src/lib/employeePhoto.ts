import { prisma } from "./prisma";
import { readAttachment } from "./attachmentStorage";
import { DISPLAYABLE_IMAGE, isPhotoDocument } from "./employeeProfile";

/**
 * Foto para crachá do colaborador: a última enviada pelo RH na ficha ou, sem ela,
 * a do onboarding digital. null quando não há foto (ou o arquivo sumiu).
 */
export async function readEmployeePhoto(employeeId: string): Promise<{ data: Buffer; mimeType: string } | null> {
  let source: { storedName: string; mimeType: string; folder: "colaboradores" | "admissoes" } | null = null;

  const uploads = await prisma.employeeDocument.findMany({
    where: { employeeId },
    orderBy: { createdAt: "desc" },
    select: { name: true, storedName: true, mimeType: true },
  });
  const upload = uploads.find((d) => isPhotoDocument(d.name) && DISPLAYABLE_IMAGE.test(d.mimeType));
  if (upload) source = { storedName: upload.storedName, mimeType: upload.mimeType, folder: "colaboradores" };

  if (!source) {
    const files = await prisma.admissionFile.findMany({
      where: { document: { admission: { employeeId } } },
      orderBy: { createdAt: "desc" },
      select: { storedName: true, mimeType: true, document: { select: { name: true } } },
    });
    const file = files.find((f) => isPhotoDocument(f.document.name) && DISPLAYABLE_IMAGE.test(f.mimeType));
    if (file) source = { storedName: file.storedName, mimeType: file.mimeType, folder: "admissoes" };
  }

  const data = source && (await readAttachment(source.storedName, source.folder));
  return source && data ? { data, mimeType: source.mimeType } : null;
}

export function photoResponse(photo: { data: Buffer; mimeType: string }) {
  return new Response(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": photo.mimeType,
      "Content-Length": String(photo.data.byteLength),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
