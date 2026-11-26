# Backend do Alerta Queimada

O Supabase hospeda a autenticação, o banco PostgreSQL, o armazenamento privado
e as funções de envio das denúncias e dos avisos. As migrations em
`supabase/migrations/` são a referência para reconstruir o banco.

## Desenvolvimento

1. Instale as dependências com `npm ci`.
2. Inicie o Docker e rode `npm run supabase:start`.
3. Rode `npm run db:reset` e `npm run db:lint` no ambiente local.
4. Use a URL e a chave publicável de `npm run supabase:status` em
   `frontend/supabase-config.js`. Inicie o site com `npm start`.
5. Sirva a função de denúncias com
   `npx supabase functions serve denuncias --no-verify-jwt`.

O `npm test` usa PostgreSQL em memória e clientes simulados. Os scripts
`*-live.mjs` e `*-smoke.mjs` são separados, dependem de configuração e podem
criar registros ou enviar avisos reais.

## Contas, denúncias e permissões

O cadastro por senha cria um cidadão e exige confirmação por e-mail. Configure
seis dígitos, validade de 300 segundos e senha mínima de oito caracteres no
Supabase Auth. Os modelos de e-mail em `supabase/templates/` usam
`{{ .Token }}`. O administrador gerencia os cargos em **Usuários**. O primeiro
administrador deve ser provisionado pelo responsável pelo Supabase.

O servidor verifica a sessão e o cargo para acessar ocorrências e anexos.
O cidadão vê suas próprias denúncias. Os dados operacionais do bombeiro
excluem identificação e contato do denunciante. Arquivos ficam em
armazenamento privado, acessível por links temporários de 60 segundos.

O envio anônimo dispensa sessão. O vínculo posterior exige a sessão do
cidadão e o comprovante privado gerado no envio. A RPC
`vincular_envio_anonimo` valida o comprovante temporário e impede sua
reutilização. A consulta por protocolo público está desativada.

## Publicação

1. Autentique a CLI e vincule o projeto autorizado. Confira as migrations
   com `npx supabase migration list --linked` e `npx supabase db push --dry-run`
   antes de aplicar com `npx supabase db push`. A migration de telefone pode
   exigir revisão de números duplicados antigos.
2. Configure `REPORT_ALLOWED_ORIGINS` com as origens HTTPS exatas do site e
   `REPORT_PUBLIC_URL` com a origem que deve aparecer nos avisos.
   Publique `denuncias` com
   `npx supabase functions deploy denuncias --no-verify-jwt`. A função
   verifica a sessão nos envios autenticados e aceita envios anônimos.
3. Configure Site URL e redirecionamentos autorizados no Supabase Auth.
   Para Google, habilite o provedor no Supabase, autorize seu callback no
   Google Cloud e inclua a URL `/login.html` do frontend nos redirecionamentos.
4. Configure SMTP no Supabase Auth. Para avisos, configure
   `RESEND_API_KEY`, `STATUS_EMAIL_FROM` e o agendamento do executor
   `status-emails` com a chave privada definida no Vault.
5. Para Telegram, publique `telegram-webhook` e `telegram-notify`, configure
   os segredos de `supabase/functions/.env.example`, o agendamento no Vault e
   registre o webhook com `node scripts/telegram-set-webhook.mjs`. O frontend
   precisa apenas do nome público do bot.
6. Rode `node scripts/prepare-site.cjs` e publique somente a pasta gerada em
   `dist/`. Se a hospedagem não aplicar `_headers`, configure os mesmos
   cabeçalhos no provedor. Restrinja a chave pública do Google Maps aos
   domínios e às APIs usadas pelo aplicativo.
7. No endereço publicado, teste cadastro, recuperação de senha, denúncia por
   texto e áudio, vínculo anônimo, isolamento entre perfis e envio de avisos.

Guarde chaves privadas em segredos do ambiente. O frontend usa apenas
configuração pública, e comandos de reset são destinados ao banco local.
