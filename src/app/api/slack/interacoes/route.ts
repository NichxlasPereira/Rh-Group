import { NextRequest, NextResponse } from "next/server";
import { slackApi, verifySlackSignature } from "@/lib/slack";
import { setTaskDone } from "@/lib/startKit";
import { openResponseModal, saveResponseFromSlack, setTicketStatusFromSlack } from "@/lib/itTicketsServer";
import { isTicketStatus } from "@/lib/itTickets";
import { setBadgeStatusFromSlack } from "@/lib/badgeRequestsServer";

/**
 * Cliques nos botões das mensagens do Slack ("Pronto" / "Desfazer" do kit de
 * início; Em andamento, Resolvido, Reabrir e Responder dos chamados de T.I.;
 * Pronto para retirar, Entregue e Reabrir dos pedidos de crachá)
 * e o envio da caixinha de resposta. Sem login: só vale com a assinatura do
 * app RHGroup no Slack.
 */
export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!verifySlackSignature(raw, request.headers.get("x-slack-request-timestamp"), request.headers.get("x-slack-signature"))) {
    return NextResponse.json({ error: "Assinatura do Slack inválida." }, { status: 401 });
  }

  let payload: {
    type?: string;
    trigger_id?: string;
    user?: { name?: string; username?: string; id?: string };
    actions?: { action_id?: string; value?: string }[];
    view?: {
      callback_id?: string;
      private_metadata?: string;
      state?: { values?: Record<string, Record<string, { value?: string | null; selected_option?: { value?: string } | null }>> };
    };
  };
  try {
    payload = JSON.parse(new URLSearchParams(raw).get("payload") ?? "{}");
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  const username = payload.user?.name || payload.user?.username || payload.user?.id || "Slack";

  if (payload.type === "block_actions") {
    for (const action of payload.actions ?? []) {
      if (!action.value) continue;
      if (action.action_id === "kit_pronto") await setTaskDone(action.value, true, username, "slack");
      if (action.action_id === "kit_desfazer") await setTaskDone(action.value, false, username, "slack");
      if (action.action_id === "chamado_responder" && payload.trigger_id) {
        await openResponseModal(action.value, payload.trigger_id).catch(() => undefined);
      }
      const status =
        action.action_id === "chamado_andamento" ? "andamento" : action.action_id === "chamado_resolvido" ? "resolvido" : action.action_id === "chamado_reabrir" ? "aberto" : null;
      if (status) await setTicketStatusFromSlack(action.value, status, await displayName(payload.user?.id, username));
      const badge =
        action.action_id === "cracha_pronto" ? "pronto" : action.action_id === "cracha_entregue" ? "entregue" : action.action_id === "cracha_reabrir" ? "solicitado" : null;
      if (badge) await setBadgeStatusFromSlack(action.value, badge, await displayName(payload.user?.id, username));
    }
  }

  if (payload.type === "view_submission" && payload.view?.callback_id === "chamado_resposta" && payload.view.private_metadata) {
    const values = payload.view.state?.values ?? {};
    const response = values.resposta?.texto?.value ?? "";
    const status = values.situacao?.valor?.selected_option?.value;
    await saveResponseFromSlack(
      payload.view.private_metadata,
      response,
      isTicketStatus(status) ? status : "andamento",
      await displayName(payload.user?.id, username)
    );
  }

  // O Slack só precisa de um 200 rápido (na caixinha, o 200 vazio a fecha); a mensagem já foi atualizada.
  return new NextResponse(null, { status: 200 });
}

/** Nome de quem clicou como aparece no Slack (o colaborador vê no portal). */
async function displayName(userId: string | undefined, fallback: string): Promise<string> {
  if (!userId) return fallback;
  try {
    const res = await slackApi<{ user?: { real_name?: string; profile?: { real_name?: string; display_name?: string } } }>(
      "users.info",
      { user: userId },
      { form: true }
    );
    return res.user?.profile?.real_name || res.user?.real_name || res.user?.profile?.display_name || fallback;
  } catch {
    return fallback;
  }
}
