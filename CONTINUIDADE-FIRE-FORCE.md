# Fire Force — histórico e guia para dar continuidade

> **Documento histórico (até 29/10/2026).** Partes dele já não valem: em 26/11/2026 a
> **consulta pública por protocolo foi removida** (pedido do professor), o login passou para
> `entrar.html` (o `login.html` só redireciona) e os estilos foram para `frontend/css/`.
> O estado atual está no [`README.md`](README.md), em [`backend/README.md`](backend/README.md) e
> na pasta [`contexto-conversa/`](contexto-conversa/README.md).

Atualizado em **29/10/2026**, horário de Brasília.

Este documento reúne o histórico do projeto e as validações até 29/10/2026. Domínio, remetentes, segundo destinatário e acesso administrativo foram verificados nessa data. Esta entrega reúne o código atualizado para versionamento no GitHub. Não contém senhas ou chaves privadas.

## 1. Onde está o projeto

- Pasta principal do trabalho: `C:\Users\luizf\Downloads\Nova pasta`.
- **Raiz real do repositório:** `C:\Users\luizf\Downloads\Nova pasta\Nova pasta`.
- GitHub: https://github.com/luMishu/fire-force
- Remoto Git `origin`: `https://github.com/luMishu/fire-force.git`.
- Projeto Supabase: `gzvkfxjrvxioclgxrldq`.
- Painel Supabase: https://supabase.com/dashboard/project/gzvkfxjrvxioclgxrldq
- URL da API: `https://gzvkfxjrvxioclgxrldq.supabase.co`.
- Domínio comprado: `fireforcemt.com.br`.
- DNS: Registro.br, https://registro.br/
- Subdomínio para envio de e-mails: `avisos.fireforcemt.com.br`.
- Domínio no Resend: https://resend.com/domains/721ce40c-bc28-4498-a39b-cd36baf3c9b1
- Endereço local do sistema: http://127.0.0.1:5500

O projeto é uma aplicação web para registrar, consultar e acompanhar denúncias de queimadas. O nome do repositório é Fire Force; os e-mails usam a identificação Alerta Queimada.

## 2. Como as partes se conectam

| Parte | Função no projeto |
| --- | --- |
| Frontend HTML/CSS/JavaScript | Telas de cadastro, login, denúncia, consulta e painéis |
| Supabase Auth | Contas, login, confirmação, recuperação e sessões |
| PostgreSQL no Supabase | Perfis, denúncias, protocolos, histórico, auditoria e permissões |
| Supabase Storage | Fotos e vídeos em bucket privado |
| Edge Function `denuncias` | Recebe denúncias, trata anexos e oferece consulta pública reduzida |
| Edge Function `status-emails` | Processa a fila de avisos de mudança de status |
| Cron e Vault | Agendamento do executor e guarda do segredo de execução |
| Resend SMTP | Envia os códigos de autenticação solicitados pelo Supabase Auth |
| Resend API | Envia os avisos de status processados pela Edge Function |
| Registro.br/DNS | Autoriza e identifica o domínio usado nos e-mails; futuramente poderá apontar o site |
| GitHub | Versionamento e colaboração da equipe |
| Hospedagem do frontend | Ainda precisa ser configurada e validada |

Fluxo de cadastro: navegador → Supabase Auth → SMTP Resend → caixa de entrada.

Fluxo de aviso: alteração de status → histórico no banco → fila privada → Cron → `status-emails` → API Resend → caixa de entrada.

Comprar o domínio não publica automaticamente o site nem cria uma caixa postal. O remetente `nao-responda@avisos.fireforcemt.com.br` é destinado ao envio; recebimento de mensagens não foi configurado.

## 3. Histórico do que fizemos

### Organização inicial e GitHub

- Estrutura separada em `frontend/`, `backend/` e `supabase/`.
- Repositório Git inicializado e remoto GitHub configurado.
- Orientação de colaboração por branches, commits e Pull Requests registrada no README.
- `.gitignore` preparado para excluir `.env`, arquivos `*.local`, dependências e estado temporário do Supabase.
- Existem commits anteriores no GitHub. Na inspeção local de 28/10, o último commit local listado foi `d4376c7` (`Add files via upload`). Isso não confirma o estado atual do remoto.
- Em 29/10, o titular autorizou o envio do código atualizado ao GitHub. As integrações, migrations, testes e documentação foram reunidos nesta revisão. Ter código no GitHub não publica automaticamente o frontend.

### Passo 1 — Supabase e estrutura do banco

