# Passo 6 — fluxo completo por perfil

Validação real concluída em 27/10/2026 (America/Sao_Paulo).

## Contas e limites do teste

- João permaneceu cidadão; conta técnica original permaneceu administradora.
- Criadas duas fixtures separadas: Cidadão QA Fire Force e Bombeiro QA Fire Force.
  Foram provisionadas administrativamente com identidade e senha aleatória para
  testar a Auth real. Isso não testa recebimento de confirmação em outros e-mails.
- A confirmação obrigatória dos cadastros normais foi mantida. As fixtures usam
  endereços `example.invalid`, confirmação administrativa e `notif_email=false`.
- Credenciais somente em `backend/fluxo-perfis-teste.local`, ignorado pelo Git.
  Nenhuma senha, JWT ou URL assinada foi gravada neste documento.

## Fluxo no navegador

1. Login cidadão QA pela tela; somente suas próprias denúncias foram listadas.
2. Envio autenticado de uma denúncia com a foto de exemplo `queimada1.jpg`.
   Protocolo: `QMD-2026-2FFFB3C2E2544B2BB1CD51317ADE5449`.
   ID: `138bc8af-6c38-40ba-8296-409083b60273`.
3. Registro apareceu em Minhas denúncias, com histórico e anexo privado.
   Tentativa de entrar no painel administrativo redirecionou para o login.
4. Logout cidadão pela interface. Login com conta exclusiva de bombeiro abriu
   o painel operacional, com a identificação BOMBEIRO.
5. Conclusão direta da ocorrência pendente foi bloqueada, sem alterar o banco.
   Fluxo permitido executado pelo bombeiro:
   recebida → em análise → em andamento → concluída.
   Histórico e auditoria registraram o ator correto em cada mudança.
6. Bombeiro gerou link autorizado do anexo e exportou a ocorrência concluída.
   CSV baixado e inspecionado: uma ocorrência, 16 campos operacionais e BOM UTF-8;
   nenhum contato, e-mail do denunciante ou descrição livre.
7. Acesso do bombeiro à administração foi bloqueado. Logout pela interface.
8. Login administrativo abriu ocorrências, usuários e auditoria. O administrador
   desativou somente as duas contas QA pelo painel, com registro em auditoria.

## Validação do servidor

- `npm test` passou, incluindo a migration de correção abaixo.
- `node scripts/test-profiles-live.mjs` passou com Auth, REST, RPCs e Storage reais:
  login dos três papéis, vínculo, histórico, isolamento de dados e campos por perfil,
  elevação de papel/reabertura indevida bloqueadas, versão antiga rejeitada,
  JPEG íntegro por SHA-256, anexo inacessível por visitante e por outro cidadão,
  consulta pública sem dados privados e JWT sem acesso após logout.
- `node scripts/test-profiles-live.mjs inactive` passou após a desativação:
  mesmo autenticadas na Auth, as fixtures não conseguem ler perfis, denúncias ou
  acessar a triagem. Sessões adicionais do teste foram encerradas.
- Banco conferido após a limpeza: QA inativas e sem sessões; denúncia QA concluída,
  versão 4, quatro entradas de histórico e um anexo, sem avisos por e-mail.
- Registro e foto mantidos para revisão, explicitamente marcados como teste sem
  ocorrência real. Nenhum registro de outro usuário foi alterado nesta etapa.

## Correção encontrada no teste real

Uma tentativa com versão antiga era bloqueada no banco, mas a chamada HTTP usando
SQLSTATE `40001` não entregou um conflito legível e expirou. A causa completa do
timeout não foi estabelecida. Esse código é traduzido como erro HTTP 500.

Migration `20261028012433_fix_operation_conflict_response.sql` publicada no Supabase:
mesma validação de sessão, papel, versão e bloqueio da linha, retornando `PT409`
(HTTP 409) para o conflito de versão. O frontend trata o conflito e preserva a nota.
O teste remoto passou exigindo HTTP 409 e `PT409`; a denúncia continuou na versão 4.
Timestamp local alinhado ao histórico remoto da migration após criação pela CLI.

Referência: [erros personalizados do PostgREST](https://docs.postgrest.org/en/stable/references/errors.html#raise-errors-with-http-status-codes).

## Pendências finais preservadas

Domínio/remetente para outros destinatários, ajuste do campo Condição de acesso,
revisão da documentação antiga, GitHub e hospedagem continuam em `PLANO.md`.
Não foram publicados arquivos do frontend nem enviados commits nesta etapa.

Advisor após a migration não trouxe novos avisos: as três tabelas privadas com
RLS sem políticas de cliente são intencionais, com acesso somente por serviço.
Permanece o aviso anterior de proteção contra senhas vazadas, a revisar conforme
o plano do projeto: [configuração de proteção de senhas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

Para reproduzir o teste remoto principal é necessário reativar explicitamente as
fixtures e manter a denúncia QA no estado esperado. O teste não as reativa sozinho.
