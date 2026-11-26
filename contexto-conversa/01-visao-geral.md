# 01 — Visão geral do sistema

## O que é

**Alerta Queimada MT** (projeto "Fire Force"): site para a população denunciar queimadas em Mato
Grosso e para o Corpo de Bombeiros e a administração atenderem essas denúncias.

## Quem usa e o que faz

| Perfil | O que faz |
| --- | --- |
| Visitante (sem conta) | Faz denúncia **anônima** e recebe um **protocolo**. Para acompanhar, entra ou cria conta na mesma aba e vincula a denúncia (a consulta pública por protocolo foi removida em 26/11, pedido do professor) |
| Cidadão (com conta) | Faz denúncia vinculada à conta, escolhe acompanhar por **e-mail** ou **Telegram**, vê tudo em **Minhas denúncias** |
| Bombeiro (operador) | Painel operacional: lista, filtros, mapa de calor, anexos/áudio, troca de status com observação |
| Administrador | Tudo do bombeiro + usuários, auditoria e relatórios (CSV); só ele vê dados de contato |

## Peças e como se ligam

```
Navegador (frontend/, HTML+JS puro)
   │  chave publicável + RLS
   ├──► Supabase Auth (e-mail/senha com código, Google OAuth com PKCE)
   ├──► Supabase Postgres (tabelas com RLS, funções RPC no schema private com "wrappers" em public)
   ├──► Edge Function `denuncias` (envio de denúncia com anexos/áudio e comprovante para vincular depois; sem consulta pública)
   └──► Storage bucket privado `denuncias` (anexos e áudios; só por link assinado de 60 s)

pg_cron (a cada minuto)
   ├──► Edge Function `status-emails`  ──► Resend (e-mail de protocolo e de mudança de status)
   └──► Edge Function `telegram-notify` ──► API do Telegram (mesmos avisos pelo bot)

Telegram ──► Edge Function `telegram-webhook` (conecta o chat à conta com código, /ajuda, /parar)
```

- **Fila de avisos:** cada mudança de status gera um aviso na fila (`private.avisos_status_email`
  e `private.avisos_telegram`). O executor reserva, envia e finaliza; falhas tentam de novo com
  espera crescente. Um aviso não é enviado duas vezes.
- **Canal por denúncia:** o canal (e-mail ou Telegram) é escolhido **em cada denúncia**, no envio.
  Denúncia anônima não recebe avisos.

## Endereços

| O quê | Endereço |
| --- | --- |
| Site | https://fireforcemt.com.br (e `https://www.fireforcemt.com.br`) |
| Site (endereço técnico da Cloudflare) | https://fire-force-do4.pages.dev |
| Supabase | projeto `gzvkfxjrvxioclgxrldq` (`https://gzvkfxjrvxioclgxrldq.supabase.co`) |
| Bot do Telegram | `@AlertaQueimadaMT_bot` |
| Repositório | https://github.com/luMishu/fire-force (branch `main`) |
| Pasta do projeto | `C:\Users\luizf\Downloads\Nova pasta\Nova pasta` |

## Contas (pelo final do e-mail)

| Serviço | Conta | Observação |
| --- | --- | --- |
| Supabase | …17 | Organização "luizfelipemichiura17's Org", projeto "Fire force" |
| Google Cloud (login com Google) | …17 | Projeto `fire-force-514803`. No navegador do app ela aparece como a **segunda** conta Google conectada (`authuser=1`) |
| Google Search Console | …17 | Propriedade de domínio `fireforcemt.com.br` verificada |
| Cloudflare (site e DNS) | …17 | Conta `ba49f89f65149ebeb1ffa5af61ec4ee6`, projeto Pages `fire-force`, zona `fireforcemt.com.br` |
| Cloudflare (sobra) | …211 | Conta `09e85280fa10510a951802e4b3938b20`, tem uma cópia **vazia** da zona, de uma tentativa errada — pode ser removida |
| Registro.br | titular do domínio | Domínio `fireforcemt.com.br`, expira em 28/10/2027 |
| Resend | — | Domínio de envio `avisos.fireforcemt.com.br` verificado (outubro) |

## Pastas do projeto

- `frontend/` — o site (o que é publicado).
- `supabase/migrations/` — estrutura do banco (cada mudança é uma migration nova).
- `supabase/functions/` — `denuncias`, `status-emails`, `telegram-notify`, `telegram-webhook`, `_shared`.
- `scripts/` — servidor local (`serve.cjs`), testes (`test-*.mjs`), empacotamento (`prepare-site.cjs`) e configuração do bot (`telegram-set-webhook.mjs`).
- `backend/` — documentos de validação e operação (de outubro).
- `dist/` — pacotes gerados para publicar e o backup do layout do amigo (fica só no computador, não vai para o GitHub).
