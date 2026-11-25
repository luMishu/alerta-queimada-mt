# Backend Fire Force

Projeto Supabase: gzvkfxjrvxioclgxrldq (us-east-2, PostgreSQL 17).
Reativado em 24/10/2026. Atualizado em 29/10/2026.
As integrações de Auth, denúncias, anexos, painéis e avisos estão implementadas.
O snapshot de schema não contém registros de usuários nem credenciais.

## Executar e validar

```powershell
npm ci
npm test
npm start
```

Abra http://127.0.0.1:5500/login.html. O frontend aponta para o projeto remoto.
Os testes usam PostgreSQL PGlite em memória e DOM simulado, sem enviar e-mails.
O PGlite valida o schema e RLS; não substitui testes do serviço Supabase Auth.

## Schema e migrations

- 20260920224517_remote_baseline.sql: estrutura anterior à migration já registrada.
  Reconstruída dos catálogos do banco: tabelas, constraints, índices, funções,
  triggers, grants de tabela/coluna e políticas RLS dos schemas public/private.
  O número anterior ao histórico existente foi escolhido para permitir replay.
- 20260920224518_extend_citizen_profiles_for_signup.sql: SQL original recuperado
  do histórico remoto, sem alterações.
- backend/schema-remote.snapshot.json: snapshot dos catálogos em 24/10/2026,
  sem registros de usuários e sem credenciais.
- O baseline foi marcado como aplicado no histórico remoto, sem reexecutar DDL.
- Migrations posteriores integram denúncias, triagem, anexos, avisos e segurança
  das sessões. Todas passam em banco limpo no teste local.

Para usar os serviços locais, instale/abra Docker Desktop, depois execute
`npm run supabase:start`, `npm run db:reset` e `npm run db:lint`.
Para apontar o frontend ao ambiente local, altere URL/chave publicável em
frontend/supabase-config.js conforme `npm run supabase:status`.
O envio local chega ao capturador de e-mails do Supabase, não à internet.
Não execute db reset --linked em produção.

## Autenticação

frontend/auth-client.js centraliza o SDK oficial 2.118.0, incluído em vendor/.
O arquivo de configuração contém somente a URL e chave publicável.
Nunca use service_role no navegador.

Fluxos implementados:
- Cadastro com e-mail/senha e perfil criado por trigger em public.perfis.
- Confirmação obrigatória com código de 6 dígitos, válido por 300 segundos.
- Reenvio com intervalo de 60 segundos, sujeito também aos limites do servidor.
- Login por senha, validação remota da identidade e leitura do próprio perfil.
- Recuperação com código do tipo recovery, seguida de troca da senha.
- Logout global pelo SDK e limpeza do cache de apresentação.
- Edição dos campos do perfil suportados pelos grants existentes.

O cache user/operador/admin é apenas compatibilidade com as telas existentes.
Ele é descartado no carregamento e reconstruído após validação no servidor.
As páginas protegidas aguardam essa validação. Autorização usa app_metadata.papel,
nunca user_metadata. Mapeamento: cidadao → cidadão; operador → bombeiro;
administrador → admin. Promoções de papel precisam ser feitas por administrador
confiável no servidor; o cadastro público sempre cria cidadão.

## Denúncias, anexos e painéis

- A Edge Function `denuncias` recebe envios anônimos ou vinculados a uma conta,
  valida dados/anexos e registra protocolo e histórico em transação idempotente.
- Consulta pública retorna somente os dados necessários ao acompanhamento.
  Minhas denúncias consulta os registros do próprio usuário, com RLS.
- Storage privado: até cinco arquivos, 25 MB por arquivo e 50 MB no total.
  Links assinados duram 60 segundos e podem ser renovados pela interface.
- Bombeiro faz triagem e atualiza status; administrador também gerencia usuários
  e consulta auditoria. Cargo e situação são verificados no servidor.
- Mudanças usam controle de versão; permissões indevidas e sessões revogadas
  são bloqueadas. Exportação CSV operacional exclui campos pessoais.

## Envio de e-mail

Resend usa o domínio verificado `avisos.fireforcemt.com.br`. O remetente da Auth
e dos avisos é `Alerta Queimada <nao-responda@avisos.fireforcemt.com.br>`.
Cadastro, código de recuperação e entrega de aviso foram validados com um
segundo destinatário em 29/10/2026. Veja [validação do domínio](VALIDACAO-DOMINIO-EMAIL.md).

Configuração remota: Confirm email ativado, OTP length 6, expiry 300 segundos,
senha mínima 8. Templates de confirmação/recuperação utilizam {{ .Token }}.
Modelos locais estão em supabase/templates/. Alterar config.toml não publica
essas mudanças automaticamente no projeto remoto.

