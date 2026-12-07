(async function () {
try { await AQ.authReady; } catch (error) {
  const box = document.createElement("p"); box.setAttribute("role", "alert");
  box.textContent = AQ.auth.message(error); document.body.prepend(box); return;
}
/* O botão original abre a configuração; nenhum arquivo é baixado ao abrir. */
(() => {
  const dialog=document.getElementById('reportDialog'),trigger=document.getElementById('exportBtn');
  if(!dialog || !trigger || !window.AQReportData)return;
  const api=window.AQReportData,$=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let exportRecords=[],linhasDaAba=[],contexto={},opening=false,downloading=false;
  const pdfButton=$('reportPdf');
  function setDownloadsDisabled(disabled){
    $('reportDownload').disabled=disabled;
    if(pdfButton)pdfButton.disabled=disabled;
  }
  function role(){
    const mode=document.body.dataset.reportRole;
    const session=AQ.auth.current;
    if(!session || session.ativo===false)return null;
    const profile=AQ.auth.current?.perfil;
    if(mode==='admin')return profile==='admin'?'admin':null;
    return ['admin','bombeiro'].includes(profile)?'bombeiro':null;
  }
  function records(){return exportRecords;}
  function clearResults(message=''){
    exportRecords=[];linhasDaAba=[];$('reportError').textContent=message;$('reportSummary').textContent='';setDownloadsDisabled(true);
  }
  const filters=()=>({start:$('reportStart').value,end:$('reportEnd').value,uf:$('reportUF').value,city:$('reportCity').value,status:$('reportStatus').value});
  const periodoAuditoria=()=>({inicio:$('reportAuditoriaInicio').value,fim:$('reportAuditoriaFim').value});
  let periodoConsultado;
  const selected=()=>[...dialog.querySelectorAll('input[name="reportColumn"]:checked')].map(c=>c.value);
  let configuredRole=null;
  function configure(current){
    configuredRole=current;
    $('reportRoleNote').textContent=current==='admin'?'Administrador: campos operacionais e administrativos disponíveis.':'Bombeiro: apenas campos operacionais. Contatos e identificação do denunciante são exclusivos do administrador.';
    $('reportColumns').innerHTML=api.allowed(current).map(c=>`<label class="report-column"><input type="checkbox" name="reportColumn" value="${c.id}" ${c.default?'checked':''}> <span>${esc(c.title)}${c.admin?' <small>Administrativo</small>':''}</span></label>`).join('');
  }
  const normalizar = valor => String(valor ?? '').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').trim();
  function configurarColunasDaAba() {
    $('reportColumns').innerHTML=(linhasDaAba[0] || []).map((titulo,i)=>
      `<label class="report-column"><input type="checkbox" name="reportColumn" value="${i}" checked> <span>${esc(titulo)}</span></label>`
    ).join('');
  }
  function configurarFiltrosDaAba() {
    $('reportBuscaAba').value='';
    const [cabecalho,...linhas] = linhasDaAba;
    $('reportOpcoesAba').replaceChildren(...contexto.filtros.map(i => {
      const rotulo=document.createElement('label');
      const campo=document.createElement('select');
      campo.dataset.coluna=String(i);
      rotulo.append(cabecalho[i],campo);
      const valores=[...new Set(linhas.map(linha=>String(linha[i])).filter(Boolean))]
        .sort((a,b)=>a.localeCompare(b,'pt-BR'));
      campo.replaceChildren(new Option('Todos', ''), ...valores.map(valor=>new Option(valor,valor)));
      return rotulo;
    }));
  }
  function montarRecorteDaAba() {
    const [cabecalho,...linhas] = linhasDaAba;
    const campos = selected();
    const indices = cabecalho.map((_,i)=>i).filter(i=>campos.includes(String(i)));
    if (!indices.length) throw Error('Selecione pelo menos um campo para o relatório.');
    const recortes = [...$('reportOpcoesAba').querySelectorAll('select')].filter(campo=>campo.value);
    const busca = normalizar($('reportBuscaAba').value);
    const filtradas = linhas.filter(linha=>
      recortes.every(campo=>String(linha[Number(campo.dataset.coluna)])===campo.value) &&
      (!busca || linha.some(valor=>normalizar(valor).includes(busca)))
    );
    return [cabecalho,...filtradas].map(linha=>indices.map(i=>linha[i]));
  }
  function build(){
    const current=role();if(!current)throw Error('Sua sessão não tem permissão para gerar este relatório.');
    if (contexto.carregar) {
      if (current!=='admin') throw Error('Sua sessão não tem permissão para gerar este relatório.');
      if (!linhasDaAba.length) throw Error('Não foi possível consultar os dados da aba.');
      if (contexto.porPeriodo && JSON.stringify(periodoAuditoria()) !== JSON.stringify(periodoConsultado)) {
        throw Error('Clique em Aplicar período para consultar as datas escolhidas.');
      }
      return montarRecorteDaAba();
    }
    if(current!==configuredRole){configure(current);throw Error('Seu perfil foi atualizado. Revise os campos do relatório.');}
    const rows=api.filter(records(),filters());
    return api.build(rows,selected(),current);
  }
  function updateSummary(){
    try{
      const rows=build();
      $('reportError').textContent='';
      $('reportSummary').textContent=`${rows.length-1} ${contexto.carregar?'registro(s)':'ocorrência(s)'} • ${rows[0].length} campo(s).`;
      setDownloadsDisabled(downloading||rows.length===1);
    }catch(e){$('reportError').textContent=e.message;$('reportSummary').textContent='';setDownloadsDisabled(true);}
  }
  async function carregarDados() {
    const atual = role();
    if (!atual || (contexto.carregar && atual !== 'admin')) {
      throw Error('Entre com um perfil autorizado para exportar relatórios.');
    }
    if (contexto.carregar) {
      const periodo = contexto.porPeriodo ? periodoAuditoria() : undefined;
      const [cabecalho,...linhas] = await contexto.carregar(periodo);
      periodoConsultado = periodo;
      linhasDaAba=[cabecalho,...linhas.map(linha=>cabecalho.map((_,i)=>linha[i]??''))];
    } else exportRecords=await (contexto.ocorrencias ? contexto.ocorrencias() : AQ.operations.list());
  }
  async function open(event){
    event?.preventDefault();
    if(opening||downloading)return;
    opening=true;
    contexto=role()==='admin' ? (AQ.relatorioAdminAtual?.() || {}) : {};
    clearResults();
    $('reportTitle').textContent=contexto.titulo || 'Personalizar relatório';
    $('reportRoleNote').textContent=contexto.descricao || '';
    dialog.querySelector('.report-filters').hidden=Boolean(contexto.carregar);
    const periodo=$('reportPeriodoAuditoria');
    if (periodo) periodo.hidden=!contexto.porPeriodo;
    const filtrosDaAba=$('reportFiltrosAba');
    if (filtrosDaAba) {
      filtrosDaAba.hidden=!contexto.carregar;
      $('reportOpcoesAba').replaceChildren();
      $('reportBuscaAba').value='';
    }
    try{
      await carregarDados();
      if (contexto.carregar) {
        configurarColunasDaAba();
        configurarFiltrosDaAba();
      } else {
        configure(role());
        const uf = $('reportUF');
        const previous = uf.value;
        const states = [...new Set(records().map(api.ufOf).filter(Boolean))].sort();
        uf.replaceChildren(new Option('Todas as UFs', ''), ...states.map(value => new Option(value, value)));
        if (states.includes(previous)) uf.value = previous;
        updateCities();
      }
      updateSummary();dialog.showModal();
    }catch(error){clearResults(error.message);dialog.showModal();}
    finally{opening=false;}
  }
  function updateCities() {
    const field = $('reportCity');
    const previous = field.value;
    const uf = $('reportUF').value;
    const cities = [...new Set(records()
      .filter(record => !uf || api.ufOf(record) === uf)
      .map(record => record.endereco?.municipio).filter(Boolean))]
      .sort((a,b) => a.localeCompare(b,'pt-BR'));
    field.replaceChildren(new Option('Todos os municípios', ''), ...cities.map(city => new Option(city, city)));
    if (cities.includes(previous)) field.value = previous;
  }
  $('reportUF').addEventListener('change', updateCities);
  trigger.addEventListener('click',open);
  trigger.disabled=!role();
  document.querySelectorAll('[data-open-report]').forEach(button=>button.addEventListener('click',open));
  $('reportClose').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>trigger.focus());
  dialog.addEventListener('change',updateSummary);
  $('reportBuscaAba')?.addEventListener('input',updateSummary);
  $('reportAplicarPeriodo')?.addEventListener('click',async event=>{
    if (opening || downloading) return;
    opening=true;
    const botao=event.currentTarget;
    botao.disabled=true;
    setDownloadsDisabled(true);
    $('reportError').textContent='';
    $('reportSummary').textContent='Consultando histórico…';
    try {
      await carregarDados();
      configurarFiltrosDaAba();
    } catch (error) {
      clearResults(error.message);
    } finally {
      opening=false;
      botao.disabled=false;
      if (linhasDaAba.length) updateSummary();
    }
  });
  $('reportAll').addEventListener('click',()=>{dialog.querySelectorAll('input[name="reportColumn"]').forEach(c=>c.checked=true);updateSummary()});
  $('reportDefault').addEventListener('click',()=>{const current=role();if(contexto.carregar)configurarColunasDaAba();else if(current)configure(current);updateSummary()});
  let carregamentoPdf;
  function prepararPdf() {
    if (carregamentoPdf) return carregamentoPdf;
    const dependencias = [
      ['bibliotecas/pdf/jspdf.umd.min.js', () => window.jspdf?.jsPDF],
      ['bibliotecas/pdf/fontes.js', () => window.AQPDFTypography],
      ['js/relatorio-pdf.js', () => window.AQCompactPDF]
    ];
    carregamentoPdf = Promise.all(dependencias.map(([caminho, pronto]) => {
      if (pronto()) return;
      return new Promise((resolver, rejeitar) => {
        const script = document.createElement('script');
        script.src = caminho;
        script.onload = () => pronto() ? resolver() : erro();
        script.onerror = erro;
        function erro() {
          script.remove();
          rejeitar(Error('Não foi possível carregar o gerador de PDF. Tente novamente.'));
        }
        document.head.append(script);
      });
    })).catch(erro => {
      carregamentoPdf = null;
      throw erro;
    });
    return carregamentoPdf;
  }
  async function download(format){
    if(downloading||opening)return;downloading=true;setDownloadsDisabled(true);
    try{
      await carregarDados();
      const rows=build();if(rows.length===1)throw Error('Nenhum registro para exportar.');
      const filename=`${contexto.arquivo || 'ocorrencias'}-${api.dateKey(Date.now())}.${format}`;
      if (format === 'pdf') {
        $('reportSummary').textContent = 'Preparando PDF…';
        await prepararPdf();
        if (!role()) throw Error('Sua sessão não tem permissão para gerar este relatório.');
        window.AQCompactPDF.create({
          rows, filters:contexto.carregar ? null : filters(), perfil:role(),
          titulo:contexto.titulo, descricao:contexto.porPeriodo
            ? `Período em Cuiabá · Início: ${periodoConsultado.inicio || 'sem limite'} · Fim: ${periodoConsultado.fim || 'sem limite'}`
            : contexto.descricao
        }).save(filename);
      } else {
        const url=URL.createObjectURL(new Blob([api.csv(rows)],{type:'text/csv;charset=utf-8'}));
        const link=document.createElement('a');link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      }
      $('reportError').textContent='';$('reportSummary').textContent=`Relatório exportado: ${rows.length-1} ${contexto.carregar?'registro(s)':'ocorrência(s), com os campos selecionados'}.`;
    }catch(e){clearResults(e.message);}
    finally{downloading=false;try{setDownloadsDisabled(build().length===1);}catch(_){setDownloadsDisabled(true);}}
  }
  $('reportDownload').addEventListener('click',()=>download('csv'));
  pdfButton?.addEventListener('click',()=>download('pdf'));
  window.addEventListener('aq-reports-updated',()=>{if(dialog.open){$('reportError').textContent='Ocorrências atualizadas. Reabra o relatório para atualizar os filtros.';}});
})();

})();
