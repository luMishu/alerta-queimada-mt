import { telegramMessage } from './template.mjs';
export function createTelegramHandler({ admin, botToken, publicUrl, transport = fetch, pause = ms => new Promise(resolve => setTimeout(resolve, ms)) }) {
  return async req => {
    const respond = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    if (req.method !== 'POST') return respond({ error: 'Método não permitido.' }, 405);
    const key = req.headers.get('x-notification-key') || '';
    if (key.length < 32 || key.length > 256) return respond({ error: 'Não autorizado.' }, 401);
    const { data: authorized, error: authError } = await admin.rpc('autorizar_avisos_email', { p_chave: key });
    if (authError || !authorized) return respond({ error: 'Não autorizado.' }, 401);
    if (!botToken) return respond({ error: 'TELEGRAM_BOT_TOKEN ausente.', code: 'configuration_missing' }, 503);
    const { data: jobs, error: claimError } = await admin.rpc('reservar_avisos_telegram', { p_chave: key, p_limite: 5 });
    if (claimError) return respond({ error: 'Fila indisponível.' }, 503);
    const summary = { reservados: jobs.length, enviados: 0, falhas: 0 };
    for (const [index, job] of jobs.entries()) {
      let providerId = null, errorCode = null, retry = true, unlink = false;
      try {
        if (index) await pause(100);
        const response = await transport(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: job.chat_id, ...telegramMessage(job, publicUrl) }),
          signal: AbortSignal.timeout(20000)
        });
        const result = await response.json().catch(() => ({}));
        if (response.ok && result.ok === true && result.result?.message_id != null) providerId = String(result.result.message_id);
        else {
          errorCode = 'telegram_http_' + response.status;
          // 403: o usuário bloqueou o bot ou apagou a conta. 400 "chat not found": o chat não existe mais.
          unlink = response.status === 403 || (response.status === 400 && /chat not found/i.test(String(result.description || '')));
          retry = !unlink && (response.status === 429 || response.status >= 500);
        }
      } catch (_) { errorCode = 'falha_rede_ou_timeout'; }
      const { data: finished, error: finishError } = await admin.rpc('finalizar_aviso_telegram', { p_chave: key, p_id: job.id, p_reserva: job.reserva_token, p_provedor_id: providerId, p_erro: errorCode, p_repetir: retry, p_desvincular: unlink });
      if (finishError || !finished) { summary.falhas++; continue; }
      if (providerId) summary.enviados++; else summary.falhas++;
    }
    return respond(summary);
  };
}
