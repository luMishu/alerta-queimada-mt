export const MAX_FILE = 25 * 1024 * 1024;
export const MAX_TOTAL = 50 * 1024 * 1024;
export const PROTOCOL = /^QMD-\d{4}-[A-F0-9]{32}$/;
export class InputError extends Error { constructor(message,status=400){super(message);this.status=status;} }
const fail = message => {throw new InputError(message);};
const text = (v,max=150) => typeof v==='string' && v.length<=max ? v.trim() : '';
const choice = (v,values,label) => values.includes(v) ? v : fail(`Informe ${label}.`);
export function validateReport(raw, hasAudio = false){
  if(!raw || raw.privacidade?.aceito!==true) fail('Aceite os termos de privacidade.');
  if (raw.relato != null && !['texto','audio'].includes(raw.relato)) fail('Escolha escrever ou gravar o relato.');
  if (raw.relato === 'audio' && !hasAudio) fail('Grave um áudio antes de enviar.');
  if (raw.relato === 'texto' && hasAudio) fail('Escolha apenas uma forma de relato.');
  if (raw.canal != null && !['email','telegram'].includes(raw.canal)) fail('Escolha um canal de acompanhamento.');
  if (raw.canal === 'telegram' && raw.vincular !== true) fail('Entre na sua conta para acompanhar pelo Telegram.');
  const descricao=raw.relato === 'audio' ? '' : text(raw.descricao,300);
  if ((raw.relato !== 'audio' && typeof raw.descricao === 'string' && raw.descricao.length > 300) || (!hasAudio && descricao.length < 20)) fail('Descreva a ocorrência com 20 a 300 caracteres.');
  const e=raw.endereco||{}, c=e.coordenadas;
  if(e.uf && e.uf!=='MT') fail('O serviço de denúncias atende Mato Grosso.');
  const endereco={uf:'MT'};
  for(const k of ['tipoVia','nomeVia','numeroOuKm','bairro','municipio','pontoReferencia']) endereco[k]=text(e[k],k==='pontoReferencia'?300:150);
  if(e.municipioIbge != null){
    if(typeof e.municipioIbge!=='string'||!/^51[0-9]{5}$/.test(e.municipioIbge)) fail('Selecione um município de Mato Grosso.');
    endereco.municipioIbge=e.municipioIbge;
  }
  if(!endereco.municipio) fail('Informe o município em Mato Grosso.');
  if(c!=null){
    if(typeof c.latitude!=='number'||typeof c.longitude!=='number'||!Number.isFinite(c.latitude)||!Number.isFinite(c.longitude)||c.latitude< -18.1||c.latitude> -7.3||c.longitude< -61.7||c.longitude> -50.2) fail('Selecione uma localização em Mato Grosso.');
    endereco.coordenadas={latitude:c.latitude,longitude:c.longitude};
  }else{
    if(!endereco.nomeVia&&!endereco.pontoReferencia) fail('Informe um endereço ou uma referência para localizar a ocorrência.');
    endereco.coordenadas=null;
  }
  return {descricao,endereco,canal:raw.canal || "email",relato:hasAudio ? "audio" : "texto",
    tipo:choice(raw.tipo,['queimada','fumaca','fogo-controlado'],'o tipo de ocorrência'),
    gravidade:choice(raw.gravidade,['pequeno','medio','grande','muito-grande'],'o tamanho estimado do fogo'),
    situacao:choice(raw.situacao,['ativo','controlado','extinto','nao-sei'],'a situação'),
    riscoAVidaResposta:choice(raw.riscoAVidaResposta,['sim','nao','nao-sei'],'o risco à vida'),
    equipeNoLocal:choice(raw.equipeNoLocal,['sim','nao','nao-sei'],'se há equipe no local'),
    acesso:raw.acesso==null||raw.acesso===''?null:choice(raw.acesso,['facil','moderado','dificil','apenas-a-pe','nao-sei'],'o acesso ao local'),
    proximoDe:Array.isArray(raw.proximoDe)?[...new Set(raw.proximoDe.filter(x=>['vegetacao','casa','estrada','comercio','escola','area-rural'].includes(x)))]:[],
    contato:text(raw.contato,150),privacidade:{aceito:true,versao:'denuncias-v1',aceitoEm:new Date().toISOString()}
  };
}
export const audioTypes = ['audio/webm', 'audio/ogg', 'audio/mp4'];
export const mediaType = file => file.type.split(';', 1)[0].trim().toLowerCase();
async function isAudioMp4(file) {
  const view = new DataView(await file.arrayBuffer());
  const tag = offset => String.fromCharCode(...new Uint8Array(view.buffer, offset, 4));
  function boxes(start, end) {
    const result = [];
    for (let at = start; at + 8 <= end;) {
      const size = view.getUint32(at);
      if (size < 8 || at + size > end) return [];
      result.push({ type: tag(at + 4), start: at + 8, end: at + size });
      at += size;
    }
    return result;
  }
  const movie = boxes(0, view.byteLength).find(box => box.type === 'moov');
  if (!movie) return false;
  const tracks = boxes(movie.start, movie.end).filter(box => box.type === 'trak');
  return tracks.length > 0 && tracks.every(track => {
    const media = boxes(track.start, track.end).find(box => box.type === 'mdia');
    if (!media) return false;
    const handler = boxes(media.start, media.end).find(box => box.type === 'hdlr');
    return handler && handler.end - handler.start >= 12 && tag(handler.start + 8) === 'soun';
  });
}
export async function validateFiles(files){
  const audio = files.filter(file => audioTypes.includes(mediaType(file)));
  if (audio.length > 1 || audio.some(file => file.size > 10 * 1024 * 1024)) fail('Envie um relato de áudio de até 10 MB.');
  if(files.length-audio.length>5||files.reduce((n,f)=>n+f.size,0)>MAX_TOTAL) fail('Envie até 5 fotos ou vídeos, com no máximo 50 MB somando os anexos e o áudio.');
  for(const f of files){
    if(!f.size||f.size>MAX_FILE) fail('Cada arquivo deve ter até 25 MB.');
    const type=mediaType(f);
    const b=new Uint8Array(await f.slice(0,audioTypes.includes(type)?4096:16).arrayBuffer());
    const ascii=(a,z)=>String.fromCharCode(...b.slice(a,z));
    const valid=type==='image/jpeg'?b[0]===255&&b[1]===216&&b[2]===255:
      type==='image/png'?ascii(1,4)==='PNG'&&b[0]===137&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10:
      type==='image/webp'?ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP':
      ['video/mp4','video/quicktime'].includes(type)?ascii(4,8)==='ftyp':
      type==='audio/mp4'?ascii(4,8)==='ftyp'&&await isAudioMp4(f):
      type==='audio/webm'?b[0]===0x1a&&b[1]===0x45&&b[2]===0xdf&&b[3]===0xa3&&ascii(0,b.length).includes('A_OPUS'):
      type==='audio/ogg'?ascii(0,4)==='OggS'&&/OpusHead|vorbis/.test(ascii(0,b.length)):false;
    if(!valid) fail('Arquivo inválido. Use uma imagem JPG, PNG, WEBP ou vídeo MP4/MOV, ou áudio WebM, Ogg ou MP4.');
  }
}
