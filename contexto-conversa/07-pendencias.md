# 07 — O que falta (em ordem de prioridade)

Situação conferida em **25/11/2026**.

## 1. Publicar o site com as últimas melhorias

O site no ar tem as correções do Telegram (Telegram Web no computador e "Abrir conversa no
Telegram"), mas **ainda não tem**:
- "Minhas denúncias" no menu do topo;
- lista de pendências e mensagens por campo no formulário de denúncia;
- tela "Denúncia enviada" (no lugar do `confirm()` do navegador);
- login e cadastro com mensagens por campo;
- detalhes extras nos painéis (da sessão de QA);
- dica certa do protocolo na consulta (32 caracteres).

Como fazer: [05-como-publicar-e-testar.md](05-como-publicar-e-testar.md) → "Publicar o site".
O pacote mais recente fica na pasta **SITE-FIREFORCE-PUBLICAR** da Área de Trabalho.

## 2. GitHub — feito em 25/11

As melhorias de UX e as correções de QA (commit `76c5745`, feito numa sessão paralela) e esta
pasta foram para a branch **`fix/qa-formularios-e-paineis`** e entraram na `main` por Pull
Request. Inclui: tela "Denúncia enviada", login/cadastro com pendências, detalhes extras nos
painéis, "Cancelar" voltando o canal ao padrão, bot sem confundir "Obrigado" com código,
"Reenviar código" no fluxo "Já criei a conta" e a dica certa do protocolo.

## 3. Publicar a função `telegram-webhook`

A mudança que impede o bot de tratar palavras como "Obrigado" como código está na `main`, mas a
função publicada ainda é a **v8** (regra antiga).

## 4. Testar tudo de ponta a ponta (pelo celular)

- Denúncia anônima com **áudio**; ver se aparece e toca no painel do bombeiro/admin.
- Denúncia com conta escolhendo **Telegram**: protocolo chega no bot; mudar o status no painel e
  ver o aviso chegar (até 1 min).
- Denúncia com conta escolhendo **e-mail**: protocolo e aviso de status chegam por e-mail.
- Login com Google numa conta que nunca entrou no site.
- Painéis logados (bombeiro e admin): filtros, mapa, anexos, troca de status, relatório.

## 5. Limpeza

- Arquivar as denúncias de teste: `…AAF2745`, `…2E02B18`, `…F97E93` (e as que surgirem nos testes).
- Remover a zona vazia `fireforcemt.com.br` da conta Cloudflare **…211**.
- Apagar a pasta SITE-FIREFORCE-PUBLICAR da Área de Trabalho depois de publicar (há cópia em `dist/`).
- Apagar pacotes antigos em `dist/` se quiser espaço (manter o backup do layout).

## 6. Melhorias propostas (ainda não feitas)

- **"Esqueci minha senha"** com o mesmo padrão de mensagens por campo do login/cadastro.
- Comando **`/minhas`** no bot: lista as denúncias da conta ligada com o status atual.
- Ligar o **DNSSEC** (ativar na Cloudflare e colocar o registro DS no Registro.br).
- **Publicação automática:** ligar o projeto `fire-force` da Cloudflare ao GitHub, para publicar sem
  arrastar pasta.
- Trocar a busca de endereço do formulário (`google.maps.places.Autocomplete`, não recomendado pelo
  Google para projetos novos) pelo componente novo.
- Restos do protótipo antigo que não atrapalham (ex.: `AQ.log` gravando no `localStorage`).
- Atualizar o `CONTINUIDADE-FIRE-FORCE.md` apontando para esta pasta.
