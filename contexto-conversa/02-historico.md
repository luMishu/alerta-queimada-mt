# 02 — Histórico (linha do tempo)

O histórico de outubro (estrutura do banco, autenticação, perfis, denúncias, anexos, painéis,
e-mails e domínio de e-mail) está em [`CONTINUIDADE-FIRE-FORCE.md`](../CONTINUIDADE-FIRE-FORCE.md).
Aqui está o que foi feito **nesta conversa**, em ordem.

## 1. Revisão da `main` e segurança (início de novembro)

- Revisão do código da `main`: lista de pendências e melhorias.
- Conferido o e-mail de mudança de status **com a observação da equipe** (funcionou).
- A conta de administrador foi criada direto pelo banco (não precisa trocar senha).
- Revisão de segurança: RLS, funções no schema `private`, limite de envio por origem, bucket privado.

## 2. SMS — descartado

- Pesquisadas APIs de SMS (gratuitas não servem para produção no Brasil).
- **Decisão:** tirar o SMS. A confirmação de conta é só por **código no e-mail**.

## 3. Login com Google

- Configurado no Google Cloud (projeto `fire-force-514803`, conta …17): tela de consentimento,
  cliente OAuth, e o provedor Google no Supabase. O site usa **PKCE** e volta para `login.html`.
- Primeiro ficou em modo **Teste** (só e-mails de teste entravam).
- **22/11:** Branding preenchido (nome "Alerta Queimada", links da página inicial e de
  `/termos`) e o app **publicado em produção**. Login liberado para qualquer conta Google.
- **24/11:** depois do domínio próprio, Branding trocado para `fireforcemt.com.br`, domínio
  verificado no Search Console, **marca verificada e publicada**. A tela do Google passou a dizer
  **"Prosseguir para Alerta Queimada"** (antes mostrava o endereço do Supabase).

## 4. Hospedagem na Cloudflare

- Escolhida a Cloudflare Pages (projeto `fire-force`, endereço `fire-force-do4.pages.dev`).
- O `npx wrangler` foi bloqueado pelo sistema de permissões; a publicação é feita **arrastando a
  pasta do pacote** no painel da Cloudflare (Create deployment → Production).

## 5. Telegram

1. Bot criado no BotFather: **@AlertaQueimadaMT_bot**.
2. Funções `telegram-webhook` e `telegram-notify`, migrations e fila de avisos publicadas.
3. Segredos `TELEGRAM_BOT_TOKEN` e `TELEGRAM_WEBHOOK_SECRET` colados pelo usuário no Supabase.
   Houve dois problemas (um segredo com nome errado e outro com valor errado), diagnosticados
   comparando o hash SHA-256 sem nunca mostrar o valor.
4. Webhook e comandos configurados com `scripts/telegram-set-webhook.mjs`.
5. **Mudança de modelo (decisão do usuário):** em vez de conectar no perfil, a pessoa escolhe no
   **envio da denúncia** entre acompanhar por **e-mail** ou **Telegram**. Telegram **só com conta**.
   A opção foi **removida do perfil**.
6. Conexão automática: depois do envio, botão "Abrir no Telegram" com código curto de uso único
   (vale 10 min); se o app abrir sem conectar, a pessoa cola o código no bot.
7. Mensagens do bot reescritas em HTML, mais naturais, com ícones e botão para o site.
8. **24/11 — correção:** o botão "Start Bot" da página `t.me` só funciona com o app instalado.
   Agora, no **computador**, o botão abre o **Telegram Web** já na conversa com o código; no
   **celular**, abre o app. (Publicado.)
9. **25/11 — correção:** quando o Telegram já estava conectado, a tela sumia com o botão. Agora
   mostra **"Abrir conversa no Telegram"** (publicado). Conferido no banco que o protocolo da denúncia de
   teste `…F97E93` foi enviado ao Telegram em ~36 s.
10. **25/11 — revisão de QA (commit `76c5745`):** o bot deixou de tratar palavras como
    "Obrigado" como se fossem código (alfabeto do código sem O, 0, I e 1). Função
    `telegram-webhook` **v9 publicada** no mesmo dia; conferido que ela continua recusando
    chamadas sem o segredo (401).

## 6. Relato em áudio

- A pessoa escolhe **Escrever** ou **Gravar áudio** (até ~2 min, `webm`/`ogg`/`mp4`, até 10 MB),
  tanto na denúncia anônima quanto na com conta.
- Bombeiros e administradores ouvem o áudio nos painéis (link assinado de 60 s).
- Função `denuncias` **v12** publicada com o áudio. Testado e aprovado ("deu certo o áudio").

## 7. Layout novo do amigo (15–22/11) — integrado e depois desfeito

Resumo (detalhes em [06-layout-do-amigo.md](06-layout-do-amigo.md)):
- 15/11: o amigo mandou um frontend novo (zip). Decisão: "Encaixar nosso backend" no layout dele.
- Integração completa (login, cadastro, denúncia, consulta, minhas denúncias em Vue, painéis com
  mapa Leaflet, PDF, aba Gestão, "vincular depois"). Testes passando.
