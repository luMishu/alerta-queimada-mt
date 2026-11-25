// Registra (ou remove) o webhook do bot no Telegram. Lê os valores do ambiente, nunca de argumentos:
//   TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET e, opcionalmente, TELEGRAM_WEBHOOK_URL.
// Uso: node scripts/telegram-set-webhook.mjs [set|info|delete|perfil]
//   perfil: grava a descrição do bot (tela antes do "Iniciar"), a descrição curta e o menu de comandos.
const token = process.env.TELEGRAM_BOT_TOKEN, secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const url = process.env.TELEGRAM_WEBHOOK_URL || 'https://gzvkfxjrvxioclgxrldq.supabase.co/functions/v1/telegram-webhook';
const action = process.argv[2] || 'set';
if (!token) { console.error('Defina TELEGRAM_BOT_TOKEN no ambiente.'); process.exit(1); }
if (action === 'set' && !/^[A-Za-z0-9_-]{16,256}$/.test(secret || '')) { console.error('Defina TELEGRAM_WEBHOOK_SECRET (16 a 256 caracteres: letras, números, _ ou -).'); process.exit(1); }
const call = async (method, body) => {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  return response.json();
};
if (action === 'perfil') {
  const steps = {
    descricao: await call('setMyDescription', { description: '🔥 Bot oficial de avisos do Alerta Queimada (Fire Force · Mato Grosso).\n\nAqui você recebe o protocolo e cada atualização das denúncias de queimada em que escolher acompanhar pelo Telegram.\n\nToque em Iniciar para começar.\n🚨 Em perigo imediato, ligue 193.' }),
    descricao_curta: await call('setMyShortDescription', { short_description: 'Avisos das suas denúncias de queimada em Mato Grosso. Em perigo imediato, ligue 193.' }),
    comandos: await call('setMyCommands', { commands: [{ command: 'ajuda', description: 'Como receber os avisos aqui' }, { command: 'parar', description: 'Parar de receber avisos' }] })
  };
  console.log(JSON.stringify(Object.fromEntries(Object.entries(steps).map(([k, r]) => [k, r.ok === true ? 'ok' : (r.description || 'falhou')])), null, 2));
  process.exit(Object.values(steps).every(r => r.ok === true) ? 0 : 1);
}
const result = action === 'delete' ? await call('deleteWebhook', { drop_pending_updates: true })
  : action === 'info' ? await call('getWebhookInfo')
  : await call('setWebhook', { url, secret_token: secret, allowed_updates: ['message'], drop_pending_updates: true });
// Nunca imprime o token nem o segredo.
console.log(JSON.stringify(result.result && typeof result.result === 'object' ? { ok: result.ok, url: result.result.url, pendentes: result.result.pending_update_count, ultimo_erro: result.result.last_error_message } : { ok: result.ok, descricao: result.description || result.result }, null, 2));