- Projeto Supabase reativado em 24/10/2026.
- Região registrada: `us-east-2`; PostgreSQL 17.
- Estrutura existente inspecionada e recuperada para migrations locais.
- Baseline reconstruído dos catálogos, incluindo tabelas, constraints, índices, funções, triggers, grants e RLS.
- Migration original recuperada do histórico remoto.
- Snapshot estrutural salvo em `backend/schema-remote.snapshot.json`, sem dados de usuários e sem credenciais.
- Baseline marcado como aplicado no histórico remoto sem reexecutar a criação das estruturas existentes.
- Replay das migrations validado em banco limpo com PGlite.

### Passo 2 — Autenticação

- SDK oficial Supabase JS 2.118.0 incluído localmente em `frontend/vendor/`.
- Cliente centralizado em `frontend/auth-client.js`.
- Cadastro com e-mail/senha, perfil automático por trigger e confirmação obrigatória.
- Código de seis dígitos, validade de 300 segundos e reenvio com intervalo de 60 segundos, sujeito também aos limites do servidor.
- Senha mínima de oito caracteres.
- Login validado no servidor, leitura do próprio perfil e proteção das páginas.
- Recuperação por código do tipo `recovery` e fluxo de troca de senha implementados.
- Logout global e limpeza do cache visual.
- Templates com `{{ .Token }}` preparados em `supabase/templates/`.
- Recuperação real: código entregue ao titular e validado; a revalidação de 26/10 preservou sua senha e não comprovou troca efetiva de senha.
- Antes do domínio próprio, envio para outro destinatário falhou com SMTP 550 pela restrição do remetente de testes Resend.

### Passo 3 — Perfis e permissões

- Papéis internos: `cidadao`, `operador` e `administrador`.
- Na interface correspondem a cidadão, bombeiro e administrador.
- Autorização usa papel confiável em `app_metadata`, confrontado com banco e sessão ativa.
- Cache local não concede privilégios. Cadastro público sempre cria cidadão.
- RLS, grants e funções no servidor limitam dados e ações conforme o perfil.
- Alteração de papel ou desativação revoga sessões.
- Administração protege o próprio acesso e a existência de pelo menos um administrador ativo.
- **Estado final registrado:** João da Silva é cidadão; a conta técnica original e a conta separada `admin@fireforcemt.com.br` são administradoras. A criação direta foi autorizada pelo titular; login e gestão de usuários foram validados. Credencial somente em arquivo local ignorado; veja `backend/ACESSO-ADMIN.md`.
- Um documento antigo registra promoção anterior do João. Ela foi revertida depois; considerar o estado final acima e os registros de 27/10.

### Passo 4 — Denúncias e acompanhamento

- Envio anônimo ou autenticado conectado ao Supabase.
- Protocolo `QMD` gerado no banco, com sufixo aleatório de 128 bits.
- Idempotência por UUID evita duplicação quando o mesmo envio é repetido.
- Registro, metadados e histórico inicial gravados em transação.
- Minhas denúncias mostra os registros do titular e atualiza a cada minuto.
- Consulta pública por protocolo retorna dados reduzidos de status e histórico.
- Consulta pública não entrega identidade, contato, descrição livre, notas internas, localização exata ou anexos.
- Escrita direta pelo navegador bloqueada; envio passa pela função autorizada.
- Limites registrados: envio de 10 tentativas/hora por origem e conta, 500/hora global; consulta de 30/minuto por origem e 500/minuto global.
- Limites persistidos no banco; CAPTCHA para liberação pública ainda é um ponto de revisão.

### Passo 5 — Anexos, painéis e relatórios

- Bucket `denuncias` privado.
- Até cinco anexos, 25 MB por arquivo e 50 MB no total; JPG, PNG, WEBP, MP4 e MOV.
- Conferência inicial de assinatura no servidor; não equivale a antivírus ou remoção de EXIF.
- Links assinados duram 60 segundos; interface retira o link em 55 segundos e permite renovação.
- Painel do bombeiro integrado com lista, filtros, mapa, histórico, anexos e triagem.
- Painel administrativo integrado com ocorrências, usuários, auditoria e gráficos.
- Mudanças de status registram autor e observação, com bloqueio de linha e controle de versão.
- Rejeição e reabertura exigem justificativa; reabertura/retrocesso dependem de administrador.
- Mapas usam coordenadas reais; registros sem coordenadas permanecem na lista.
- CSV consulta o servidor novamente antes do download, usa UTF-8 com BOM, separador `;`, escape e proteção contra fórmulas.
- Exportação operacional limitada a 16 campos, sem contato, e-mail, anonimato ou descrição livre.
- A triagem pode conter descrição e localização necessárias ao atendimento; isso não significa que todo texto livre esteja anonimizado.

