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
  function clearPreview(message=''){
    exportRecords=[];$('reportError').textContent=message;$('reportSummary').textContent='';
    $('reportPreviewHead').innerHTML='';$('reportPreviewBody').innerHTML='';setDownloadsDisabled(true);
  }
  const filters=()=>({start:$('reportStart').value,end:$('reportEnd').value,city:$('reportCity').value,status:$('reportStatus').value});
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
  function preview(){
    try{
      const rows=build();
      $('reportError').textContent='';
      $('reportSummary').textContent=`${rows.length-1} ocorrência(s) • ${rows[0].length} campo(s) selecionado(s). Prévia de até 5 ocorrências.`;
      $('reportPreviewHead').innerHTML='<tr>'+rows[0].map(c=>`<th scope="col">${esc(c)}</th>`).join('')+'</tr>';
      $('reportPreviewBody').innerHTML=rows.length>1?rows.slice(1,6).map(row=>'<tr>'+row.map(c=>`<td>${esc(c)}</td>`).join('')+'</tr>').join(''):`<tr><td colspan="${rows[0].length}">Nenhuma ocorrência encontrada para estes filtros.</td></tr>`;
      setDownloadsDisabled(downloading||rows.length===1);
    }catch(e){$('reportError').textContent=e.message;$('reportSummary').textContent='';$('reportPreviewHead').innerHTML='';$('reportPreviewBody').innerHTML='';setDownloadsDisabled(true);}
  }
  async function open(event){
    event?.preventDefault();
    if(opening||downloading)return;opening=true;clearPreview();
    try{
    exportRecords=await AQ.operations.list();
    const current=role();
    if(!current)throw Error('Entre com um perfil autorizado para exportar relatórios.');
    configure(current);
    const previous=$('reportCity').value;
    const cities=[...new Set(records().map(r=>r.endereco?.municipio).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    $('reportCity').innerHTML='<option value="">Todos os municípios</option>'+cities.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
    if(cities.includes(previous))$('reportCity').value=previous;
    preview();dialog.showModal();
    }catch(error){clearPreview(error.message);dialog.showModal();}
    finally{opening=false;}
  }
  trigger.addEventListener('click',open);
  trigger.disabled=!role();
  document.querySelectorAll('[data-open-report]').forEach(button=>button.addEventListener('click',open));
  $('reportClose').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>trigger.focus());
  dialog.addEventListener('change',preview);
  $('reportAll').addEventListener('click',()=>{dialog.querySelectorAll('input[name="reportColumn"]').forEach(c=>c.checked=true);preview()});
  $('reportDefault').addEventListener('click',()=>{const current=role();if(current)configure(current);preview()});
  function savePdf(rows, filename){
    const Pdf=window.jspdf?.jsPDF;
    if(!Pdf)throw Error('Não foi possível carregar o gerador de PDF.');
    const pdf=new Pdf();
    pdf.setFontSize(11);
    const margin=15, lineHeight=5;
    const width=pdf.internal.pageSize.getWidth()-2*margin;
    const bottom=pdf.internal.pageSize.getHeight()-margin;
    let y=margin;
    const write=text=>{
      for(const line of pdf.splitTextToSize(text,width)){
        if(y>bottom){pdf.addPage();y=margin;}
        pdf.text(line,margin,y);
        y+=lineHeight;
      }
    };
    write('Alerta Queimada · Relatório de ocorrências');
    const [headings,...records]=rows;
    for(const [index,record] of records.entries()){
      y+=lineHeight;
      write(`Ocorrência ${index+1} de ${records.length}`);
      for(const [column,heading] of headings.entries())write(`${heading}: ${record[column]}`);
    }
    pdf.save(filename);
  }
  async function download(format){
    if(downloading)return;downloading=true;setDownloadsDisabled(true);
    try{
      exportRecords=await AQ.operations.list();
      const rows=build();if(rows.length===1)throw Error('Nenhuma ocorrência para exportar.');
      const filename=`ocorrencias-${api.dateKey(Date.now())}.${format}`;
      if(format==='pdf')savePdf(rows,filename);
      else{
        const url=URL.createObjectURL(new Blob([api.csv(rows)],{type:'text/csv;charset=utf-8'}));
        const link=document.createElement('a');link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      }
      $('reportError').textContent='';$('reportSummary').textContent=`Relatório exportado: ${rows.length-1} ocorrência(s), com os campos selecionados.`;
    }catch(e){clearPreview(e.message);}
    finally{downloading=false;try{setDownloadsDisabled(build().length===1);}catch(_){setDownloadsDisabled(true);}}
  }
  $('reportDownload').addEventListener('click',()=>download('csv'));
  pdfButton?.addEventListener('click',()=>download('pdf'));
  window.addEventListener('aq-reports-updated',()=>{if(dialog.open){$('reportError').textContent='Ocorrências atualizadas. Reabra o relatório para atualizar a prévia.';}});
})();

})();
