/**
 * Helpdesk interno da empresa. Ponto único de integração: quando a API do
 * helpdesk existir, enviar aqui o chamado aberto no portal (e, se o helpdesk
 * avisar mudanças, gravar a situação e a resposta no ItTicket). Credenciais
 * ficam em variáveis do Railway, nunca no código.
 */
export async function sendTicketToHelpdesk(ticketId: string): Promise<void> {
  void ticketId;
}
