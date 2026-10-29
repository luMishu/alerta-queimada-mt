# Revisão para publicação — 29/10/2026

Escopo: ajuste do formulário e conferência das configurações atuais. O site
ainda não tem hospedagem pública configurada; esta revisão não declara que
ele já está publicado ou pronto para receber tráfego irrestrito.

## Correções aplicadas

- Condição de acesso permanece opcional. Sem preenchimento, formulário e
  servidor aceitam `null`; valor ausente ou vazio também é normalizado para
  `null`. Escolhas fora da lista continuam sendo rejeitadas.
- O formulário mostra “Não informado” e explica que o envio pode continuar.
- Gravidade estimada já era exigida pela validação e agora aparece com `*`,
  sem o rótulo contraditório de opcional. As regras existentes foram mantidas.
- Edge Function `denuncias` publicada como versão 5, mantendo a possibilidade
  de envio anônimo e a validação de identidade/sessão para envios vinculados.
- Corrigida a limpeza de uploads: erro/timeout da gravação não autoriza apagar
  anexos, mesmo que uma leitura imediata não encontre o registro. A transação
  pode estar em andamento. Falha anterior à tentativa de gravar permite limpar
  os uploads; a resposta perdida após commit preserva a foto referenciada.
- Site URL remoto da Auth corrigido de `http://localhost:3000` para
  `http://localhost:5500`; persistência conferida após recarregar o painel.

## Configurações verificadas no remoto

| Item | Resultado |
| --- | --- |
| Confirmação de e-mail | Obrigatória |
| Senha mínima | 8 caracteres |
| Código por e-mail | 6 dígitos, validade de 300 segundos |
| Troca segura de e-mail e senha | Habilitadas |
| Vinculação manual / sign-in anônimo da Auth | Desabilitados; denúncia anônima usa a Edge Function |
| Limites da Auth | 30 e-mails/h no projeto; intervalo de 60 s por usuário; 30 verificações e 30 tentativas de cadastro/login por 5 min por IP |
| RLS das tabelas públicas | Nenhuma tabela pública sem RLS na consulta |
| Funções públicas executáveis por `anon` | Nenhuma na consulta de privilégios |
| Bucket de denúncias | Privado; 25 MB/arquivo e MIME types restritos |
| Arquivos no handler | Até 5 arquivos, 50 MB no total e assinatura conferida |
| Função de denúncias / CORS | Somente localhost/127.0.0.1:5500 no estado atual; origem desconhecida recebeu HTTP 403 |
| Função de avisos | Gateway com JWT e chave privada adicional do executor |
| Cron dos avisos | Ativo, a cada minuto; zero avisos em estado `falhou` na consulta |

O endpoint de denúncias aceita chamadas sem Origin, pois pode ser usado fora
do navegador. CORS não substitui autenticação, autorização ou proteção contra
abuso; limites globais e por origem/conta continuam no servidor.

Os três avisos informativos de RLS sem policy são de tabelas privadas, sem
acesso para visitante/usuário autenticado. O bloqueio é intencional.

## Pontos para a etapa de hospedagem

1. Escolher a hospedagem estática, publicando somente `frontend/`. Credenciais,
   arquivos `*.local`, `.env`, documentação e ferramentas administrativas não
   devem fazer parte da pasta pública.
2. Configurar DNS do site, certificado HTTPS e endereço canônico. Preservar os
   registros existentes de `avisos.fireforcemt.com.br`.
3. Somente após a URL HTTPS estar funcionando, atualizar Site URL remoto da
   Auth. Usar endereços de redirecionamento exatos quando necessários. O fluxo
   atual usa códigos digitados; não habilitar provedores OAuth nem redirects
   abrangentes sem necessidade.
4. Salvar `REPORT_ALLOWED_ORIGINS` com as origens HTTPS efetivamente usadas
   (separadas por vírgula, sem caminhos e sem `*`) e `REPORT_PUBLIC_URL` com o
   endereço canônico. Hoje permanecem no modo de teste local / link público
   ausente para não apontar usuários a um site ainda inexistente.
5. Aplicar os cabeçalhos de segurança e cache suportados pela hospedagem,
   conferindo compatibilidade com os recursos de mapa, ícones e fontes.
   Restringir a chave pública do Maps aos domínios e APIs necessários.
6. Revisar prevenção de abuso/CAPTCHA antes da abertura ampla. CAPTCHA de Auth
   sozinho não protege o endpoint de denúncia anônima. Confirmar as cotas
   separadas de SMTP/Auth e de envio Resend antes de testes de carga.
7. Configurar recebimento ou endereço acessível para recuperação do login
   administrativo. `admin@fireforcemt.com.br` ainda não possui caixa postal.
8. Validar backup/restauração e repetir os fluxos reais no endereço público.
9. Definir rotina de conciliação de uploads órfãos. Nos casos de gravação com
   resultado incerto, arquivos são preservados para evitar perda; podem ocupar
   armazenamento até uma revisão posterior. Não há limpeza automática desses
   casos nesta entrega.

Proteção contra senhas vazadas: o painel confirmou plano Free e opção
disponível somente a partir do Pro. O aviso permanece; não foi contratado um
plano pago nem alterada a exigência de oito caracteres. Documentação:
[Password security](https://supabase.com/docs/guides/auth/password-security).

Configuração de URLs:
[Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls).

## Validação realizada

- `npm test`: migrations, RLS, Auth, denúncias, anexos, painéis e avisos passaram.
- Regressão específica: acesso omitido, vazio e nulo aceitos; todas as escolhas
  válidas preservadas; escolhas inválidas rejeitadas; envio real do formulário
  em DOM simulado passa pela validação sem acesso e preserva dados em falha.
- API remota publicada: acesso nulo aceito em replay idempotente da denúncia
  técnica existente. Mesmo ID/protocolo retornados e status/versão preservados;
  nenhuma denúncia nova foi criada nem aviso extra gerado por esse teste.
- Falhas simuladas de upload parcial, resposta da RPC e confirmação do banco
  verificaram que o tratamento não apaga anexos de gravação incerta.
- Painel remoto e formulário conferidos no navegador. Senhas, códigos e chaves
  privadas não constam deste relatório.
