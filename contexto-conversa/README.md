# Contexto da conversa — Fire Force / Alerta Queimada MT

Esta pasta guarda **tudo o que foi feito e decidido** na conversa com o Claude (Claude Code,
de 02/11 a 25/11/2026), para não se perder e para retomar o trabalho em outro chat.

Nada aqui é segredo: não há senhas, tokens nem chaves. Contas aparecem pelo final do e-mail
(conta **…17** e conta **…211**).

## Arquivos

| Arquivo | O que tem |
| --- | --- |
| [01-visao-geral.md](01-visao-geral.md) | O que é o sistema, como as partes se ligam, endereços e contas |
| [02-historico.md](02-historico.md) | Linha do tempo de tudo o que foi feito, na ordem |
| [03-configuracoes-producao.md](03-configuracoes-producao.md) | Onde fica cada configuração (Supabase, Cloudflare, Google, Registro.br, Telegram, Resend) |
| [04-decisoes-e-regras.md](04-decisoes-e-regras.md) | Decisões tomadas, regras de segurança e o que não pode ser mudado |
| [05-como-publicar-e-testar.md](05-como-publicar-e-testar.md) | Passo a passo para testar, publicar o site e as funções |
| [06-layout-do-amigo.md](06-layout-do-amigo.md) | O layout novo do amigo: o que foi integrado, por que foi desfeito e onde está o backup |
| [07-pendencias.md](07-pendencias.md) | O que falta fazer, em ordem de prioridade |

Veja também, na raiz do projeto: [`README.md`](../README.md) (resumo técnico e as 14 regras do
que não pode mudar) e [`CONTINUIDADE-FIRE-FORCE.md`](../CONTINUIDADE-FIRE-FORCE.md) (histórico
mais antigo, de outubro).

## Situação em 25/11/2026 (resumo de 30 segundos)

- O site está no ar em **https://fireforcemt.com.br** (Cloudflare Pages), com login por e-mail e
  Google, denúncia anônima ou com conta, relato escrito ou em áudio e acompanhamento por e-mail ou
  Telegram.
- Todo o código está na `main` do GitHub: o commit **`6b9a584`** e o PR
  [#4](https://github.com/luMishu/fire-force/pull/4) (merge **`7f8adb6`**), com as melhorias de
  UX, as correções de QA e esta pasta.
- Supabase em dia: a função `telegram-webhook` **v9** (correção do "Obrigado") foi publicada em
  25/11. Nenhuma migration nova.
- O site no ar ainda **não tem** as melhorias de UX nem as correções de QA do site. O pacote
  pronto é `dist/fire-force-2026-11-25T23-55-25-296Z`. A pasta **SITE-FIREFORCE-PUBLICAR** da
  Área de Trabalho está **desatualizada** (sem as correções de `denuncia.js` e `login.js`): não
  publique a partir dela.
- `gh` (GitHub CLI) instalado e logado na conta luMishu.
- Lista do que falta, incluindo os bugs de QA ainda abertos: [07-pendencias.md](07-pendencias.md).

## Texto para colar num chat novo

> Estou continuando o projeto Fire Force (Alerta Queimada MT), na pasta
> `C:\Users\luizf\Downloads\Nova pasta\Nova pasta`. Leia primeiro a pasta `contexto-conversa/`
> (começando pelo README e pelo 07-pendencias.md), depois o `README.md` da raiz. Regras: nunca
> ler, copiar nem digitar segredos (eu colo os segredos); confirmar comigo antes de mudar algo em
> produção (Supabase, Cloudflare, Google, Registro.br); não fazer commit sem eu pedir; rodar
> `npm test` antes de publicar. O próximo passo é: [escreva aqui].