- **22/11:** o usuário pediu para **desfazer** e voltar ao estado de antes do layout. Feito; a
  versão com o layout ficou guardada em `dist/backup-layout-amigo-integrado-2026-11-22`.

## 8. Domínio próprio `fireforcemt.com.br` (22–24/11)

1. Domínio adicionado na Cloudflare — primeiro, por engano, na conta **…211**; depois na conta
   **…17** (onde está o site).
2. Registro.br: nameservers trocados duas vezes (primeiro `mia`/`ryan`, da conta errada; depois
   **`ben.ns.cloudflare.com` e `nena.ns.cloudflare.com`**). O DNSSEC não estava ligado.
3. Domínio ativo na conta …17; `fireforcemt.com.br` e `www` ligados ao projeto Pages.
4. Supabase atualizado:
   - Site URL: de `http://localhost:5500` para **`https://fireforcemt.com.br`** (os e-mails de
     confirmação apontavam para localhost).
   - Redirect URLs: `/login.html` do domínio, do `www` e do `pages.dev` (mais os de localhost).
   - Segredo **`REPORT_ALLOWED_ORIGINS` criado** — ele nunca tinha existido, então o envio de
     denúncia e a consulta só funcionavam no localhost. Agora aceitam o domínio, `www` e `pages.dev`.
   - Segredo **`REPORT_PUBLIC_URL`** = `https://fireforcemt.com.br` (links nos avisos).
5. Search Console: registro TXT `google-site-verification` em `@` e domínio verificado.
6. Conferido: os 4 registros de DNS do e-mail (`avisos`) continuam publicados na Cloudflare.

## 9. Melhorias de experiência (24–25/11)

- **"Minhas denúncias" no menu do topo** para cidadão logado ("Painel" para bombeiro/admin).
- **Formulário de denúncia explica o que falta:** mensagem em cada campo, lista de pendências
  acima do botão Enviar (clicável), atualização ao digitar, e o aceite dos termos entra na mesma
  lista. A mensagem de "risco à vida" foi corrigida (encostava nos botões).
- **Tela "Denúncia enviada"** no lugar do `confirm()` do navegador: protocolo com botão Copiar,
  explicação do que acontece depois e botões claros; não redireciona sozinha.
- **Login e cadastro** com o mesmo padrão: mensagem por campo, lista de pendências, erros do
  servidor dentro do formulário, mensagens específicas (CPF, idade mínima, senha, e-mail).
- Na revisão de QA (25/11, commit `76c5745`, ainda não publicado no ar): os painéis passaram a
  mostrar situação do fogo, equipe no local, "próximo de", ponto de referência e contato (este
  só para o admin). Detalhes na seção 12.

## 10. GitHub

