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
  let exportRecords=[],opening=false,downloading=false;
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
    exportRecords=[];$('reportError').textContent=message;$('reportSummary').textContent='';setDownloadsDisabled(true);
  }
  const filters=()=>({start:$('reportStart').value,end:$('reportEnd').value,uf:$('reportUF').value,city:$('reportCity').value,status:$('reportStatus').value});
  const selected=()=>[...dialog.querySelectorAll('input[name="reportColumn"]:checked')].map(c=>c.value);
  let configuredRole=null;
  function configure(current){
    configuredRole=current;
    $('reportRoleNote').textContent=current==='admin'?'Administrador: campos operacionais e administrativos disponíveis.':'Bombeiro: apenas campos operacionais. Contatos e identificação do denunciante são exclusivos do administrador.';
    $('reportColumns').innerHTML=api.allowed(current).map(c=>`<label class="report-column"><input type="checkbox" name="reportColumn" value="${c.id}" ${c.default?'checked':''}> <span>${esc(c.title)}${c.admin?' <small>Administrativo</small>':''}</span></label>`).join('');
  }
  function build(){
    const current=role();if(!current)throw Error('Sua sessão não tem permissão para gerar este relatório.');
    if(current!==configuredRole){configure(current);throw Error('Seu perfil foi atualizado. Revise os campos do relatório.');}
    const rows=api.filter(records(),filters());
    return api.build(rows,selected(),current);
  }
  function updateSummary(){
    try{
      const rows=build();
      $('reportError').textContent='';
      $('reportSummary').textContent=`${rows.length-1} ocorrência(s) • ${rows[0].length} campo(s) selecionado(s).`;
      setDownloadsDisabled(downloading||rows.length===1);
    }catch(e){$('reportError').textContent=e.message;$('reportSummary').textContent='';setDownloadsDisabled(true);}
  }
  async function open(event){
    event?.preventDefault();
    if(opening||downloading)return;opening=true;clearResults();
    try{
    exportRecords=await AQ.operations.list();
    const current=role();
    if(!current)throw Error('Entre com um perfil autorizado para exportar relatórios.');
    configure(current);
    const uf = $('reportUF');
    const previous = uf.value;
    const states = [...new Set(records().map(api.ufOf).filter(Boolean))].sort();
    uf.replaceChildren(new Option('Todas as UFs', ''), ...states.map(value => new Option(value, value)));
    if (states.includes(previous)) uf.value = previous;
    updateCities();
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
  $('reportAll').addEventListener('click',()=>{dialog.querySelectorAll('input[name="reportColumn"]').forEach(c=>c.checked=true);updateSummary()});
  $('reportDefault').addEventListener('click',()=>{const current=role();if(current)configure(current);updateSummary()});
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
    if(downloading)return;downloading=true;setDownloadsDisabled(true);
    try{
      exportRecords=await AQ.operations.list();
      const rows=build();if(rows.length===1)throw Error('Nenhuma ocorrência para exportar.');
      const filename=`ocorrencias-${api.dateKey(Date.now())}.${format}`;
      if (format === 'pdf') {
        $('reportSummary').textContent = 'Preparando PDF…';
        await prepararPdf();
        window.AQCompactPDF.create({rows,filters:filters(),perfil:role()}).save(filename);
      } else {
        const url=URL.createObjectURL(new Blob([api.csv(rows)],{type:'text/csv;charset=utf-8'}));
        const link=document.createElement('a');link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      }
      $('reportError').textContent='';$('reportSummary').textContent=`Relatório exportado: ${rows.length-1} ocorrência(s), com os campos selecionados.`;
    }catch(e){clearResults(e.message);}
    finally{downloading=false;try{setDownloadsDisabled(build().length===1);}catch(_){setDownloadsDisabled(true);}}
  }
  $('reportDownload').addEventListener('click',()=>download('csv'));
  pdfButton?.addEventListener('click',()=>download('pdf'));
  window.addEventListener('aq-reports-updated',()=>{if(dialog.open){$('reportError').textContent='Ocorrências atualizadas. Reabra o relatório para atualizar os filtros.';}});
})();

})();
