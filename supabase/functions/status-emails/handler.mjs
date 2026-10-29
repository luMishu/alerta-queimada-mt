import {emailPayload} from './template.mjs';
export function createEmailHandler({admin,apiKey,from='Alerta Queimada <onboarding@resend.dev>',publicUrl,transport=fetch,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
  return async req=>{
    const respond=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
    if(req.method!=='POST')return respond({error:'Método não permitido.'},405);
    const key=req.headers.get('x-notification-key')||'';
    if(key.length<32||key.length>256)return respond({error:'Não autorizado.'},401);
    const {data:authorized,error:authError}=await admin.rpc('autorizar_avisos_email',{p_chave:key});
    if(authError||!authorized)return respond({error:'Não autorizado.'},401);
    if(!apiKey)return respond({error:'RESEND_API_KEY ausente.',code:'configuration_missing'},503);
    const {data:jobs,error:claimError}=await admin.rpc('reservar_avisos_email',{p_chave:key,p_limite:5});
    if(claimError)return respond({error:'Fila indisponível.'},503);
    const summary={reservados:jobs.length,enviados:0,falhas:0};
    for(const [index,job] of jobs.entries()){
      let providerId=null,errorCode=null,retry=true;
      try{
        if(index)await pause(600);
        const response=await transport('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':'status-denuncia/'+job.id},body:JSON.stringify(emailPayload(job,from,publicUrl)),signal:AbortSignal.timeout(20000)});
        const result=await response.json();
        if(response.ok&&typeof result.id==='string')providerId=result.id;
        else{errorCode='resend_http_'+response.status;retry=response.status===429||response.status>=500;}
      }catch(_){errorCode='falha_rede_ou_timeout';}
      const {data:finished,error:finishError}=await admin.rpc('finalizar_aviso_email',{p_chave:key,p_id:job.id,p_reserva:job.reserva_token,p_provedor_id:providerId,p_erro:errorCode,p_repetir:retry});
      if(finishError||!finished){summary.falhas++;continue;}
      if(providerId)summary.enviados++;else summary.falhas++;
    }
    return respond(summary);
  };
}
