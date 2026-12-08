# Backend do Alerta Queimada

O Supabase hospeda a autenticação, o banco PostgreSQL, o armazenamento privado
e as funções de envio das denúncias e dos avisos. As migrations em
`supabase/migrations/` são a referência para reconstruir o banco.

## Desenvolvimento

1. Instale as dependências com `npm ci`.
2. Inicie o Docker e rode `npm run supabase:start`.
3. Rode `npm run db:reset` e `npm run db:lint` no ambiente local.
4. Use a URL e a chave publicável de `npm run supabase:status` em
   `frontend/supabase-config.js`. Inicie o site com `npm start`.
5. Sirva a função de denúncias com
   `npx supabase functions serve denuncias --no-verify-jwt`.

O `npm test` usa PostgreSQL em memória e clientes simulados. Os scripts
`*-live.mjs` e `*-smoke.mjs` são separados, dependem de configuração e podem
criar registros ou enviar avisos reais.

## Contas, denúncias e permissões

O cadastro por senha cria um cidadão e exige confirmação por e-mail. Configure
seis dígitos, validade de 300 segundos e senha mínima de oito caracteres no
Supabase Auth. Os modelos de e-mail em `supabase/templates/` usam
`{{ .Token }}`. O administrador gerencia os cargos em **Usuários**. O primeiro
administrador deve ser provisionado pelo responsável pelo Supabase.

O servidor verifica a sessão e o cargo para acessar ocorrências e anexos.
O cidadão vê suas próprias denúncias. Na denúncia anônima vinculada, o
bombeiro vê o nome da conta vinculada e o administrador também vê o e-mail.
A denúncia sem vínculo permanece anônima. Arquivos ficam em
armazenamento privado, acessível por links temporários de 60 segundos.

O envio anônimo dispensa sessão. O vínculo posterior exige a sessão do
cidadão e o comprovante privado gerado no envio. A RPC
`vincular_envio_anonimo` valida o comprovante temporário e impede sua
reutilização. A consulta por protocolo público está desativada.

## Triagem e prevenção de fraudes

A migration `20261128000100_indicios_para_triagem.sql` habilita **Ver indícios**
no detalhe da ocorrência para o bombeiro e o administrador. Os sinais são
calculados pelo banco quando a equipe consulta:

- **Volume por conta** marca a partir de quatro envios identificados da mesma
  conta em uma hora, incluindo o relato analisado. O vínculo posterior de uma
  denúncia anônima não entra nessa contagem.
- **Relatos próximos** usa as coordenadas da ocorrência. Considera até 2 km e
  até 30 minutos antes ou depois, com contagem limitada a dez. Sem coordenadas,
  o painel informa que não houve comparação. Relatos próximos podem reforçar
  a ocorrência e merecem leitura em conjunto.
- **Atenção prioritária** é sugerida quando há risco à vida ou quando foi
  informado fogo ativo de tamanho grande ou muito grande.

Os sinais não mudam o status da ocorrência nem bloqueiam o envio. O servidor
já limita os envios por origem, por conta autenticada e pelo volume total.
O mecanismo usa o ponto informado para a ocorrência. Uma distância
grande entre o denunciante e o fogo pode indicar que ele avistou fumaça de
longe ou já saiu para um lugar seguro.

Em homologação, use `npm test` e teste com relatos fictícios em horários e
locais próximos. Compare as sugestões com a triagem humana antes de ajustar
os limiares ou considerar bloqueios adicionais.

### Aba Segurança, senhas e rajadas

A migration `20261128000300_lista_indicios_administracao.sql` adiciona
**Denúncias para revisar** à aba de segurança. A consulta analisa até 60 relatos
abertos mais recentes das últimas 24 horas e lista até 20 com indícios. Inclui
envios anônimos, inclusive os vinculados depois, sem identificar a conta no
resultado. Os indícios orientam a revisão e não alteram o atendimento.

A aba **Segurança** é exclusiva do administrador. Mostra dados agregados das
últimas 24 horas, contas com bloqueio de login ativo e contas em atenção.
Esse último grupo inclui contas com pelo menos três falhas de senha nos
últimos 15 minutos e sem bloqueio ativo. O horário das 0h às 5h
segue Cuiabá e conta somente verificações de senha que o provedor marcou como
válidas. Horário e falhas anteriores não impedem um acesso com senha correta.

O indicador **Contas com login recente** usa o último login registrado pelo
Supabase Auth. Cada conta conta uma vez na janela de 24 horas, incluindo logins
por métodos como o Google. Ele funciona sem o hook e não mede senhas erradas.

