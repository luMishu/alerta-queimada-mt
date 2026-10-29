# Domínio para e-mails transacionais

Preparação em 28/10/2026 e ativação em 29/10/2026. Domínio verificado e remetentes
salvos. Cadastro e recuperação confirmados pelos códigos recebidos no segundo
inbox; aviso de status entregue pelo provedor. Validação concluída.

## Configuração autorizada

- Domínio comprado: `fireforcemt.com.br`, DNS no Registro.br.
- Modo avançado ativado com autorização do titular.
- Subdomínio no Resend: `avisos.fireforcemt.com.br`, região São Paulo.
- ID do domínio Resend: `721ce40c-bc28-4498-a39b-cd36baf3c9b1`.
- Remetente preparado: `Alerta Queimada <nao-responda@avisos.fireforcemt.com.br>`.
- Destinatário de teste confirmado: `luizfelipemichiura17@gmail.com`.

## Registros da zona

Os nomes abaixo são relativos a `fireforcemt.com.br`. Valores fornecidos pelo
próprio painel Resend para este domínio; não substituir por exemplos genéricos.

| Tipo | Nome | Valor |
| --- | --- | --- |
| TXT | `resend._domainkey.avisos` | Chave pública DKIM abaixo |
| CNAME | `rsend.avisos` | `rsend-sae1.forge.rmta.net` |
| CNAME | `send.avisos` | `send.forge.rmta.net` |
| TXT | `_dmarc.avisos` | `v=DMARC1; p=none;` |

Chave pública DKIM (não é credencial privada):

```text
p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDJs5jNLKSZ5g07nnucVdplsMSE3rpxpoD05IL5wGcg3f0Sl4KfP41aJbgY+guiydHtQXT1RKqj6xaPD72Ki7AMShqQb+IbQaQcViVKD4m6+1WPHpYHF6YxWbqK8oLOcur/7khLn2vMn/eudi/ngwSB9KtcuJA+Vj0rVavRCpHH1QIDAQAB
```

DMARC começa com `p=none`, sem rejeição e sem endereço fictício para relatórios.
Revisar política após confirmar SPF/DKIM/DMARC dos envios legítimos.
Não foram configurados recebimento de e-mail nem hospedagem do site.

## Sequência de ativação e validação

1. Confirmar persistência da zona no Registro.br e resolução pública dos registros.
2. Confirmar status Verified no Resend, incluindo registros de envio.
3. Salvar o remetente em Supabase → Authentication → Emails → SMTP Settings,
   preservando host `smtp.resend.com`, porta 465 e senha SMTP já armazenada.
4. Salvar `STATUS_EMAIL_FROM` com o mesmo remetente em Edge Functions → Secrets.
   Preservar `RESEND_API_KEY`; nenhuma chave deve constar neste documento.
5. Testar cadastro com código, recuperação e aviso de status para o segundo inbox.
   Confirmar entrega no provedor e recebimento pelo titular. Aceitação HTTP da
   API sozinha não comprova entrega na caixa de entrada.

O segundo endereço ainda não possuía conta na consulta de 28/10/2026.
Não alterar senha ou excluir contas existentes para testar.

## Resultado da preparação em 28/10/2026

- Os quatro registros foram salvos e sua persistência foi confirmada ao
  recarregar e reabrir o editor do Registro.br, por volta de 21h47 (Brasília).
- A verificação foi solicitada no Resend; o estado ainda era `Pending`.
- Consultas públicas a 1.1.1.1, 8.8.8.8 e aos servidores `a.auto.dns.br` /
  `b.auto.dns.br` ainda retornavam nome inexistente para os registros novos.
  A delegação pública ainda apontava para os servidores automáticos.
- O Registro.br continuava indicando domínio em transição. O prazo de cerca
  de duas horas mostrado no painel refere-se à possibilidade de delegação
  externa / retorno ao modo básico; não é garantia de prazo de entrega de e-mail.
- SMTP e `STATUS_EMAIL_FROM` foram preparados no formulário, mas não ativados,
  pois o domínio ainda não estava verificado. Credenciais existentes preservadas.
