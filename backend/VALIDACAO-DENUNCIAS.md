# Denúncias — integração de 26/10/2026

## Implementação publicada

- Migration `20261026231715_integrate_report_submission.sql` aplicada no projeto
  `gzvkfxjrvxioclgxrldq`; Edge Function `denuncias` publicada e ativa.
- Frontend local conectado: `denuncia.html`, `minhas-denuncias.html`, `consulta.html`.
  Os registros antigos de demonstração em localStorage não são importados.
- Envio anônimo ou vinculado à conta. Para vincular, a função valida o JWT com
  Auth, confirma a sessão existente e o perfil ativo, e repete a checagem no commit.
- Protocolos QMD com sufixo aleatório de 128 bits gerados no PostgreSQL.
- A chave UUID de envio torna uma repetição idempotente. Dados continuam no
  formulário em caso de falha; nenhum sucesso é gravado só no navegador.
- Anexos privados: até cinco, 25 MB por arquivo e 50 MB total; JPG, PNG, WEBP,
  MP4 e MOV, com conferência inicial de assinatura no servidor. Isso não constitui
  varredura antivírus ou remoção de EXIF.
- Anexos são carregados antes do registro; registro, metadados e histórico inicial
  entram na mesma transação. Falhas confirmadas limpam os arquivos temporários.
  Uma falha de rede com resultado de commit desconhecido preserva os objetos;
  isso evita apagar anexos válidos, mas pode exigir limpeza de órfãos depois.
- Minhas denúncias usa SELECT protegido por RLS, filtros e atualização a cada
  minuto. Links de anexos autorizados expiram após 60 segundos.
- Consulta pública devolve status, tipo, gravidade, município e datas do histórico;
  não devolve identidade, contato, descrição livre, observações internas,
  localização exata ou anexos. Quem possui o protocolo pode consultar esses dados.
- Escrita direta de denúncias pelo navegador revogada; RPCs de serviço só podem
  ser executadas por service_role. A função privilegiada de validação de sessão
  fica em private, com search_path vazio e execução exclusiva do serviço.

## Limites e operação

- Envio: 10 tentativas/hora por endereço de origem e por conta, 500/hora global.
- Consulta: 30/minuto por origem e 500/minuto global. Contadores persistidos no
  PostgreSQL, com incremento atômico; não dependem do localStorage.
- Hash de origem usa segredo do servidor; limite global mantém uma barreira
  adicional caso cabeçalhos de proxy variem. Não equivale a proteção completa
  contra abuso distribuído. CAPTCHA fica para uma implantação pública posterior.
- CORS aceita localhost e 127.0.0.1 na porta 5500. Ao hospedar o frontend,
  configure `REPORT_ALLOWED_ORIGINS` com a origem HTTPS autorizada.
- Bucket `denuncias` privado; upload só pelo serviço e leitura RLS para titular
  ou equipe autorizada. Denúncia anônima não é listada para o denunciante logado.
- `private.limites_denuncias` tem RLS sem políticas de cliente de propósito:
  somente service_role acessa. O advisor informa isso como INFO. O aviso anterior
  sobre proteção contra senhas vazadas continua dependente do plano contratado.

## Validação

- `npm test`: PostgreSQL PGlite com todas as migrations, RLS entre dois usuários,
  isolamento de anexos, revogação de sessão, idempotência e redução de dados na
  consulta; handler com uploads simulados e formulário real em jsdom.
- Teste remoto `node scripts/reports-smoke.mjs submit`: uma denúncia técnica sem
  anexos criada, reenvio retornou o mesmo id/protocolo e consulta pública passou.
- Consulta real também conferida na tela local conectada ao Supabase.
- Registro técnico remoto removido após a conferência; consulta confirmou zero
  registros restantes para o id de teste. Auditoria da operação foi preservada.
- Revalidação real autenticada realizada em 26/10/2026 com uma conta técnica
  separada, perfil cidadão e senha aleatória. A conta foi provisionada e confirmada
  administrativamente, sem alterar a confirmação exigida dos cadastros normais;
  esse provisionamento não testa entrega de e-mail para outro destinatário.
- Login pela tela, envio com foto `imagens/queimada1.jpg` (3.869.959 bytes),
  listagem em Minhas denúncias e histórico confirmados no navegador. Link do
  anexo foi aberto e a imagem JPEG de 3216 × 2136 apareceu no navegador.
- `scripts/test-citizen-live.mjs` passou com Auth/REST/Storage reais: JPEG baixado
  por link autorizado tem o mesmo SHA-256 da imagem original; visitante não pode
  gerar o link nem acessar o objeto por URL pública; cidadão não acessa triagem.
- Logout da sessão adicional de teste revogou acesso aos dados mesmo com o JWT
  antigo. O script não imprime senha, token nem URL assinada.
- Logout pela interface também concluído após a conferência; consulta remota
  confirmou zero sessões ativas para a conta técnica.
- Protocolo técnico: `QMD-2026-BB92EDF022364EAB9A555206EAD2BDF6`. Registro
  arquivado com observação de teste; conta e anexo mantidos para revisão.
- Credenciais técnicas locais em `backend/cidadao-teste.local`, ignorado pelo Git.
- Os painéis operacionais/admin foram integrados na etapa seguinte. Consulte
  `VALIDACAO-PAINEIS.md` para permissões, auditoria e validação da triagem.
- Envio de e-mails a outros destinatários fica para o final, conforme combinado.

Comandos: `npm test`, `npm run test:reports`. O modo remoto `submit` deixa um
registro técnico e requer sua limpeza explícita após a verificação.
