# Acesso administrativo do titular

Conta criada em 29/10/2026, com autorização explícita do titular para criação
direta no Supabase e confirmação administrativa sem código por e-mail.

- Login: `admin@fireforcemt.com.br`.
- Nome: Administrador Fire Force.
- ID: `1fff6046-9266-486c-ba07-6ffacc2d39f7`.
- Acesso local: `http://localhost:5500/login.html`.
- Painel: `http://localhost:5500/painel-admin.html`, seção Usuários.
- Senha somente em `backend/admin-acesso.local`, ignorado pelo Git. Não copiar
  esse arquivo para documentação pública, commits, frontend ou artefatos.

## Provisionamento e validação

Auth e identidade de e-mail criadas em uma transação, com senha aleatória
armazenada como bcrypt. Perfil criado pelo trigger existente. Cargo de
administrador concedido pela RPC `editar_usuario_painel` usando a conta técnica
administradora existente; alteração registrada na auditoria, perfil e
`app_metadata` sincronizados, sessões antigas revogadas pela rotina.

Login real validado com a senha salva, e-mail administrativamente confirmado,
perfil ativo e cargo administrador na Auth. Consulta de usuários e chamada de
edição com os mesmos dados da própria conta passaram. Sessões dos testes por
script encerradas. Conta João da Silva preservada como cidadão.

Esse endereço é um identificador de login; ainda não foi contratada/configurada
caixa de entrada para `admin@fireforcemt.com.br`. Portanto a recuperação de senha
por e-mail desse administrador depende de configurar recebimento ou vincular
um endereço acessível pelo titular. O envio transacional do sistema continua
usando `nao-responda@avisos.fireforcemt.com.br`.