### Avisos de status por e-mail — 27/10

- Chave Resend chamada `Fire Force notificações`, com permissão de envio, criada e salva como `RESEND_API_KEY` nas Edge Functions.
- Senha SMTP da Auth e chave da Edge Function são configurações separadas.
- Trigger enfileira mudanças reais de status de denúncias vinculadas a conta ativa, confirmada e com `notif_email=true`.
- Denúncia anônima, registro inicial e nota sem mudança de status não geram aviso.
- Destinatário vem da conta proprietária confirmada, nunca de contato digitado livremente.
- Fila privada com reserva exclusiva, até cinco tentativas, espera progressiva e idempotência no Resend.
- Executor agendado a cada minuto; exige JWT no gateway e segredo próprio em `x-notification-key`.
- Segredo do executor no Vault; hash na configuração. JWT público sozinho não autoriza disparo.
- Corpo contém protocolo e status, sem descrição, mídia, endereço exato ou notas internas.
- Entrega real confirmada pelo Resend com eventos Sent e Delivered em 27/10, às 20h33, para o endereço autorizado do titular.
- Protocolo usado: `QMD-2026-9F21FF0F834843AA9A5A402C0F4714A7`, mantido Em análise para revisão.
- Sem `REPORT_PUBLIC_URL` HTTPS, o aviso orienta abrir Minhas denúncias sem inserir link localhost.

### Passo 6 — Teste completo dos três perfis

- Testes reais de navegador, Auth, API, RPC e Storage realizados em 27/10.
- Criadas fixtures separadas de cidadão QA e bombeiro QA, com e-mails `.invalid`, confirmação administrativa e notificações desligadas.
- Isso testou acesso real por papel, mas não entrega de códigos a outros destinatários.
- Cidadão enviou denúncia com foto, consultou histórico/anexo e foi bloqueado no painel administrativo.
- Bombeiro fez o fluxo recebida → em análise → em andamento → concluída, acessou anexo e exportou CSV.
- Permissões indevidas, elevação de papel, reabertura e acesso entre cidadãos foram bloqueados.
- Integridade JPEG validada por SHA-256; visitante e outro cidadão não acessaram o anexo.
- Administrador desativou as duas contas QA; sessões encerradas e perda de acesso confirmada.
- Denúncia QA e foto mantidas para revisão, marcadas como teste sem ocorrência real.
- Conflito de versão corrigido para resposta HTTP 409 (`PT409`), com migration publicada e teste remoto aprovado.

### Domínio e DNS — 28/10

- Domínio `fireforcemt.com.br` comprado no Registro.br.
- Modo avançado DNS ativado.
- Subdomínio `avisos.fireforcemt.com.br` criado no Resend, região São Paulo.
- Quatro registros DNS salvos; persistência conferida ao reabrir o editor, por volta de 21h47.
- Verificação solicitada no Resend; último estado registrado: **Pending**.
- Consultas públicas ainda não encontravam os registros novos; Registro.br indicava domínio em transição.
- Novo remetente preparado, mas **não ativado** no SMTP nem em `STATUS_EMAIL_FROM`.
- Nenhum e-mail enviado ao segundo destinatário nessa execução.

### Domínio e administração concluídos — 29/10

- Domínio verificado e DNS resolvendo publicamente.
- Remetentes salvos no SMTP e em `STATUS_EMAIL_FROM`; chaves existentes preservadas.
- Cadastro confirmado no segundo inbox; login cidadão, denúncia vinculada e histórico validados.
- Recuperação entregue e código validado, com sessão encerrada e senha preservada. O teste não definiu nova senha.
- Aviso de status entregue ao segundo inbox com domínio próprio e sem dados privados da ocorrência.
- Conta administrativa separada criada e testada, sem alterar o papel do João.
- `npm test` passou novamente na preparação do envio ao GitHub em 29/10.

## 4. DNS que já foi salvo

Nomes relativos à zona `fireforcemt.com.br`. Não recriar registros duplicados.

