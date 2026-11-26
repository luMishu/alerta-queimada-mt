# Preparação da publicação — 29/10/2026

## Resultado

- O frontend foi empacotado separadamente do backend, ferramentas administrativas e credenciais.
- Executar `node scripts/prepare-site.cjs` na raiz do repositório gera uma pasta nova em `dist/fire-force-<data>/` com 48 arquivos do frontend e `_headers`.
- O pacote usa `index.html` na raiz e mantém HTML/CSS/JS e imagens existentes, sem precisar de compilação.
- O site ainda não foi hospedado. O domínio continua reservado ao projeto, com o subdomínio de e-mails já ativo.

## Como publicar o pacote

1. Criar/selecionar uma hospedagem estática com HTTPS e suporte a domínio próprio.
2. Usar apenas o conteúdo da pasta gerada em `dist/` como diretório público. Não publicar a raiz do repositório.
3. Não configurar fallback de SPA: o projeto tem páginas HTML próprias, como `login.html`, `denuncia.html` e `consulta.html`.
4. Conferir a URL HTTPS provisória da hospedagem antes de mexer no domínio.
5. Configurar `fireforcemt.com.br` no provedor e copiar os registros DNS que ele fornecer para o Registro.br. Preservar os registros de `avisos.fireforcemt.com.br`.
6. Aguardar certificado e resolução DNS. Definir o endereço canônico e redirecionamento de `www` se ele for usado.
7. Salvar `REPORT_ALLOWED_ORIGINS` nas Edge Functions com a origem HTTPS real, sem caminho ou `*`; usar vírgula se precisar manter outras origens autorizadas.
8. Salvar `REPORT_PUBLIC_URL` com o endereço HTTPS canônico.
9. Atualizar Site URL e redirecionamentos necessários no Supabase Auth.
10. Validar cadastro/código, login, recuperação, denúncia anônima e vinculada, protocolo inicial por e-mail, status, anexo privado, consulta pública e os dois painéis.

O arquivo `_headers` inclui proteção contra interpretação de MIME, incorporação em iframe e uma política de referência. Confirmar se a hospedagem lê esse formato; caso contrário, aplicar os mesmos cabeçalhos pelo painel/configuração dela. Ainda é necessário validar recursos externos, Maps e os demais pontos de `REVISAO-PRODUCAO.md` no endereço publicado.

## Protocolo inicial por e-mail

A implementação que havia ficado interrompida foi concluída nesta sessão:

- Migration `20261029231414_add_initial_protocol_email.sql` aplicada no Supabase.
- Edge Function `status-emails` versão 4 publicada, mantendo JWT e chave privada adicional.
- Registro inicial elegível enfileira um e-mail do tipo `protocolo`.
- Destinatário vem da conta confirmada e ativa com `notif_email=true`. Contato livre e denúncia anônima não recebem esse e-mail.
- Índice único por denúncia impede duplicação do protocolo inicial; a idempotência do provedor permanece inalterada.
- Assunto/texto distinguem confirmação inicial de atualização posterior.
- Nenhum envio retroativo em massa ou reenvio de denúncia antiga foi executado.
- A fila é processada pelo Cron existente, a cada minuto; o envio não é necessariamente instantâneo.

### Verificação

- `npm test` passou: migrations, permissões, Auth, denúncias, painéis, fila e templates.
- Regressão da fila: conta inativa, confirmação ausente e preferência desligada não enfileiram; repetição do registro inicial gera somente um aviso.
- Verificação no banco remoto em transação revertida confirmou enfileiramento único e ausência de permissão pública no trigger. Nenhum e-mail real foi gerado por essa verificação.
- Recebimento de um novo e-mail inicial na caixa de entrada ainda deve ser conferido num envio autorizado após a alteração. Não foi declarado como validado nesta sessão.
- O advisor anterior mantém o aviso já documentado de proteção contra senhas vazadas e três informações de RLS privado sem políticas de cliente.

## Estado do versionamento

As alterações desta sessão ainda estão locais, sem commit/push. O banco remoto e a função já receberam a atualização do protocolo inicial; revisar e versionar migration, template, testes e script de preparação juntos. O ZIP de publicação é saída gerada e não precisa ser versionado.
