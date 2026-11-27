/* Consulta a posição ao abrir o início. O formulário só a usa ao acionar o GPS. */
(() => {
  const KEY='aq_initial_location',ATTEMPT='aq_location_attempt',TTL=5*60*1000;
  let cached=null,inFlight=null;
  function read(){try{return JSON.parse(sessionStorage.getItem(KEY)||'null')}catch{return null}}
  function valid(p){return p && Number.isFinite(p.latitude) && Math.abs(p.latitude)<=90 && Number.isFinite(p.longitude) && Math.abs(p.longitude)<=180 && Number.isFinite(p.savedAt) && Date.now()-p.savedAt>=0 && Date.now()-p.savedAt<TTL}
  function getCached(){if(!valid(cached))cached=read();return valid(cached)?cached:null}
  function message(text){const el=document.getElementById('initialLocationStatus');if(el)el.textContent=text}
  function ready(p){
    message(`Localização encontrada${Number.isFinite(p.accuracy)?` (precisão aproximada de ${Math.round(p.accuracy)} m)`:''}. Use-a no formulário somente se estiver no local da ocorrência.`);
    const button=document.getElementById('gpsBtn');if(button)button.textContent='Usar localização encontrada para esta ocorrência';
  }
  function request({automatic=false,entrada=false}={}){
    if(inFlight)return inFlight;
    if(entrada){
      cached=null;
      try{sessionStorage.removeItem(KEY)}catch{}
    }else{
      const existing=getCached();if(existing){ready(existing);return Promise.resolve(existing)}
    }
    if(!navigator.geolocation || !window.isSecureContext){message('Localização automática indisponível. Você pode informar o endereço ou marcar o mapa.');return Promise.reject(Error('unavailable'))}
    let attempted=false;try{attempted=sessionStorage.getItem(ATTEMPT)==='1'}catch{}
    if(automatic && attempted && !entrada){message('Você pode informar o endereço, marcar o mapa ou tentar o botão de GPS.');return Promise.resolve(null)}
    try{sessionStorage.setItem(ATTEMPT,'1')}catch{}
    message('Se permitir no navegador, sua localização será usada para facilitar o preenchimento. Você também pode informar o endereço manualmente.');
    inFlight=new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(pos=>{
      const p={latitude:pos.coords.latitude,longitude:pos.coords.longitude,accuracy:pos.coords.accuracy,savedAt:Date.now()};
      if(!valid(p)){message('Não foi possível obter uma posição válida. Informe o endereço ou marque o mapa.');reject(Error('invalid'));return}
      cached=p;try{sessionStorage.setItem(KEY,JSON.stringify(p))}catch{}
      ready(p);resolve(p);
    },error=>{
      message(error.code===1?'Você não permitiu a localização. Continue normalmente pelo endereço ou mapa.':'Não foi possível obter sua localização agora. Continue pelo endereço ou mapa.');
      reject(error);
    },{enableHighAccuracy:true,timeout:10000,maximumAge:entrada ? 0 : 60000})).finally(()=>{inFlight=null});
    return inFlight;
  }
  window.AQLocation={getCached,request};
  const entrada = !!document.querySelector('[data-localizacao-entrada]');
  if (entrada) request({automatic:true,entrada}).catch(()=>{});
  else Promise.resolve(window.AQ?.authReady).then(() => request({automatic:true})).catch(()=>{});
})();
