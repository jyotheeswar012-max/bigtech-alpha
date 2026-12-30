'use client';
import {useEffect,useMemo,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {Activity,ArrowDownRight,ArrowRight,ArrowUpRight,ChevronRight,Download,RefreshCw,Search,ShieldCheck,TriangleAlert} from 'lucide-react';
import {COMPANIES,PERIODS,csv,dateLabel,fmt,money,pct,timeLabel,tone,type Compare,type Market,type MarketRow,type SymbolName} from '@/lib/market';
import type {Resource} from '@/lib/useApi';

type Props={market:Resource<Market>;selected:SymbolName;navigate:(v:'research'|'markets'|'compare'|'sources',s?:SymbolName)=>void};
const symbols=[...COMPANIES.map(c=>c.symbol),'QQQ','SPY'] as const;
const valid=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);

function TickerBadge({symbol}:{symbol:string}){return <span className="ov-badge">{symbol}</span>}
function Move({value}:{value:number|null|undefined}){return <span className={'ov-move '+tone(value)}>{valid(value)&&value!==0&&(value>0?<ArrowUpRight size={13} aria-hidden="true"/>:<ArrowDownRight size={13} aria-hidden="true"/>)}{pct(value)}</span>}
function Skeleton({width='100%'}:{width?:string}){return <span className="ov-skeleton" style={{width}} aria-hidden="true"/>}
function Notice({message,retry}:{message:string;retry?:()=>void}){return <div className="ov-notice" role="status"><TriangleAlert size={20} aria-hidden="true"/><div><strong>Data unavailable</strong><p>{message}</p></div>{retry&&<button className="ov-control" onClick={retry}><RefreshCw size={14}/> Retry</button>}</div>}
function DateText({date}:{date:string|null|undefined}){return date?<time dateTime={date}>{dateLabel(date)}</time>:<span>Unavailable</span>}

type Loaded={a:string;b:string;period:string;data:Compare};
function useComparison(a:string,b:string,period:string){
 const [version,setVersion]=useState(0);
 const key=a+'|'+b+'|'+period+'|'+version;
 const [request,setRequest]=useState<{key:string;data?:Loaded;error?:string}>({key:''});
 const [last,setLast]=useState<Loaded|null>(null);
 useEffect(()=>{
  if(a===b)return;
  const ctl=new AbortController();
  fetch('/api/alpha/compare?'+new URLSearchParams({a,b,period}),{cache:'no-store',signal:ctl.signal}).then(async r=>{
   const d=await r.json();if(!r.ok)throw new Error(d.detail||'The comparison could not be loaded.');
   if(!Array.isArray(d.points)||d.points.length<2)throw new Error('No matching price dates were returned. Try another range.');
   const result:Loaded={a,b,period,data:d};if(!ctl.signal.aborted){setRequest({key,data:result});setLast(result)}
  }).catch(e=>{if(!ctl.signal.aborted)setRequest({key,error:e instanceof Error?e.message:'The comparison could not be loaded.'})});
  return()=>ctl.abort();
 },[a,b,period,key]);
 const loading=a!==b&&request.key!==key;
 const current=request.key===key?request.data:null;
 const previous=loading&&last?.a===a&&last.b===b?last:null;
 return {loading,display:current||previous,error:a===b?'Choose two different assets.':request.key===key?request.error:'',current,retry:()=>setVersion(v=>v+1)};
}

function niceDomain(values:number[]){
 const low=Math.min(...values),high=Math.max(...values),range=Math.max(high-low,2);
 const wanted=range/4,power=10**Math.floor(Math.log10(wanted));
 const step=[1,2,2.5,5,10].map(v=>v*power).find(v=>v>=wanted)??wanted;
 const lo=Math.floor((low===high?low-1:low)/step)*step,hi=Math.ceil((low===high?high+1:high)/step)*step;
 const ticks=Array.from({length:Math.round((hi-lo)/step)+1},(_,i)=>lo+i*step);
 return {lo,hi,ticks}
}

