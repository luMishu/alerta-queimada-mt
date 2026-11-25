# 05 — Como testar e publicar

## Testar no computador

```bash
npm ci
npm start
```

Abre em `http://localhost:5500`. A porta tem que ser **5500**: é a única origem local aceita pela
função `denuncias` e pelo login. O site local usa o **Supabase de produção** — uma denúncia enviada
daqui é real.

No app do Claude, o servidor local também sobe pelo `.claude/launch.json` (nome `site-integrado`).

```bash
npm test
```

Roda as 6 suítes (schema com PGlite, autenticação, denúncias, painéis, e-mails e Telegram), tudo
simulado. Nada é enviado nem gravado em produção.

## Publicar o site (Cloudflare Pages)

1. Gere o pacote:

   ```bash
   node scripts/prepare-site.cjs
   ```

   Ele cria `dist/fire-force-<data-hora>/` com os arquivos públicos de `frontend/` e um `_headers`.
2. Copie essa pasta para um lugar fácil (o Claude costuma deixar uma cópia na Área de Trabalho com
   o nome **SITE-FIREFORCE-PUBLICAR**).
3. Na Cloudflare (conta …17): **Workers & Pages → fire-force → Create deployment**.
4. Confira **Production**, arraste a pasta para "Drag in or click to upload…", espere listar os
   arquivos (≈45) e clique em **Save and deploy**.
5. Confira no ar, por exemplo: abra `https://fireforcemt.com.br/denuncia` e veja se a mudança aparece.

Nunca envie a raiz do projeto, `supabase/` ou arquivos `.env`.

Publicar pela linha de comando (`npx wrangler@4 pages deploy …`) só funciona se o usuário liberar o
comando nas permissões do Claude Code e autorizar a conta …17 no navegador.

## Publicar funções e banco (Supabase)

- **Migration nova:** criar em `supabase/migrations/` com timestamp novo, testar com `npm test`
  (o `test-schema.mjs` aplica todas no PGlite) e aplicar no projeto remoto.
- **Edge Function alterada:** publicar a pasta `supabase/functions/<nome>` com `verify_jwt`
  desligado (como já está).
- **Bot do Telegram** (webhook, comandos, descrição):

  ```bash
  node --env-file=supabase/functions/.env scripts/telegram-set-webhook.mjs info
  ```

  Ações: `set`, `info`, `delete`, `perfil`. O arquivo `supabase/functions/.env` fica só no
  computador (está no `.gitignore`).

## Verificações úteis

- Consulta pública: `https://fireforcemt.com.br/consulta.html?protocolo=QMD-2026-…`.
- Origem liberada na função (deve responder 204 com `Access-Control-Allow-Origin`):

  ```bash
  curl -s -o /dev/null -w "%{http_code}\n" -X OPTIONS -H "Origin: https://fireforcemt.com.br" -H "Access-Control-Request-Method: POST" https://gzvkfxjrvxioclgxrldq.supabase.co/functions/v1/denuncias
  ```

- Nameservers do domínio:

  ```bash
  nslookup -type=NS fireforcemt.com.br 8.8.8.8
  ```

- Aviso do Telegram de uma denúncia (no SQL do Supabase): tabela `private.avisos_telegram`
  (estado `pendente` → `processando` → `enviado`).

## Salvar no GitHub

```bash
git status
npm test
git add -A
git commit -m "Descrição da mudança"
git push origin main
```

Antes do commit, confira que não entrou `.env`, `dist/` nem `.claude/` (já estão no `.gitignore`).

### Pelo Pull Request (como no PR #4)

```bash
git switch -c nome-da-alteracao
npm test
git add <arquivos>
git commit -m "Descrição da mudança"
git push -u origin nome-da-alteracao
gh pr create --base main
```

O `gh` está instalado e logado (conta luMishu). Sem ele, abra o PR pelo link
`https://github.com/luMishu/fire-force/compare/main...<branch>?expand=1`. O merge é feito pelo
usuário no GitHub; depois, `git switch main` e `git pull`.
