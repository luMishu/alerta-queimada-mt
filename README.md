# Alerta Queimada

Sistema para registrar e acompanhar ocorrências de fogo e fumaça em Mato Grosso.
O site usa o Supabase para autenticação, banco de dados, histórico e armazenamento
privado de anexos.

## Como usar

- Na página **Denunciar**, descreva a ocorrência por escrito ou grave um áudio.
  Informe o município e a localização. É possível digitar o endereço ou um ponto
  de referência. Ao abrir a página inicial, o navegador solicita a posição
  atual do dispositivo. Ela fica temporariamente na aba e só é usada no relato
  se você escolher o botão de GPS no formulário. Se recusar a permissão, ainda
  pode informar o endereço ou marcar o ponto no mapa.
- Para acompanhar desde o envio, entre em uma conta de cidadão. Escolha receber
  avisos por e-mail ou Telegram. No perfil, você pode desligar os avisos por
  e-mail. Para conectar o Telegram, abra o bot pelo link que aparece após o envio
  e toque em **Iniciar**. O vínculo usa um código temporário e o identificador
  do chat privado. Para desligar os avisos do bot, envie `/parar` no Telegram.
- O painel do bombeiro mostra a localização, os detalhes operacionais e o
  histórico. O painel do administrador inclui usuários, território, auditoria
  e relatórios. O acesso é validado no servidor conforme o perfil.

### Denúncia anônima

Você pode denunciar sem criar conta. Se quiser acompanhar a ocorrência, use
**Entrar ou criar conta** na confirmação do envio e permaneça na mesma aba.
Depois de entrar, vá a **Minhas denúncias** e confirme o vínculo. A aba guarda
um comprovante temporário, e o servidor verifica esse comprovante antes de
vincular a ocorrência à conta. A denúncia continua anônima para a equipe
operacional e aparece somente para você em **Minhas denúncias**. Acompanhar
uma denúncia exige entrar na conta.

## Instalar pela tela inicial

Abra o site publicado em HTTPS. No Android ou no computador, use **Instalar** ou
**Adicionar à tela inicial**, conforme a opção do navegador. No iPhone, abra
pelo Safari e use **Compartilhar → Adicionar à Tela de Início**.

O sistema exige internet para preencher, enviar e acompanhar denúncias.
Depois de uma primeira visita online, o aplicativo pode exibir um aviso de
conexão indisponível com a orientação de ligar **193** em caso de perigo
imediato. O aplicativo guarda apenas essa página de aviso no cache próprio.
Sessões, anexos, relatórios e comprovantes ficam fora dele.

Quando houver uma atualização, o navegador pode mostrar um aviso. Na página
de denúncia, termine o preenchimento antes de atualizar em outra tela.

## Acessibilidade

Use **Tab** e **Shift + Tab** para percorrer os controles e **Enter** ou
**Espaço** para acioná-los. **Pular para o conteúdo** leva ao conteúdo da página.
As teclas de seta também funcionam nos grupos de opções e nos controles
nativos do navegador. **Esc** fecha as janelas de diálogo.

No botão **Acessibilidade**, há alto contraste, ampliação de texto até 200%,
espaçamento, destaque de links, botões e campos maiores e redução de animações.
Também é possível ouvir um trecho de texto selecionado usando uma voz em
português instalada no dispositivo, quando o navegador oferece esse recurso.
O VLibras traduz textos para Libras e depende da conexão com o serviço oficial.
O formulário pode ser preenchido por texto, e os avisos de erro e confirmação
também aparecem por escrito. Os painéis têm listas de ocorrências para consulta
sem o mapa.

## Estrutura do projeto

- `frontend/` reúne as páginas, estilos, scripts e recursos públicos.
- `supabase/` contém o banco, as migrations e as funções de servidor.
- `backend/` guarda o guia de configuração e publicação do Supabase.
- `scripts/` tem as ferramentas de execução, testes e empacotamento.

## Executar e testar

Com Node.js 20 ou superior, rode na raiz do repositório:

```bash
npm ci
npm start
```

Abra `http://localhost:5500`. A gravação de áudio requer permissão para usar o
microfone e funciona em HTTPS ou em `localhost`. A configuração pública do
Supabase está em `frontend/supabase-config.js` e determina qual projeto o site usa.

- `npm test` roda os testes do banco, cadastro, denúncias, painéis e avisos.
- `node scripts/prepare-site.cjs` prepara os arquivos do site em `dist/`.
- Veja as orientações para o Supabase local, migrations, Google e Telegram na
  [documentação do backend](backend/README.md).

Para colaborar, faça suas alterações em uma branch e abra um pull request.
Credenciais e arquivos `.env` ficam fora do Git.

## Produção

- **Site:** https://fireforcemt.com.br (também `www.` e `fire-force-do4.pages.dev`), no
  Cloudflare Pages (projeto `fire-force`).
- **Backend:** Supabase, projeto `gzvkfxjrvxioclgxrldq` (banco com RLS, Auth, Storage, Edge
  Functions e pg_cron).
- **Avisos:** e-mail pelo Resend (remetente `avisos.fireforcemt.com.br`) e Telegram
  (`@AlertaQueimadaMT_bot`).

**Publicar o site:** rode `node scripts/prepare-site.cjs` e envie **apenas** a pasta
`dist/alerta-queimada-<data>/` em Cloudflare → Workers & Pages → `fire-force` → Create
deployment → Production. Nunca envie a raiz do repositório, `supabase/` ou arquivos `.env`.

