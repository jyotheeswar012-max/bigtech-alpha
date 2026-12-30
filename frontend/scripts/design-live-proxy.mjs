// Review-only bridge to the public deployed data API. No production code or credentials.
import http from 'node:http';
const cache = new Map();
const origin = 'https://bigtech-alpha.vercel.app';
const allowed=/^\/v1\/(market|compare|company\/(AAPL|MSFT|GOOGL|AMZN|META|NVDA|TSLA|NFLX|QQQ|SPY)\/(quote|history|financials|events|strategy))$/;
http.createServer(async (req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(req.method!=='GET'||!allowed.test(url.pathname)){res.writeHead(404);res.end();return}
  const path='/api/alpha/'+url.pathname.slice(4)+url.search;
  if(!cache.has(path))cache.set(path,(async()=>{const r=await fetch(origin+path,{signal:AbortSignal.timeout(60_000)});return {code:r.status,body:await r.text()}})());
  const result=await cache.get(path);
  res.writeHead(result.code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(result.body);
 }catch{res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({detail:'Live provider unavailable for review.'}))}
}).listen(8080,'127.0.0.1');
