export const MAX_FILE = 25 * 1024 * 1024;
export const MAX_TOTAL = 50 * 1024 * 1024;
export const PROTOCOL = /^QMD-\d{4}-[A-F0-9]{32}$/;
// Relato em áudio: gravado no navegador (webm/ogg no Chrome/Firefox, mp4 no Safari), até ~2 min.
export const MAX_AUDIO = 10 * 1024 * 1024;
export const AUDIO_TYPES = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a' };
// A coluna descricao exige 20+ caracteres; no relato em áudio ela recebe este texto fixo.
export const AUDIO_DESCRIPTION = 'Relato enviado em áudio. Ouça o áudio anexado à denúncia.';
export const audioType = file => String(file?.type || '').split(';')[0].trim().toLowerCase();
export class InputError extends Error { constructor(message,status=400){super(message);this.status=status;} }
const fail = message => {throw new InputError(message);};
const text = (v,max=150) => typeof v==='string' && v.length<=max ? v.trim() : '';
const choice = (v,values,label) => values.includes(v) ? v : fail(`Informe ${label}.`);
export function validateReport(raw){
  if(!raw || raw.privacidade?.aceito!==true) fail('Aceite os termos de privacidade.');
  // A pessoa escolhe escrever ou gravar: no áudio, o texto digitado é ignorado.
  const relato=raw.relato==='audio'?'audio':'texto';
  const descricao=relato==='audio'?AUDIO_DESCRIPTION:text(raw.descricao,300);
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
  return {descricao,relato,endereco,
    tipo:choice(raw.tipo,['queimada','fumaca','fogo-controlado'],'o tipo de ocorrência'),
    gravidade:choice(raw.gravidade,['pequeno','medio','grande','muito-grande'],'a gravidade'),
    situacao:choice(raw.situacao,['ativo','controlado','extinto','nao-sei'],'a situação'),
    riscoAVidaResposta:choice(raw.riscoAVidaResposta,['sim','nao','nao-sei'],'o risco à vida'),
    equipeNoLocal:choice(raw.equipeNoLocal,['sim','nao','nao-sei'],'se há equipe no local'),
    acesso:raw.acesso==null||raw.acesso===''?null:choice(raw.acesso,['facil','moderado','dificil','apenas-a-pe','nao-sei'],'o acesso ao local'),
    proximoDe:Array.isArray(raw.proximoDe)?[...new Set(raw.proximoDe.filter(x=>['vegetacao','casa','estrada','comercio','escola','area-rural'].includes(x)))]:[],
    // Canal de acompanhamento só existe em denúncia vinculada à conta; anônima não recebe avisos.
    canal:raw.vincular===true?choice(raw.canal==null||raw.canal===''?'email':raw.canal,['email','telegram'],'como quer acompanhar a denúncia'):null,
    contato:text(raw.contato,150),privacidade:{aceito:true,versao:'denuncias-v1',aceitoEm:new Date().toISOString()}
  };
}
export async function validateAudio(file){
  if(!file||typeof file==='string') fail('Grave o áudio da ocorrência antes de enviar.');
  const type=audioType(file);
  if(!AUDIO_TYPES[type]) fail('Formato de áudio não aceito. Grave de novo pelo formulário.');
  if(!file.size||file.size>MAX_AUDIO) fail('O áudio deve ter até 10 MB (cerca de 2 minutos).');
  const b=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const ascii=(a,z)=>String.fromCharCode(...b.slice(a,z));
  const valid=type==='audio/webm'?b[0]===0x1a&&b[1]===0x45&&b[2]===0xdf&&b[3]===0xa3:
    type==='audio/ogg'?ascii(0,4)==='OggS':ascii(4,8)==='ftyp';
  if(!valid) fail('Arquivo de áudio inválido. Grave de novo pelo formulário.');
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