function PerformanceChart({loaded}:{loaded:Loaded}){
 const ref=useRef<HTMLDivElement>(null);
 const [width,setWidth]=useState(640),[active,setActive]=useState<number|null>(null),[keyboard,setKeyboard]=useState(false);
 const points=loaded.data.points;
 const height=width<480?236:292;
 useEffect(()=>{const el=ref.current;if(!el)return;const measure=()=>setWidth(Math.max(240,Math.floor(el.clientWidth)));measure();const ro=new ResizeObserver(measure);ro.observe(el);return()=>ro.disconnect()},[]);
 const {lo,hi,ticks}=useMemo(()=>{const values=points.flatMap(p=>[p.a,p.b]).filter(valid);return niceDomain(values.length?values:[0,1])},[points]);
 const left=width<420?37:47,right=width<420?10:16,top=12,bottom=28;
 const plotWidth=width-left-right,plotHeight=height-top-bottom;
 const x=(i:number)=>left+(i/Math.max(1,points.length-1))*plotWidth;
 const y=(n:number)=>top+(hi-n)/(hi-lo)*plotHeight;
 const path=(key:'a'|'b')=>{let next=true;return points.map((p,i)=>{if(!valid(p[key])){next=true;return ''}const command=next?'M':'L';next=false;return command+x(i).toFixed(2)+' '+y(p[key]).toFixed(2)}).join(' ')};
 const paths=useMemo(()=>({a:path('a'),b:path('b')}),[points,width,height,lo,hi]);
 const tickCount=width<420?4:6;
 const ticksX=Array.from({length:tickCount},(_,i)=>Math.round(i*(points.length-1)/(tickCount-1))).filter((n,i,all)=>i===0||n!==all[i-1]);
 const index=active===null?points.length-1:Math.min(active,points.length-1),point=points[index];
 const labelDate=(date:string)=>{const d=new Date(date+'T12:00:00Z');return new Intl.DateTimeFormat('en-US',{month:'short',...(loaded.period.endsWith('Y')&&loaded.period!=='1Y'?{year:'2-digit'}:{day:'numeric'}),timeZone:'UTC'}).format(d)};
 function selectPointer(e:PointerEvent<HTMLDivElement>){const rect=e.currentTarget.getBoundingClientRect();const i=Math.round((e.clientX-rect.left-left)/plotWidth*(points.length-1));setKeyboard(false);setActive(Math.min(points.length-1,Math.max(0,i)))}
 function selectKey(e:KeyboardEvent<HTMLDivElement>){if(!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(e.key))return;e.preventDefault();if(e.key==='Escape'){setActive(null);return}setKeyboard(true);setActive(i=>e.key==='Home'?0:e.key==='End'?points.length-1:Math.min(points.length-1,Math.max(0,(i??points.length-1)+(e.key==='ArrowLeft'?-1:1))))}
 return <>
  <div className="ov-chart-readout" aria-live={keyboard?'polite':'off'}><span>{dateLabel(point.date)}</span><span><i className="ov-series-a"/> {loaded.a} <b>{fmt(point.a)}</b></span><span><i className="ov-series-b"/> {loaded.b} <b>{fmt(point.b)}</b></span></div>
  <div ref={ref} className="ov-plot chart-area" role="group" tabIndex={0} aria-label="Performance comparison chart" aria-describedby="ov-chart-help" onKeyDown={selectKey} onFocus={()=>{setKeyboard(true);setActive(points.length-1)}} onBlur={()=>setActive(null)} onPointerDown={selectPointer} onPointerMove={selectPointer} onPointerLeave={()=>{if(!keyboard)setActive(null)}}>
   <svg width="100%" height={height} viewBox={'0 0 '+width+' '+height} aria-hidden="true" focusable="false">
    {ticks.map(t=><g key={t}><line x1={left} y1={y(t)} x2={width-right} y2={y(t)} className="ov-gridline"/><text x={left-8} y={y(t)+4} textAnchor="end" className="ov-axis">{fmt(t,t%1===0?0:1)}</text></g>)}
    {ticksX.map((i,j)=><text key={i} x={x(i)} y={height-5} textAnchor={j===0?'start':j===ticksX.length-1?'end':'middle'} className="ov-axis">{labelDate(points[i].date)}</text>)}
    {lo<=100&&hi>=100&&<line x1={left} x2={width-right} y1={y(100)} y2={y(100)} className="ov-baseline"/>}
    <path d={paths.b} className="ov-line-b" fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"/>
    <path d={paths.a} className="ov-line-a" fill="none" strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round"/>
    {active!==null&&<g><line x1={x(index)} x2={x(index)} y1={top} y2={height-bottom} className="ov-crosshair"/>{valid(point.a)&&<><line x1={left} x2={width-right} y1={y(point.a)} y2={y(point.a)} className="ov-crosshair"/><circle cx={x(index)} cy={y(point.a)} r={4} className="ov-dot-a"/></>}{valid(point.b)&&<circle cx={x(index)} cy={y(point.b)} r={4} className="ov-dot-b"/>}</g>}
   </svg>
  </div>
  <p id="ov-chart-help" className="ov-chart-help">Hover, touch or use ← → to inspect dates. Values start at 100.</p>
 </>
}

