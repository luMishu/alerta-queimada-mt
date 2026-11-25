const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../frontend');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'};
http.createServer((req,res)=>{
  let file;
  try {
    const url=new URL(req.url,'http://localhost');
    const pathname=decodeURIComponent(url.pathname);
    // Compatibilidade com links criados quando o servidor abria a pasta pai.
    const legacy=pathname.match(/^\/(?:Nova pasta\/)?frontend(?:\/(.*))?$/);
    if(legacy){
      const target='/'+(legacy[1]||'index.html').replace(/^[\/\\]+/,'');
      res.writeHead(302,{'Location':encodeURI(target)+url.search,'Cache-Control':'no-store'});
      return res.end();
    }
    file=path.resolve(root,'.'+pathname);
  }catch{res.writeHead(400);return res.end();}
  if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
  if(file===root)file=path.join(root,'index.html');
  fs.readFile(file,(error,data)=>{res.writeHead(error?404:200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(error?'Arquivo não encontrado':data);});
}).listen(5500,'127.0.0.1',()=>console.log('Alerta Queimada: http://127.0.0.1:5500'));