| O quê | Onde | Valor/observação |
| --- | --- | --- |
| URL e chave publicável do Supabase, usuário do bot | `frontend/supabase-config.js` | Só dados públicos |
| `REPORT_ALLOWED_ORIGINS` | Supabase → Edge Functions → Secrets | `https://fireforcemt.com.br,https://www.fireforcemt.com.br,https://fire-force-do4.pages.dev,http://localhost:5500,http://127.0.0.1:5500` |
| `REPORT_PUBLIC_URL` | Supabase → Edge Functions → Secrets | `https://fireforcemt.com.br` (links nos avisos) |
| `RESEND_API_KEY`, `STATUS_EMAIL_FROM` | Supabase → Edge Functions → Secrets | Remetente `Alerta Queimada <nao-responda@avisos.fireforcemt.com.br>` |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Supabase → Edge Functions → Secrets | Só no servidor |
| Site URL e Redirect URLs | Supabase → Authentication → URL Configuration | Site URL `https://fireforcemt.com.br`; redirects `/login.html` do domínio, `www`, `pages.dev` e `localhost:5500` |
| SMTP do Auth | Supabase → Authentication → Emails | `smtp.resend.com`, porta 465 |
| Login com Google | Google Cloud → Google Auth Platform | App **publicado**, marca **verificada** ("Alerta Queimada") |
| Domínio | Registro.br → nameservers da Cloudflare | DNS gerenciado na Cloudflare |

## ⚠️ O que não pode ser mudado (ou só com cuidado)

Mudar qualquer item abaixo sem ajustar o outro lado quebra algo em produção.

1. **Migrations já aplicadas nunca são editadas, renomeadas ou apagadas.** Para corrigir, crie
   uma migration nova. Confira as aplicadas com `npx supabase migration list --linked`.
2. **Nenhuma chave secreta no frontend.** `frontend/supabase-config.js` só pode ter a URL, a
   chave *publicável* e o usuário do bot. `service_role`, tokens do Telegram e do Resend ficam
   só nos Secrets das Edge Functions.
3. **Domínio e endereços andam juntos.** Ao mudar ou acrescentar domínio, atualize ao mesmo
   tempo `REPORT_ALLOWED_ORIGINS`, `REPORT_PUBLIC_URL`, Site URL e Redirect URLs do Supabase Auth
   e os links do Branding no Google. Sem isso, o envio de denúncias e o login com Google param.
4. **Registros DNS que não podem sumir** (Cloudflare → DNS): `@` e `www` em CNAME para
   `fire-force-do4.pages.dev`; TXT `google-site-verification=…` em `@`; `resend._domainkey.avisos`
   (TXT), `rsend.avisos` e `send.avisos` (CNAME, **DNS only**) e `_dmarc.avisos` (TXT).
5. **`/termos` precisa continuar pública.** É a Política de Privacidade e os Termos cadastrados
   no Google; se sair do ar, a marca verificada pode ser revogada.
6. **`login.html` precisa continuar redirecionando para `entrar.html` com a query e o hash.**
   O Google volta para `/login.html?code=…` (é o endereço autorizado no Supabase); sem o
   redirecionamento, o login com Google para.
7. **Não colocar logotipo nem escopos extras no app do Google** sem planejar: isso exige nova
   análise do Google antes de liberar o login.
8. **Usuário do bot do Telegram** (`AlertaQueimadaMT_bot` em `supabase-config.js`) tem que ser o
   mesmo do `TELEGRAM_BOT_TOKEN`. Trocar de bot exige refazer o webhook e reconectar os usuários.
9. **Consulta pública por protocolo está desativada** (pedido do professor, 26/11/2026). A função
   `denuncias` responde 403 a consultas JSON; acompanhar exige conta (o envio anônimo pode ser
   vinculado depois, com o comprovante guardado na aba). Não reativar sem essa decisão.
10. **Formato do protocolo** `QMD-AAAA-` + 32 caracteres hexadecimais, gerado no banco e usado
    pela função `denuncias` e pelos avisos.
11. **Status no banco** (`recebida`, `em_analise`, `encaminhada`, `resolvida`, `rejeitada`) são
    mapeados para os nomes do site (`pendente`, `analise`, `em_andamento`, `concluida`,
    `invalida`). Mudar um lado exige mudar `reports-client.js`, `operations-client.js` e os
    templates de `status-emails` e `telegram-notify`.
12. **Limites do áudio e dos anexos** têm que bater entre o navegador e o servidor: um áudio de
    até 10 MB (~2 min) em `audio/webm`, `audio/ogg` ou `audio/mp4`; até 5 fotos ou vídeos, 25 MB
    cada, 50 MB no total contando o áudio (`supabase/functions/denuncias/validation.mjs`).
13. **Municípios seguem o IBGE.** O banco recusa município cujo nome não seja exatamente o do
    catálogo (`private.municipios_ibge`). A lista do site (`frontend/dados/municipios.js`) tem que
    usar os mesmos nomes.
14. **Bucket `denuncias` é privado.** Anexos e áudios só abrem por link assinado de 60 segundos.
15. **Jobs do pg_cron** `fire-force-status-emails` e `fire-force-telegram-notify` (a cada minuto)
    dependem de segredos no Vault. Não remover nem renomear sem atualizar as funções.
16. **A função `denuncias` não registra dados pessoais nos logs** (descrição, contato, token,
    anexos, comprovante). Manter assim.
17. **Publicar o site só pelo pacote do `prepare-site.cjs`.** Ele barra arquivos inesperados,
    grava a versão do PWA no `sw.js` (o cache antigo é trocado) e gera o `_headers`.

Histórico e contexto do projeto: [`contexto-conversa/`](contexto-conversa/README.md) e
[`CONTINUIDADE-FIRE-FORCE.md`](CONTINUIDADE-FIRE-FORCE.md) (até outubro).
