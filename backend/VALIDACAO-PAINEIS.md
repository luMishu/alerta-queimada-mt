# Painéis de operação e administração — 26/10/2026

- Migration `20261026234022_integrate_operations_panels.sql` aplicada no Supabase.
- Painel do bombeiro: listagem, filtros, mapa, detalhes, anexos privados e
  atualização de status usando dados reais do banco; atualização manual e a cada
  minuto. Nenhum registro demonstrativo é gerado quando a lista está vazia.
- Painel administrativo: ocorrências, gráficos, anexos e atualizações de status;
  lista real de usuários, edição de nome/perfil/situação e auditoria do banco.
- CSV e prévia consultam as ocorrências no servidor. O acesso é revalidado
  antes de cada download, com proteção existente contra fórmulas em células.
- E-mail de login é somente leitura no painel: alterações não devem contornar
  a confirmação de identidade. Nenhuma senha é lida, gravada ou alterada.

## Permissões e consistência

- Funções públicas são invocadoras; as implementações privilegiadas ficam em
  `private`, com search_path vazio, checagem de auth.uid(), sessão real, perfil
  ativo e papel assinado compatível com o papel atual do banco.
- Cidadão não lista a triagem e não altera status ou perfis de acesso.
- Operador recebe uma projeção sem contato nem e-mail do denunciante. Sua
  leitura direta das tabelas não permite obter os dados completos de terceiros.
  Descrição livre e localização são necessárias ao atendimento; texto fornecido
  pelo usuário pode conter informações pessoais e não passa por anonimização.
- Administrador pode consultar contatos e gerir usuários. Não pode remover o
  próprio acesso administrativo; uma trava transacional protege as alterações
  de perfis e a preservação de pelo menos um administrador ativo.
- Alterações de papel sincronizam `perfis.papel` e `auth.users.raw_app_meta_data`.
  Alterações de papel ou de situação revogam as sessões do usuário afetado.
- Mudança de status bloqueia a linha e confere `versao`, impedindo sobrescrita
  silenciosa. Histórico e auditoria entram na mesma transação, com autor e nota.
- Fluxo do operador: recebida → em análise → em andamento/concluída; pode
  rejeitar com justificativa. Reabrir ou retroceder exige administrador.
  Rejeição e reabertura exigem justificativa de pelo menos 10 caracteres.
- Observações têm até 1.000 caracteres. Consulta pública continua sem notas,
  contato, descrição livre, endereço exato ou anexos.

## Validação e acesso inicial

- `npm test` passou: migrations, matriz de permissões, concorrência por versão,
  histórico com autor, privacidade do operador, gestão administrativa e revogação.
- Testes jsdom usam o HTML/JS dos dois painéis: carregamento real pelo cliente,
  clique duplicado, preservação de observação em conflito, edição administrativa
  e exportação; cache local forjado não cria acesso administrativo.
- `scripts/test-operations-remote.sql` passou no Supabase com fixtures sintéticas
  dentro de uma transação finalizada em ROLLBACK. Nenhum usuário, sessão ou
  denúncia dessa verificação é mantido. Não é um teste de login pela Auth API.
- João da Silva foi promovido a administrador a pedido do titular. Perfil e
  app_metadata remotos conferidos; sessões antigas revogadas. É necessário
  entrar novamente pelo login para receber um JWT com o novo papel.
- Abertura de mídia real e envio autenticado foram validados com uma conta técnica
  cidadã separada; veja `VALIDACAO-DENUNCIAS.md`. Teste visual final do painel
  administrativo com a conta do titular continua separado; sua senha foi preservada.
- Advisor continua com a informação intencional de RLS sem políticas de cliente
  em `private.limites_denuncias` e com o aviso anterior de proteção contra senhas
  vazadas, dependente de plano. Nenhum novo aviso de segurança foi acrescentado.
- A liberação de e-mails para outros destinatários fica para o final.

Comandos: `npm test`, `npm run test:operations`.
