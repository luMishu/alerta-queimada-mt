# 07 — O que falta (em ordem de prioridade)

Situação conferida em **26/11/2026**.

## 1. Publicar o site novo (versão do amigo) no Cloudflare — URGENTE

O backend de produção já é o da versão do amigo (migrations aplicadas e função `denuncias` v15),
mas o site no ar ainda é o antigo. Enquanto isso:
- a página antiga "Acompanhar denúncia" por protocolo dá erro (a consulta pública foi removida);
- o site antigo deixa digitar o município livremente, e o banco agora recusa nome fora do IBGE.

Como fazer: `node scripts/prepare-site.cjs` e enviar a pasta `dist/alerta-queimada-<data>/`
(ver [05-como-publicar-e-testar.md](05-como-publicar-e-testar.md)). **Não use** a pasta
SITE-FIREFORCE-PUBLICAR nem os pacotes `dist/fire-force-*`: são do site antigo.

## 2. Telefone repetido antes da migration de telefone único

A migration `20261126000100_telefone_unico_no_perfil.sql` (do amigo) **não foi aplicada** em
produção e vai falhar: o mesmo número está em 2 perfis — um **operador** (`lui…@gmail.com`,
criado em 24/10, 7 denúncias) e um **cidadão** (`pro…@gmail.com`, criado em 29/10, sem
denúncias). Decidir de qual perfil tirar o número; depois aplicar a migration.

## 3. GitHub

- 25/11: PR [#4](https://github.com/luMishu/fire-force/pull/4) mergeado (`7f8adb6`).
- 26/11: o amigo mandou 26 commits direto na `main` (versão dele). Esta pasta, o
  `CONTINUIDADE-FIRE-FORCE.md`, os documentos de `backend/` e as regras do README, que ele tinha
  apagado, voltaram pela branch `fix/restaura-docs-e-producao`.
- Combinar com o amigo: mudanças pela branch + Pull Request, não direto na `main`.

## 4. Testar tudo de ponta a ponta (pelo celular), depois de publicar o site

- Denúncia anônima com **áudio**; ver se aparece e toca no painel do bombeiro/admin.
- Denúncia anônima e depois **"Entrar ou criar conta"** na mesma aba → confirmar o vínculo em
  Minhas denúncias.
- Denúncia com conta escolhendo **Telegram**: protocolo chega no bot; mudar o status no painel e
  ver o aviso chegar (até 1 min). Mandar "Obrigado" ao bot e ver a mensagem de boas-vindas.
- Denúncia com conta escolhendo **e-mail**: protocolo e aviso de status chegam por e-mail.
- Login com Google numa conta que nunca entrou no site (passa por `login.html` → `entrar.html`).
- Instalar o PWA e abrir sem internet (deve aparecer o aviso com o 193).
- Painéis logados (bombeiro e admin): filtros, mapa, anexos, troca de status, relatórios.

## 5. Limpeza

- Arquivar as denúncias de teste: `…AAF2745`, `…2E02B18`, `…F97E93` (e as que surgirem nos testes).
- Remover a zona vazia `fireforcemt.com.br` da conta Cloudflare **…211**.
- Apagar a pasta SITE-FIREFORCE-PUBLICAR da Área de Trabalho e os pacotes `dist/fire-force-*`
  (são do site antigo). Manter o backup do layout se quiser.

## 6. Melhorias propostas (ainda não feitas)

- Comando **`/minhas`** no bot: lista as denúncias da conta ligada com o status atual.
- Ligar o **DNSSEC** (ativar na Cloudflare e colocar o registro DS no Registro.br).
- **Publicação automática:** ligar o projeto `fire-force` da Cloudflare ao GitHub.
- **CI no GitHub:** um workflow do GitHub Actions rodando `npm test` em cada PR (hoje não há).
- Acrescentar **HSTS** ao `_headers` (`scripts/cabecalhos-site.cjs` já tem CSP e
  `Permissions-Policy`).
- Trocar a busca de endereço (`google.maps.places.Autocomplete`) pelo componente novo do Google.

## 7. Bugs de QA de 25/11 — reconferir na versão do amigo

A revisão de QA foi feita na versão de 25/11. Os 4 de alta prioridade foram corrigidos e
**continuam corrigidos** na versão do amigo (conferido em 26/11). Os de baixo foram anotados na
versão antiga; como o amigo reescreveu boa parte do frontend, reconferir antes de corrigir.
Já resolvidos pela versão dele: ícones Lucide agora ficam no projeto
(`frontend/bibliotecas/icones/`); CSP e `Permissions-Policy` no `_headers`; a consulta por
protocolo (e o bug do limite local dela) saiu do site.

**Prioridade média**
- Depois de "Cancelar", a lista "Faltam N itens" e os erros continuam no formulário vazio.
- Limites diferentes entre site e servidor (contato com `maxlength=160` no HTML e 150 no servidor;
  rua, bairro e referência sem `maxlength`); o servidor apaga o excesso sem avisar.
- Mapa aceita ponto fora de MT; o erro só aparece no envio, sem marcar o campo.
- Dois cliques rápidos em "Gravar" abrem o microfone duas vezes.
- Endereço com vírgulas soltas (",  — , Cuiabá") quando só há município.

**Prioridade baixa**
- Minhas denúncias: filtro sem resultado diz "Você ainda não registrou nenhuma ocorrência".
- Painéis se atualizam a cada 60 s e refazem o zoom do mapa.
- Conta do Google não consegue trocar a senha (o site pede a "senha atual").
- Bombeiro/admin que envia denúncia com conta é mandado ao login em "Ver minhas denúncias".

**Melhorias**
- Rascunho da denúncia salvo automaticamente.
- Painel do bombeiro mostrando só as mudanças de status permitidas.
- Painel admin com busca e paginação de ocorrências.
- Testes em jsdom para o botão "Cancelar" da denúncia.
