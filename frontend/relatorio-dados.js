/* Lista explícita dos campos exportáveis para cada perfil. */
window.AQReportData = (() => {
  const labels={pendente:'Pendente',analise:'Em análise',em_andamento:'Em andamento',concluida:'Concluída',invalida:'Inválida',queimada:'Queimada',fumaca:'Fumaça densa','fogo-controlado':'Fogo controlado',pequeno:'Pequeno',medio:'Médio',grande:'Grande','muito-grande':'Muito grande',sim:'Sim',nao:'Não','nao-sei':'Não sei',facil:'Fácil acesso',moderado:'Acesso moderado',dificil:'Difícil acesso','apenas-a-pe':'Apenas a pé',ativo:'Fogo ativo',controlado:'Controlado',extinto:'Extinto'};
  const label=v=>labels[v]||v||'Não informado';
  const dateKey=value=>{
    if(value==null || value==='')return '';
    const d=new Date(value);if(!Number.isFinite(d.getTime()))return '';
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  };
  const columns=[
    {id:'protocolo',title:'Referência',default:true,get:r=>window.AQ?.operations?.codigoCurto(r) ?? ''},
    {id:'data',title:'Data de registro',default:true,get:r=>dateKey(r.criadaEm)},
    {id:'status',title:'Status',default:true,get:r=>label(r.status)},
    {id:'tipo',title:'Tipo de ocorrência',default:true,get:r=>label(r.tipo)},
    {id:'gravidade',title:'Tamanho do fogo',default:true,get:r=>label(r.gravidade)},
    {id:'municipio',title:'Município',default:true,get:r=>r.endereco?.municipio},
    {id:'via',title:'Via / rodovia',get:r=>r.endereco?.nomeVia},
    {id:'numero',title:'Número / quilômetro',get:r=>r.endereco?.numeroOuKm},
    {id:'bairro',title:'Bairro',get:r=>r.endereco?.bairro},
    {id:'referencia',title:'Ponto de referência',get:r=>r.endereco?.pontoReferencia},
    {id:'latitude',title:'Latitude',get:r=>r.endereco?.coordenadas?.latitude},
    {id:'longitude',title:'Longitude',get:r=>r.endereco?.coordenadas?.longitude},
    {id:'risco',title:'Risco à vida',get:r=>r.riscoAVida===true?'Sim':label(r.riscoAVidaResposta)},
    {id:'acesso',title:'Condição de acesso',get:r=>label(r.acesso)},
    {id:'equipe',title:'Equipe no local',get:r=>label(r.equipeNoLocal)},
    {id:'situacao',title:'Situação do fogo',get:r=>label(r.situacao)},
    {id:'descricao',title:'Descrição da ocorrência',admin:true,get:r=>r.descricao},
    {id:'contato',title:'Contato informado',admin:true,get:r=>r.contato},
    {id:'denunciante',title:'E-mail do denunciante',admin:true,get:r=>r.anonima?'':r.userEmail},
    {id:'anonima',title:'Denúncia anônima',admin:true,get:r=>r.anonima===true?'Sim':r.anonima===false?'Não':'Não informado'}
  ];
  const ufOf = record => record.endereco?.uf || (record.endereco?.municipio ? 'MT' : '');
  function allowed(role){return columns.filter(c=>!c.admin || role==='admin')}
  function filter(records,f={}){
    if(f.start && f.end && f.start>f.end)throw Error('A data inicial deve ser anterior ou igual à data final.');
    return records.filter(r=>{
      const day=dateKey(r.criadaEm);
      return (!f.start || day && day>=f.start) && (!f.end || day && day<=f.end) && (!f.uf || ufOf(r)===f.uf) && (!f.city || r.endereco?.municipio===f.city) && (!f.status || r.status===f.status);
    });
  }
  function build(records,ids,role){
    // Revalida a lista permitida na geração, mesmo com seleção alterada no DOM.
    const selected=allowed(role).filter(c=>ids.includes(c.id));
    if(!selected.length)throw Error('Selecione pelo menos um campo para o relatório.');
    return [selected.map(c=>c.title),...records.map(r=>selected.map(c=>c.get(r)??''))];
  }
  function csv(rows){
    const cell=value=>{let v=String(value??'');if(/^[\s]*[=+\-@]/.test(v)||/^[\t\r]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
    return '\ufeff'+rows.map(row=>row.map(cell).join(';')).join('\r\n');
  }
  return {allowed,filter,build,csv,dateKey,ufOf};
})();
