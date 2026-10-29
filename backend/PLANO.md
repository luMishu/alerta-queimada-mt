# Plano do backend Fire Force

Numeração original confirmada pelo titular em 27/10/2026.

| Passo | Escopo | Situação |
| --- | --- | --- |
| 1 | Reativar Supabase, conferir tabelas e trazer schema para o projeto | Concluído |
| 2 | Cadastro, login, logout e recuperação de senha | Implementado; cadastro e recuperação também validados com segundo inbox e domínio próprio em 29/10/2026 |
| 3 | Perfis e permissões de cidadão, bombeiro e administrador | Concluído; permissões e logins reais validados no passo 6 |
| 4 | Denúncias, protocolo gerado no banco, consulta e histórico | Concluído e revalidado em 27/10/2026 |
| 5 | Anexos, painéis e relatórios | Concluído; correções e validação em `VALIDACAO-PASSO5.md` |
| 6 | Testar o fluxo completo com contas de cada perfil | Concluído; navegador, Auth/API reais e contas QA encerradas em `VALIDACAO-PASSO6.md` |

## Evidências do passo 4

- Envio anônimo já validado; envio autenticado vinculado ao João validado pelo
  formulário em 27/10/2026.
- Protocolo da denúncia técnica:
  `QMD-2026-9F21FF0F834843AA9A5A402C0F4714A7`.
- Banco confirmou titularidade do João e histórico recebida → em análise.
- Consulta à Edge Function pública confirmou protocolo, status e histórico,
  sem descrição livre, contato, identidade, coordenadas ou anexos.
- `npm run test:schema` e `npm run test:reports` passaram em 27/10/2026:
  protocolo no banco, idempotência, RLS, validação do envio e tratamento de falhas.
- Aviso de status entregue pelo Resend; veja `VALIDACAO-EMAIL-STATUS.md`.

## Ajustes reservados para o final

Conforme pedido do titular, não bloqueiam o avanço entre as etapas:

- Condição de acesso corrigida em 29/10: opcional no formulário e servidor,
  com testes de regressão e função publicada. Veja `REVISAO-PRODUCAO.md`.
- Manter os registros históricos de validação alinhados às próximas mudanças;
  README e guia de continuidade foram atualizados em 29/10/2026.
- Proteção contra senhas vazadas revisada: indisponível no Free, exige Pro.
  Decisão de contratação e demais pontos de produção em `REVISAO-PRODUCAO.md`.
- Configurar a hospedagem pública e as origens/URLs HTTPS correspondentes.

Em 29/10/2026, o titular autorizou o envio desta entrega ao GitHub. A suíte
`npm test` passou e os arquivos de credenciais locais foram conferidos como
ignorados pelo Git. O histórico de commits registra o código versionado.

Conclusão das etapas funcionais não equivale à liberação pública do sistema.

## E-mails liberados em 29/10/2026

Domínio verificado e remetentes ativados no SMTP e na função de avisos.
Cadastro confirmado pelo código, login de cidadão, histórico e aviso de status
entregue ao segundo destinatário. Recuperação confirmada pelo código e sessão
encerrada, sem alterar a senha de teste. Evidências em `VALIDACAO-DOMINIO-EMAIL.md`.
