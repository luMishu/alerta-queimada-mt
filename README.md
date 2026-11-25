# Fire Force — Alerta Queimada MT

Aplicação web para registrar, acompanhar e atender denúncias de queimadas em Mato Grosso.

- **Site em produção:** https://fireforcemt.com.br (também `www.` e `fire-force-do4.pages.dev`)
- **Backend:** Supabase (banco Postgres com RLS, Auth, Storage, Edge Functions e pg_cron)
- **Hospedagem do site:** Cloudflare Pages (projeto `fire-force`)
- **Avisos:** e-mail (Resend, remetente `avisos.fireforcemt.com.br`) e Telegram (`@AlertaQueimadaMT_bot`)

## Estrutura

- `frontend/`: páginas HTML, estilos, scripts e imagens executados no navegador.
- `supabase/`: migrations, configuração e Edge Functions (`denuncias`, `status-emails`, `telegram-notify`, `telegram-webhook`).
- `scripts/`: servidor local, testes, empacotamento do site e configuração do bot do Telegram.
- `backend/`: documentação operacional e registros de validação.
- [`CONTINUIDADE-FIRE-FORCE.md`](CONTINUIDADE-FIRE-FORCE.md): histórico detalhado e ponto em que paramos.

## O que o sistema faz

**Cidadão**
- Denúncia **anônima** (sem conta) ou **com conta**. A anônima recebe um protocolo para consulta pública.
- Relato **escrito** (20 a 300 caracteres) **ou em áudio** (até ~2 min, gravado no navegador).
- Fotos e vídeos (até 5 arquivos, 50 MB no total), localização por mapa, busca ou endereço.
- Com conta, escolhe como acompanhar: **e-mail** ou **Telegram**.
- **Minhas denúncias** aparece no menu do topo para quem está logado.
- Formulário explica o que falta: mensagem em cada campo e lista de pendências acima do botão Enviar.
- Login por e-mail e senha ou **Continuar com o Google**.

**Bombeiro e administrador**
- Painéis com lista, filtros, mapa de calor, anexos (com áudio) e troca de status com observação.
- O administrador gerencia usuários, vê auditoria e exporta relatórios (o bombeiro não vê dados de contato).

**Avisos**
- E-mail: protocolo inicial e cada mudança de status (com a observação da equipe), por fila com novas tentativas.
- Telegram: o cidadão conecta pelo botão depois do envio (ou colando o código no bot). O bot manda o protocolo e cada mudança de status. Comandos: `/ajuda` e `/parar`.

## Executar e testar localmente

```bash
npm ci
npm start
```

Abra `http://localhost:5500`. Use a porta **5500**: é a origem local aceita pela função `denuncias`
e pelo login. A configuração conecta ao projeto Supabase remoto.

```bash
npm test
```

Roda os testes de schema (PGlite), autenticação, denúncias, painéis, e-mails e Telegram, tudo
simulado: não envia e-mail nem mensagem e não grava no banco de produção.

## Publicar

**Site (Cloudflare Pages)**

```bash
node scripts/prepare-site.cjs
```

Gera `dist/fire-force-<data>/` só com os arquivos públicos de `frontend/` (mais `_headers`). Envie
**apenas essa pasta** em Cloudflare → Workers & Pages → `fire-force` → Create deployment →
Production. Nunca envie a raiz do repositório, `supabase/` ou arquivos `.env`.

**Banco e funções (Supabase)**
- Migrations novas vão em `supabase/migrations/` com timestamp novo e são aplicadas no projeto remoto.
- Edge Functions: publicar a pasta da função alterada (`supabase/functions/<nome>`), com `verify_jwt` como já está.
- Bot do Telegram (webhook, comandos e descrição): `node --env-file=supabase/functions/.env scripts/telegram-set-webhook.mjs [set|info|delete|perfil]`.

## Configurações de produção (onde ficam)

