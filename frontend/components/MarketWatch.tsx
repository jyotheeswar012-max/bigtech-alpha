'use client';

import {useMemo,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {ArrowDownRight,ArrowUpRight,ChevronRight,Download,RefreshCw,Search,ShieldCheck,TriangleAlert,X} from 'lucide-react';
import {csv,dateLabel,money,pct,timeLabel,tone,type Market,type MarketRow,type Point,type SymbolName} from '@/lib/market';
import type {Resource} from '@/lib/useApi';

const valid=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
type Filter='all'|'up'|'down'|'flat'|'missing';
type Sort='default'|'change'|'decline'|'price';
const FILTERS:{id:Filter;label:string}[]=[
 {id:'all',label:'All'},{id:'up',label:'Advancing'},{id:'down',label:'Declining'},{id:'flat',label:'Flat'},{id:'missing',label:'No latest move'}
];
function latestSession(rows:MarketRow[]){
 return rows.reduce<string|null>((latest,row)=>valid(row.price)&&row.date&&(!latest||row.date>latest)?row.date:latest,null);
}
function comparable(row:MarketRow,date:string|null){
 return Boolean(date&&row.date===date&&valid(row.price)&&valid(row.change_pct));
}
function classify(row:MarketRow,date:string|null):Exclude<Filter,'all'>{
 if(!comparable(row,date))return 'missing';
 return row.change_pct!>0?'up':row.change_pct!<0?'down':'flat';
}
function Move({value}:{value:number|null}){
 return <span className={'mw-move '+tone(value)}>{valid(value)&&value!==0&&(value>0?<ArrowUpRight size={14} aria-hidden="true"/>:<ArrowDownRight size={14} aria-hidden="true"/>)}{pct(value)}</span>
}
function Placeholder({width='100%'}:{width?:string}){return <span className="ov-skeleton" style={{width}} aria-hidden="true"/>}
function HistorySpark({points,symbol}:{points:Point[];symbol:SymbolName}){
 const series=useMemo(()=>points.filter(p=>valid(p.price)&&p.date).slice(-20),[points]);
 const [active,setActive]=useState<number|null>(null);
 if(series.length<2)return <span className="mw-history-empty">No history</span>;
 const values=series.map(p=>p.price),min=Math.min(...values),max=Math.max(...values);
 const x=(i:number)=>3+i*114/(series.length-1);
 const y=(p:number)=>max===min?15:4+(max-p)*22/(max-min);
 const i=active===null?series.length-1:Math.min(active,series.length-1);
 const point=series[i];
 const path=series.map((p,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+y(p.price).toFixed(2)).join(' ');
 const key=(e:KeyboardEvent<HTMLDivElement>)=>{
  if(!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(e.key))return;
  e.preventDefault();
  setActive(e.key==='Escape'?null:e.key==='Home'?0:e.key==='End'?series.length-1:Math.max(0,Math.min(series.length-1,i+(e.key==='ArrowLeft'?-1:1))));
 };
 const pointer=(e:PointerEvent<HTMLDivElement>)=>{
  const r=e.currentTarget.getBoundingClientRect();
  setActive(Math.max(0,Math.min(series.length-1,Math.round((e.clientX-r.left)/r.width*(series.length-1)))));
 };
 return <div className="mw-spark" role="group" tabIndex={0}
  aria-label={symbol+' recent adjusted close history, '+series.length+' observations. Use arrow keys, Home or End to inspect.'}
  onKeyDown={key} onPointerMove={pointer} onPointerDown={pointer}
  onPointerLeave={()=>setActive(null)} onFocus={()=>setActive(series.length-1)} onBlur={()=>setActive(null)}>
  <svg viewBox="0 0 120 30" aria-hidden="true" preserveAspectRatio="none">
   <path d="M3 26 H117" stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" fill="none"/>
   <path d={path} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
   {active!==null&&<><line x1={x(i)} x2={x(i)} y1="0" y2="30" stroke="var(--muted)" strokeDasharray="2 2" vectorEffect="non-scaling-stroke"/><line x1="3" x2="117" y1={y(point.price)} y2={y(point.price)} stroke="var(--muted)" strokeDasharray="2 2" vectorEffect="non-scaling-stroke"/><circle cx={x(i)} cy={y(point.price)} r="2.3" fill="currentColor"/></>}
  </svg>
  {active!==null&&<span className="mw-spark-tooltip" role="status"><span>{dateLabel(point.date)}</span><strong>{money(point.price)}</strong></span>}
 </div>
}
function MarketRowView({row,date,onSelect}:{row:MarketRow;date:string|null;onSelect:(s:SymbolName)=>void}){
 const older=Boolean(date&&row.date&&row.date!==date),hasPrice=valid(row.price),hasMove=valid(row.change_pct)&&hasPrice&&Boolean(row.date);
 return <tr role="row">
  <td role="cell" className="mw-company"><button className="mw-company-button" onClick={()=>onSelect(row.symbol)}><span className="ov-badge">{row.symbol}</span><span className="mw-company-label"><strong>{row.name}</strong><small>{row.sector}</small></span></button></td>
  <td role="cell" className="mw-price"><span className="mw-mobile-label">Adj. close</span><strong>{money(row.price)}</strong>{!hasPrice&&<small>No close</small>}</td>
  <td role="cell" className="mw-change"><span className="mw-mobile-label">Daily move</span><Move value={hasMove?row.change_pct:null}/>{older&&<small>Older session</small>}</td>
  <td role="cell" className="mw-history"><span className="mw-mobile-label">Recent closes</span><HistorySpark symbol={row.symbol} points={row.points}/></td>
  <td role="cell" className="mw-date"><span className="mw-mobile-label">Observation</span>{row.date?<time dateTime={row.date}>{dateLabel(row.date)}</time>:<span>Unavailable</span>}</td>
  <td role="cell" className="mw-explore"><button className="mw-explore-button" aria-label={'Explore '+row.name} onClick={()=>onSelect(row.symbol)}><ChevronRight size={19} aria-hidden="true"/></button></td>
 </tr>
}
export default function MarketWatch({market,onSelect}:{market:Resource<Market>;onSelect:(s:SymbolName)=>void}){
 const [filter,setFilter]=useState<Filter>('all'),[sort,setSort]=useState<Sort>('default'),[search,setSearch]=useState('');
 const data=market.data;
 const rows=useMemo(()=>data?.companies??[],[data]);
 const date=latestSession(rows);
 const matching=rows.filter(r=>comparable(r,date));
 const counts={all:rows.length,up:matching.filter(r=>r.change_pct!>0).length,down:matching.filter(r=>r.change_pct!<0).length,flat:matching.filter(r=>r.change_pct===0).length,missing:rows.length-matching.length};
 const mean=matching.length?matching.reduce((total,r)=>total+r.change_pct!,0)/matching.length:null;
 const coverage=rows.filter(r=>valid(r.price)&&r.date).length;
 const latestCoverage=rows.filter(r=>valid(r.price)&&r.date===date&&date).length;
 const unavailable=!market.loading&&(!data||data.status==='unavailable'||!rows.length||!coverage);
 const visible=useMemo(()=>{
  const q=search.trim().toLowerCase();
  const filtered=rows.filter(r=>[r.symbol,r.name,r.sector].join(' ').toLowerCase().includes(q)&&(filter==='all'||classify(r,date)===filter));
  if(sort==='price')filtered.sort((a,b)=>(valid(b.price)?b.price:-Infinity)-(valid(a.price)?a.price:-Infinity));
  if(sort==='change'||sort==='decline')filtered.sort((a,b)=>{
   const ac=comparable(a,date),bc=comparable(b,date);
   if(ac!==bc)return ac?-1:1;
   return ac&&bc?(sort==='change'?b.change_pct!-a.change_pct!:a.change_pct!-b.change_pct!):0;
  });
  return filtered;
 },[rows,date,search,filter,sort]);
 const clear=()=>{setSearch('');setFilter('all');setSort('default')};
 const exportRows=()=>csv('alpha-market-watch.csv',visible.map(r=>({symbol:r.symbol,company:r.name,sector:r.sector,adjusted_close_usd:valid(r.price)?r.price:null,daily_change_pct:valid(r.price)&&r.date&&valid(r.change_pct)?r.change_pct:null,observation_date:r.date,latest_session:date,comparable_latest_move:comparable(r,date),source:data?.source,retrieved_at:data?.retrieved_at})));
 const summaryText=matching.length?counts.up>counts.down?counts.up+' of '+matching.length+' stocks rose':counts.down>counts.up?counts.down+' of '+matching.length+' stocks fell':counts.flat===matching.length?'All '+matching.length+' stocks were flat':'Mixed session':'No comparable daily moves';
 return <div className="mw-page">
  <header className="mw-head">
   <div><h1>Market watch</h1><p className="mw-session">{market.loading?<Placeholder width="170px"/>:date?<><time dateTime={date}>{dateLabel(date)}</time><span>·</span> Latest available session</>:'Latest session unavailable'}</p>
    <div className="mw-headline">{market.loading?<Placeholder width="min(310px, 100%)"/>:summaryText}</div>
    <p className="mw-head-note">{market.loading?'Fetching verified daily closes.':matching.length?'Daily adjusted closes · US technology equities':'Daily adjusted closes · no estimated values'}</p>
   </div>
   <div className="mw-actions"><button className="ov-control" aria-label="Refresh prices" title="Refresh prices" onClick={market.refresh} disabled={market.loading}><RefreshCw size={16} aria-hidden="true"/> <span>Refresh prices</span></button><button className="ov-control" aria-label="Export CSV" title="Export CSV" disabled={market.loading||unavailable||!visible.length} onClick={exportRows}><Download size={16} aria-hidden="true"/> <span>Export CSV</span></button></div>
  </header>
  <section className="mw-summary" aria-label="Session summary" aria-busy={market.loading}>
   <div className="mw-summary-item"><span>Average daily move</span>{market.loading?<Placeholder width="94px"/>:<strong className={tone(mean)}>{pct(mean)}</strong>}<small>Equal-weighted · {market.loading?'—':matching.length} comparable</small></div>
   <div className="mw-summary-item mw-breadth"><span>Market breadth</span>{market.loading?<Placeholder width="140px"/>:matching.length?<><div className="mw-breadth-values"><strong className={counts.up?"positive":""}>{counts.up}</strong><span>up</span><strong className={counts.down?"negative":""}>{counts.down}</strong><span>down</span><strong>{counts.flat}</strong><span>flat</span></div><div className="mw-breadth-track" aria-hidden="true">{(['up','down','flat'] as const).map(k=>counts[k]>0&&<i key={k} className={'mw-breadth-'+k} style={{flex:counts[k]}}/>)}</div></>:<><strong>—</strong><small>No comparable moves</small></>}</div>
   <div className="mw-summary-item"><span>Latest close coverage</span>{market.loading?<Placeholder width="72px"/>:<strong>{data?latestCoverage+' / '+data.total:'—'}</strong>}<small>{market.loading?'Waiting for source':data&&rows.length?counts.missing?counts.missing+' without a comparable move':'All latest moves available':'No observations returned'}</small></div>
  </section>
  <section className="mw-watchlist" aria-labelledby="mw-watchlist-heading">
   <div className="mw-list-head"><div><h2 id="mw-watchlist-heading">Watchlist</h2></div><span className="mw-result-count" role="status">{market.loading?'Loading…':unavailable?'Data unavailable':visible.length+' of '+rows.length+' companies'}</span></div>
   <div className="mw-toolbar">
    <label className="mw-search"><Search size={17} aria-hidden="true"/><input type="text" placeholder="Search companies" aria-label="Search companies" value={search} onChange={e=>setSearch(e.target.value)}/>{search&&<button aria-label="Clear company search" onClick={()=>setSearch('')}><X size={16} aria-hidden="true"/></button>}</label>
    <label className="mw-sort"><span className="mw-sort-label">Sort by</span><select aria-label="Sort companies" value={sort} onChange={e=>setSort(e.target.value as Sort)}><option value="default">Watchlist order</option><option value="change">Largest daily change</option><option value="decline">Largest daily decline</option><option value="price">Highest price</option></select></label>
    <div className="mw-filters" role="group" aria-label="Filter daily moves">{FILTERS.map(f=><button key={f.id} title={f.id==='missing'?'No comparable daily move for the latest observation date':undefined} aria-pressed={filter===f.id} onClick={()=>setFilter(f.id)}><span className="mw-filter-full">{f.label}</span><span className="mw-filter-short">{f.id==='up'?'Up':f.id==='down'?'Down':f.id==='missing'?'Missing':f.label}</span><span className="mw-filter-count">{market.loading?'—':counts[f.id]}</span></button>)}</div>
   </div>
   {market.loading?<div className="mw-skeleton-table" role="status" aria-label="Loading watchlist"><span className="sr-only">Fetching verified daily closes</span>{Array.from({length:8},(_,i)=><div className="mw-skeleton-row" key={i}><Placeholder width="66%"/><Placeholder width="70%"/><Placeholder width="64%"/><Placeholder width="85%"/><Placeholder width="75%"/></div>)}</div>:unavailable?<div className="mw-state" role="status"><TriangleAlert size={25} aria-hidden="true"/><h3>Market data unavailable</h3><p>{market.error||'No verified daily closes were returned. No values are estimated.'}</p><button className="ov-control" onClick={market.refresh}><RefreshCw size={15} aria-hidden="true"/> Retry</button></div>:visible.length?
   <table className="mw-table" role="table" aria-label="Company watchlist"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Company</th><th role="columnheader" scope="col" className="mw-price" aria-sort={sort==='price'?'descending':undefined}>Adj. close (USD)</th><th role="columnheader" scope="col" className="mw-change" aria-sort={sort==='change'?'descending':sort==='decline'?'ascending':undefined}>Daily change</th><th role="columnheader" scope="col">Recent closes <small>Up to 20 sessions</small></th><th role="columnheader" scope="col">Observation date</th><th role="columnheader" scope="col"><span className="sr-only">Research</span></th></tr></thead><tbody role="rowgroup">{visible.map(row=><MarketRowView key={row.symbol} row={row} date={date} onSelect={onSelect}/>)}</tbody></table>:
   <div className="mw-state" role="status"><Search size={24} aria-hidden="true"/><h3>No matching companies</h3><p>Try a different search or include all daily moves.</p><button className="ov-control" onClick={clear}>Clear filters</button></div>}
   {data&&!market.loading&&<div className="mw-source"><ShieldCheck size={15} aria-hidden="true"/><div><strong>{data.source}</strong> · Retrieved {timeLabel(data.retrieved_at)}<p>Adjusted daily closes, not streaming quotes. Changes are compared only on the latest available observation date; older closes remain visible but are excluded from breadth and move rankings. Mini charts use individual scales.</p></div></div>}
  </section>
 </div>
}
