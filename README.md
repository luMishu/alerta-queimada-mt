# Alerta Queimada

Sistema para registrar e acompanhar ocorrências de fogo e fumaça em Mato Grosso.
O site usa o Supabase para autenticação, banco de dados, histórico e armazenamento
privado de anexos.

## Como usar

- Na página **Denunciar**, descreva a ocorrência por escrito ou grave um áudio.
  Informe o município e a localização. É possível digitar o endereço ou um ponto
  de referência. Ao abrir a página inicial, o navegador solicita a posição
  atual do dispositivo. Ela fica temporariamente na aba e só é usada no relato
  se você escolher o botão de GPS no formulário. Se recusar a permissão, ainda
  pode informar o endereço ou marcar o ponto no mapa.
- Para acompanhar desde o envio, entre em uma conta de cidadão. Escolha receber
  avisos por e-mail ou Telegram. No perfil, você pode desligar os avisos por
  e-mail. Para conectar o Telegram, abra o bot pelo link que aparece após o envio
  e toque em **Iniciar**. O vínculo usa um código temporário e o identificador
  do chat privado. Para desligar os avisos do bot, envie `/parar` no Telegram.
- O painel do bombeiro mostra a localização, os detalhes operacionais e o
  histórico. O painel do administrador inclui usuários, território, auditoria
  e relatórios. O acesso é validado no servidor conforme o perfil.

### Denúncia anônima

Você pode denunciar sem criar conta. Se quiser acompanhar a ocorrência, use
**Entrar ou criar conta** na confirmação do envio e permaneça na mesma aba.
Depois de entrar, vá a **Minhas denúncias** e confirme o vínculo. A aba guarda
um comprovante temporário, e o servidor verifica esse comprovante antes de
vincular a ocorrência à conta. Após a confirmação, a denúncia aparece em
**Minhas denúncias**. O bombeiro pode ver o nome da conta vinculada, o
administrador pode ver nome e e-mail, e o vínculo fica na auditoria. Um relato
que permanece sem vínculo continua anônimo.

### Auditoria e relatórios

A aba **Auditoria** registra a criação de contas e a confirmação de e-mail.
Em **Ver alterações**, o administrador consulta o campo alterado
e os valores anterior e novo, quando registrados. A auditoria identifica quem
confirmou o vínculo e mantém o evento do envio original no histórico.
Em **Exportar auditoria**, selecione o período no horário de Cuiabá e exporte
em CSV ou PDF. Com as datas em branco, a consulta usa todo o histórico disponível.

## Instalar pela tela inicial

Abra o site publicado em HTTPS. No Android ou no computador, use **Instalar** ou
**Adicionar à tela inicial**, conforme a opção do navegador. No iPhone, abra
pelo Safari e use **Compartilhar → Adicionar à Tela de Início**.

Após abrir o aplicativo online e o service worker preparar os arquivos
públicos, é possível abrir a página inicial e preencher uma denúncia anônima
sem internet. Se o mapa estiver indisponível, selecione o município e informe
um endereço ou ponto de referência. Use o GPS se o aparelho conseguir obter
a posição. Em caso de perigo imediato, ligue **193**.

Ao escolher **Guardar para enviar depois**, o relato, seus anexos e o
comprovante ficam temporariamente no IndexedDB do aparelho. Você pode
excluir a denúncia pendente. O aplicativo tenta enviá-la quando a conexão
voltar com o PWA aberto ou na próxima abertura online. O servidor precisa
confirmar o recebimento. Sessões e relatórios ficam fora do cache público,
e o login e o acompanhamento usam a rede.

Quando houver uma atualização, o navegador pode mostrar um aviso. Na página
de denúncia, termine o preenchimento antes de atualizar em outra tela.

## Acessibilidade

Use **Tab** e **Shift + Tab** para percorrer os controles e **Enter** ou
**Espaço** para acioná-los. **Pular para o conteúdo** leva ao conteúdo da página.
As teclas de seta também funcionam nos grupos de opções e nos controles
nativos do navegador. **Esc** fecha as janelas de diálogo.

No botão **Acessibilidade**, há alto contraste, ampliação de texto até 200%,
espaçamento, destaque de links, botões e campos maiores e redução de animações.
Também é possível ouvir um trecho de texto selecionado usando uma voz em
português instalada no dispositivo, quando o navegador oferece esse recurso.
O VLibras traduz textos para Libras e depende da conexão com o serviço oficial.
O formulário pode ser preenchido por texto, e os avisos de erro e confirmação
também aparecem por escrito. Os painéis têm listas de ocorrências para consulta
sem o mapa.

## Estrutura do projeto

- `frontend/` reúne as páginas, estilos, scripts e recursos públicos.
- `supabase/` contém o banco, as migrations e as funções de servidor.
- `backend/` guarda o guia de configuração e publicação do Supabase.
- `scripts/` tem as ferramentas de execução, testes e empacotamento.
- [`COMENTARIOS-DO-CODIGO.md`](COMENTARIOS-DO-CODIGO.md) guarda as explicações que antes ficavam em comentários no código.

## Executar e testar

Com Node.js 22 ou superior, rode na raiz do repositório:

```bash
npm ci
npm start
```

Abra `http://127.0.0.1:5500`. A gravação de áudio requer permissão para usar o
microfone e funciona em HTTPS ou em `localhost`. A configuração pública do
Supabase está em `frontend/supabase-config.js` e determina qual projeto o site usa.

- `npm test` roda os testes do banco, cadastro, denúncias, painéis e avisos.
- `node scripts/prepare-site.cjs` prepara os arquivos do site em `dist/`.
- Veja as orientações para o Supabase local, migrations, Google e Telegram na
  [documentação do backend](backend/README.md).

Para colaborar, faça suas alterações em uma branch e abra um pull request.
Credenciais e arquivos `.env` ficam fora do Git.

### Testar denúncia anônima sem conexão

1. Com `npm start`, abra `http://127.0.0.1:5500` no Chrome com internet e aguarde o service worker ficar ativo em **DevTools → Application → Service Workers**. No celular, use uma publicação de teste em HTTPS e abra o aplicativo online pelo menos uma vez.
2. Em **Network**, selecione **Offline**. Recarregue o início, abra o formulário e selecione o envio anônimo. Escolha o município e informe um ponto de referência se o mapa e o GPS estiverem indisponíveis. Use texto ou grave áudio.
3. Selecione **Guardar para enviar depois** e confirme. Reabra o início ainda sem conexão e confira o estado pendente. A fila guarda os dados e anexos no aparelho por até 24 horas e oferece exclusão.
4. Restaure a conexão com o aplicativo aberto ou reabra-o online. O aviso de envio depende da confirmação do servidor e oferece a opção de acompanhar o relato com uma conta. Se houver falha, use **Tentar enviar agora**.

Configure o frontend para usar um Supabase de teste antes de reconectar, pois o envio cria uma denúncia no projeto configurado. A entrega usa o endpoint e a chave de envio já existentes. O login, os painéis e os mapas dependem de conexão.