| O quê | Onde | Valor/observação |
| --- | --- | --- |
| URL e chave publicável do Supabase, usuário do bot | `frontend/supabase-config.js` | Só dados públicos |
| `REPORT_ALLOWED_ORIGINS` | Supabase → Edge Functions → Secrets | `https://fireforcemt.com.br,https://www.fireforcemt.com.br,https://fire-force-do4.pages.dev,http://localhost:5500,http://127.0.0.1:5500` |
| `REPORT_PUBLIC_URL` | Supabase → Edge Functions → Secrets | `https://fireforcemt.com.br` (links nos avisos) |
| `RESEND_API_KEY`, `STATUS_EMAIL_FROM` | Supabase → Edge Functions → Secrets | Remetente `Alerta Queimada <nao-responda@avisos.fireforcemt.com.br>` |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Supabase → Edge Functions → Secrets | Só no servidor |
| Site URL e Redirect URLs | Supabase → Authentication → URL Configuration | Site URL `https://fireforcemt.com.br`; redirects `/login.html` do domínio, `www`, `pages.dev` e `localhost:5500` |
| SMTP do Auth | Supabase → Authentication → Emails | `smtp.resend.com`, porta 465 |
| Login com Google | Google Cloud → projeto Fire Force → Google Auth Platform | App **publicado**, marca **verificada** ("Alerta Queimada") |
| Domínio | Registro.br (titular) → nameservers da Cloudflare | DNS gerenciado na Cloudflare |

## ⚠️ O que não pode ser mudado (ou só com cuidado)

Mudar qualquer item abaixo sem ajustar o outro lado quebra algo em produção.

1. **Migrations já aplicadas nunca são editadas, renomeadas ou apagadas.** Para corrigir, crie uma migration nova. Os nomes locais estão alinhados com as versões do Supabase.
2. **Nenhuma chave secreta no frontend.** `frontend/supabase-config.js` só pode ter a URL, a chave *publicável* e o usuário do bot. `service_role`, tokens do Telegram e do Resend ficam só nos Secrets das Edge Functions.
3. **Domínio e endereços andam juntos.** Ao mudar ou acrescentar domínio, atualize ao mesmo tempo: `REPORT_ALLOWED_ORIGINS`, `REPORT_PUBLIC_URL`, Site URL e Redirect URLs do Supabase Auth, e os links do Branding no Google. Sem isso, o envio de denúncias, a consulta e o login com Google param no domínio novo.
4. **Registros DNS que não podem sumir** (Cloudflare → DNS):
   - `@` e `www` em CNAME para `fire-force-do4.pages.dev` (site);
   - TXT `google-site-verification=…` em `@` (verificação no Google Search Console e marca do login com Google);
   - `resend._domainkey.avisos` (TXT), `rsend.avisos` e `send.avisos` (CNAME, **DNS only**, sem proxy) e `_dmarc.avisos` (TXT): envio de e-mails.
5. **A página `/termos` precisa continuar pública.** Ela é a Política de Privacidade e os Termos cadastrados no Google; se sair do ar, a marca verificada pode ser revogada.
6. **Não colocar logotipo nem escopos extras no app do Google** sem planejar: isso obriga uma nova análise do Google antes de liberar o login.
7. **Usuário do bot do Telegram** (`AlertaQueimadaMT_bot` em `supabase-config.js`) tem que ser o mesmo do `TELEGRAM_BOT_TOKEN`. Trocar de bot exige refazer o webhook com o script e reconectar os usuários.
8. **Formato do protocolo** `QMD-AAAA-` + 32 caracteres hexadecimais: é validado no banco, na função `denuncias`, na consulta pública e no bot.
9. **Status no banco** (`recebida`, `em_analise`, `encaminhada`, `resolvida`, `rejeitada`) são mapeados para os nomes do site (`pendente`, `analise`, `em_andamento`, `concluida`, `invalida`). Mudar um lado exige mudar o mapeamento em `reports-client.js`, `operations-client.js` e nos avisos.
10. **Limites do áudio e dos anexos** têm que bater entre o navegador e o servidor: áudio até 10 MB em `audio/webm`, `audio/ogg` ou `audio/mp4`; até 5 arquivos, 25 MB cada, 50 MB no total (`supabase/functions/denuncias/validation.mjs`).
11. **Bucket `denuncias` é privado.** Anexos e áudios só abrem por link assinado de 60 segundos; não tornar o bucket público.
12. **Jobs do pg_cron** `fire-force-status-emails` e `fire-force-telegram-notify` (a cada minuto) dependem de segredos no Vault. Não remover nem renomear sem atualizar as funções.
13. **A função `denuncias` não registra dados pessoais nos logs** (descrição, contato, token, anexos). Manter assim.
14. **Publicar o site só pelo pacote do `prepare-site.cjs`**, que barra arquivos inesperados na pasta pública.

## Colaboração

1. Clone o repositório e rode `npm ci`.
2. Crie uma branch para a alteração: `git switch -c nome-da-alteracao`.
3. Rode `npm test` antes de enviar.
4. Envie a branch e abra um Pull Request para a `main`.

Nunca adicione senhas, chaves secretas ou arquivos `.env` ao repositório.
