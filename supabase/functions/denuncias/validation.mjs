export const MAX_FILE = 25 * 1024 * 1024;
export const MAX_TOTAL = 50 * 1024 * 1024;
export const PROTOCOL = /^QMD-\d{4}-[A-F0-9]{32}$/;
export class InputError extends Error { constructor(message,status=400){super(message);this.status=status;} }
const fail = message => {throw new InputError(message);};
const text = (v,max=150) => typeof v==='string' && v.length<=max ? v.trim() : '';
const choice = (v,values,label) => values.includes(v) ? v : fail(`Informe ${label}.`);
export function validateReport(raw){
  if(!raw || raw.privacidade?.aceito!==true) fail('Aceite os termos de privacidade.');
  const descricao=text(raw.descricao,300);
  if(descricao.length<20) fail('Descreva a ocorrência com 20 a 300 caracteres.');
  const e=raw.endereco||{}, c=e.coordenadas;
  const endereco={};
  for(const k of ['tipoVia','nomeVia','numeroOuKm','bairro','municipio','pontoReferencia']) endereco[k]=text(e[k],k==='pontoReferencia'?300:150);
  if(!endereco.municipio) fail('Informe o município em Mato Grosso.');
  if(c!=null){
    if(typeof c.latitude!=='number'||typeof c.longitude!=='number'||!Number.isFinite(c.latitude)||!Number.isFinite(c.longitude)||c.latitude< -18.1||c.latitude> -7.3||c.longitude< -61.7||c.longitude> -50.2) fail('Selecione uma localização em Mato Grosso.');
    endereco.coordenadas={latitude:c.latitude,longitude:c.longitude};
  }else{
    if(!endereco.nomeVia&&!endereco.pontoReferencia) fail('Informe um endereço ou uma referência para localizar a ocorrência.');
    endereco.coordenadas=null;
  }
  return {descricao,endereco,
    tipo:choice(raw.tipo,['queimada','fumaca','fogo-controlado'],'o tipo de ocorrência'),
    gravidade:choice(raw.gravidade,['pequeno','medio','grande','muito-grande'],'a gravidade'),
    situacao:choice(raw.situacao,['ativo','controlado','extinto','nao-sei'],'a situação'),
    riscoAVidaResposta:choice(raw.riscoAVidaResposta,['sim','nao','nao-sei'],'o risco à vida'),
    equipeNoLocal:choice(raw.equipeNoLocal,['sim','nao','nao-sei'],'se há equipe no local'),
    acesso:raw.acesso==null||raw.acesso===''?null:choice(raw.acesso,['facil','moderado','dificil','apenas-a-pe','nao-sei'],'o acesso ao local'),
    proximoDe:Array.isArray(raw.proximoDe)?[...new Set(raw.proximoDe.filter(x=>['vegetacao','casa','estrada','comercio','escola','area-rural'].includes(x)))]:[],
    contato:text(raw.contato,150),privacidade:{aceito:true,versao:'denuncias-v1',aceitoEm:new Date().toISOString()}
  };
}
export async function validateFiles(files){
  if(files.length>5||files.reduce((n,f)=>n+f.size,0)>MAX_TOTAL) fail('Envie até 5 arquivos, com no máximo 50 MB no total.');
  for(const f of files){
    if(!f.size||f.size>MAX_FILE) fail('Cada arquivo deve ter até 25 MB.');
    const b=new Uint8Array(await f.slice(0,16).arrayBuffer());
    const ascii=(a,z)=>String.fromCharCode(...b.slice(a,z));
    const valid=f.type==='image/jpeg'?b[0]===255&&b[1]===216&&b[2]===255:
      f.type==='image/png'?ascii(1,4)==='PNG'&&b[0]===137&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10:
      f.type==='image/webp'?ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP':
      ['video/mp4','video/quicktime'].includes(f.type)?ascii(4,8)==='ftyp':false;
    if(!valid) fail('Arquivo inválido. Use uma imagem JPG, PNG, WEBP ou vídeo MP4/MOV.');
  }
}
