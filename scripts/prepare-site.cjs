const fs=require('fs'),path=require('path');
const cabecalhos=require('./cabecalhos-site.cjs');
const root=path.resolve(__dirname,'..');
const source=path.join(root,'frontend');
// Uma pasta nova por execução evita preservar arquivos antigos no pacote.
const target=path.join(root,'dist','alerta-queimada-'+new Date().toISOString().replace(/[:.]/g,'-'));
const allowed=new Set(['.html','.css','.js','.json','.png','.jpg','.jpeg','.webp','.svg','.ico','.woff','.woff2','.ttf','.mp4','.mov','.txt']);
let count=0;
function copy(dir,rel=''){
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    if(entry.name.startsWith('.')||entry.name.endsWith('.local'))continue;
    const next=path.join(rel,entry.name),src=path.join(dir,entry.name);
    if(entry.isDirectory()){copy(src,next);continue;}
    if(!entry.isFile()||(!allowed.has(path.extname(entry.name).toLowerCase())&&!entry.name.endsWith('-LICENSE')))throw Error('Arquivo não previsto na pasta pública: '+next);
    const dest=path.join(target,next);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(src,dest);count++;
  }
}
copy(source);
if(!fs.existsSync(path.join(target,'index.html')))throw Error('index.html ausente');
const regras=Object.entries(cabecalhos).map(([nome,valor])=>`  ${nome}: ${valor}`);
fs.writeFileSync(path.join(target,'_headers'),['/*',...regras,''].join('\n'));
console.log(JSON.stringify({directory:target,files:count,entry:'index.html',note:'Publicar somente o conteúdo desta pasta. _headers depende de suporte da hospedagem.'},null,2));