O login por senha do site passa pela Edge Function `login-protegido`,
disponível no plano Free. O Supabase Auth valida a senha e emite a sessão.
O servidor guarda contagens e horários, sem guardar a senha ou o IP em claro.
Cinco falhas em 15 minutos suspendem o login por senha daquele e-mail por
30 minutos, inclusive se a mesma senha incorreta for repetida. A tentativa
que atinge o limite já mostra o aviso. Após cada prazo, três novas falhas aumentam a espera para uma,
duas e até quatro horas. Uma senha válida depois da liberação encerra a sequência. A cota da rede é separada.
A etapa volta ao início após 24 horas sem novas falhas contabilizadas.

A partir de cinco falhas recentes de uma conta confirmada, o administrador
pode consultar o alerta e o titular recebe um aviso após entrar no site. Ocultar o aviso na página
não o dispensa nas entradas seguintes durante sua retenção de 30 dias.
Os alertas são gerados no máximo uma vez por hora por conta. A proteção cobre
o login por senha do site. O endpoint público de autenticação do Supabase,
o Google e os códigos de recuperação continuam sob os controles do Supabase
Auth. Horário de madrugada é informativo. Mantenha o hook de senhas desligado
neste fluxo para evitar duplicidade na contagem.

Ao publicar, aplique as migrations `20261130000400_protecao_login.sql` e
`20261130000500_confirmar_bloqueio_login.sql`, publique
`login-protegido` com `--no-verify-jwt` e então publique o frontend. A função
aceita as mesmas origens configuradas em `REPORT_ALLOWED_ORIGINS`. Inclua o
endereço do site nessa variável e, se estiver testando localmente, o endereço
local correspondente.

O servidor de denúncias aceita até três tentativas por origem nos últimos
60 segundos, inclusive para visitante. A janela é móvel e o banco serializa
tentativas simultâneas pela mesma origem. A quarta recebe HTTP 429 e uma
orientação para esperar, com o número 193 em caso de perigo imediato. O
formulário mantém os dados preenchidos. Os limites anteriores por hora,
por conta e global continuam válidos. A origem usa o identificador derivado
que o servidor já utiliza. Redes compartilhadas também dividem essa cota.
O painel mostra quantas janelas chegaram ao bloqueio, sem divulgar a origem
nem contar cada tentativa adicional.

A migration `20261128000400_rajada_movel_e_aviso_duplicidade.sql` habilita
a janela móvel e a verificação de relatos parecidos. Em envios identificados,
o cidadão recebe um aviso quando já existe relato aberto do mesmo tipo e
município, nos últimos 30 minutos, a até 500 m ou com via e número/bairro
correspondentes na ausência de coordenadas. A consulta retorna apenas
um sinal sobre os envios identificados da própria conta. Ele pode revisar,
acompanhar em outra aba ou continuar se houver informação nova.

Quando o navegador já obteve uma posição com precisão de até 1 km, o
formulário também pede revisão se o ponto informado do fogo estiver a mais
de 5 km, descontada a margem de precisão. A comparação ocorre no navegador,
inclusive em envios anônimos. A posição do dispositivo não vai para a API
como uma segunda coordenada e o resultado não afeta a triagem ou a cota.

O bombeiro continua com **Ver indícios** por ocorrência, sem acesso aos
indicadores de login. O cidadão pode receber um aviso de relato parecido antes
do envio ou um aviso de limite atingido ao tentar enviar. Para testar em homologação, aplique as migrations de
triagem e segurança, publique a função atualizada `denuncias` depois das migrations e teste com
contas e relatos fictícios. Acompanhe os bloqueios em redes compartilhadas
antes de alterar os limites ou aplicar em produção.

### Relatos da mesma ocorrência

A migration `20261128000500_vinculos_operacionais.sql` adiciona **Conferir
relatos relacionados** ao detalhe nos painéis de bombeiro e administrador.
A equipe pode abrir sugestões por distância e horário e confirmar um vínculo
entre dois relatos com justificativa. Os dois lados passam a mostrar essa
relação direta. O administrador pode desfazê-la com justificativa. As decisões
ficam na auditoria com autor, horário e motivo.

A migration `20261130000100_agrupamento_operacional.sql` reúne os relatos
vinculados numa linha da lista dos dois painéis. Abra **Outros relatos deste
grupo** nos detalhes para consultar os demais registros. Filtros escolhem um
representante compatível, e os totais e exportações continuam por relato.

A referência exibida nos painéis, relatórios e avisos usa o formato `QMD-000001`. Os registros
existentes são numerados pela data de criação. O código anterior continua
associado ao registro e as permissões de acesso continuam as mesmas.

