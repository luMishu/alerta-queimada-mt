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

## Situação em 26/11/2026 (resumo de 30 segundos)

- A versão atual é a **do amigo** (26 commits direto na `main`, 25–26/11): layout novo, PWA,
  municípios do IBGE e **sem consulta pública por protocolo** (pedido do professor). Para
  acompanhar, a pessoa entra na conta; a denúncia anônima pode ser vinculada depois.
- **Supabase já está na versão nova:** as 9 migrations dele aplicadas e função `denuncias` **v15**
  (26/11). `telegram-webhook` v9 continua no ar.
- **O site no ar ainda é o antigo** — publicar o pacote `dist/alerta-queimada-2026-11-26T23-59-51-074Z` é a prioridade 1 de
  [07-pendencias.md](07-pendencias.md). Ele já inclui as correções do formulário de denúncia
  (PR #6: lista de pendências, ponto fora de MT, protocolo na confirmação).
- Todas as migrations do repositório estão aplicadas, inclusive a de telefone único (o número
  repetido foi tirado do perfil do operador `lui…`).
- Esta pasta, o `CONTINUIDADE-FIRE-FORCE.md`, os documentos de `backend/` e as regras do README
  (que o amigo tinha apagado) voltaram pelo PR #5. PRs #5 e #6 já estão na `main`.

## Texto para colar num chat novo

> Estou continuando o projeto Fire Force (Alerta Queimada MT), na pasta
> `C:\Users\luizf\Downloads\Nova pasta\Nova pasta`. Leia primeiro a pasta `contexto-conversa/`
> (começando pelo README e pelo 07-pendencias.md), depois o `README.md` da raiz. Regras: nunca
> ler, copiar nem digitar segredos (eu colo os segredos); confirmar comigo antes de mudar algo em
> produção (Supabase, Cloudflare, Google, Registro.br); não fazer commit sem eu pedir; rodar
> `npm test` antes de publicar. O próximo passo é: [escreva aqui].
