# Comentários do código

Em 08/12/2026 os comentários foram tirados dos arquivos de código para deixar o código limpo.
Para não perder o que eles explicavam, estão todos aqui, por arquivo, com o trecho de código
que cada um acompanhava (**junto de**). Os números de linha mudaram com a remoção; procure
pelo trecho.

**O que continua com comentários, de propósito:**
- `supabase/migrations/*.sql`: migrations já aplicadas não podem ser editadas (regra 1 do README).
- `scripts/build-auth-emails.cjs`: o `<!--[if mso]>…<![endif]-->` não é nota, é instrução para o
  Outlook mostrar o e-mail direito.
- `frontend/vendor/` e `frontend/bibliotecas/`: bibliotecas de terceiros (licenças).
- `supabase/config.toml` e `supabase/templates/`: configuração e modelos de e-mail do Supabase.

Ao escrever código novo, prefira explicar decisões aqui ou na descrição do Pull Request.

## `frontend/auth-client.js`

- O servidor diz quanto falta e que "Esqueci minha senha" desbloqueia na hora.
  - junto de: `if (code === 'login_bloqueado') return /^Muitas tentativas com este e-mail/.test(text) ? text`
- O banco recusa CPF ou telefone já usados por outra conta (o Supabase só devolve um erro genérico).
  - junto de: `if (/database error saving new user|duplicate key/i.test(text)) return 'Não foi possível criar a conta: o C…`

## `frontend/css/comum.css`

- Gravação interrompida (microfone cortado ou tela bloqueada): aviso que se destaca.
  - junto de: `.audio-card p.aviso {`
- Protocolo exibido depois do envio da denúncia
  - junto de: `.protocolo-envio{display:grid;gap:6px;justify-items:center;margin:4px 0 14px;padding:12px;border:1px dashed…`

## `frontend/css/denuncia.css`

- Pendências do envio (lista acima do botão Enviar)
  - junto de: `.form-issues{margin:0 0 16px;padding:12px 14px;border:1px solid var(--danger);border-left-width:4px;border-…`

## `frontend/denuncia.js`

- Mesma área aceita pelo servidor (supabase/functions/denuncias/validation.mjs): um ponto fora dela é recusado no envio, então avisamos antes.
  - junto de: `const MT_LIMITES = { sul: -18.1, norte: -7.3, oeste: -61.7, leste: -50.2 };`
- Restaura o rascunho (se houver) imediatamente, sem depender do Google Maps ter carregado — assim os campos de texto/seleção voltam mesmo que o mapa demore, falhe ou nunca chame o callback. Só a coordenada do marcador (se existir) fica pendente até o mapa ficar pronto. IMPORTANTE: isso só pode rodar depois que "map" (acima) já foi declarado com let — chamar antes disso lança ReferenceError (TDZ) e a restauração falha silenciosamente.
  - junto de: `(function restaurarRascunhoInicial(){`
- Não troca o município digitado pelo de outro estado.
  - junto de: `map.setZoom(15); map.panTo({ lat, lng });`
- Fora de MT o Google devolveria um município de outro estado.
  - junto de: `geocodeRequest++;`
- Limites do servidor (validation.mjs): acima deles o campo seria apagado sem aviso.
  - junto de: `const LIMITES_TEXTO = [`
- Confere tudo de uma vez (inclusive os termos) e devolve cada pendência com um nome que a pessoa entende, na ordem em que aparece na página.
  - junto de: `function validateForm(){`
- Lista de pendências logo acima do botão Enviar. Aparece depois da primeira tentativa, acompanha as correções e some quando tudo estiver certo.
  - junto de: `let mostrarPendencias = false;`
- ===== PERSISTÊNCIA DO FORMULÁRIO (rascunho) =====
  - junto de: `function salvarRascunho(){`
- Mostra o ponto já recuperado mesmo antes de o mapa carregar.
  - junto de: `updateCoords(draft.coordenadas.latitude, draft.coordenadas.longitude);`
- Diz o que falta e leva ao primeiro item; a lista completa fica acima do botão.
  - junto de: `showToast(issues.length === 1`

## `frontend/js/acessibilidade.js`

- No celular, o botão do VLibras fica no meio da lateral direita e cobre conteúdo (o "193" do aviso de emergência, o "Baixar áudio" do relato). Ele é desenhado no shadow DOM aberto do plugin, então a regra entra lá: em telas estreitas o botão vai para o canto inferior direito (o de acessibilidade fica no esquerdo).
  - junto de: `function ajustarBotaoLibras(tentativas = 0) {`

## `frontend/js/fila-denuncias.js`

- Recusa definitiva do servidor (dados inválidos, por exemplo): reenviar não muda nada. Antes ela era reenviada a cada volta à página e ficava "pendente" para sempre.
  - junto de: `const recusada = !erro.falhaConexao && erro.status >= 400 && erro.status < 500`

## `frontend/js/relato-audio.js`

- No celular a tela apaga sozinha (no iPhone, 30 s sem toque) e o navegador deixa de captar o microfone. Durante a gravação pedimos para manter a tela ligada.
  - junto de: `async function manterTelaLigada() {`
- Microfone desligado (ligação, outro aplicativo, tela bloqueada) ou página escondida: para a gravação e guarda o que já foi gravado, avisando que ela foi interrompida.
  - junto de: `function interromper(tentativa, motivo) {`
- Parada que a pessoa não pediu (nem o limite de 2 min): a gravação foi interrompida.
  - junto de: `if (!paradaEsperada) {`
