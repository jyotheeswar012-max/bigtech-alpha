'use client';

import {useEffect,useId,useMemo,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {ArrowDownRight,ArrowUpRight,ChevronRight,Download,RefreshCw,ShieldCheck,TriangleAlert} from 'lucide-react';
import {COMPANIES,PERIODS,billions,csv,dateLabel,fmt,money,pct,timeLabel,tone,type History,type Point,type Quote,type SymbolName} from '@/lib/market';
import {useApi} from '@/lib/useApi';

type Period=typeof PERIODS[number];
type Related='financials'|'news'|'strategy';
type Loaded={period:Period;data:History};
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
function Skeleton({width='100%'}:{width?:string}){return <span className="ov-skeleton" style={{width}} aria-hidden="true"/>}
function Move({value}:{value:number|null|undefined}){return <span className={'cr-move '+tone(value)}>{finite(value)&&value!==0&&(value>0?<ArrowUpRight size={15} aria-hidden="true"/>:<ArrowDownRight size={15} aria-hidden="true"/>)}{pct(value)}</span>}
function Notice({title,message,retry}:{title:string;message:string;retry:()=>void}){return <div className="cr-notice" role="status"><TriangleAlert size={21} aria-hidden="true"/><div><strong>{title}</strong><p>{message}</p></div><button className="ov-control" onClick={retry}><RefreshCw size={15} aria-hidden="true"/> Retry</button></div>}

/** Keep an earlier range only while a new range for the same keyed company is loading. */
function useHistory(symbol:SymbolName,period:Period){
 const [revision,setRevision]=useState(0);
 const key=symbol+'|'+period+'|'+revision;
 const [request,setRequest]=useState<{key:string;loaded?:Loaded;error?:string}>({key:''});
 const [last,setLast]=useState<Loaded|null>(null);
 useEffect(()=>{
  const ctl=new AbortController();
  fetch('/api/alpha/company/'+symbol+'/history?'+new URLSearchParams({period}),{cache:'no-store',signal:ctl.signal}).then(async r=>{
   const data:History & {detail?:unknown}=await r.json();
   if(!r.ok)throw new Error(typeof data.detail==='string'?data.detail:'Price history could not be loaded.');
   if(data.symbol&&data.symbol!==symbol)throw new Error('The provider returned a different company.');
   const points=Array.isArray(data.points)?data.points.filter(p=>finite(p.price)&&p.price>0&&typeof p.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(p.date)&&!isNaN(Date.parse(p.date))).sort((a,b)=>a.date.localeCompare(b.date)):[];
   if(!points.length)throw new Error('No verified adjusted closes were returned for this company and range.');
   const loaded={period,data:{...data,points}};
   if(!ctl.signal.aborted){setRequest({key,loaded});setLast(loaded)}
  }).catch(e=>{if(!ctl.signal.aborted)setRequest({key,error:e instanceof Error?e.message:'Price history could not be loaded.'})});
  return()=>ctl.abort()
 },[symbol,period,key]);
 const loading=request.key!==key;
 const current=loading?null:request.loaded;
 return {loading,current,display:current||(loading?last:null),error:loading?'':request.error,retry:()=>setRevision(v=>v+1)};
}

function domain(points:Point[]){
 const values=points.map(p=>p.price),min=Math.min(...values),max=Math.max(...values);
 const span=max-min||Math.max(max*.04,.01);
 const step0=span/5,base=10**Math.floor(Math.log10(step0));
 const step=[1,2,2.5,5,10].map(n=>n*base).find(n=>n>=step0)??step0;
 const low=Math.max(0,Math.floor((min-(max===min?span/2:0))/step)*step);
 const high=Math.max(low+step,Math.ceil((max+(max===min?span/2:0))/step)*step);
 const ticks=Array.from({length:Math.round((high-low)/step)+1},(_,i)=>low+i*step);
 let decimals=0;while(decimals<6&&Math.abs(step*10**decimals-Math.round(step*10**decimals))>1e-7)decimals++;
 return {low,high,ticks,decimals};
}
function PriceChart({symbol,loaded}:{symbol:SymbolName;loaded:Loaded}){
 const points=loaded.data.points,ref=useRef<HTMLDivElement>(null),fill=useId(),help=useId();
 const [width,setWidth]=useState(640),[active,setActive]=useState<number|null>(null),[keyboard,setKeyboard]=useState(false);
 useEffect(()=>{const el=ref.current;if(!el)return;const measure=()=>setWidth(Math.max(220,Math.floor(el.clientWidth)));measure();const ro=new ResizeObserver(measure);ro.observe(el);return()=>ro.disconnect()},[]);
 const {low,high,ticks,decimals}=useMemo(()=>domain(points),[points]);
 const height=width<480?216:304,top=11,bottom=30,left=5,right=width<480?55:68;
 const w=width-left-right,h=height-top-bottom;
 const x=(i:number)=>left+(points.length===1?w/2:i/(points.length-1)*w);
 const y=(n:number)=>top+(high-n)/(high-low)*h;
 const line=points.map((p,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+y(p.price).toFixed(2)).join(' ');
 const area=points.length>1?line+' L'+x(points.length-1)+' '+(height-bottom)+' L'+x(0)+' '+(height-bottom)+' Z':'';
 const index=active===null?points.length-1:Math.min(active,points.length-1),point=points[index];
 const count=width<480?4:6,ticksX=Array.from({length:Math.min(points.length,count)},(_,i)=>Math.round(i*(points.length-1)/Math.max(1,Math.min(points.length,count)-1)));
 const tickLabel=(s:string)=>new Intl.DateTimeFormat('en-US',{month:'short',...(loaded.period==='1Y'||loaded.period==='3Y'||loaded.period==='5Y'?{year:'2-digit'}:{day:'numeric'}),timeZone:'UTC'}).format(new Date(s+'T12:00:00Z'));
 function pointer(e:PointerEvent<HTMLDivElement>){const rect=e.currentTarget.getBoundingClientRect();setKeyboard(false);setActive(Math.max(0,Math.min(points.length-1,Math.round((e.clientX-rect.left-left)/w*(points.length-1)))))}
 function key(e:KeyboardEvent<HTMLDivElement>){if(!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(e.key))return;e.preventDefault();if(e.key==='Escape'){setActive(null);return}setKeyboard(true);setActive(i=>e.key==='Home'?0:e.key==='End'?points.length-1:Math.min(points.length-1,Math.max(0,(i??points.length-1)+(e.key==='ArrowLeft'?-1:1))))}
 return <>
  <div className="cr-chart-readout" aria-live={keyboard?'polite':'off'}><span><i aria-hidden="true"/> {symbol} adjusted close</span><span className="cr-inspected"><time dateTime={point.date}>{dateLabel(point.date)}</time><b>{money(point.price)}</b></span></div>
  <div ref={ref} className="cr-plot" tabIndex={0} role="group" aria-label={symbol+' adjusted price history chart'} aria-describedby={help} onKeyDown={key} onFocus={()=>{setKeyboard(true);setActive(points.length-1)}} onBlur={()=>setActive(null)} onPointerDown={pointer} onPointerMove={pointer} onPointerLeave={()=>{if(!keyboard)setActive(null)}}>
   <svg viewBox={'0 0 '+width+' '+height} width="100%" height={height} aria-hidden="true" focusable="false">
    <defs><linearGradient id={fill} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="var(--ov-a)" stopOpacity=".18"/><stop offset="100%" stopColor="var(--ov-a)" stopOpacity=".015"/></linearGradient></defs>
    {ticks.map(t=><g key={t}><line className="ov-gridline" x1={left} x2={width-right} y1={y(t)} y2={y(t)}/><text className="ov-axis" x={width-right+8} y={y(t)+4}>{'$'+fmt(t,decimals)}</text></g>)}
    {ticksX.map((i,j)=><text className="ov-axis" key={i} x={x(i)} y={height-6} textAnchor={j===0?'start':j===ticksX.length-1?'end':'middle'}>{tickLabel(points[i].date)}</text>)}
    {area&&<path d={area} fill={'url(#'+fill+')'}/>}
    <path d={line} stroke="var(--ov-a)" strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round" fill="none"/>
    {points.length===1&&<circle cx={x(0)} cy={y(points[0].price)} r="4" fill="var(--ov-a)"/>}
    {active!==null&&<g className="cr-crosshair"><line x1={x(index)} x2={x(index)} y1={top} y2={height-bottom} className="ov-crosshair"/><line x1={left} x2={width-right} y1={y(point.price)} y2={y(point.price)} className="ov-crosshair"/><circle cx={x(index)} cy={y(point.price)} r="4" fill="var(--ov-a)" stroke="var(--surface)" strokeWidth="1.5"/></g>}
   </svg>
   {active!==null&&<div className="cr-tooltip ov-tooltip" aria-hidden="true" style={{left:Math.max(5,Math.min(width-145,x(index)+(x(index)>width-160?-144:9))),top:8}}><span>{dateLabel(point.date)}</span><div>Close <b>{money(point.price)}</b></div></div>}
  </div>
  <p id={help} className="cr-chart-help">USD · observed sessions, evenly spaced. Hover, tap or use ← →.</p>
 </>
}
function PeriodStats({loaded,loading}:{loaded:Loaded|null|undefined;loading:boolean}){
 const stats=loaded?.data.stats;
 const rows=[{label:'Period return',value:pct(stats?.return_pct),color:tone(stats?.return_pct),detail:loaded?loaded.period+' · first to last close':'First to last close'},{label:'Annualized volatility',value:finite(stats?.volatility_pct)?fmt(stats!.volatility_pct)+'%':'—',detail:'Daily returns × √252'},{label:'Maximum drawdown',value:pct(stats?.drawdown_pct),detail:'Peak-to-trough decline'}];
 return <div className="cr-stats" aria-label="Historical performance metrics">{rows.map(r=><div key={r.label}><span>{r.label}</span>{loading&&!loaded?<Skeleton width="72px"/>:<strong className={r.color||''}>{r.value}</strong>}<small>{r.detail}</small></div>)}</div>
}
function QuoteSnapshot({symbol}:{symbol:SymbolName}){
 const q=useApi<Quote>('company/'+symbol+'/quote');
 const data=q.data?.symbol&&q.data.symbol!==symbol?null:q.data;
 const available=data&&data.status!=='unavailable';
 const value=(k:string)=>available&&finite(data.quote[k])?data.quote[k] as number:null;
 const tradeTime=available&&typeof data.quote.trade_time==='string'?data.quote.trade_time:null;
 const metrics=[
  {label:'Market cap',value:billions(value('marketCap_B'))},{label:'Trailing P/E',value:fmt(value('peRatio'))},
  {label:'TTM revenue',value:billions(value('revenue_B'))},{label:'TTM net income',value:billions(value('netIncome_B'))},
  {label:'Net margin',value:finite(value('net_margin'))?fmt(value('net_margin'))+'%':'—'},{label:'Beta',value:fmt(value('beta'))}
 ];
 return <aside className="cr-snapshot" aria-labelledby="cr-quote-title" aria-busy={q.loading}>
  <div className="cr-snapshot-head"><h2 id="cr-quote-title">Quote &amp; fundamentals</h2><button aria-label="Refresh quote" title="Refresh quote" className="ov-control cr-refresh" onClick={q.refresh} disabled={q.loading}><RefreshCw size={16} aria-hidden="true"/></button></div>
  <p className="cr-snapshot-note">Provider snapshot · not a live feed</p>
  {q.loading?<div className="cr-quote-primary" role="status"><span className="sr-only">Loading quote</span><Skeleton width="104px"/><Skeleton width="75%"/></div>:available?<div className="cr-quote-primary"><span>Provider quote</span><div><strong>{money(value('price'))}</strong><Move value={value('change_pct')}/></div><p>Trade time: {tradeTime?<time dateTime={tradeTime}>{timeLabel(tradeTime)}</time>:'Unavailable'}</p><small>Different observation from adjusted daily close.</small></div>:<Notice title="Quote unavailable" message={q.error||'No verified snapshot was returned.'} retry={q.refresh}/>}
  <h3>Fundamentals</h3><dl className="cr-fundamentals">{metrics.map(m=><div key={m.label}><dt>{m.label}</dt><dd>{q.loading?<Skeleton width="65px"/>:m.value}</dd></div>)}</dl>
  <p className="cr-fine">TTM: trailing twelve months. — not reported. Monetary values in USD.</p>
  {available&&<div className="cr-source"><ShieldCheck size={14} aria-hidden="true"/><span>{data.source}<br/>Retrieved {timeLabel(data.retrieved_at)}</span></div>}
 </aside>
}

export default function CompanyResearch({selected,onSelect,navigate}:{selected:SymbolName;onSelect:(symbol:SymbolName)=>void;navigate:(view:Related)=>void}){
 const company=COMPANIES.find(c=>c.symbol===selected)!;
 const [period,setPeriod]=useState<Period>('1Y');
 const history=useHistory(selected,period),loaded=history.display,points=loaded?.data.points??[],latest=points.at(-1),previous=points.at(-2);
 const change=latest&&previous?(latest.price/previous.price-1)*100:null;
 return <div className="cr-page">
  <header className="cr-head"><div className="cr-identity"><div className="cr-meta"><span className="ov-badge">{selected}</span><span>US equity · {company.sector}</span></div><h1>{company.name}</h1></div>
   <label className="cr-company-select"><span>Company</span><select aria-label="Company" value={selected} onChange={e=>onSelect(e.target.value as SymbolName)}>{COMPANIES.map(c=><option key={c.symbol} value={c.symbol}>{c.name} · {c.symbol}</option>)}</select></label>
  </header>
  <div className="cr-price-summary" aria-busy={history.loading}>
   <div className="cr-latest"><span>Latest adjusted daily close</span><div>{history.loading&&!latest?<Skeleton width="126px"/>:<strong>{money(latest?.price)}</strong>}<Move value={change}/></div><p>{latest?<><time dateTime={latest.date}>{dateLabel(latest.date)}</time>{previous&&<> · vs {dateLabel(previous.date)}</>}</>:history.loading?'Fetching historical prices…':'No adjusted close available'}</p></div>
   <div className="cr-coverage"><span>{points.length?'Observed range':'Price history'}</span>{loaded?<strong>{dateLabel(points[0].date)} – {dateLabel(latest?.date)}</strong>:<strong>{history.loading?'Loading…':'Unavailable'}</strong>}<small>{loaded?points.length+' sessions · '+loaded.period+' range':'No prices estimated'}</small></div>
  </div>
  <div className="cr-research-grid">
   <section className="cr-chart ov-surface" aria-labelledby="cr-chart-title">
    <div className="cr-chart-head"><div><h2 id="cr-chart-title">Price history</h2><p>Corporate-action adjusted daily closes</p></div><button className="ov-control" aria-label="Export price history CSV" onClick={()=>csv(selected+'-history.csv',history.current?.data.points||[])} disabled={!history.current}><Download size={15} aria-hidden="true"/> <span>Export</span></button></div>
    <div className="cr-range-row"><div className="ov-ranges cr-ranges" role="group" aria-label="Price history range">{PERIODS.map(p=><button key={p} aria-pressed={period===p} onClick={()=>setPeriod(p)}>{p}</button>)}</div><span role="status" className="cr-range-state">{history.loading?loaded?'Loading '+period+'; showing '+loaded.period:'Loading '+period:loaded?points.length+' sessions · '+loaded.period+' history':'History unavailable'}</span></div>
    <div className="cr-chart-body" aria-busy={history.loading}>
     {history.error?<div className="cr-chart-placeholder"><Notice title="Price history unavailable" message={history.error} retry={history.retry}/></div>:loaded?<PriceChart key={selected+'-'+loaded.period+'-'+points.length+'-'+latest?.date} symbol={selected} loaded={loaded}/>:<div className="cr-chart-placeholder" role="status"><span className="sr-only">Loading historical price chart</span><div className="cr-chart-skeleton"><Skeleton width="60%"/><Skeleton/><Skeleton/><Skeleton/></div></div>}
    </div>
    <PeriodStats loaded={loaded} loading={history.loading}/>
    {loaded&&<div className="cr-source"><ShieldCheck size={14} aria-hidden="true"/><span>{loaded.data.source} · Retrieved {timeLabel(loaded.data.retrieved_at)}</span></div>}
   </section>
   <QuoteSnapshot symbol={selected}/>
  </div>
  <section className="cr-next" aria-labelledby="cr-next-title"><h2 id="cr-next-title">Continue research</h2><div>
   <button onClick={()=>navigate('financials')}>Explore financial statements <ChevronRight size={17} aria-hidden="true"/></button>
   <button onClick={()=>navigate('news')}>News &amp; earnings <ChevronRight size={17} aria-hidden="true"/></button>
   <button onClick={()=>navigate('strategy')}>Historical strategy <ChevronRight size={17} aria-hidden="true"/></button>
  </div></section>
 </div>
}