- Nenhum e-mail foi enviado ao segundo endereço nesta execução. Cadastro,
  recuperação e aviso de status permanecem pendentes dessa liberação externa.

## Ativação em 29/10/2026

- Resend confirmou `Verified` / envio habilitado. O painel registrou a
  verificação do domínio em 28/10 às 23h47, horário de Brasília.
- Os quatro registros agora resolvem publicamente no DNS (consulta a 1.1.1.1).
- SMTP salvo com `nao-responda@avisos.fireforcemt.com.br`, nome `Alerta Queimada`,
  host e porta preservados. Confirmação de sucesso no painel e endereço
  conferido visualmente após recarregar. Senha SMTP armazenada preservada.
- `STATUS_EMAIL_FROM` salvo com `Alerta Queimada <nao-responda@avisos.fireforcemt.com.br>`.
  Digest conferido na lista de segredos; `RESEND_API_KEY` existente preservada.
- Cadastro técnico solicitado normalmente pela Auth para o endereço autorizado
  `luizfelipemichiura17@gmail.com`, com confirmação obrigatória e sem sessão
  antes do código. Conta cidadã `0f194d10-367f-431e-9c22-ebf3f0105458`.
  Credenciais geradas somente em `backend/email-dominio-teste.local`, ignorado
  pelo Git, sem modificar contas anteriores ou coletar CPF/endereço pessoal.
- Resend confirmou `Delivered` para o cadastro, ID
  `01a185b0-03d2-7cb4-8d52-aed24ee91543` (29/10 às 00h24, Brasília).
- Primeiro código expirou; reenvio explícito entregue pelo Resend
  (`01a185b7-ab6b-7d4f-b933-1f193b3983d2`). Novo código informado pelo titular
  validado pela Auth. Perfil cidadão ativo e preferência de e-mail conferidos;
  nenhuma confirmação foi forçada pelo banco.
- Denúncia técnica `7445fcd5-2498-4599-933a-64c1f228d915`, protocolo
  `QMD-2026-47C463E95FAD47ECAC3143897EE5ED3D`, criada pela Edge Function
  autenticada e vinculada à conta de teste. Descrição começa com
  `TESTE DE EMAIL — NÃO É OCORRÊNCIA REAL`. Sem foto nem localização exata.
- Administrador alterou somente esse registro de recebida para em análise
  pela RPC normal. Conta cidadã consultou o vínculo e as duas entradas de
  histórico. Sessões de teste encerradas. Roteiro opt-in reproduzível:
  `node scripts/test-domain-status-live.mjs run` (reutiliza a chave idempotente
  da fixture local e não repete uma mudança já feita).
- Fila confirmou aviso `enviado`, uma tentativa, sem erro, provedor ID
  `01a185b9-ad56-79c3-8999-bbfc7b9943f3`. Painel Resend confirmou `Delivered`
  em 29/10 às 00h35 (Brasília), remetente
  `Alerta Queimada <nao-responda@avisos.fireforcemt.com.br>` e destinatário
  `luizfelipemichiura17@gmail.com`. Corpo conferido: protocolo correto e status
  Em análise, sem observação interna ou dados da ocorrência.
- Recuperação solicitada com `scripts/auth-smoke.mjs request`. Resend confirmou
  `Delivered`, ID `01a185b9-4a92-731f-ac4e-9142ea58d935`. Código informado pelo
  titular validado com `scripts/auth-smoke.mjs verify`: perfil confirmado
  carregado e sessão de recuperação encerrada. Senha preservada; o teste
  não incluiu definir uma nova senha.
- Não houve mudança no controle de acesso, exigência de confirmação ou senha
  mínima de 8 caracteres. A liberação do domínio permite destinatários fora do
  inbox proprietário do Resend, sujeita às cotas e controles do provedor.
- Capturas de domínio verificado, SMTP persistido e aviso entregue foram salvas
  fora do repositório, sem chaves privadas, senhas ou códigos.
