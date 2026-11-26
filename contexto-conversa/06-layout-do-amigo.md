# 06 — Layout do amigo (integrado em 15–16/11, desfeito em 22/11, versão nova na `main` em 26/11)

> **Atualização 26/11:** o amigo refez a integração e mandou a versão dele direto na `main`.
> Ela é a versão atual do projeto (detalhes em [02-historico.md](02-historico.md), seção 13).
> O texto abaixo é o histórico da primeira tentativa.

## O que aconteceu

1. O amigo enviou um frontend novo (`C:\Users\luizf\Downloads\frontend.zip`): visual novo, Vue 3,
   mapa Leaflet com camada de calor, PDF com jsPDF, aba "Gestão" no admin. Era um protótipo: senhas
   e dados no `localStorage` e contas de demonstração.
2. Decisão: **"Encaixar nosso backend"** — manter o HTML/CSS dele e religar tudo ao Supabase.
   Escolhas do usuário nessa fase: "Vincular depois" **com servidor**, **tirar o SMS**, **manter a
   consulta pública**.
3. Foi feito: login/cadastro sem senhas locais, denúncia com áudio, consulta com comprovante,
   "Minhas denúncias" em Vue lendo do servidor, painéis com mapa Leaflet, relatório CSV + PDF e
   aba Gestão lendo usuários e auditoria do servidor. Testes passando.
4. **22/11:** o usuário pediu para **voltar ao estado de antes do layout**. Tudo foi restaurado:
   site, função `denuncias` (igual à v12 publicada), testes e script de empacotamento.

## Onde está o backup

- `dist/backup-layout-amigo-integrado-2026-11-22/` (88 arquivos): o `frontend/` integrado, os testes
  adaptados, `prepare-site.cjs`, `handler.mjs`/`validation.mjs` da função e as 2 migrations novas.
- Atenção: `dist/` **não vai para o GitHub** (está no `.gitignore`). Esse backup existe só neste
  computador. Se quiser guardá-lo, copie para outro lugar.
- O zip original do amigo: `C:\Users\luizf\Downloads\frontend.zip`.

## Coisas que só existiam na versão do layout (não estão no site atual)

- **"Vincular depois"**: a denúncia anônima recebia um comprovante secreto (guardado só como hash,
  vale 24 h, uso único) e a pessoa podia ligá-la à conta depois de entrar.
  Migration `20261116120000_link_anonymous_report.sql` — **nunca aplicada** em produção.
- Lista de usuários do painel com cidade/UF para a aba Gestão.
  Migration `20261116130000_panel_users_city.sql` — **nunca aplicada**.
- Gravidade **opcional** (o servidor da versão atual exige).
- Complemento escrito junto com o áudio.
- Mapa Leaflet (no lugar do Google Maps nos painéis), PDF compacto, aba Gestão.

## Se um dia quiser voltar ao layout

1. Copiar `dist/backup-layout-amigo-integrado-2026-11-22/frontend` para `frontend/` (e os scripts e
   arquivos da função que estão no backup).
2. Reaplicar as melhorias feitas depois de 22/11 (Telegram Web, "Abrir conversa no Telegram",
   "Minhas denúncias" no menu, validação explicada no formulário, tela "Denúncia enviada",
   login/cadastro com pendências, detalhes extras nos painéis).
3. Aplicar as 2 migrations do backup e publicar a função `denuncias` daquela versão.
4. Rodar `npm test` com os testes do backup.
