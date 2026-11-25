// Recebe as mensagens do bot. O Telegram prova a origem com o cabeçalho secreto
// configurado em setWebhook; sem ele, nada é processado.
const digest = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
async function sameSecret(a, b) {
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
// Respostas em HTML do Telegram; o nome vem do banco e passa por esc().
const esc = value => String(value ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const firstName = value => { const n = String(value || '').trim(); return n ? esc(n.charAt(0).toUpperCase() + n.slice(1)) : ''; };
const FOOTER = '\n\n🚨 Em perigo imediato, ligue <b>193</b>.';
const TEXT = {
  welcome: '👋 <b>Olá! Eu sou o bot do Alerta Queimada.</b>\n\nEu aviso você aqui sobre o andamento das suas denúncias de queimada em Mato Grosso.\n\n<b>Como começar</b>\n1. Entre na sua conta no site\n2. Envie a denúncia escolhendo <i>Acompanhar pelo Telegram</i>\n3. Toque em <b>Abrir no Telegram</b> e depois em <b>Iniciar</b>\n\nSe o Telegram abrir sem conectar, é só me mandar o código que aparece na tela, por exemplo <code>K7P2-QX9M</code>.' + FOOTER,
  linkedHello: name => `👋 Oi${firstName(name) ? `, ${firstName(name)}` : ''}! Seu Telegram já está conectado ✅\n\nQuando houver novidade nas denúncias em que você escolheu o Telegram, eu aviso aqui.\n\n/parar — parar de receber avisos\n/ajuda — como funciona` + FOOTER,
  connected: name => `✅ <b>Pronto${firstName(name) ? `, ${firstName(name)}` : ''}!</b> Seu Telegram está conectado ao Alerta Queimada.\n\nVou mandar aqui o protocolo e cada mudança de status das denúncias em que você escolher o Telegram.\n\nQuer parar? É só enviar /parar.`,
  badCode: '⏱️ <b>Esse código não funcionou.</b>\n\nEle pode ter expirado (vale 10 minutos) ou já ter sido usado. Na tela da denúncia, toque em <b>Gerar novo código</b> e me mande o novo.',
  tooMany: '⏳ <b>Muitas tentativas por aqui.</b>\n\nPor segurança, espere uma hora e gere um código novo no site.',
  stopped: '🔕 <b>Avisos desativados.</b>\n\nVocê não vai mais receber atualizações por aqui. Para voltar, é só escolher <i>Acompanhar pelo Telegram</i> na próxima denúncia.',
  notLinked: 'Este chat não está conectado a nenhuma conta, então não há avisos para desativar. Envie /ajuda para saber como conectar.',
  failed: '😕 Não consegui concluir agora. Tente de novo em alguns instantes.'
};
// Código do site: 8 símbolos do alfabeto do código (sem O, 0, I e 1), com ou sem hífen
// ou espaço no meio. Assim "Obrigado" ou "obrigada" não são tratados como código.
const CODE = /^[A-HJ-NP-Z2-9]{4}[\s-]?[A-HJ-NP-Z2-9]{4}$/i;
export function createTelegramWebhook({ admin, botToken, webhookSecret, transport = fetch }) {
  const reply = async (chatId, text) => {
    try {
      await transport(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } }),
        signal: AbortSignal.timeout(10000)
      });
    } catch (_) { console.error('telegram_reply_failed'); }
  };
  return async req => {
    const respond = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    if (req.method !== 'POST') return respond({ error: 'Método não permitido.' }, 405);
    const sent = req.headers.get('x-telegram-bot-api-secret-token') || '';
    if (!webhookSecret || !botToken || !(await sameSecret(sent, webhookSecret))) return respond({ error: 'Não autorizado.' }, 401);
    let update;
    try { update = await req.json(); } catch (_) { return respond({ error: 'Corpo inválido.' }, 400); }
    // Só conversa privada com texto; grupos, canais e mídia são ignorados. Sempre 200
    // para o Telegram não reenviar a mesma atualização.
    const message = update?.message;
    if (!message || message.chat?.type !== 'private' || typeof message.text !== 'string' || !Number.isSafeInteger(message.chat.id)) return respond({ ok: true });
    const chatId = message.chat.id, text = message.text.trim();
    const start = text.match(/^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]{1,64}))?$/i);
    // O código chega pelo link (/start CÓDIGO) ou colado pela pessoa, quando o app abre o chat sem enviá-lo.
    const code = start?.[1] || (CODE.test(text) ? text : null);
    try {
      if (code) {
        // Limite por chat: impede adivinhar códigos de outras contas por tentativa e erro.
        const { data: allowed, error: limitError } = await admin.rpc('consumir_limite_denuncias', { p_chave: 'telegram-vinculo:' + chatId, p_limite: 10, p_segundos: 3600 });
        if (limitError) throw Error('limit_backend');
        if (!allowed) { await reply(chatId, TEXT.tooMany); return respond({ ok: true }); }
        const { data, error } = await admin.rpc('confirmar_vinculo_telegram', { p_token: code, p_chat_id: chatId });
        if (error) throw Error('link_backend');
        await reply(chatId, data ? TEXT.connected(data === 'tudo certo' ? '' : data) : TEXT.badCode);
      } else if (/^\/parar(?:@\w+)?$/i.test(text)) {
        const { data, error } = await admin.rpc('desvincular_telegram_chat', { p_chat_id: chatId });
        if (error) throw Error('unlink_backend');
        await reply(chatId, data ? TEXT.stopped : TEXT.notLinked);
      } else {
        // /start sem código, /ajuda ou qualquer outra mensagem: saúda quem já está conectado
        // e explica o passo a passo para quem ainda não está.
        const { data: name, error } = await admin.rpc('nome_vinculo_telegram', { p_chat_id: chatId });
        if (error) throw Error('status_backend');
        await reply(chatId, typeof name === 'string' && !/^\/ajuda/i.test(text) ? TEXT.linkedHello(name) : TEXT.welcome);
      }
    } catch (_) {
      console.error('telegram_webhook_failed');
      await reply(chatId, TEXT.failed);
    }
    return respond({ ok: true });
  };
}
