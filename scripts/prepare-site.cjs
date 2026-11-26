const fs=require('fs'),path=require('path');
const {createHash}=require('node:crypto');
const cabecalhos=require('./cabecalhos-site.cjs');
const root=path.resolve(__dirname,'..');
const source=path.join(root,'frontend');
// Uma pasta nova por execução evita preservar arquivos antigos no pacote.
const target=path.join(root,'dist','alerta-queimada-'+new Date().toISOString().replace(/[:.]/g,'-'));
const allowed=new Set(['.html','.webmanifest','.css','.js','.json','.png','.jpg','.jpeg','.webp','.svg','.ico','.woff','.woff2','.ttf','.mp4','.mov','.txt']);
let count=0;
const hash=createHash('sha256');
function copy(dir,rel=''){
  for(const entry of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
    if(entry.name.startsWith('.')||entry.name.endsWith('.local'))continue;
    const next=path.join(rel,entry.name),src=path.join(dir,entry.name);
    if(entry.isDirectory()){copy(src,next);continue;}
    if(!entry.isFile()||(!allowed.has(path.extname(entry.name).toLowerCase())&&!entry.name.endsWith('-LICENSE')))throw Error('Arquivo não previsto na pasta pública: '+next);
    const dest=path.join(target,next);fs.mkdirSync(path.dirname(dest),{recursive:true});const dados=fs.readFileSync(src);fs.writeFileSync(dest,dados);
    hash.update(next.split(path.sep).join('/')).update('\0').update(dados).update('\0');count++;
  }
}
copy(source);
if(!fs.existsSync(path.join(target,'index.html')))throw Error('index.html ausente');
const worker=path.join(target,'sw.js');
fs.writeFileSync(worker,fs.readFileSync(worker,'utf8')
  .replace('const VERSAO = "desenvolvimento";',`const VERSAO = "${hash.digest('hex').slice(0,20)}";`));
const regras=Object.entries(cabecalhos).map(([nome,valor])=>`  ${nome}: ${valor}`);
fs.writeFileSync(path.join(target,'_headers'),['/*',...regras,'','/sw.js','  Cache-Control: no-cache','','/manifest.webmanifest','  Content-Type: application/manifest+json',''].join('\n'));
console.log(JSON.stringify({directory:target,files:count,entry:'index.html',note:'Publicar somente o conteúdo desta pasta. _headers depende de suporte da hospedagem.'},null,2));