| Tipo | Nome | Valor |
| --- | --- | --- |
| TXT | `resend._domainkey.avisos` | Chave pública DKIM registrada no documento de domínio |
| CNAME | `rsend.avisos` | `rsend-sae1.forge.rmta.net` |
| CNAME | `send.avisos` | `send.forge.rmta.net` |
| TXT | `_dmarc.avisos` | `v=DMARC1; p=none;` |

A chave DKIM completa está em [VALIDACAO-DOMINIO-EMAIL.md](backend/VALIDACAO-DOMINIO-EMAIL.md). Ela é pública. Comparar os valores com o painel desse domínio no Resend antes de corrigir qualquer entrada.

Os registros autorizam o provedor e permitem verificar a identidade/assinatura dos envios. A política DMARC inicial é de monitoramento (`p=none`). O prazo de cerca de duas horas exibido no Registro.br dizia respeito à transição/delegação, não era garantia de entrega de e-mail.

## 5. Ponto exato em que paramos

**As seis etapas funcionais estão concluídas nos registros de validação. E-mails também foram liberados e validados. A liberação pública ainda depende dos ajustes finais e hospedagem HTTPS.**

| Item | Último estado conhecido |
| --- | --- |
| Banco, Auth, Storage e funções | Integrados/publicados conforme as validações |
| Frontend integrado | Arquivos locais, ainda sem publicação desta entrega |
| Domínio e DNS de e-mail | Registros salvos e resolução pública validada |
| Resend com domínio próprio | Verified |
| Remetente definitivo | Ativado no SMTP e em STATUS_EMAIL_FROM |
| E-mails a outros destinatários | Cadastro, recuperação e aviso validados no segundo inbox |
| GitHub | Código consolidado nesta revisão por solicitação do titular |
| Administração do titular | Conta separada criada; login e gestão de usuários validados |
| Site público com domínio e HTTPS | Pendente |
| Condição de acesso | Opcional corrigido no formulário e na Edge Function v5; teste remoto idempotente aprovado |
| Proteção contra senhas vazadas | Revisada: recurso exige Pro; plano atual Free |
| Documentação antiga | README atualizado; validações anteriores permanecem como histórico |

## 6. Referência das etapas e próximos passos

As etapas A, B e C foram concluídas em 29/10. Servem como referência para novos ambientes; não recriar contas ou reenviar códigos no projeto atual sem necessidade. O trabalho pendente está em D e F.

### A. Verificação do domínio — concluída

1. Entrar no Registro.br e abrir a zona de `fireforcemt.com.br`.
2. Conferir os quatro registros da seção anterior e eventual transição do DNS.
3. Abrir o domínio no Resend e conferir o resultado da verificação.
4. Se ainda estiver Pending, verificar resolução pública e nomes/valores com o painel; não trocar entradas por exemplos genéricos.
5. Prosseguir quando o Resend confirmar **Verified** e os registros necessários ao envio estiverem validados.

Opcionalmente, conferir a resolução pelo PowerShell:

```powershell
Resolve-DnsName -Name resend._domainkey.avisos.fireforcemt.com.br -Type TXT -Server 1.1.1.1
Resolve-DnsName -Name rsend.avisos.fireforcemt.com.br -Type CNAME -Server 1.1.1.1
Resolve-DnsName -Name send.avisos.fireforcemt.com.br -Type CNAME -Server 1.1.1.1
Resolve-DnsName -Name _dmarc.avisos.fireforcemt.com.br -Type TXT -Server 1.1.1.1
```

### B. Remetente em dois lugares — concluído

Depois da verificação:

1. No Supabase, abrir Authentication → Emails → SMTP Settings (nomes conforme o painel disponível).
2. Preservar o host existente `smtp.resend.com`, porta 465 e credenciais armazenadas.
3. Configurar e-mail do remetente como `nao-responda@avisos.fireforcemt.com.br` e nome como `Alerta Queimada`.
4. Salvar e conferir persistência.
5. Em Edge Functions → Secrets, definir `STATUS_EMAIL_FROM` como:

```text
Alerta Queimada <nao-responda@avisos.fireforcemt.com.br>
```

6. Preservar `RESEND_API_KEY` e o segredo do executor. Não copiar chaves para o frontend ou este documento.
7. Conferir os logs após a ativação e o remetente efetivamente usado no envio seguinte.

### C. E-mails para outra caixa de entrada — concluído

Destinatário já confirmado para o teste: `(e-mail pessoal da conta …17)`. Na consulta registrada de 28/10, ele ainda não possuía conta.

