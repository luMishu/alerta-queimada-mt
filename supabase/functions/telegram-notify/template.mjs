// Mensagens em HTML do Telegram. Tudo que vem do banco (protocolo, observação) passa por esc():
// nada que a equipe escreve vira formatação, link ou botão.
export const esc = value => String(value ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const STATUS = {
  recebida: ['📥', 'Recebida', 'Sua denúncia chegou e está na fila da equipe.'],
  em_analise: ['🔎', 'Em análise', 'A equipe está analisando as informações que você enviou.'],
  validada: ['✅', 'Validada', 'A equipe confirmou a ocorrência.'],
  encaminhada: ['🚒', 'Em andamento', 'A ocorrência foi encaminhada para atendimento.'],
  resolvida: ['✅', 'Concluída', 'O atendimento foi concluído. Obrigado por ajudar a proteger Mato Grosso!'],
  rejeitada: ['⚠️', 'Inválida', 'A equipe não conseguiu confirmar a ocorrência.'],
  arquivada: ['🗂️', 'Arquivada', 'A denúncia foi arquivada.']
};
export function telegramMessage(job, publicUrl) {
  const initial = job.tipo === 'protocolo';
  const [icon, label, sentence] = STATUS[job.status] || ['🔔', 'Atualizada', 'Sua denúncia foi atualizada.'];
  const note = !initial && typeof job.observacao === 'string' ? job.observacao.trim().slice(0, 1000) : '';
  let link = '';
  if (publicUrl) { try { const u = new URL(publicUrl); if (u.protocol === 'https:') { u.pathname = '/minhas-denuncias.html'; u.search = ''; u.hash = ''; link = u.toString(); } } catch (_) {} }
  const lines = initial
    ? ['🔥 <b>Denúncia registrada!</b>', '', 'Recebemos sua denúncia e ela já está na fila da equipe. Eu aviso você por aqui a cada atualização.']
    : ['🔔 <b>Sua denúncia teve uma atualização</b>', '', `${icon} <b>${esc(label)}</b>`, sentence];
  if (note) lines.push('', '💬 <b>Observação da equipe</b>', `<blockquote>${esc(note)}</blockquote>`);
  lines.push('', `📄 Protocolo: <code>${esc(job.protocolo)}</code>`);
  if (initial) lines.push(`${icon} Status: <b>${esc(label)}</b>`);
  if (!link) lines.push('', 'Para ver o histórico completo, entre na sua conta e abra <i>Minhas denúncias</i>.');
  lines.push('', '<i>Para parar de receber, envie /parar · Em perigo imediato, ligue 193.</i>');
  const message = { text: lines.join('\n'), parse_mode: 'HTML', link_preview_options: { is_disabled: true } };
  if (link) message.reply_markup = { inline_keyboard: [[{ text: '📋 Acompanhar no site', url: link }]] };
  return message;
}
