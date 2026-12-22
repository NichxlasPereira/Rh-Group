import toast from "react-hot-toast";
import { redirectIfSessionExpired } from "@/lib/sessionClient";

export const cardClass = "overflow-hidden rounded-[14px] neon-cinza border bg-surface";

export async function call<T = unknown>(url: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : undefined,
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  if (redirectIfSessionExpired(res, "/frequencia/entrar", "/frequencia")) throw new Error("Sessão expirada.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Não foi possível concluir.");
  return data as T;
}

export const errorToast = (err: unknown) => toast.error(err instanceof Error ? err.message : "Erro inesperado.");