1. Confirmar o estado atual da conta antes de cadastrar novamente.
2. Fazer um cadastro normal pela interface, receber o código e concluir a confirmação.
3. Testar login e logout.
4. Solicitar recuperação e validar o código; combinar com o titular a troca efetiva se ela for necessária, preservando contas existentes.
5. Criar uma denúncia claramente marcada como teste, vinculada à conta e com acompanhamento por e-mail habilitado.
6. Alterar seu status com usuário autorizado.
7. Conferir fila/resultado no Supabase, evento Delivered no Resend e recebimento pelo titular na caixa de entrada ou spam.
8. Registrar evidências sem códigos, senhas ou tokens; encerrar sessões e tratar o registro de teste de forma explícita.

HTTP 200 ou estado `enviado` não comprovam que a pessoa recebeu a mensagem. Não desligar a confirmação obrigatória para contornar falhas de entrega.

### D. Ajustes finais do código e documentação

1. Condição de acesso resolvida: opcional no frontend e servidor, com regressão e publicação da função v5. Revisão em `backend/REVISAO-PRODUCAO.md`.
2. Manter o README atualizado nas próximas mudanças; ele já descreve as integrações atuais.
3. Proteção contra senhas vazadas revisada: exige Pro, indisponível no plano Free atual. Decisão de plano ainda aberta.
4. Rever limitações de exposição pública: abuso/CAPTCHA, anexos, tratamento de órfãos e operação da fila.
5. Executar `npm test` após os ajustes e registrar os resultados.

### E. Salvar o trabalho no GitHub

Os comandos abaixo são um roteiro; **não foram executados para publicar alterações durante a criação deste documento**.

```powershell
Set-Location 'C:\Users\luizf\Downloads\Nova pasta\Nova pasta'
git status --short
git diff --stat
git diff --check
git remote -v
git branch --show-current
```

1. Revisar arquivos modificados e novos, principalmente configurações e scripts.
2. Confirmar que arquivos locais de credenciais continuam ignorados:

```powershell
git check-ignore backend/cidadao-teste.local backend/fluxo-perfis-teste.local
```

3. Criar uma branch, se ainda não estiver em uma branch apropriada:

```powershell
git switch -c integracao-backend-fire-force
```

4. Adicionar os arquivos revisados explicitamente com `git add <caminhos>`. Não incluir `.env`, `*.local`, senhas, JWTs, chaves privadas ou URLs assinadas.
5. Conferir `git diff --cached --stat` e `git diff --cached` antes do commit.
6. Executar `npm test`.
7. Fazer commit e enviar a branch:

```powershell
git commit -m "Integra backend Supabase e documenta continuidade"
git push -u origin integracao-backend-fire-force
```

8. Abrir Pull Request para revisão e integração à `main`.
9. Para equipe: cada pessoa clona o repositório, usa branch própria, envia commits e abre PR. Não há confirmação neste guia de convites já aceitos ou de permissões atuais de colaboradores.

### F. Publicar o site e configurar o domínio

1. Escolher/configurar a hospedagem do frontend estático. Ainda não há provedor de hospedagem confirmado nesta entrega.
2. Configurar a publicação dos arquivos de `frontend/` e testar a URL HTTPS fornecida pelo provedor.
3. Definir se o site usará o domínio principal ou `www`; cadastrar somente os registros DNS exigidos pela hospedagem, preservando os de e-mail.
4. Conferir certificado HTTPS e acesso a páginas, scripts, estilos e imagens.
5. No Supabase Auth, conferir Site URL e URLs de redirecionamento correspondentes ao endereço publicado.
6. Nas Edge Functions, configurar `REPORT_ALLOWED_ORIGINS` com as origens HTTPS autorizadas. O código usa lista separada por vírgulas; atualmente o padrão aceita localhost/127.0.0.1 na porta 5500.
7. Definir `REPORT_PUBLIC_URL` com a URL pública HTTPS para os avisos de status.
8. Revalidar cadastro, login, recuperação, envio anônimo/autenticado, anexos, consulta, painéis e e-mails no endereço publicado.
9. Conferir o comportamento da página inicial, pois o servidor local serve `index.html`; a hospedagem escolhida precisa abrir a entrada correta.

## 7. Como rodar e testar na próxima sessão

Requisitos registrados: Node.js >=20, npm e acesso ao projeto. Docker Desktop é necessário para a pilha Supabase local, mas não para abrir o frontend conectado ao remoto.

```powershell
Set-Location 'C:\Users\luizf\Downloads\Nova pasta\Nova pasta'
npm ci
npm test
npm start
```

