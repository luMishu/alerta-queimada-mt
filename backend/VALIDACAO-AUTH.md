# Validação de autenticação — 24/10/2026

## Revalidação — 26/10/2026

- `npm test` passou: migrations, criação de perfil, RLS, bloqueio de sessões
  revogadas e contas inativas, confirmação inválida e formulários de autenticação.
- Formulários testados com mínimo de oito caracteres, incluindo recuperação;
  senhas curtas e confirmação divergente mostram avisos específicos.
- Consulta remota confirmou a conta de teste João da Silva ativa, com e-mail
  confirmado e perfil cidadão. Isso verifica o cadastro realizado pelo titular.
- Solicitação real de recuperação aceita pelo Supabase para o endereço de teste
  autorizado. Titular confirmou a entrega e forneceu o código para validação.
- `auth-smoke.mjs verify` passou: código real de recuperação aceito, perfil
  confirmado carregado e sessão de teste encerrada. Senha atual preservada.
- Login com senha e troca efetiva de senha ainda dependem do teste pelo titular
  no navegador; não foram comprovados nesta revalidação.
- Nenhuma senha foi solicitada, lida ou alterada pelo agente nesta revalidação.
- O mínimo remoto de oito caracteres foi informado como salvo pelo titular;
  `npm test` valida a regra local, não a configuração remota de Auth.

## Registro inicial

- Projeto remoto confirmado como ACTIVE_HEALTHY.
- Oito tabelas existentes inspecionadas; esquema importado sem dados de usuários.
- Baseline reconstruído e migration original executados em PostgreSQL PGlite limpo.
- Testados: trigger de perfil, isolamento RLS, edição própria e bloqueio de
  alterações de papel/ativo pelo cidadão.
- Testados com SDK simulado: rejeição de sessão forjada, conta inativa e OTP
  inválido; nenhuma senha gravada nos caches do protótipo.
- Testados com DOM simulado: cadastro aguarda resposta do servidor, bloqueia
  cliques duplicados, apresenta falhas SMTP e permite nova tentativa.
- Testada recuperação com mensagem genérica e bloqueio de código inválido.
- No navegador: cadastro carregou e acesso sem sessão ao painel administrativo
  redirecionou para o login.
- Configuração remota conferida após salvar: confirmação obrigatória ativada,
  OTP de seis dígitos e validade de 300 segundos. Recuperação usa template com
  a variável {{ .Token }} em vez do link padrão.
- O teste real de cadastro para um destinatário fora do titular do Resend
  retornou SMTP 550 por falta de domínio verificado.
- A solicitação real de recuperação para o titular autorizado retornou HTTP 200
  no Supabase. Isso confirma aceitação da solicitação, não entrega na caixa de
  entrada. Código real e fluxo completo de troca de senha ainda não validados.
- A conta existente do responsável teve sua senha preservada.

Comando reproduzível: `npm test`. Os testes não enviam e-mails.
Para testar o envio real, com autorização do titular, defina
FIRE_FORCE_TEST_EMAIL e rode `node scripts/auth-smoke.mjs request`.
Para validar o código recebido, defina FIRE_FORCE_TEST_CODE e rode
`node scripts/auth-smoke.mjs verify`. O teste não altera senhas.

Pendência externa: verificar domínio/remetente no Resend ou configurar outro
SMTP autorizado antes de liberar cadastro por e-mail a todos os usuários.
As mudanças do frontend estão locais; não foram publicadas nem enviadas ao GitHub.
