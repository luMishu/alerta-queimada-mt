# Frontend integrado

O frontend é estático. Execute `npm ci` e `npm start` na raiz. Abra
`http://localhost:5500`. Cadastro, recuperação e administração usam a sessão
do Supabase. A verificação de cadastro e a recuperação usam código por e-mail.

## Supabase local

Com Docker em execução, rode `npm run supabase:start` para iniciar Auth,
Postgres, Storage e o capturador de e-mail. Use `npm run supabase:status`
para obter a URL, a chave publicável e o endereço do capturador. Para usar
esse backend, ajuste apenas a URL e a chave publicável em
`frontend/supabase-config.js` na cópia local. Preserve a chave de serviço no
servidor.

Aplique as migrations em um banco local novo ou use `npm run db:reset` se
quiser recriar um banco local descartável. O reset apaga registros locais.
Para servir a função de denúncias em desenvolvimento, use
`npx supabase functions serve denuncias --no-verify-jwt`. Essa função aceita
envio anônimo e valida no próprio handler o token apresentado por uma sessão
autenticada. Mantenha `REPORT_ALLOWED_ORIGINS` com as origens HTTP ou HTTPS
autorizadas. Configure SMTP para testes em um projeto remoto de homologação.
A publicação estática pode ser preparada com `node scripts/prepare-site.cjs`.

## Rotas e dados

| Serviço | Operação |
| --- | --- |
| Supabase Auth | Cadastro, login, logout, confirmação e recuperação por e-mail |
| Data API | Perfil próprio, denúncias da conta e histórico, protegidos por RLS |
| `POST /functions/v1/denuncias` | Envio multipart, com fotos, vídeos e até um áudio |
| `POST /rest/v1/rpc/vincular_envio_anonimo` | Vínculo autorizado com sessão cidadã e comprovante |
| `listar_ocorrencias`, `atualizar_status_ocorrencia` | Leitura e triagem por perfil e versão da ocorrência |
| `listar_usuarios_painel`, `editar_usuario_painel`, `logs_auditoria` | Gestão, distribuição territorial por município cadastrado e auditoria |
| Storage privado `denuncias` | Links assinados para quem tem acesso ao registro |

A migration `20261124003000_audio_e_vinculo_denuncias.sql` habilita áudio,
exige texto ou gravação e guarda apenas o hash do comprovante. O cidadão
precisa confirmar o vínculo no navegador da submissão. O comprovante dura até
sete dias enquanto a sessão da aba estiver disponível. O vínculo preserva a
ocorrência, os anexos e o histórico. O acompanhamento exige login.

A migration `20261124003100_validacao_geografica_ibge.sql` carrega o catálogo
IBGE, valida os pares município e UF e guarda o código validado. As denúncias
continuam restritas a Mato Grosso. A consulta de CEP usa ViaCEP e aceita
correção manual. Maps usa a chave pública do projeto, que deve ser restrita
aos domínios autorizados no Google Cloud. VLibras usa o serviço oficial.

## Validação

`npm test` reproduz as migrations em PGlite e testa o handler e as telas com
dependências simuladas. Para homologação com serviços externos, use um ambiente
de teste com Maps, ViaCEP, VLibras e SMTP acessíveis. Verifique navegador com
microfone, envio e reprodução de áudio, geolocalização, mapas e tela cheia
usando contas de cidadão, bombeiro e administrador. A validação simulada não
envia e-mails nem grava dados no Supabase remoto.

### Vínculo e avisos em homologação

Aplique também `20261125002000_aviso_protocolo_no_vinculo.sql`. Ela enfileira
uma confirmação após o vínculo para a conta com e-mail confirmado e avisos
ativados. A preferência pode ser alterada em **Minhas denúncias**. A confirmação
do vínculo não cria histórico duplicado e envios anteriores sem comprovante
persistido não podem ser vinculados retroativamente.

Atualize a Edge Function `denuncias` junto com o frontend. Versões antigas
podem aceitar o formulário sem persistir o comprovante. A versão atual só
oferece o vínculo após a resposta confirmar `vinculoDisponivel`.

Em homologação, mantenha a função `status-emails` e o executor da fila ativos.
Configure `RESEND_API_KEY`, `STATUS_EMAIL_FROM` (remetente verificado) e
`REPORT_PUBLIC_URL` no ambiente da função. O link do e-mail abre **Minhas
denúncias** e exige a sessão da conta. A ativação da preferência é confirmada
pelo banco e não indica que o provedor entregou a mensagem.

### Acompanhamento e mensagens da equipe

A migration `20261125003100_vinculo_por_comprovante_e_mensagem.sql` adiciona as
RPCs `vincular_envio_anonimo` e `enfileirar_mensagem_denuncia`. A primeira
recebe somente o comprovante secreto e a conta confirmada. O acompanhamento é
feito em **Minhas denúncias**, depois do login.

Nos detalhes da ocorrência, bombeiros e administradores podem enfileirar uma
mensagem pelo botão **Enviar mensagem por e-mail**. O servidor determina o
destinatário pela conta vinculada e pela preferência de avisos. O e-mail é
enviado pelo executor da fila existente. A mensagem entra no histórico e seu
envio à fila é registrado na auditoria. A fila aceita uma mensagem manual por
denúncia a cada cinco minutos, com reenvio idempotente da mesma solicitação.