Abrir http://127.0.0.1:5500/login.html. O servidor mantém o terminal ocupado; usar outro terminal para comandos adicionais. A configuração atual conecta ao projeto remoto, então ações na interface podem gravar dados reais ou enviar e-mails.

| Comando | O que valida |
| --- | --- |
| `npm test` | Toda a suíte local: schema, Auth, denúncias, painéis e avisos |
| `npm run test:schema` | Migrations, estrutura e permissões em PGlite |
| `npm run test:auth` | Fluxos locais/simulados de autenticação |
| `npm run test:reports` | Envio e consulta de denúncias |
| `npm run test:operations` | Painéis, permissões e exportações |
| `npm run test:emails` | Fila e handler de avisos, com provedor simulado |

Os testes locais não enviam e-mails e não substituem testes reais de Auth, SMTP, DNS ou navegador. Os registros de 27/10 informam aprovação de `npm test`; a suíte também passou em 29/10 na preparação do envio ao GitHub.

Para a pilha Supabase local, com Docker aberto:

```powershell
npm run supabase:start
npm run supabase:status
npm run db:reset
npm run db:lint
```

`db:reset` neste package.json usa `--local`. Nunca usar reset remoto/`--linked` no projeto de produção. Para usar o backend local, ajustar URL/chave pública em `frontend/supabase-config.js` conforme o status local. O SMTP local captura mensagens, sem enviá-las à internet.

Scripts remotos como `reports-smoke.mjs submit` podem criar registros. `test-profiles-live.mjs` depende de fixtures e estado específico; as contas QA terminaram desativadas e o script não as reativa sozinho. Não os rodar como se fossem testes locais sem efeitos.

## 8. Arquivos importantes e configurações

| Arquivo/pasta | Uso |
| --- | --- |
| `frontend/supabase-config.js` | URL e chave pública do cliente; nunca service_role |
| `frontend/auth-client.js` | Cliente e fluxos de autenticação |
| `frontend/reports-client.js` | Integração de denúncias |
| `frontend/operations-client.js` | Integração operacional e administrativa |
| `supabase/migrations/` | Histórico SQL versionado |
| `supabase/functions/denuncias/` | Envio e consulta pública |
| `supabase/functions/status-emails/` | Processamento de avisos |
| `supabase/templates/` | Modelos de e-mail |
| `supabase/config.toml` | Configuração local; alterações não publicam automaticamente no remoto |
| `.env.example` | Nomes das variáveis administrativas, sem valores secretos |
| `backend/cidadao-teste.local` | Credenciais locais da conta técnica original, hoje administradora; ignorado pelo Git |
| `backend/fluxo-perfis-teste.local` | Credenciais das fixtures QA desativadas; ignorado pelo Git |

Variáveis relevantes:

- `SUPABASE_PROJECT_ID`: identificação do projeto.
- `SUPABASE_ACCESS_TOKEN` e `SUPABASE_DB_PASSWORD`: acesso administrativo, somente em ambiente seguro quando necessário.
- `RESEND_API_KEY`: segredo de envio da Edge Function.
- `STATUS_EMAIL_FROM`: remetente dos avisos.
- `REPORT_ALLOWED_ORIGINS`: origens aceitas pela função de denúncias.
- `REPORT_PUBLIC_URL`: endereço HTTPS público usado nos avisos.
- `SUPABASE_SERVICE_ROLE_KEY`/chaves secretas de serviço: somente no servidor, nunca no navegador.

O arquivo de exemplo das funções inclui `RESEND_API_KEY` e `STATUS_EMAIL_FROM`. Os valores privados são definidos somente no ambiente seguro.

### Migrations presentes

1. `20260920224517_remote_baseline.sql`
2. `20260920224518_extend_citizen_profiles_for_signup.sql`
3. `20261024170220_harden_authenticated_access.sql`
4. `20261026232242_integrate_report_submission.sql`
5. `20261026234022_integrate_operations_panels.sql`
6. `20261027000700_add_status_email_notifications.sql`
7. `20261027000717_schedule_status_email_worker.sql`
8. `20261028012433_fix_operation_conflict_response.sql`
9. `20261029231414_add_initial_protocol_email.sql`
10. `20261102165726_include_observation_in_status_email.sql`

Os nomes e versões acima são os mesmos registrados em `supabase_migrations.schema_migrations` no projeto remoto (conferido em 02/11/2026). Antes, 4 arquivos locais tinham timestamps diferentes dos remotos; eles foram renomeados para coincidir. Mesmo assim, **não rodar `supabase db push` nem reset remoto às cegas**: conferir `supabase migration list` primeiro.