O vínculo e a sugestão de mesmo foco usam o ponto do fogo no mapa.
Novos vínculos exigem dois pontos a até 100 metros. A sugestão também
compara horários em uma janela de 30 minutos antes ou depois do relato.
A lista **Denúncias para revisar** considera apenas relatos em aberto
registrados nas últimas 24 horas e é atualizada enquanto a aba Segurança
está em exibição.

Novos vínculos partem do relato principal para relatos avulsos. Ao abrir
um relato já vinculado, a equipe pode seguir para o principal. A aba
**Segurança** reúne os indícios por grupo. A proximidade entre relatos já
vinculados deixa de ser um indício de possível repetição. Outros sinais,
como atenção prioritária ou proximidade de um relato avulso, continuam
visíveis para revisão.

Quando a equipe muda a situação do relato principal, o banco atualiza
também os vinculados cuja situação mudou. Cada registro mantém seu
próprio histórico, anexos e permissões. Os avisos usam o canal configurado
para cada relato. A atualização de um relato vinculado vale apenas para
aquele relato. Criar um vínculo mantém a situação existente. Para corrigir
vinculados em outra situação, abra o principal e salve a situação atual
com o botão **Salvar e atualizar vinculados**.

### Conferir a versão usada no teste

O formulário avisa quando a função publicada é antiga ou quando
as migrations do mecanismo estão pendentes. O diagnóstico é somente leitura.
No endereço da função `/functions/v1/denuncias`, o método GET deve retornar
`{"mecanismo":"mecanismo-v1","pronto":true}` depois da publicação da função
e da aplicação das migrations. O código 405 indica a função anterior, e
503 com `pronto:false` indica que o banco ainda não confirmou os recursos.

Para conferir o limite, faça quatro envios válidos em menos de 60 segundos,
na mesma rede, alternando envios anônimos e identificados. O quarto deve
receber o aviso. Nos três modos de envio, o formulário também avisa sobre
relatos semelhantes registrados na mesma aba nos últimos 30 minutos. O
navegador guarda até 12 assinaturas locais, sem consultar envios de terceiros. Cada envio anônimo tem seu
próprio comprovante de vínculo, preservado na aba até confirmar, dispensar
ou expirar.

## Auditoria

O banco registra o autor, o horário e os dados disponíveis de cada alteração.
A função `detalhar_auditoria` oferece a administradores um comparativo dos
campos autorizados. O vínculo de uma denúncia anônima à conta é registrado
como evento próprio no painel. Os relatórios da aba podem consultar todo o
histórico ou um intervalo de datas e exportar CSV ou PDF.

## Publicação

1. Autentique a CLI e vincule o projeto autorizado. Confira as migrations
   com `npx supabase migration list --linked` e `npx supabase db push --dry-run`
   antes de aplicar com `npx supabase db push`. A migration de telefone pode
   exigir revisão de números duplicados antigos.
2. Configure `REPORT_ALLOWED_ORIGINS` com as origens HTTPS exatas do site e
   `REPORT_PUBLIC_URL` com a origem que deve aparecer nos avisos.
   Publique `denuncias` com
   `npx supabase functions deploy denuncias --no-verify-jwt`. A função
   verifica a sessão nos envios autenticados e aceita envios anônimos.
3. Configure Site URL e redirecionamentos autorizados no Supabase Auth.
   Para Google, habilite o provedor no Supabase, autorize seu callback no
   Google Cloud e inclua a URL `/login.html` do frontend nos redirecionamentos.
4. Configure SMTP no Supabase Auth. Para avisos, configure
   `RESEND_API_KEY`, `STATUS_EMAIL_FROM` e o agendamento do executor
   `status-emails` com a chave privada definida no Vault.
5. Para Telegram, publique `telegram-webhook` e `telegram-notify`, configure
   os segredos de `supabase/functions/.env.example`, o agendamento no Vault e
   registre o webhook com `node scripts/telegram-set-webhook.mjs`. O frontend
   precisa apenas do nome público do bot.
6. Rode `node scripts/prepare-site.cjs` e publique somente a pasta gerada em
   `dist/`. Se a hospedagem não aplicar `_headers`, configure os mesmos
   cabeçalhos no provedor. Restrinja a chave pública do Google Maps aos
   domínios e às APIs usadas pelo aplicativo.
7. No endereço publicado, teste cadastro, recuperação de senha, denúncia por
   texto e áudio, vínculo anônimo, isolamento entre perfis e envio de avisos.

Guarde chaves privadas em segredos do ambiente. O frontend usa apenas
configuração pública, e comandos de reset são destinados ao banco local.