function OverviewComparison({selected}:{selected:SymbolName}){
 const [a,setA]=useState<string>(selected),[b,setB]=useState('QQQ'),[period,setPeriod]=useState('1Y');
 useEffect(()=>setA(selected),[selected]);
 const r=useComparison(a,b,period);
 return <section className="ov-chart ov-surface" aria-labelledby="ov-chart-title">
  <div className="ov-section-head"><div><h2 id="ov-chart-title">Performance comparison</h2><p>Adjusted prices · matched dates</p></div><button className="ov-control ov-export" aria-label="Export comparison CSV" onClick={()=>csv('alpha-comparison.csv',r.current?.data.points||[])} disabled={!r.current}><Download size={15}/> <span>Export</span></button></div>
  <div className="ov-chart-controls">
   <label><span>Asset A</span><select aria-label="Asset A" value={a} onChange={e=>setA(e.target.value)}>{symbols.map(s=><option key={s}>{s}</option>)}</select></label>
   <label><span>Benchmark</span><select aria-label="Asset B / benchmark" value={b} onChange={e=>setB(e.target.value)}>{['QQQ','SPY',...COMPANIES.map(c=>c.symbol)].map(s=><option key={s}>{s}</option>)}</select></label>
   <div className="ov-ranges" role="group" aria-label="Time range">{PERIODS.map(p=><button key={p} aria-pressed={p===period} onClick={()=>setPeriod(p)}>{p}</button>)}</div>
  </div>
  <div className="ov-comparison-body" aria-busy={r.loading}>
   <div className="ov-series-head">
    <div><span><i className="ov-series-a"/>{a}</span>{r.display?<strong className={tone(r.display.data.stats[a]?.return_pct)}>{pct(r.display.data.stats[a]?.return_pct)}</strong>:<Skeleton width="88px"/>}</div>
    <div><span><i className="ov-series-b"/>{b}</span>{r.display?<strong className={tone(r.display.data.stats[b]?.return_pct)}>{pct(r.display.data.stats[b]?.return_pct)}</strong>:<Skeleton width="88px"/>}</div>
    <div className="ov-period-label" role="status">{r.loading?(r.display?'Updating '+period+' · showing '+r.display.period:'Loading '+period):r.display?period+' return':''}</div>
   </div>
   {r.error?<div className="ov-chart-placeholder"><Notice message={r.error} retry={a!==b?r.retry:undefined}/></div>:r.display?<PerformanceChart key={r.display.a+'-'+r.display.b+'-'+r.display.period} loaded={r.display}/>:<div className="ov-chart-placeholder" role="status"><div className="ov-skeleton-chart" aria-hidden="true"><Skeleton/><Skeleton/><Skeleton/><Skeleton/><Skeleton/></div><span>Loading comparison…</span></div>}
  </div>
  <div className="ov-chart-source"><ShieldCheck size={13} aria-hidden="true"/><span>{r.display? r.display.data.source+' · '+r.display.data.observations+' sessions · '+timeLabel(r.display.data.retrieved_at):'Historical provider observations'} · QQQ/SPY are ETF proxies.</span></div>
 </section>
}