- **24/11:** commit **`6b9a584`** direto na `main` (pedido do usuário), com Telegram, áudio, login
  com Google, domínio, UX do formulário e o **README novo** (configurações de produção e "o que
  não pode ser mudado").
- **25/11:** as melhorias de UX, as correções de QA (commit `76c5745`) e esta pasta (commit
  `42b6ec1`) entraram na `main` pelo Pull Request
  [#4](https://github.com/luMishu/fire-force/pull/4) da branch `fix/qa-formularios-e-paineis`.
  O usuário abriu o PR pelo site e fez o merge (commit **`7f8adb6`**).
- **25/11:** GitHub CLI (`gh`) instalado e logado na conta luMishu. O PR #4 foi ligado à sessão
  do Claude com Auto-fix (avisa sobre comentários, conflitos e CI). O repositório **não tem CI**:
  a única verificação é o `npm test` local.

## 11. Testes e correções avulsas

- `npm test`: 6 suítes (schema com PGlite, auth, denúncias, painéis, e-mails, Telegram) — passando.
- Ícone "campfire" (não existe na biblioteca) trocado por `flame-kindling`.
- Dica errada na consulta ("protocolo tem 6 caracteres"): o protocolo tem 32. Corrigida de novo
  em 25/11 (tinha voltado junto com a remoção do layout do amigo).
- Denúncias de teste criadas em produção: `QMD-2026-7B98045F2E2041CBBF8757331AAF2745`,
  `QMD-2026-63E055359A64463E8E21DB76D2E02B18`, `QMD-2026-9B5840B00FE64A41917532456BF97E93`
  (arquivar depois).

## 12. Revisão de QA (25/11)

Revisão completa do código (front, Edge Functions, migrations), `npm test` e testes no navegador
**sem gravar nada em produção** (envios interceptados no próprio navegador). Resultado: 14 bugs e
10 melhorias. O usuário pediu para corrigir **só os de alta prioridade**:

| Bug corrigido | Onde |
| --- | --- |
| "Cancelar" na denúncia só mudava a aparência do canal; o envio usava o canal antigo (ex.: tela mostrava E-mail e a denúncia saía anônima) | `frontend/denuncia.js` |
| Painel do bombeiro sem ponto de referência; painéis sem situação do fogo, equipe no local, "próximo de" e contato (admin) | `frontend/operations-client.js` (`detailsHtml`), `painel-bombeiro.js`, `painel-admin.js` |
| Bot tratava qualquer palavra de 8 letras ("Obrigado") como código e gastava tentativa | `supabase/functions/telegram-webhook/handler.mjs` |
| "Reenviar código" no fluxo "Já criei a conta" voltava à etapa 1 em vez de reenviar | `frontend/login.js` |

Os bugs de prioridade média e baixa e as melhorias ficaram anotados em
[07-pendencias.md](07-pendencias.md) (seção "Bugs de QA ainda abertos").

Estado no fim do dia: PR #4 mergeado (`7f8adb6`), `telegram-webhook` v9 publicada, **site ainda
não publicado** no Cloudflare.

## 13. Versão do amigo na `main` (25–26/11)

- O amigo mandou **26 commits direto na `main`** (último: `162da4e`, "Iguala todos os arquivos da
  main à branch do projeto"), sem Pull Request. É o layout dele (Vue nas páginas de conta, CSS em
  `frontend/css/`, PWA, acessibilidade ampliada, relatório em PDF, municípios do IBGE).
- **Consulta pública por protocolo removida** a pedido do professor. `consulta.html` agora leva a
  `acompanhar.html`; a função `denuncias` responde 403 a consultas JSON. A denúncia anônima pode
  ser vinculada a uma conta depois, com um comprovante guardado na aba (`js/vinculo-servidor.js`).
- Login em `entrar.html`; `login.html` só redireciona (o Google continua voltando para
  `/login.html`).
- Ele aplicou em produção 8 migrations novas (vínculo por comprovante, áudio, validação de
  município pelo IBGE, avisos na triagem) e publicou a função `denuncias` v14. A migration de
  telefone único ficou sem aplicar.
- Ele também tinha apagado esta pasta, o `CONTINUIDADE-FIRE-FORCE.md`, os documentos de
  `backend/` e as regras do README.

**Revisão em 26/11:**
- As 4 correções de QA de 25/11 continuam na versão dele; os 37 testes passam.
- O site no ar ainda era o antigo, então a consulta por protocolo dava erro para quem usava o
  site (backend novo com site velho).
- Restaurados pela branch `fix/restaura-docs-e-producao`: esta pasta, o
  `CONTINUIDADE-FIRE-FORCE.md` (com aviso de que é histórico) e os documentos de `backend/`. O
  `schema-remote.snapshot.json` não voltou (descrevia o banco antes das migrations novas).
- README: voltaram a tabela de configurações de produção e "O que não pode ser mudado", agora
  com 17 regras ajustadas à versão nova (consulta desativada, `login.html` → `entrar.html`,
  municípios do IBGE, versão do PWA no pacote).
- Função `denuncias` **v15** publicada com o código do repositório (inclui as proteções do
  commit `3048bef`, que não estavam na v14). Conferido: aceita o domínio, recusa outras origens,
  recusa campos repetidos e continua sem consulta pública.
- Telefone único: o mesmo número estava em 2 perfis. Por decisão do usuário, ele foi tirado do
  perfil do operador (`lui…`) e a migration foi aplicada (versão `20261126232718`; o arquivo local,
  que o amigo tinha chamado de `20261126000100`, foi renomeado para bater com produção).

## 14. Testes do envio de denúncias e correções (26/11)

Testes no navegador com o envio interceptado (nada gravado em produção), conferindo o que o site
mandaria contra a validação real do servidor (`validation.mjs`). Funcionava: campos obrigatórios,
município pelo IBGE, envio sem duplicar, anexos, áudio (gravação simulada aceita pelo servidor),
rascunho e celular. Problemas encontrados e corrigidos no PR
[#6](https://github.com/luMishu/fire-force/pull/6):

| Problema | Correção |
| --- | --- |
| Formulário vazio só avisava dos termos | Lista "Faltam N itens" acima do botão, com tudo de uma vez |
| Anexo inválido dizia "Preencha os campos obrigatórios" | Mensagem diz o que falta |
| Ponto fora de MT trocava o município e só o servidor recusava | Mesma área do servidor no GPS, busca e mapa; envio bloqueado com aviso |
| Contato, via e referência acima do limite eram apagados pelo servidor | `maxlength` e checagem iguais ao servidor |
| Protocolo não aparecia depois do envio | As três confirmações mostram o protocolo com botão Copiar |
| Cancelar deixava erros de tipo e risco | Cancelar limpa tudo |
| Rascunho dizia "Nenhum ponto selecionado" | Ponto aparece antes de o mapa carregar |
| No celular, o VLibras cobria o "193" | Botão no canto inferior direito |

Teste novo em `scripts/test-reports.mjs` (38 testes passando). PRs #5 e #6 mergeados na `main` a
pedido do usuário (merges `e6d9a6a` e `76e0446`). Pacote do site: `dist/alerta-queimada-2026-11-26T23-59-51-074Z`.