Não reaplicar SQL já publicado às cegas. Conferir o histórico antes de novas alterações e criar novas migrations pelo fluxo da CLI/documentação do projeto.

## 9. Evidências e documentos de apoio

- [Plano e seis etapas](backend/PLANO.md)
- [Autenticação](backend/VALIDACAO-AUTH.md)
- [Denúncias e anexos](backend/VALIDACAO-DENUNCIAS.md)
- [Painéis e permissões](backend/VALIDACAO-PAINEIS.md)
- [Passo 5: anexos, mapas e CSV](backend/VALIDACAO-PASSO5.md)
- [Passo 6: teste real por perfil](backend/VALIDACAO-PASSO6.md)
- [Fila e entrega de avisos](backend/VALIDACAO-EMAIL-STATUS.md)
- [Domínio, DNS e validação dos envios](backend/VALIDACAO-DOMINIO-EMAIL.md)

Esses documentos são históricos: um estado registrado numa etapa pode ter sido atualizado na seguinte. A descrição de João como administrador em `VALIDACAO-PAINEIS.md` é um exemplo de estado histórico posteriormente alterado. Para retomar, usar primeiro as seções 5 e 6 deste guia e conferir o estado atual dos serviços.

## 10. Texto pronto para retomar em outro chat

> Estamos continuando o TCC Fire Force. Leia este guia, `backend/PLANO.md` e `backend/VALIDACAO-DOMINIO-EMAIL.md`. As seis etapas funcionais estão concluídas; domínio e remetentes foram ativados e cadastro, recuperação e aviso de status foram validados com segundo inbox em 29/10/2026. A conta separada `admin@fireforcemt.com.br` foi criada e testada; senha somente em arquivo local ignorado. João continua cidadão e as contas QA estão desativadas. O titular autorizou o envio do código atualizado ao GitHub. Confira o histórico Git antes de novas mudanças. Condição de acesso já foi corrigida e a configuração atual revisada em `backend/REVISAO-PRODUCAO.md`. Próximo ponto: hospedagem HTTPS e seus ajustes de URLs/CORS; proteção de senhas vazadas exige decisão sobre plano Pro. Preserve segredos e não considere o site hospedado apenas por ter código no GitHub.

## Continuidade de 29/10/2026 — protocolo inicial e pacote de publicação

O e-mail com protocolo no registro da denúncia foi concluído: migration
`20261029231414_add_initial_protocol_email.sql` e função `status-emails` v4
publicadas. Conta deve estar ativa, confirmada e com notificações habilitadas.
Suíte local passou; teste remoto transacional foi revertido, sem disparo real.
Recebimento do novo tipo de e-mail ainda precisa de conferência em caixa de entrada.

Publicação preparada com `node scripts/prepare-site.cjs`: copia somente frontend
para uma pasta nova em `dist/`. Hospedagem, DNS do site e URLs/CORS HTTPS ainda
precisam ser configurados. Detalhes e roteiro em
[PREPARACAO-PUBLICACAO.md](backend/PREPARACAO-PUBLICACAO.md).
## Continuidade de 02/11/2026 — ajustes pontuais, observação no e-mail e main

- Os ajustes pontuais do frontend, a correção do limite de taxa das denúncias e o aviso por e-mail
  (protocolo inicial e observação da equipe) estão na `main` do GitHub (commit `4635960`).
- Aviso de status passa a levar a observação registrada junto com a mudança, só no tipo `status` e só
  quando houver texto: migration `20261102165726_include_observation_in_status_email.sql` aplicada e
  função `status-emails` v5 publicada (código conferido igual ao do repositório). O protocolo inicial não
  leva observação. A observação já era visível ao denunciante em Minhas denúncias.
- Regra de status (função `private.atualizar_status_ocorrencia`): o bombeiro só avança um passo por vez
  (Pendente → Em análise → Em andamento → Concluída; Inválida em qualquer etapa antes de concluir) e nunca
  volta nem reabre; isso é só do administrador. Decisão do titular: manter assim.
- Pendente de publicação: a versão da função `denuncias` com o limite por origem antes do global está no
  repositório; conferir se a versão publicada no Supabase já a contém (a função deve continuar com
  `verify_jwt = false`, pois o envio de denúncia é público).