function Sparkline({row}:{row:MarketRow}){
 const values=row.points.map(p=>p.price).filter(valid);
 if(values.length<2)return <span className="muted">—</span>;
 const low=Math.min(...values),high=Math.max(...values),span=high-low;
 const d=values.map((v,i)=>(i?'L':'M')+(2+i/(values.length-1)*92).toFixed(2)+' '+(span?24-(v-low)/span*20:14).toFixed(2)).join(' ');
 return <svg viewBox="0 0 96 28" className={'ov-spark '+tone(row.change_pct)} role="img" aria-label="Recent daily price history"><path d={d} stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg>
}
function OverviewWatchlist({rows,loading,error,onSelect,retry}:{rows:MarketRow[];loading:boolean;error:string;onSelect:(s:SymbolName)=>void;retry:()=>void}){
 const [query,setQuery]=useState(''),[sort,setSort]=useState('default');
 const filtered=useMemo(()=>{const l=rows.filter(r=>(r.symbol+' '+r.name+' '+r.sector).toLowerCase().includes(query.toLowerCase().trim()));return sort==='change'?l.sort((a,b)=>(b.change_pct??-Infinity)-(a.change_pct??-Infinity)):sort==='price'?l.sort((a,b)=>(b.price??-Infinity)-(a.price??-Infinity)):l},[rows,query,sort]);
 return <section className="ov-watchlist ov-surface" aria-labelledby="ov-watchlist-title"><div className="ov-section-head"><div><h2 id="ov-watchlist-title">Technology watchlist</h2><p>Daily closes and recent history</p></div><div className="ov-watch-tools"><label className="ov-search"><Search size={16} aria-hidden="true"/><input aria-label="Search companies" placeholder="Search companies" value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="Sort companies" value={sort} onChange={e=>setSort(e.target.value)}><option value="default">Watchlist order</option><option value="change">Largest daily change</option><option value="price">Highest price</option></select></div></div>
 {loading&&!rows.length?<div className="ov-watch-skeleton" role="status"><span className="sr-only">Loading companies</span>{COMPANIES.map(c=><Skeleton key={c.symbol}/>)}</div>:error&&!rows.length?<Notice message={error} retry={retry}/>:filtered.length?<><div className="ov-desktop-watch"><table><thead><tr><th>Company</th><th className="ov-right">Daily close</th><th className="ov-right">Change</th><th>Recent history</th><th>Observation date</th><th><span className="sr-only">Research</span></th></tr></thead><tbody>{filtered.map(r=><tr key={r.symbol}><td><button className="ov-company-link" onClick={()=>onSelect(r.symbol)}><TickerBadge symbol={r.symbol}/><span>{r.name}<small>{r.sector}</small></span></button></td><td className="ov-right ov-number">{money(r.price)}</td><td className="ov-right"><Move value={r.change_pct}/></td><td><Sparkline row={r}/></td><td><DateText date={r.date}/></td><td><button className="ov-control ov-row-open" aria-label={'Explore '+r.name} onClick={()=>onSelect(r.symbol)}><ChevronRight size={18}/></button></td></tr>)}</tbody></table></div><div className="ov-mobile-watch">{filtered.map(r=><button key={r.symbol} className="ov-mobile-company" onClick={()=>onSelect(r.symbol)}><TickerBadge symbol={r.symbol}/><span className="ov-mobile-name"><strong>{r.name}</strong><small><DateText date={r.date}/></small></span><Sparkline row={r}/><span className="ov-mobile-value"><strong>{money(r.price)}</strong><Move value={r.change_pct}/></span><ChevronRight size={16} aria-hidden="true"/></button>)}</div></>:<p className="ov-no-match">{rows.length?'No companies match your search.':'No dated prices were returned.'}</p>}
 </section>
}

