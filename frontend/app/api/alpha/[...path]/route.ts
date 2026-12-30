import {NextRequest,NextResponse} from 'next/server';
export const maxDuration=60;
export const dynamic='force-dynamic';
const permitted=/^(market|compare|company\/(AAPL|MSFT|GOOGL|AMZN|META|NVDA|TSLA|NFLX|QQQ|SPY)\/(quote|history|financials|events|strategy))$/;
const keys=new Set(['a','b','period','kind','window','fee_bps','years']);
export async function GET(req:NextRequest,{params}:{params:Promise<{path:string[]}>}){
  const path=(await params).path.join('/');
  if(!permitted.test(path))return NextResponse.json({detail:'Unknown data endpoint'},{status:404});
  const base=process.env.ALPHA_API_URL;
  if(!base)return NextResponse.json({detail:'The market data service is not configured. No synthetic values are displayed.'},{status:503});
  let url:URL;
  try{
    url=new URL(base);
    if(url.protocol!=='https:' && !(url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)))throw Error('scheme');
    url.pathname=url.pathname.replace(/\/$/,'')+'/v1/'+path;
    url.search='';
    for(const [key,value] of req.nextUrl.searchParams){
      if(!keys.has(key)||value.length>20)return NextResponse.json({detail:'Invalid query parameter'},{status:422});
      url.searchParams.set(key,value);
    }
  }catch{return NextResponse.json({detail:'Data service URL is invalid.'},{status:503});}
  try{
    const r=await fetch(url,{cache:'no-store',headers:{Accept:'application/json',...(process.env.ALPHA_API_TOKEN?{'X-Alpha-Token':process.env.ALPHA_API_TOKEN}:{})},signal:AbortSignal.timeout(54000)});
    const data=await r.json();
    return NextResponse.json(data,{status:r.status,headers:{'Cache-Control':'no-store',...(r.headers.get('Retry-After')?{'Retry-After':r.headers.get('Retry-After')!}:{})}});
  }catch{return NextResponse.json({detail:'Market data service is temporarily unavailable. Please retry.'},{status:503});}
}