- Ainda abertos: hospedagem HTTPS do site e URLs/CORS (`REPORT_ALLOWED_ORIGINS`, `REPORT_PUBLIC_URL`),
  restrição da chave do Google Maps por domínio, e decisão sobre o plano Pro (proteção contra senhas vazadas).
- Conferir em caixa de entrada um e-mail real de mudança de status com observação.

## Continuidade de 15/11/2026 — login com Google, hospedagem e Telegram

- **Login com Google:** botão em `login.html`, fluxo PKCE em `auth-client.js`/`login.js`. Projeto Google Cloud
  `fire-force-514803`, cliente "Fire Force Web", app em modo "Testando" (só usuários de teste entram; para abrir ao
  público falta concluir o Branding e publicar). Provedor ativo no Supabase; Redirect URLs de `127.0.0.1:5500` e
  `localhost:5500` cadastradas. Falta incluir a URL HTTPS do site quando o domínio ativar.
- **Hospedagem:** projeto `fire-force` no Cloudflare Pages (`fire-force-do4.pages.dev`), enviado por upload da pasta
  gerada por `node scripts/prepare-site.cjs`. Domínio `fireforcemt.com.br` adicionado à Cloudflare com os 4 registros de
  `avisos` recriados; falta trocar os nameservers no Registro.br (desligar o DNSSEC antes) para
  `ben.ns.cloudflare.com` e `nena.ns.cloudflare.com`, ligar o domínio ao projeto Pages e atualizar URLs/CORS.
- **Telegram (código pronto, NADA publicado ainda):** migration `20261115034545_add_telegram_notifications.sql`
  (vínculo por código de uso único, fila `private.avisos_telegram`, funções, cron `fire-force-telegram-notify`),
  Edge Functions `telegram-webhook` (verify_jwt=false, valida `X-Telegram-Bot-Api-Secret-Token`) e `telegram-notify`
  (verify_jwt=true + chave do executor), UI em Perfil → Preferências, `scripts/telegram-set-webhook.mjs`.
  Para ativar: criar o bot no @BotFather, cadastrar `TELEGRAM_BOT_TOKEN` e `TELEGRAM_WEBHOOK_SECRET` nos secrets das
  Edge Functions, aplicar a migration, publicar as duas funções, registrar o webhook e preencher `telegramBot` em
  `frontend/supabase-config.js`. A mensagem leva só protocolo, status e observação da equipe; sem descrição nem endereço.
- **Telegram em produção (15/11, noite):** a escolha de acompanhamento passou para o envio da denúncia
  (anônima / e-mail / Telegram, os dois últimos só com conta); o "Conectar Telegram" saiu do perfil. Canal guardado em
  `detalhes->>'canal'` (sem canal = e-mail). Migrations `20261115205013_tracking_channel_per_report` e
  `20261115210317_telegram_short_link_code` aplicadas; `denuncias` v11 e `telegram-webhook` v6 publicadas. Código de
  conexão curto (`XXXX-XXXX`), botão abre o app por `tg://`, e o bot aceita o código colado (10 tentativas/h por chat).
  Teste real: e-mail (protocolo + status) e Telegram (protocolo ao conectar + status) entregues; denúncias de teste
  `…AAF2745` e `…2E02B18` ficaram "Em análise". O Supabase cria nova versão das funções a cada secret salvo.
- **Bot mais natural (15/11):** mensagens em HTML do Telegram (status com ícone e frase, observação em citação,
  protocolo copiável, botão "Acompanhar no site" quando `REPORT_PUBLIC_URL` for https), respostas novas do bot,
  `/ajuda`, saudação para quem já está conectado (migration `20261115210849_telegram_chat_greeting`).
  `telegram-webhook` v7 e `telegram-notify` v6. Perfil do bot (descrição e menu) gravado com
  `node --env-file=supabase/functions/.env scripts/telegram-set-webhook.mjs perfil`.
- **Relato em áudio (15/11):** no formulário a pessoa escolhe "Escrever" ou "Gravar áudio" (anônima ou com conta;
  até 2 min, webm/ogg/mp4, até 10 MB, assinatura conferida no servidor). O áudio sobe ao bucket privado como mídia
  `audio`; a descrição recebe texto fixo. Bombeiro, admin e o próprio denunciante ouvem pelo bloco "Relato em áudio"
  (link assinado de 60 s, tocado da memória). Migration `20261115212022_audio_report` APLICADA (bucket aceita áudio).
  Função `denuncias` v12 publicada (teste no ar: sem áudio e arquivo falso recusados, nada gravado).