export default function Overview({market,selected,navigate}:Props){
 const [last,setLast]=useState<Market|null>(null);
 useEffect(()=>{if(market.data)setLast(market.data)},[market.data]);
 useEffect(()=>{const timer=window.setInterval(()=>{if(document.visibilityState==='visible'&&!market.loading)market.refresh()},300_000);return()=>clearInterval(timer)},[market.refresh,market.loading]);
 const data=market.data||last;
 const rows=data?.companies||[];
 const maxDate=rows.map(r=>r.date||'').sort().at(-1);
 const matching=rows.filter(r=>r.date&&r.date===maxDate&&valid(r.change_pct));
 const movers=[...matching].sort((a,b)=>b.change_pct!-a.change_pct!);
 const advances=matching.filter(r=>r.change_pct!>0).length,declines=matching.filter(r=>r.change_pct!<0).length,flat=matching.length-advances-declines;
 const average=matching.length?matching.reduce((sum,r)=>sum+r.change_pct!,0)/matching.length:null;
 const best=movers[0];const maxMove=Math.max(.01,...movers.map(r=>Math.abs(r.change_pct!)));
 const loading=market.loading&&!data;
 const select=(s:SymbolName)=>navigate('research',s);
 return <>
  <div className="ov-page-head"><div><div className="ov-kicker"><span className="ov-dot"/> US technology equities</div><h1>Technology. In focus.</h1><p>{maxDate?<><DateText date={maxDate}/> · Adjusted daily closes (USD)</>:'Daily adjusted closes (USD)'}</p></div><div className="ov-page-actions"><button className="ov-control ov-research" onClick={()=>navigate('research')}>Explore research <ArrowUpRight size={15}/></button><button className="ov-control" onClick={()=>navigate('markets')}>Watchlist <ChevronRight size={15}/></button><button className="ov-control ov-refresh" aria-label="Refresh data" title="Refresh data" onClick={market.refresh} disabled={market.loading}><RefreshCw size={17}/><span>Refresh</span></button></div></div>
  <section className="ov-ticker" aria-label="Technology equity ticker" aria-busy={market.loading}><div className="ov-ticker-strip" role="region" aria-label="Scrollable ticker" tabIndex={0}>{COMPANIES.map(c=>{const row=rows.find(r=>r.symbol===c.symbol);return <button key={c.symbol} className="ov-ticker-item" onClick={()=>select(c.symbol)} aria-label={c.name+' '+c.symbol+', '+(row?.price!=null?money(row.price)+', daily change '+pct(row.change_pct):'price unavailable')+'; open research'}><span className="ov-ticker-name"><TickerBadge symbol={c.symbol}/><small>{c.name}</small></span>{loading?<><Skeleton width="75%"/><Skeleton width="46%"/></>:<><strong className="ov-ticker-price">{money(row?.price)}</strong><Move value={row?.change_pct}/>{row?.date&&row.date!==maxDate&&<small className="ov-ticker-date"><DateText date={row.date}/></small>}</>}</button>})}</div>
  <div className="ov-ticker-caption" role="status"><span><span className={'ov-dot '+(market.error?'ov-dot-warn':'')}/>{market.error?(data?'Refresh failed · last available data':'Market data unavailable'):market.loading?'Fetching market data':data?'Updated '+timeLabel(data.retrieved_at):'Waiting for provider'}</span><span>Auto-refresh · 5 min</span></div>
  {market.error&&<Notice message={market.error} retry={market.refresh}/>}</section>
  <div className="ov-main-grid"><OverviewComparison selected={selected}/><section className="ov-market-panel ov-surface" aria-labelledby="ov-market-title"><div className="ov-section-head"><div><h2 id="ov-market-title">Market at a glance</h2><p>{maxDate?<DateText date={maxDate}/>:'Latest common date'}</p></div><button className="ov-text-button" onClick={()=>navigate('sources')} aria-label="View data status"><ShieldCheck size={18}/></button></div>
  <div className="ov-stat-grid"><div><span>Data coverage</span>{loading?<Skeleton width="70%"/>:<strong>{data?data.coverage+' / 8':'—'}</strong>}<div className="ov-track" aria-hidden="true"><i style={{width:data?(data.coverage/8*100)+'%':'0%'}}/></div><small>Available closes</small></div><div><span>Market breadth</span>{loading?<Skeleton width="70%"/>:<strong><em className="positive">{matching.length?advances:'—'}</em> / <em className="negative">{matching.length?declines:'—'}</em></strong>}<div className="ov-track ov-breadth" aria-hidden="true"><i style={{width:matching.length?(advances/matching.length*100)+'%':'0%'}}/><i style={{width:matching.length?(declines/matching.length*100)+'%':'0%'}}/></div><small>Up / down · {flat} flat</small></div><div><span>Average move</span>{loading?<Skeleton width="70%"/>:<strong className={tone(average)}>{pct(average)}</strong>}<small>{matching.length?matching.length+' equal-weighted equities':'No common-date data'}</small></div><button className="ov-stat-best" onClick={()=>best&&select(best.symbol)} disabled={!best}><span>Highest daily change <ArrowUpRight size={13}/></span>{loading?<Skeleton width="70%"/>:<strong>{best?.symbol||'—'}</strong>}<small><Move value={best?.change_pct}/></small></button></div>
  <div className="ov-mover-head"><h3>Market movers</h3><button className="ov-text-button" onClick={()=>navigate('markets')}>All equities <ChevronRight size={14}/></button></div>
  <div className="ov-movers">{loading?COMPANIES.map(c=><div className="ov-mover-skeleton" key={c.symbol}><Skeleton width="75px"/><Skeleton width="40px"/></div>):movers.length?movers.map(row=><button className="ov-mover-row" key={row.symbol} onClick={()=>select(row.symbol)}><TickerBadge symbol={row.symbol}/><span className="ov-mover-name">{row.name}</span><span className="ov-mover-track" aria-hidden="true"><i className={row.change_pct!<0?'ov-loss':'ov-gain'} style={{width:(Math.abs(row.change_pct!)/maxMove*100)+'%'}}/></span><Move value={row.change_pct}/></button>):<p className="ov-no-match">No matching daily changes.</p>}</div>
  </section></div>
  <OverviewWatchlist rows={rows} loading={loading} error={market.error} onSelect={select} retry={market.refresh}/>
  <div className="ov-provenance"><ShieldCheck size={16} aria-hidden="true"/><span>{data?data.source:'Daily data provider'}{data?' · Retrieved '+timeLabel(data.retrieved_at):''}. The average is not an index; closes are not streaming quotes.</span><button className="ov-text-button" onClick={()=>navigate('sources')}>Data sources <ArrowRight size={14}/></button></div>
 </>
}