Para avisos, cadastrar `RESEND_API_KEY` e `STATUS_EMAIL_FROM` nos segredos das
Edge Functions. A senha SMTP da Auth é uma configuração separada. O agendamento
usa Vault/Cron e exige JWT no gateway mais o segredo privado do executor.
Não copiar credenciais para o frontend, migrations ou documentação.

Avisos saem apenas em mudanças reais de status de denúncias vinculadas a uma
conta ativa, confirmada e com notificações habilitadas. Denúncias anônimas e o
registro inicial não geram aviso. `enviado` registra aceitação pelo provedor;
entrega é conferida separadamente no Resend.

## Administração e validação

O administrador entra em `painel-admin.html` e usa **Usuários → Editar** para
atribuir cargos. O cadastro público sempre cria cidadão. As credenciais de
administração são locais e não acompanham o clone; consulte [ACESSO-ADMIN.md](ACESSO-ADMIN.md).

- [Plano e situação das etapas](PLANO.md)
- [Validação do passo 5](VALIDACAO-PASSO5.md)
- [Fluxo completo por perfil](VALIDACAO-PASSO6.md)
- [Fila de avisos](VALIDACAO-EMAIL-STATUS.md)

Scripts `*-live.mjs` e smoke tests remotos são opt-in: podem criar registros ou
enviar e-mails e dependem das fixtures locais. Não fazem parte de `npm test`.

## Pendências para publicação pública

- Hospedar o frontend com HTTPS e ajustar origens permitidas, Site URL,
  redirecionamentos e `REPORT_PUBLIC_URL` para o endereço publicado.
- Condição de acesso já é opcional no formulário e servidor; validação publicada.
- Proteção contra senhas vazadas exige plano Pro; revisar a decisão de plano
  e medidas contra abuso antes da abertura.

Configurações conferidas, correções e próxima etapa: [revisão de produção](REVISAO-PRODUCAO.md).

Publicar o código no GitHub não hospeda automaticamente o sistema.


## Integração do frontend atual

Rode `npm ci` e `npm start` na raiz. Para testar com o Supabase local,
rode `npm run supabase:start` com Docker, use a URL e a chave publicável de
`npm run supabase:status` em `frontend/supabase-config.js` e sirva a função
`denuncias` com `npx supabase functions serve denuncias --no-verify-jwt`.
Nenhuma chave de serviço deve ir ao frontend.

- O cidadão envia a denúncia anônima e pode escolher entrar ou criar conta.
  Depois do login, **Minhas denúncias** pede confirmação antes de vincular.
  A aba guarda o segredo temporário. IP, localização e identificador público
  não dão acesso à denúncia.
- A migration `20261125004100_vinculo_envio_compativel.sql` permite vincular
  novos envios do frontend atual mesmo quando a função de envio anterior
  guarda somente a chave derivada. Exige as migrations anteriores da branch.
  Envios antigos sem comprovante compatível continuam anônimos.
  Se o site informar que o servidor ainda não está configurado para vincular,
  confira no projeto remoto se a função `vincular_envio_anonimo(text,uuid)`
  está disponível para a API. Com a CLI autenticada e vinculada ao projeto,
  use `npx supabase migration list --linked` e `npx supabase db push --dry-run`
  para conferir as migrations pendentes. Depois de aplicar as migrations com
  `npx supabase db push`, publique `denuncias` com
  `npx supabase functions deploy denuncias --no-verify-jwt`.
- A confirmação de recebimento e as mudanças de situação usam a função
  `status-emails` e a fila já existente. Em homologação, confirme o executor,
  `RESEND_API_KEY`, `STATUS_EMAIL_FROM` e `REPORT_PUBLIC_URL`. A preferência de
  recebimento fica em **Minhas denúncias**.

## Login com Google e avisos pelo Telegram

Habilite o provedor Google no Supabase Auth. No Google Cloud, autorize a URL de
callback do Supabase exibida na configuração do provedor. No Supabase, inclua
`/login.html` com a origem do frontend na lista de redirecionamentos autorizados.
O site usa PKCE e mantém o retorno para a denúncia quando o login começa pelo formulário.

Para os avisos do Telegram, aplique as migrations e publique as funções
`telegram-webhook` e `telegram-notify`. Use as variáveis documentadas em
`supabase/functions/.env.example` e configure o webhook com
`node scripts/telegram-set-webhook.mjs`. A configuração pública do frontend
contém apenas o nome do bot. O cidadão escolhe o canal no formulário e conclui
a conexão com o bot após entrar na conta. No cadastro por senha, a confirmação
da conta usa e-mail.
