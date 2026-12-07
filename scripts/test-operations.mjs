import {JSDOM} from 'jsdom';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const source=file=>fs.readFileSync(new URL('../frontend/'+file,import.meta.url),'utf8');
const flush=async()=>{for(let i=0;i<10;i++)await new Promise(r=>setImmediate(r));};
const raw=()=>({id:'report-id',numero_operacional:1,protocolo:'QMD-2026-'+'B'.repeat(32),status:'recebida',versao:1,criado_em:'2026-10-26T10:00:00Z',descricao:'Uma ocorrência de teste para a triagem.',anonima:false,userEmail:'citizen@example.invalid',detalhes:{tipo:'queimada',gravidade:'medio',riscoAVidaResposta:'sim',endereco:{municipio:'Cuiabá',nomeVia:'Rua Teste'},contato:'contato privado'},historico_status:[{status_novo:'recebida',criado_em:'2026-10-26',observacao:'Registro inicial'}],midias_denuncia:[{id:'m1',caminho_storage:'report-id/teste.png',tipo_midia:'imagem'}]});
async function setup(page,role='admin',initialListError=null,comRelatoVinculado=false){
  const dom=new JSDOM(source(page+'.html'),{url:'https://example.invalid/'+page+'.html',runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window;
  w.lucide={createIcons(){}};w.eval(source('account-utils.js'));
  w.localStorage.setItem('reports',JSON.stringify([{protocolo:'DEMO-FORJADA'}]));w.localStorage.setItem('admin',JSON.stringify({perfil:'admin'}));
  const profile={id:'admin-id',nome:'Admin Teste',email:'admin@example.invalid',perfil:role,ativo:true};
  let linkOperacional=comRelatoVinculado, report=raw(),error=null,listError=initialListError,statusCalls=0,userCalls=0,listCalls=0,authCalls=0;
  const users=[{id:'admin-id',nome:'Admin Teste',email:profile.email,papel:'administrador',ativo:true,criado_em:'2026-10-26'},{id:'citizen-id',nome:'Cidadão Teste',email:'citizen@example.invalid',papel:'cidadao',ativo:true,criado_em:'2026-10-26'}];
  const client={
    rpc:async(name,args)=>{
      if(name==='listar_ocorrencias'){
        listCalls++;
        const vinculado={...report,id:'vizinho',numero_operacional:2,protocolo:'QMD-2026-'+'C'.repeat(32),status:'em_analise'};
        return listError?{error:listError}:{data:comRelatoVinculado?[report,vinculado]:[report]};
      }
      if(name==='listar_usuarios_painel')return{data:users};
      if(name==='listar_agrupamentos_operacionais')return {data:linkOperacional?[['report-id','vizinho','report-id'],['vizinho','terceiro','report-id']]:[]};
      if(name==='listar_relacoes_operacionais'){
        const vizinho={id:'vizinho',numero_operacional:2,protocolo:'QMD-2026-'+'C'.repeat(32),municipio:'Cuiabá',criado_em:report.criado_em,justificativa:'Mesmo local e mesma hora'};
        return {data:{vinculados:linkOperacional?[vizinho]:[],sugestoes:linkOperacional?[]:[vizinho]}};
      }
      if(name==='alterar_relacao_operacional'){
        assert.equal(args.p_relato,report.id);
        assert.equal(args.p_outro,'vizinho');
        assert.ok(args.p_justificativa.length>=10);
        linkOperacional=args.p_vincular;
        return{data:true};
      }
      if(name==='alertas_login_administracao')return {data:[{nome:'Conta com alerta',falhas:5,criado_em:'2026-10-26T10:00:00Z'}]};
      if(name==='detalhar_auditoria'){
        assert.equal(args.p_log,'log-teste');
        return {data:[{campo:'papel',anterior:'cidadao',novo:'operador',anterior_registrado:true,novo_registrado:true}]};
      }
      if(name==='listar_avisos_email')return{data:[]};
      if(name==='resumir_denuncias_com_indicios')return{data:{sinalizadas:1,avaliadas:3,relatos:[{
        id:report.id,protocolo:report.protocolo,municipio:'Cuiabá',criado_em:report.criado_em,envio_anonimo:true,vinculado_a_conta:comRelatoVinculado,
        indicios:{risco:'revisar',proximas:2,volume_repetido:false}
      }]}};
      if(name==='resumo_seguranca')return{data:{
        contas_com_login_recente:4,contas_com_login_bloqueado:1,falhas_senha:6,verificacoes_validas:3,verificacoes_validas_madrugada:1,
        contas_em_atencao:[{nome:'Cidadão Teste',falhas_recentes:5}]
      }};
      if(name==='consultar_indicios_triagem'){assert.equal(args.p_denuncia,'report-id');return{data:{
        risco:'atencao_prioritaria',volume_repetido:true,proximas:2,tem_coordenadas:true
      }};}
      if(name==='atualizar_status_ocorrencia'){statusCalls++;if(error)return{error};assert.equal(args.p_versao,report.versao);report={...report,status:args.p_status,versao:report.versao+1};return{};}
      if(name==='editar_usuario_painel'){userCalls++;const u=users.find(u=>u.id===args.p_id);u.nome=args.p_nome;u.papel=args.p_papel;u.ativo=args.p_ativo;return{};}
      throw Error(name);
    },
    from:table=>({select:()=>({
      in:async(_field,ids)=>({data:table==='perfis' && ids.includes('citizen-id')?[{id:'citizen-id',cidade:'Cuiabá',uf:'MT'}]:[]}),
      order:()=>{
        const data=comRelatoVinculado ? [{
          id:'log-teste',ator_id:'admin-id',acao:'UPDATE',entidade:'perfis',registro_id:'cadastro-teste',criado_em:'2026-10-26T10:00:00Z'
        }] : [];
        const historicos=comRelatoVinculado ? Array.from({length:201},(_,i)=>({
          id:'historico-'+i,ator_id:'admin-id',acao:'UPDATE',entidade:'perfis',
          registro_id:'cadastro-antigo-'+i,criado_em:'2025-12-31T23:59:00-04:00'
        })) : [];
        let selecionados=[...data,...historicos];
        const consulta={
          limit:async()=>({data}),
          order:()=>consulta,
          gte:(_campo,data)=>{selecionados=selecionados.filter(l=>Date.parse(l.criado_em)>=Date.parse(data));return consulta;},
          lt:(_campo,data)=>{selecionados=selecionados.filter(l=>Date.parse(l.criado_em)<Date.parse(data));return consulta;},
          range:async(de,ate)=>({data:selecionados.slice(de,ate+1)})
        };
        return consulta;
      }
    })}),
    storage:{from:()=>({createSignedUrl:async()=>({data:{signedUrl:'https://example.invalid/signed-test'}})})}
  };
  w.FIRE_FORCE_SUPABASE={url:'https://example.invalid',publishableKey:'public'};w.AQ.auth={client,current:profile,refresh:async()=>{authCalls++;return profile;},message:e=>e.message};w.AQ.authReady=Promise.resolve(profile);
  w.eval(source('reports-client.js'));w.eval(source('operations-client.js'));w.eval(source('relatorio-dados.js'));if(page==='painel-admin'){w.eval(source('dados/municipios.js'));w.eval(source('js/municipios.js'));w.eval(source('js/gestao-servidor.js'));}w.eval(source(page+'.js'));await flush();
  return{dom,w,profile,get authCalls(){return authCalls;},get listCalls(){return listCalls;},get statusCalls(){return statusCalls;},get userCalls(){return userCalls;},set error(v){error=v;},set listError(v){listError=v;}};
}
for(const page of ['painel-admin','painel-bombeiro']){
  const test=await setup(page,page==='painel-admin'?'admin':'bombeiro'),{w}=test;
  const cabecalho = w.document.querySelector('.painel-cabecalho');
  assert.ok(cabecalho.querySelector('.painel-conta #themeToggle'));
  assert.ok(cabecalho.querySelector('.painel-conta #navUserSlot'));
  assert.equal(cabecalho.querySelectorAll('a').length,1);
  assert.equal(cabecalho.querySelector('#menuBtn'),null);
  assert.doesNotMatch(w.document.body.textContent,/DEMO-FORJADA/);assert.ok(test.listCalls>0);
  assert.equal(test.authCalls,1);
  assert.equal(w.document.getElementById('mapCount').textContent,'0 com localização no mapa · 1 sem coordenadas');
  if(page==='painel-admin'){
    assert.equal(w.document.getElementById('gestaoTotal').textContent,'2');
    w.document.getElementById('aba-seguranca').click();
    await flush();
    assert.equal(w.document.getElementById('conteudo-seguranca').hidden,false);
    assert.equal(w.document.getElementById('segurancaRajadas'),null);
    assert.equal(w.document.getElementById('segurancaAcessos').textContent,'4');
    assert.equal(w.document.getElementById('segurancaLoginBloqueado').textContent,'1');
    assert.equal(w.document.querySelector('#segurancaAlertasLogin strong').textContent,'Conta com alerta');
    assert.equal(w.document.querySelector('#segurancaAlertasLogin time').dateTime,'2026-10-26T10:00:00Z');
    assert.equal(w.document.getElementById('segurancaTotalSinalizadas'),null);
    assert.equal(w.document.getElementById('segurancaTotalAvaliadas'),null);
    const denunciaEmSeguranca=w.document.querySelector('#segurancaDenuncias button');
    assert.match(denunciaEmSeguranca.textContent,/Envio anônimo · Possível mesma ocorrência/);
    denunciaEmSeguranca.click();
    assert.ok(w.document.getElementById('occModalOverlay').classList.contains('open'));
    w.document.getElementById('occModalClose').click();

    assert.equal(w.document.querySelector('#segurancaContas strong').textContent,'Cidadão Teste');
    assert.match(w.document.querySelector('#segurancaContas .seguranca-falhas').textContent,/5 tentativas/);

    assert.equal(w.document.getElementById('gestaoUF').options.length,28);
    assert.equal(w.document.getElementById('gestaoCitizens').textContent,'1');
    assert.match(w.document.getElementById('gestaoTopRegions').textContent,/Cuiabá/);
    w.document.getElementById('gestaoExplore').click();
    assert.equal(w.document.getElementById('conteudo-territorio').hidden,false);
    const city=w.document.getElementById('gestaoCity');
    city.value='cidade ausente';
    city.dispatchEvent(new w.Event('input'));
    assert.match(w.document.getElementById('gestaoTerritoryCount').textContent,/0 cadastros/);
    const tab=w.document.getElementById('aba-operacao');
    tab.click();
    assert.equal(tab.getAttribute('aria-selected'),'true');
    assert.equal(w.document.getElementById('conteudo-operacao').hidden,false);
    assert.equal(w.document.getElementById('conteudo-geral').hidden,true);
  }else{
    const from=w.document.getElementById('opsFrom');
    const to=w.document.getElementById('opsTo');
    from.value='2026-10-27';
    to.value='2026-10-26';
    from.dispatchEvent(new w.Event('change'));
    assert.match(w.document.getElementById('opsDateError').textContent,/data inicial/);
    assert.equal(w.document.getElementById('tableWrap').style.display,'none');
    from.value='2026-10-26';
    from.dispatchEvent(new w.Event('change'));
    assert.equal(w.document.getElementById('opsDateError').textContent,'');
    assert.equal(w.document.getElementById('tableWrap').style.display,'block');
  }
  const details=w.document.querySelector(page==='painel-admin'?'[data-action="view-occ"]':'[data-action="open"]');assert.ok(details,page+': '+w.document.getElementById('toast').textContent);details.click();
  assert.equal(w.AQ.operations.codigoCurto({numeroOperacional:1}),'QMD-000001');
  const tabela = details.closest('table');
  assert.equal(tabela.getAttribute('role'),'table');
  const rotuloProtocolo = tabela.querySelector('tbody .rotulo-celula');
  assert.equal(rotuloProtocolo.textContent, page==='painel-admin' ? 'Referência' : 'Ocorrência');
  assert.equal(rotuloProtocolo.getAttribute('aria-hidden'),'true');
  assert.equal(w.document.querySelector('.email-message-form'),null);
  const botaoRelacoes=[...w.document.querySelectorAll('button')].find(b=>b.textContent==='Conferir relatos relacionados');
  botaoRelacoes.click();
  await flush();
  assert.match(botaoRelacoes.parentElement.textContent,/QMD-000002/);
  assert.doesNotMatch(botaoRelacoes.parentElement.textContent,/QMD-2026-C{32}/);
  const fazerVinculo=w.document.querySelector('.relacao-operacional form');
  fazerVinculo.querySelector('textarea').value='Mesmo local e mesma hora';
  fazerVinculo.dispatchEvent(new w.Event('submit',{cancelable:true}));
  await flush();
  assert.match(botaoRelacoes.parentElement.querySelector('[role=status]').textContent,/Relatos vinculados/);
  const grupos = await w.AQ.operations.agrupamentos();
  const todos = ['vizinho', 'report-id', 'terceiro', 'avulso'].map(id => ({id}));
  const agrupados = w.AQ.operations.agruparRelatos(todos, grupos, todos);
  assert.deepEqual(Array.from(agrupados, r => [r.id, r.totalGrupo]), [['report-id', 3], ['avulso', 1]]);
  const filtrados = w.AQ.operations.agruparRelatos(todos.slice(2), grupos, todos);
  assert.deepEqual(Array.from(filtrados, r => [r.id, r.totalGrupo]), [['terceiro', 3], ['avulso', 1]]);
  const desfazer=[...w.document.querySelectorAll('.relacao-operacional button')].find(b=>b.textContent==='Desfazer vínculo');
  assert.equal(Boolean(desfazer),page==='painel-admin');

  const verIndicios=[...w.document.querySelectorAll('button')].find(botao=>botao.textContent==='Ver indícios');
  verIndicios.click();
  await flush();
  assert.match(verIndicios.parentElement.querySelector('[role=status]').textContent,/Atenção prioritária.*2 relato\(s\).*Volume recente/);

  assert.match(w.document.body.textContent,/Situação do fogo/);
  assert.equal(w.document.body.textContent.includes('contato privado'),page==='painel-admin');
  const form=w.document.querySelector('.status-update-form');assert.ok(form);
  form.querySelector('select').value='analise';form.querySelector('textarea').value='Equipe verificando o local.';
  form.dispatchEvent(new w.Event('submit',{cancelable:true}));form.dispatchEvent(new w.Event('submit',{cancelable:true}));await flush();assert.equal(test.statusCalls,1);
  w.document.querySelector(page==='painel-admin'?'[data-action="view-occ"]':'[data-action="open"]').click();
  test.error={code:'PT409',message:'conflict'};const second=w.document.querySelector('.status-update-form');second.querySelector('select').value='em_andamento';second.querySelector('textarea').value='Não perder esta observação';second.dispatchEvent(new w.Event('submit',{cancelable:true}));await flush();
  assert.match(w.document.getElementById('toast').textContent,/ocorrência mudou/);assert.equal(second.querySelector('textarea').value,'Não perder esta observação');
  if(page==='painel-admin'){
    w.document.querySelector('[data-action="edit-user"][data-id="citizen-id"]').click();assert.equal(w.document.getElementById('editUserEmail').readOnly,true);
    w.document.getElementById('editUserName').value='Nome corrigido';w.document.getElementById('userModalSave').click();await flush();assert.equal(test.userCalls,1);assert.match(w.document.getElementById('userBody').textContent,/Nome corrigido/);
  }
  const atualizar = w.document.getElementById(page==='painel-admin'?'gestaoRefresh':'refreshBtn');
  atualizar.click();
  assert.equal(atualizar.dataset.atualizacao,'carregando');
  await flush();
  assert.equal(atualizar.dataset.atualizacao,'pronto');
  assert.equal(atualizar.parentElement.querySelector('[role="status"]').textContent,'Dados atualizados.');
  // Exercita a geração do arquivo nos dois painéis, inclusive revogação e falha.
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;
  w.eval(source('bibliotecas/pdf/jspdf.umd.min.js'));
  const JsPdf=w.jspdf.jsPDF;
  let pdf;
  const pdfText=[];
  w.jspdf.jsPDF=function(){
    const document=new JsPdf();
    const text=document.text.bind(document);
    document.text=(value,...args)=>{pdfText.push(value);return text(value,...args);};
    document.save=filename=>{assert.match(filename,/^ocorrencias-\d{4}-\d{2}-\d{2}\.pdf$/);pdf=document.output();};
    return document;
  };
  let blob,downloads=0;w.Blob=Blob;w.URL.createObjectURL=b=>{blob=b;return 'blob:teste';};w.URL.revokeObjectURL=()=>{};
  w.HTMLAnchorElement.prototype.click=function(){downloads++;assert.match(this.download,/^ocorrencias-\d{4}-\d{2}-\d{2}\.csv$/);};
  const dependenciasPdf=[];
  const appendHead=w.document.head.append.bind(w.document.head);
  w.document.head.append=(script)=>{
    if(!script.src?.includes('/pdf/') && !script.src?.endsWith('/js/relatorio-pdf.js'))return appendHead(script);
    const caminho=new URL(script.src).pathname.slice(1);
    dependenciasPdf.push(caminho);
    appendHead(script);
    w.eval(source(caminho));
    script.dispatchEvent(new w.Event('load'));
  };
  w.eval(source('relatorios.js'));await flush();
  const el=id=>w.document.getElementById(id),change=()=>el('reportDialog').dispatchEvent(new w.Event('change'));
  el('exportBtn').click();await flush();assert.equal(el('reportDialog').open,true);assert.equal(el('reportPreviewBody'),null);assert.equal(el('reportUF').options[1].value,'MT');
  el('reportAll').click();
  if(page==='painel-bombeiro'){
    for(const id of ['descricao','contato','denunciante','anonima'])assert.equal(el('reportColumns').querySelector(`[value="${id}"]`),null);
    const forged=w.document.createElement('input');forged.type='checkbox';forged.name='reportColumn';forged.value='contato';forged.checked=true;el('reportColumns').append(forged);
  }
  const beforeExport=test.listCalls;el('reportDownload').click();el('reportDownload').click();await flush();
  assert.equal(downloads,1);assert.equal(test.listCalls,beforeExport+1);
  const csv=await blob.text();assert.match(csv,/Tamanho do fogo/);assert.match(csv,/QMD-000001/);
  if(page==='painel-admin')assert.match(csv,/contato privado/);else assert.doesNotMatch(csv,/contato privado|citizen@example.invalid|Contato informado|E-mail do denunciante/);
  assert.equal(dependenciasPdf.length,0);
  el('reportPdf').click();await flush();
  assert.deepEqual(dependenciasPdf,['bibliotecas/pdf/fontes.js','js/relatorio-pdf.js']);
  assert.match(pdf,/^%PDF-/);
  assert.match(pdfText.flat().join(''),/QMD-000001/);
  if(page==='painel-admin')assert.match(pdfText.join(' '),/contato privado/);else assert.doesNotMatch(pdfText.join(' '),/contato privado|citizen@example.invalid/);
  el('reportStart').value='2099-01-01';change();assert.equal(el('reportDownload').disabled,true);
  el('reportStart').value='';change();assert.equal(el('reportDownload').disabled,false);
  el('reportDialog').close();test.listError={code:'42501'};el('exportBtn').click();await flush();
  assert.equal(el('reportSummary').textContent,'');assert.equal(el('reportDownload').disabled,true);assert.match(el('reportError').textContent,/permissão/);
  test.listError=null;el('reportDialog').close();el('exportBtn').click();await flush();
  test.profile.perfil='cidadao';el('reportDownload').click();await flush();
  assert.equal(downloads,1);assert.equal(el('reportSummary').textContent,'');assert.equal(el('reportDownload').disabled,true);
  const points=w.AQ.operations.mapPoints([{endereco:{municipio:'Cuiabá'}},{endereco:{coordenadas:{latitude:-15.6}}},{endereco:{coordenadas:{latitude:'-15.6',longitude:-56.1}}},{endereco:{coordenadas:{latitude:NaN,longitude:-56.1}}},{endereco:{coordenadas:{latitude:-15.6,longitude:-56.1}}}]);
  assert.equal(points.length,1);assert.equal(points[0].latitude,-15.6);assert.equal(points[0].longitude,-56.1);
  assert.match(w.AQ.operations.mapSummary(5,1),/1 com localização no mapa · 4 sem coordenadas/);
  assert.match(w.AQReportData.csv([['=SUM(A1:A2)','+1','-1','@x','\t=1','texto;"com aspas"']]),/"'=SUM\(A1:A2\)";"'\+1";"'-1";"'@x";"'\t=1";"texto;""com aspas"""/);
  domCleanup(test);
}
function domCleanup(test){test.dom.window.close();}
for (const [pagina,perfil,modo,situacao,corpo] of [
  ['painel-admin','admin','occViewFilter','occStatusFilter','occBody'],
  ['painel-bombeiro','bombeiro','opsViewFilter','filterStatus','tableBody']
]) {
  const visaoRelatos = await setup(pagina,perfil,null,true);
  const docRelatos = visaoRelatos.w.document;
  const alternarRelatos = docRelatos.getElementById(modo);
  const filtroStatus = docRelatos.getElementById(situacao);
  const mudarFiltro = (campo,valor) => {
    campo.value=valor;
    campo.dispatchEvent(new visaoRelatos.w.Event('change'));
  };
  const linhasOcorrencias = () => [...docRelatos.querySelectorAll('#'+corpo+' tr')];
  assert.equal(linhasOcorrencias().length,1);
  assert.match(linhasOcorrencias()[0].textContent,/2 relatos no grupo/);
  mudarFiltro(alternarRelatos,'todos');
  assert.equal(linhasOcorrencias().length,2);
  assert.ok(linhasOcorrencias().some(linha=>/Relato vinculado/.test(linha.textContent)));
  mudarFiltro(filtroStatus,'analise');
  assert.equal(linhasOcorrencias().length,1);
  assert.match(linhasOcorrencias()[0].textContent,/QMD-000002/);
  linhasOcorrencias()[0].querySelector('button').click();
  assert.ok(docRelatos.querySelector('[data-triagem-atualizacao] .status-update-form'));
  assert.ok(docRelatos.querySelector('[data-triagem-contexto] .triagem-detalhe-card'));
  assert.doesNotMatch(docRelatos.body.textContent,/Identificador interno|QMD-2026-[BC]{32}/);
  assert.doesNotMatch(docRelatos.body.innerHTML,/QMD-2026-[BC]{32}/);
  mudarFiltro(filtroStatus,'');
  mudarFiltro(alternarRelatos,'grupos');
  assert.equal(linhasOcorrencias().length,1);
  domCleanup(visaoRelatos);
}
console.log('PASS: os dois painéis alternam relatos agrupados e individuais e exibem apenas a referência de seis dígitos.');
const exportacaoAdmin = await setup('painel-admin','admin',null,true);
const exportWindow = exportacaoAdmin.w;
const elemento = id => exportWindow.document.getElementById(id);
exportWindow.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
exportWindow.HTMLDialogElement.prototype.close=function(){this.open=false;};
let arquivoAba, conteudoAba;
exportWindow.Blob=Blob;
exportWindow.URL.createObjectURL=blob=>{conteudoAba=blob;return 'blob:relatorio-aba';};
exportWindow.URL.revokeObjectURL=()=>{};
exportWindow.HTMLAnchorElement.prototype.click=function(){arquivoAba=this.download;};
exportWindow.eval(source('relatorios.js'));await flush();
elemento('aba-seguranca').click();await flush();
assert.match(elemento('segurancaDenuncias').textContent,/Vinculada a usuário · Possível mesma ocorrência/);
elemento('aba-auditoria').click();
const detalhesAudit = elemento('logBody').querySelector('details');
detalhesAudit.open = true;
detalhesAudit.dispatchEvent(new exportWindow.Event('toggle'));
await flush();
assert.match(detalhesAudit.textContent,/Antes: Cidadão/);
assert.match(detalhesAudit.textContent,/Depois: Bombeiro/);
elemento('userPerfilFilter').value='cidadao';
elemento('userPerfilFilter').dispatchEvent(new exportWindow.Event('change'));
for (const [aba,arquivo,esperado] of [
  ['usuarios','usuarios',/Cidadão Teste/],['territorio','territorio',/Cuiabá/],
  ['auditoria','auditoria',/cadastro-antigo-200/],['seguranca','seguranca',/Conta com alerta/],
  ['operacao','ocorrencias',/QMD-000001/],['geral','ocorrencias',/QMD-000002/]
]) {
  elemento('aba-'+aba).click();await flush();
  elemento('exportBtn').click();await flush();
  assert.equal(elemento('reportDialog').open,true);
  if (aba==='operacao') assert.equal(elemento('exportBtn').textContent,'Exportar denúncias');
  if (aba==='geral') assert.equal(elemento('exportBtn').textContent,'Exportar relatório');
  assert.equal(elemento('reportDialog').querySelector('.report-filters').hidden,arquivo!=='ocorrencias');
  if (aba==='auditoria') {
    assert.match(elemento('reportSummary').textContent,/202 registro/);
    elemento('reportAuditoriaInicio').value='2025-01-01';
    elemento('reportAuditoriaFim').value='2025-12-31';
    elemento('reportAuditoriaFim').dispatchEvent(new exportWindow.Event('change',{bubbles:true}));
    assert.equal(elemento('reportDownload').disabled,true);
    elemento('reportAplicarPeriodo').click();await flush();
    assert.match(elemento('reportSummary').textContent,/201 registro/);
  }
  if (aba==='usuarios') {
    const email=elemento('reportColumns').querySelector('input[value="1"]');
    email.checked=false;
    email.dispatchEvent(new exportWindow.Event('change',{bubbles:true}));
  }
  if (aba==='territorio') {
    const busca=elemento('reportBuscaAba');
    busca.value='municipio inexistente';
    busca.dispatchEvent(new exportWindow.Event('input'));
    assert.equal(elemento('reportDownload').disabled,true);
    busca.value='cuiaba';
    busca.dispatchEvent(new exportWindow.Event('input'));
    assert.equal(elemento('reportDownload').disabled,false);
  }
  if (aba==='seguranca') {
    const categoria=elemento('reportOpcoesAba').querySelector('select');
    categoria.value='Alerta de login';
    categoria.dispatchEvent(new exportWindow.Event('change',{bubbles:true}));
  }
  elemento('reportDownload').click();await flush();
  assert.match(arquivoAba,new RegExp('^'+arquivo+'-'));
  const csvAba=await conteudoAba.text();
  assert.match(csvAba,esperado);
  if (aba==='usuarios') assert.doesNotMatch(csvAba,/Admin Teste|E-mail|citizen@example.invalid/);
  if (aba==='seguranca') assert.doesNotMatch(csvAba,/Contas com login recente|Denúncia para revisar/);
  if (aba==='operacao') assert.doesNotMatch(csvAba,/QMD-000002/);
  elemento('reportDialog').close();
}
exportWindow.TextEncoder=TextEncoder;
exportWindow.TextDecoder=TextDecoder;
exportWindow.eval(source('bibliotecas/pdf/jspdf.umd.min.js'));
exportWindow.eval(source('js/relatorio-pdf.js'));
const amostraCompacta = [['Referência','Município','Situação','Data','Tamanho','Tipo']];
for (let n=1; n<=40; n++) amostraCompacta.push(['QMD-'+String(n).padStart(6,'0'),'Cuiabá','Em análise','2026-10-26','Médio','Queimada']);
const pdfCompacto = exportWindow.AQCompactPDF.create({rows:amostraCompacta});
assert.ok(pdfCompacto.internal.getNumberOfPages()<=3);
console.log('PASS: CSV específico em todas as abas e PDF compacto de 40 registros em até três páginas.');
domCleanup(exportacaoAdmin);
const denied=await setup('painel-admin','cidadao');assert.equal(denied.listCalls,0);domCleanup(denied);
for(const f of ['painel-admin.js','painel-bombeiro.js','relatorios.js'])assert.doesNotMatch(source(f),/localStorage/);
const partial=await setup('painel-admin','admin',{code:'42501'});
assert.match(partial.w.document.getElementById('gestaoTopRegions').textContent,/Cuiabá/);
assert.equal(partial.w.document.getElementById('gestaoTerritoryError').textContent,'');
domCleanup(partial);
console.log('PASS: filtros UF/município, exportação sem prévia, permissões e território com RPC anterior e falha nas ocorrências.');

const themeDom=new JSDOM('<html data-theme="light"></html>',{runScripts:'outside-only'});
const themeWindow=themeDom.window;
themeWindow.eval(source('heatmap-layer.js'));
const mapThemes=[],layerThemes=[];
themeWindow.AQHeatmapLayer.bindTheme({setOptions:options=>mapThemes.push(options.styles)}, {setTheme:theme=>layerThemes.push(theme)});
assert.ok(mapThemes[0].some(rule=>rule.stylers[0].color==='#f4e3d2'));
themeWindow.document.documentElement.dataset.theme='dark';
await flush();
assert.ok(mapThemes[1].length>0);
themeWindow.document.documentElement.dataset.theme='light';
await flush();
assert.deepEqual(mapThemes[2],mapThemes[0]);
assert.deepEqual(layerThemes,['light','dark','light']);
themeDom.window.close();
console.log('PASS: a camada de calor e o mapa acompanham o tema em tempo real.');

const mapDom=new JSDOM('<div id="map"></div>',{runScripts:'outside-only'});
const mapWindow=mapDom.window;
const mapNode=mapWindow.document.getElementById('map');
mapNode.getBoundingClientRect=()=>({width:600,height:400});
let zoom=4;
const radii=[];
mapWindow.HTMLCanvasElement.prototype.getContext=()=>({
  createRadialGradient(_x,_y,_r,_cx,_cy,radius){
    radii.push(radius);
    return {addColorStop(){}};
  },
  fillRect(){},
  getImageData:()=>({data:new Uint8ClampedArray(0)}),
  putImageData(){},
});
mapWindow.google={maps:{OverlayView:class{
  setMap(map){this.map=map;}
  getMap(){return this.map;}
  getPanes(){return {overlayLayer:mapNode};}
  getProjection(){return {fromLatLngToDivPixel:()=>({x:300,y:200})};}
}}};
mapWindow.eval(source('heatmap-layer.js'));
const map={
  getDiv:()=>mapNode,
  getCenter:()=>({lat:-13,lng:-55}),
  getZoom:()=>zoom,
};
const heatmap=new mapWindow.AQHeatmapLayer({map,radius:34});
heatmap.onAdd();
heatmap.setData([{location:{lat:-13,lng:-55},weight:1}]);
zoom=6;heatmap.draw();
zoom=10;heatmap.draw();
zoom=17;heatmap.draw();
assert.ok(radii[0]>=12 && radii[0]<=17);
assert.ok(radii[1]>radii[0] && radii[1]<24);
assert.deepEqual(radii.slice(2),[34,34]);
heatmap.onRemove();
mapDom.window.close();
console.log('PASS: os focos encolhem nas vistas Brasil e Mato Grosso e mantêm o tamanho máximo ao aproximar.');