- Tenta guardar o que já foi gravado; o navegador costuma encerrar com "stop".
  - junto de: `motivoInterrupcao = motivoInterrupcao || "erro";`
- Ao bloquear a tela ou trocar de aplicativo, o celular corta o microfone da página.
  - junto de: `document.addEventListener("visibilitychange", () => {`

## `frontend/js/vinculo-servidor.js`

- Protocolo da denúncia recém-enviada, com botão Copiar. Sem a consulta pública, ele serve de referência para falar com a equipe ou com o 193.
  - junto de: `AQ.mostrarProtocolo = function (container, protocolo) {`

## `frontend/reports-client.js`

- O link assinado dura 60 s. O áudio é baixado inteiro enquanto o link vale e toca da memória: antes o player era desligado aos 55 s e relatos mais longos eram cortados.
  - junto de: `function expire(){if(player&&!audioLocal){player.pause();player.removeAttribute('src');player.hidden=true;}…`
- sem acesso direto ao arquivo: toca pelo link enquanto ele vale
  - junto de: `player.src=url;`

## `frontend/user-menu.js`

Rótulos de seção que ficavam dentro do CSS e do HTML montados pelo script.

- aba Foto
  - junto de: `.aq-foto-wrap{display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin-bottom:18px}`
- Modal
  - junto de: `.aq-overlay{`
- DADOS PESSOAIS
  - junto de: `<div class="aq-pane active" data-pane="dados">`
- FOTO DE PERFIL
  - junto de: `<div class="aq-pane" data-pane="foto">`
- ENDEREÇO
  - junto de: `<div class="aq-pane" data-pane="endereco">`
- SEGURANÇA
  - junto de: `<div class="aq-pane" data-pane="seguranca">`
- PREFERÊNCIAS
  - junto de: `<div class="aq-pane" data-pane="prefs">`

## `supabase/functions/denuncias/handler.mjs`

- Registra só o motivo da recusa: as mensagens de InputError são textos fixos do servidor, sem nada do relato. Sem isso não dava para saber por que um envio falhou.
  - junto de: `if(error instanceof InputError){console.warn(JSON.stringify({evento:'denuncias_recusada',status:error.statu…`

## `supabase/functions/login-protegido/handler.mjs`

- Sem reserva: diz se é bloqueio (e quanto falta, com a saída pela redefinição de senha, que desbloqueia) ou só outra tentativa ainda em andamento (duplo toque, duas abas).
  - junto de: `async function bloqueado(chave) {`

## `scripts/test-auth.mjs`

- Sem reserva: o login diz quanto falta do bloqueio (com a saída por "Esqueci minha senha") ou que só há outra tentativa em andamento, em vez de "Aguarde" para tudo.
  - junto de: `{`
- O site mostra a mensagem do servidor (com o tempo) e explica CPF ou telefone repetidos no cadastro.
  - junto de: `const aw=new JSDOM('<body></body>',{url:'https://example.invalid/',runScripts:'outside-only'}).window;`

## `scripts/test-reports.mjs`

- Áudio no celular: tela ligada durante a gravação, gravação interrompida guardada com aviso e reprodução nos painéis sem corte quando o link assinado expira.
  - junto de: `{`
- 1) Parada normal: tela ligada durante a gravação e liberada no fim, sem aviso.
  - junto de: `botao.click();await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));`
- 2) Microfone cortado no meio: guarda o áudio e avisa.
  - junto de: `jw.confirm=()=>true;botao.click();await new Promise(r=>setImmediate(r));`
- 3) Tela bloqueada ou troca de aplicativo: mesma coisa, com o motivo certo.
  - junto de: `botao.click();await new Promise(r=>setImmediate(r));`
- Painéis: o áudio é baixado enquanto o link vale e continua tocando depois que ele expira.
  - junto de: `const md=new JSDOM('<main></main>',{url:'https://example.invalid',runScripts:'outside-only'}),pw=md.window;`
- Formulário: todas as pendências de uma vez, ponto fora de MT, limites do servidor, Cancelar sem erros sobrando, ponto do rascunho visível e protocolo na confirmação.
  - junto de: `{`
- Rascunho com ponto: aparece na tela antes do mapa, e fora de MT bloqueia o envio.
  - junto de: `assert.match($('coordReadout').textContent,/-23\.55000, -46\.63000/);`
- Os limites do HTML acompanham o servidor.
  - junto de: `assert.equal($('contact').maxLength,150);assert.equal($('streetName').maxLength,150);assert.equal($('refere…`
- Cancelar limpa tudo, inclusive tipo, risco e a lista.
  - junto de: `$('cancelBtn').click();`
- Formulário vazio: todas as pendências na primeira tentativa, inclusive os termos.
  - junto de: `enviar();await new Promise(r=>setImmediate(r));`
- Envio válido: o protocolo devolvido pelo servidor chega à confirmação.
  - junto de: `for(const [g,v] of [['typeChips','queimada'],['riskGroup','nao'],['severityChips','medio']])fw.document.que…`
- A caixa do protocolo só aceita o formato do servidor e não usa innerHTML com o valor.
  - junto de: `const protoDom=new JSDOM('<body><div id="c"></div></body>',{url:'http://localhost:5500/denuncia.html',runSc…`

## `scripts/test-schema.mjs`

- Redefinir a senha desbloqueia; a situação diz quanto falta ou que há tentativa em andamento.
  - junto de: `{`
