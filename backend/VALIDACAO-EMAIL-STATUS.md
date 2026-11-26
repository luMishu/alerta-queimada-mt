# Avisos de status por e-mail — 26/10/2026

## Configuração concluída — 27/10/2026

- Chave `Fire Force notificações` criada no Resend com Sending access, após
  confirmação explícita do titular no momento da criação.
- Chave transferida pelo clipboard diretamente ao segredo `RESEND_API_KEY` do
  projeto Supabase. Valor não gravado em arquivo do repositório nem exibido no chat.
- O painel do Supabase confirmou o segredo salvo. A senha do João não foi lida
  nem alterada; login separado preparado em localhost para o titular autenticar.
- Titular entrou como João em localhost, sem fornecer a senha ao agente.
- Denúncia técnica criada pelo formulário autenticado, com “Quero acompanhar”:
  `QMD-2026-9F21FF0F834843AA9A5A402C0F4714A7`
  (`d2afc749-57a0-4b11-b4be-e29b83825db9`), marcada como teste sem ocorrência real.
- Conta técnica administradora mudou somente esse registro para Em análise.
  O mesmo status apareceu em Minhas denúncias do João.
- Executor retornou HTTP 200: um reservado, um enviado, zero falhas.
- Resend confirmou os eventos Sent e Delivered às 20:33 de 27/10/2026 para o
  endereço Gmail do titular, com o mesmo protocolo no corpo do e-mail.
  ID do provedor: `01a17fb6-52ce-7dd4-96a0-fee4a16f36f0`.
- Registro mantido Em análise para consulta, sem gerar mensagens extras.

## Implementação

- A conta técnica `d32cbacc-0eb6-4304-a3e4-0271f87691fa` foi promovida a
  administrador; João da Silva voltou a cidadão, conforme solicitação do titular.
  Papéis em perfis e app_metadata sincronizados; sessões antigas revogadas.
- Trigger no histórico enfileira somente mudanças reais de status de denúncias
  vinculadas a conta ativa, confirmada e com `notif_email=true`. Registro inicial,
  nota sem mudança e denúncia anônima não geram aviso.
- O destino vem exclusivamente da conta proprietária confirmada. Campos livres
  de contato, endereço ou observação não são usados para determinar destinatários.
- Fila privada, sem permissões para visitantes ou usuários autenticados. Estado
  e tentativas podem ser consultados somente pelo administrador no modal da denúncia.
- Reservas exclusivas com expiração, identificador de reserva e até cinco tentativas
  com espera progressiva. A chave de idempotência do Resend é estável por aviso;
  a janela de reenvio fica limitada a 23 horas.
- Preferência e conta são conferidas novamente na reserva. Destino `.invalid`
  cancela aviso da conta técnica sem tentar enviar para um endereço inexistente.
- Corpo do e-mail contém protocolo e status, sem descrição, observações internas,
  endereço exato ou mídia. HTML segue os modelos de autenticação e inclui texto puro.
- Sem REPORT_PUBLIC_URL HTTPS, o e-mail orienta a abrir Minhas denúncias sem
  incluir um link localhost que não funcionaria em outros dispositivos.

## Execução e configuração

- Edge Function `status-emails` exige JWT válido no gateway e uma chave própria
  no cabeçalho `x-notification-key`, validada pelo banco antes de reservar trabalhos.
  A primeira proposta sem validação de JWT foi rejeitada pela revisão automática;
  a configuração final mantém as duas verificações.
- O segredo do executor fica no Supabase Vault; só seu SHA-256 fica na configuração.
  O Cron chama a função a cada minuto usando a chave privada e um JWT anon público.
  O JWT público sozinho não autoriza disparos. Nenhuma chave privilegiada vai ao cliente.
- `RESEND_API_KEY` precisa ser cadastrado em Edge Functions → Secrets. A senha
  SMTP da Auth não é automaticamente disponibilizada às Edge Functions.
- Remetente padrão: `Alerta Queimada <onboarding@resend.dev>`. Pode ser substituído
  por `STATUS_EMAIL_FROM` após configurar domínio/remetente autorizado.
- Em 29/10/2026, o remoto passou a usar `STATUS_EMAIL_FROM` com
  `Alerta Queimada <nao-responda@avisos.fireforcemt.com.br>`. Domínio verificado
  e aviso entregue a um segundo inbox, conforme `VALIDACAO-DOMINIO-EMAIL.md`.
- Sem a chave Resend, o executor responde `configuration_missing` e não reserva
  trabalhos. Não há sucesso fictício nem consumo de tentativas nesse caso.
- Aceitação da API do provedor é registrada como `enviado`; isso não comprova
  entrega na caixa de entrada. A entrega real depende de confirmação do titular
  ou de uma futura integração de webhooks assinados do provedor.

## Validação

- `npm test` inclui preferência antes da reserva, observação sem mudança, reserva
  concorrente, cancelamento, retentativa, confirmação única e permissões da fila.
- Handler testado com provedor simulado: ausência de configuração, chave incorreta,
  sucesso, HTTP 403/429, falha de rede, idempotência e escape do HTML.
- Teste real de ponta a ponta concluído em 27/10/2026, conforme evidências acima.
  Entrega confirmada pelo provedor; leitura na caixa de entrada não foi presumida.

Documentação: Supabase Sending Emails e Scheduling Edge Functions;
Resend Idempotency Keys. As credenciais locais da conta técnica continuam no
arquivo ignorado pelo Git `backend/cidadao-teste.local`, agora com papel admin.
