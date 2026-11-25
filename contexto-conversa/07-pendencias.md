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

- correções de QA do site: "Cancelar" voltando o canal ao padrão e "Reenviar código" no fluxo
  "Já criei a conta".

Como fazer: [05-como-publicar-e-testar.md](05-como-publicar-e-testar.md) → "Publicar o site".
O pacote `dist/fire-force-2026-11-25T23-55-25-296Z` já tem tudo isso (conferido com `frontend/`).
A pasta **SITE-FIREFORCE-PUBLICAR** da Área de Trabalho está desatualizada: publique pelo pacote
de `dist/` (ou substitua a pasta da Área de Trabalho por ele).
Se mudar algo em `frontend/` depois, gere um pacote novo com `node scripts/prepare-site.cjs`.

## 2. GitHub — feito em 25/11

PR [#4](https://github.com/luMishu/fire-force/pull/4) mergeado na `main` (commit `7f8adb6`), com
as melhorias de UX, as correções de QA (`76c5745`) e esta pasta (`42b6ec1`).

## 3. Função `telegram-webhook` — feito em 25/11

Publicada a **v9** (bot não confunde mais "Obrigado" com código). Falta só um teste real:
mandar "Obrigado" ao @AlertaQueimadaMT_bot e ver a mensagem de boas-vindas.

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
- **CI no GitHub:** um workflow do GitHub Actions rodando `npm test` em cada PR (hoje não há).

## 7. Bugs de QA ainda abertos (revisão de 25/11)

Os 4 de alta prioridade foram corrigidos (ver [02-historico.md](02-historico.md), seção 12).
Faltam:

**Prioridade média**
- Depois de "Cancelar", a lista "Faltam N itens" e os erros continuam no formulário vazio
  (`mostrarPendencias` não volta a `false`) — `frontend/denuncia.js`.
- Consulta: protocolo digitado com formato errado (nem chega ao servidor) conta no limite local;
  5 erros bloqueiam a consulta por 1 minuto — `frontend/consulta.js`.
- Limites diferentes entre site e servidor, e o servidor apaga o excesso sem avisar: contato tem
  `maxlength=160` no HTML e o servidor aceita 150; rua, bairro, cidade (150) e referência (300)
  não têm `maxlength` — `frontend/denuncia.html` e `supabase/functions/denuncias/validation.mjs`.
- Mapa aceita ponto fora de MT; o erro só aparece no envio, sem marcar o campo
  (`getReportCoords` em `frontend/denuncia.js`).
- Dois cliques rápidos em "Gravar" abrem o microfone duas vezes e o primeiro fica ligado.
- Endereço com vírgulas soltas (",  — , Cuiabá") quando só há município: painéis e Minhas
  denúncias.

**Prioridade baixa**
- Minhas denúncias: filtro sem resultado diz "Você ainda não registrou nenhuma ocorrência"; falta
  aba "Inválidas".
- Painéis se atualizam a cada 60 s e refazem o zoom do mapa (`fitBounds`).
- Conta do Google não consegue trocar a senha (o site pede a "senha atual").
- Bombeiro/admin que envia denúncia com conta é mandado ao login ao clicar em "Ver minhas
  denúncias" (a página só aceita cidadão).

**Melhorias apontadas**
- Lucide vem do unpkg sem SRI: se o CDN cair, o formulário para. Guardar cópia em `vendor/`.
- `_headers` sem CSP, HSTS e `Permissions-Policy` (`scripts/prepare-site.cjs`).
- Rascunho da denúncia só é salvo ao ir para o login; salvar automaticamente.
- Painel do bombeiro oferece mudanças de status que o servidor recusa; mostrar só as permitidas.
- Acessibilidade: foco do teclado nos modais e na tela do Telegram; `aria-label` no botão de
  mostrar senha.
- Painel admin sem busca nem paginação de ocorrências; acesso aparece cru ("apenas-a-pe").
- Esconder (em vez de desativar) os campos de perfil "indisponíveis".
- Testes em jsdom para o botão "Cancelar" da denúncia.
