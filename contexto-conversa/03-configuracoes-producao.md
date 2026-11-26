# 03 — Configurações de produção (onde fica cada coisa)

Só nomes e lugares. Os **valores secretos** ficam apenas nos painéis — nunca no código nem aqui.

## Supabase (projeto `gzvkfxjrvxioclgxrldq`, conta …17)

**Edge Functions → Secrets**

| Segredo | Para que serve | Valor (se público) |
| --- | --- | --- |
| `REPORT_ALLOWED_ORIGINS` | Sites que podem enviar denúncia | `https://fireforcemt.com.br,https://www.fireforcemt.com.br,https://fire-force-do4.pages.dev,http://localhost:5500,http://127.0.0.1:5500` |
| `REPORT_PUBLIC_URL` | Endereço do site nos avisos (e-mail e Telegram) | `https://fireforcemt.com.br` |
| `RESEND_API_KEY` | Envio de e-mail de status | secreto |
| `STATUS_EMAIL_FROM` | Remetente dos avisos | `Alerta Queimada <nao-responda@avisos.fireforcemt.com.br>` |
| `TELEGRAM_BOT_TOKEN` | Bot do Telegram | secreto |
| `TELEGRAM_WEBHOOK_SECRET` | Prova que a mensagem veio do Telegram | secreto |

**Edge Functions publicadas (26/11):** `denuncias` v15 (código da versão do amigo, publicada em 26/11), `telegram-webhook` v9 (publicada em
25/11 com a correção do "Obrigado"; `verify_jwt` desligado),
`telegram-notify` (template em HTML), `status-emails`.

**Authentication → URL Configuration**
- Site URL: `https://fireforcemt.com.br`
- Redirect URLs: `http://127.0.0.1:5500/login.html`, `http://localhost:5500/login.html`,
  `https://fireforcemt.com.br/login.html`, `https://www.fireforcemt.com.br/login.html`,
  `https://fire-force-do4.pages.dev/login.html`

**Authentication → Emails (SMTP):** `smtp.resend.com`, porta 465, remetente
`nao-responda@avisos.fireforcemt.com.br`, nome "Alerta Queimada".

**Authentication → Providers → Google:** ligado, com o cliente OAuth do projeto `fire-force-514803`.

**pg_cron:** `fire-force-status-emails` e `fire-force-telegram-notify`, a cada minuto, chamando
as funções com segredos guardados no Vault.

**Storage:** bucket `denuncias`, **privado**.

## Cloudflare (conta …17, `ba49f89f65149ebeb1ffa5af61ec4ee6`)

- **Workers & Pages → `fire-force`:** site; publicação por upload (Create deployment → Production).
- **Custom domains:** `fireforcemt.com.br` e `www.fireforcemt.com.br`.
- **DNS da zona `fireforcemt.com.br`:**

| Tipo | Nome | Valor | Proxy | Para quê |
| --- | --- | --- | --- | --- |
| CNAME | `@` | `fire-force-do4.pages.dev` | Proxied | Site |
| CNAME | `www` | `fire-force-do4.pages.dev` | Proxied | Site |
| TXT | `@` | `google-site-verification=…` | DNS only | Search Console / marca do Google |
| TXT | `resend._domainkey.avisos` | chave pública DKIM | DNS only | E-mail |
| CNAME | `rsend.avisos` | `rsend-sae1.forge.rmta.net` | **DNS only** | E-mail |
| CNAME | `send.avisos` | `send.forge.rmta.net` | **DNS only** | E-mail |
| TXT | `_dmarc.avisos` | `v=DMARC1; p=none;` | DNS only | E-mail |

A chave DKIM completa (pública) está em `backend/VALIDACAO-DOMINIO-EMAIL.md`.

Conta **…211** (`09e85280fa10510a951802e4b3938b20`): ficou uma zona `fireforcemt.com.br` vazia,
da tentativa errada. Não está em uso; pode ser removida (precisa entrar com a conta …211).

## Registro.br

- Domínio `fireforcemt.com.br`, expira em **28/10/2027**.
- Servidores DNS: **`ben.ns.cloudflare.com`** e **`nena.ns.cloudflare.com`**.
- DNSSEC: desligado (pode ser ligado pela Cloudflare depois — ver pendências).

## Google

- **Google Cloud → projeto `fire-force-514803` → Google Auth Platform** (conta …17):
  - Branding: nome "Alerta Queimada"; página inicial `https://fireforcemt.com.br/`; Privacidade e
    Termos `https://fireforcemt.com.br/termos`; domínios autorizados
    `gzvkfxjrvxioclgxrldq.supabase.co` e `fireforcemt.com.br`; **sem logotipo**.
  - Público-alvo: **Em produção**, tipo Externo.
  - Acesso a dados: sem escopos sensíveis (só nome, e-mail e foto).
  - Marca: **verificada e publicada** (24/11).
- **Google Search Console** (conta …17): propriedade de domínio `fireforcemt.com.br`, verificada
  pelo TXT do DNS.

## Telegram

- Bot **@AlertaQueimadaMT_bot** (criado no BotFather pelo usuário).
- Webhook apontando para a função `telegram-webhook`, com cabeçalho secreto.
- Comandos: `/ajuda` (como receber avisos) e `/parar` (parar de receber).
- Usuário do bot no site: `frontend/supabase-config.js` (`telegramBot: 'AlertaQueimadaMT_bot'`).

## Resend

- Domínio `avisos.fireforcemt.com.br` verificado (outubro), usado pelo SMTP do Auth e pela
  função `status-emails`.

## No computador

- `.claude/launch.json`: servidor local do site na porta **5500** (a porta liberada no servidor).
- `.claude/` está no `.gitignore` (configurações locais).
- Pasta **SITE-FIREFORCE-PUBLICAR** na Área de Trabalho (OneDrive): pacote antigo, conferido em
  25/11 como **desatualizado** (sem as correções de `denuncia.js` e `login.js`).
  O pacote mais recente em `dist/` é `fire-force-2026-11-25T23-55-25-296Z` e já tem todas as
  correções do PR #4 (conferido arquivo por arquivo com `frontend/`).
- **GitHub CLI (`gh`)** instalado em 25/11 (`winget install --id GitHub.cli`) e logado na conta
  **luMishu** (`gh auth login`, pelo navegador). Com ele o Claude abre PRs e acompanha
  comentários e conflitos (Auto-fix do app).
