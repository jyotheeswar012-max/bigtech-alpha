'use client';

import {useMemo,useState} from 'react';
import {ArrowUpRight,Check,Clock3,ExternalLink,RefreshCw,ShieldCheck,TriangleAlert} from 'lucide-react';
import {COMPANIES,dateLabel,fmt,timeLabel,type Market,type MarketRow,type SymbolName} from '@/lib/market';
import type {Resource} from '@/lib/useApi';

type CoverageState='latest'|'earlier'|'unavailable'|'not-returned'|'invalid';
type CoverageRow={symbol:SymbolName;name:string;state:CoverageState;date:string|null;observations:number|null};
type Snapshot={rows:CoverageRow[];available:number;latest:string|null;latestCount:number;earlier:number;missing:number;source:string;retrieved:string|null;warning:boolean};
type Filter='all'|'attention';
const validNumber=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>0;
const validDate=(s:unknown):s is string=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const validTime=(s:unknown):s is string=>typeof s==='string'&&s.includes('T')&&/(?:Z|[+-]\d{2}:\d{2})$/.test(s)&&Number.isFinite(Date.parse(s));
const label:Record<CoverageState,string>={latest:'Available',earlier:'Earlier date',unavailable:'Unavailable','not-returned':'Not returned',invalid:'Inconsistent'};

export function coverageSnapshot(data:Market|null):Snapshot|null{
 if(!data||!Array.isArray(data.companies)||!['available','partial','unavailable'].includes(data.status))return null;
 const rows=COMPANIES.map<CoverageRow>(company=>{
  const identity={symbol:company.symbol,name:company.name};
  const found=data.companies.filter(c=>c&&typeof c==='object'&&c.symbol===company.symbol);
  if(!found.length)return {...identity,state:'not-returned',date:null,observations:null};
  if(found.length!==1)return {...identity,state:'invalid',date:null,observations:null};
  const c:MarketRow=found[0];
  if(c.price===null&&c.date===null&&Array.isArray(c.points)&&c.points.length===0)return {...identity,state:'unavailable',date:null,observations:0};
  const good=validNumber(c.price)&&validDate(c.date)&&Array.isArray(c.points)&&c.points.length>0&&c.points.every((p,i)=>p&&validDate(p.date)&&validNumber(p.price)&&(!i||p.date>c.points[i-1].date))&&c.points.at(-1)?.date===c.date&&c.points.at(-1)?.price===c.price;
  return good?{...identity,state:'latest',date:c.date,observations:c.points.length}:{...identity,state:'invalid',date:null,observations:null};
 });
 const latest=rows.flatMap(row=>row.date?[row.date]:[]).sort().at(-1)??null;
 for(const row of rows)if(row.date&&row.date!==latest)row.state='earlier';
 const latestCount=rows.filter(r=>r.state==='latest').length,earlier=rows.filter(r=>r.state==='earlier').length,available=latestCount+earlier,missing=rows.length-available;
 const expected=available===rows.length?'available':available===0?'unavailable':'partial';
 const warning=data.total!==rows.length||data.coverage!==available||data.status!==expected||rows.some(r=>r.state==='invalid'||r.state==='not-returned')||data.companies.some(c=>!c||!COMPANIES.some(k=>k.symbol===c.symbol));
 return {rows,available,latest,latestCount,earlier,missing,source:typeof data.source==='string'&&data.source.trim()?data.source:'Provider name unavailable',retrieved:validTime(data.retrieved_at)?data.retrieved_at:null,warning};
}

function Skeleton({width='100%'}:{width?:string}){return <span className="ov-skeleton" aria-hidden="true" style={{width}}/>}
function State({state}:{state:CoverageState}){
 return <span className={'ds-state ds-'+state}>{state==='latest'?<Check size={13} aria-hidden="true"/>:state==='earlier'?<Clock3 size={13} aria-hidden="true"/>:<span className="ds-state-mark" aria-hidden="true"/>}{label[state]}</span>
}
function DateValue({value}:{value:string|null}){return value?<time dateTime={value}>{dateLabel(value)}</time>:<span className="ds-unknown">—<span className="sr-only"> Unavailable</span></span>}
function RetrievalTime({value}:{value:string}){const [date,...rest]=timeLabel(value).split(', ');return <time dateTime={value}><span>{date}</span>{rest.length>0&&<><span className="ds-retrieval-comma">, </span><span className="ds-retrieval-clock">{rest.join(', ')}</span></>}</time>}
function Summary({snapshot,loading,error}:{snapshot:Snapshot|null;loading:boolean;error:string}){
 const available=snapshot?.available;
 const states=snapshot?[...Array(snapshot.latestCount).fill('latest'),...Array(snapshot.earlier).fill('earlier'),...Array(snapshot.missing).fill('unavailable')]:[];
 return <section className="ds-summary" aria-label="Watchlist coverage summary" aria-busy={loading}>
  <div className="ds-coverage">
   <div className="ds-metric-label">Daily history coverage</div>
   {loading?<div className="ds-summary-loading"><Skeleton width="115px"/><Skeleton width="100%"/></div>:snapshot?<><div className="ds-coverage-number"><strong>{available}<small> / {COMPANIES.length}</small></strong><span className="ds-percentage">{fmt(snapshot.available/COMPANIES.length*100,1)}%</span></div><div className="ds-coverage-track" aria-hidden="true">{states.map((state,i)=><i key={i} className={'ds-segment ds-segment-'+state}/>)}</div></>:<><div className="ds-coverage-number"><strong>—<small> / {COMPANIES.length}</small></strong></div><div className="ds-coverage-track ds-track-empty" aria-hidden="true">{COMPANIES.map(c=><i key={c.symbol}/>)}</div></>}
   <span className="ds-summary-caption" role="status">{loading?'Checking daily history…':snapshot?<>{snapshot.missing===0?'All symbols covered':snapshot.missing+' without verified history'}{snapshot.earlier>0?' · '+snapshot.earlier+' earlier':''}</>:error?'Coverage check unavailable':'No verified response'}</span>
  </div>
  <div className="ds-summary-metric"><span className="ds-metric-label">Latest observed date</span>{loading?<><Skeleton width="120px"/><Skeleton width="85%"/></>:<><strong>{snapshot?.latest?<DateValue value={snapshot.latest}/>:'—'}</strong><span className="ds-summary-caption">{snapshot?.latest?snapshot.latestCount+' of '+snapshot.available+' covered at this date':'No verified date'}</span></>}</div>
  <div className="ds-summary-metric ds-retrieval"><span className="ds-metric-label">Provider retrieval time</span>{loading?<><Skeleton width="150px"/><Skeleton width="74%"/></>:<><strong>{snapshot?.retrieved?<RetrievalTime value={snapshot.retrieved}/>:'—'}</strong><span className="ds-summary-caption">May be cached · not a trade time</span></>}</div>
 </section>
}
function CoverageTable({snapshot,loading,error,filter,onFilter,onResearch,onRetry}:{snapshot:Snapshot|null;loading:boolean;error:string;filter:Filter;onFilter:(f:Filter)=>void;onResearch:(s:SymbolName)=>void;onRetry:()=>void}){
 const attention=snapshot?snapshot.earlier+snapshot.missing:null;
 const rows=snapshot?(filter==='all'?snapshot.rows:snapshot.rows.filter(r=>r.state!=='latest')):[];
 return <section className="ds-provider-coverage" aria-labelledby="ds-coverage-title" aria-busy={loading}>
  <div className="ds-section-head"><div><h2 id="ds-coverage-title">Provider coverage</h2><p>Adjusted daily history · eight tracked equities</p></div></div>
  <div className="ds-table-controls"><div role="group" aria-label="Coverage filter" className="ov-ranges ds-filter">
   <button aria-pressed={filter==='all'} disabled={loading||!snapshot} onClick={()=>onFilter('all')}>All {COMPANIES.length}</button>
   <button aria-pressed={filter==='attention'} disabled={loading||!snapshot} onClick={()=>onFilter('attention')}>Needs attention{attention!==null?' ('+attention+')':''}</button>
  </div><span role="status">{loading?'Checking…':snapshot?rows.length+' of '+COMPANIES.length+' symbols':'Unavailable'}</span></div>
  <div className="ds-table-wrap">
   <table aria-label="Daily history coverage by company"><colgroup><col className="ds-col-company"/><col className="ds-col-status"/><col className="ds-col-date"/><col className="ds-col-count"/></colgroup><thead><tr><th scope="col">Company</th><th scope="col">Availability</th><th scope="col">Last observed</th><th scope="col" title="Number of returned daily sessions">Sessions</th></tr></thead>
    <tbody>{loading?COMPANIES.map(c=><tr className="ds-skel-row" key={c.symbol} aria-hidden="true"><th><Skeleton width="46px"/></th><td><Skeleton width="88%"/></td><td><Skeleton width="80%"/></td><td><Skeleton width="36px"/></td></tr>):error?<tr><td colSpan={4} className="ds-message-cell"><div className="ds-message" role="status"><TriangleAlert size={22} aria-hidden="true"/><div><strong>Coverage check unavailable</strong><p>{error}</p></div><button className="ov-control" onClick={onRetry}><RefreshCw size={15} aria-hidden="true"/> Retry</button></div></td></tr>:rows.length?rows.map(r=><tr key={r.symbol} className={r.state!=='latest'?'ds-attention-row':''}><th scope="row"><button className="ds-company" aria-label={'Open '+r.name+' company research'} onClick={()=>onResearch(r.symbol)}><span className="ov-badge">{r.symbol}</span><span className="ds-company-name">{r.name}</span><ArrowUpRight size={13} aria-hidden="true"/></button></th><td><State state={r.state}/></td><td><DateValue value={r.date}/></td><td className="ds-count">{r.observations===null?<span className="ds-unknown">—<span className="sr-only"> Unknown</span></span>:fmt(r.observations,0)}</td></tr>):<tr><td colSpan={4} className="ds-message-cell"><div className="ds-message" role="status"><Check size={22} aria-hidden="true"/><div><strong>No symbols need attention</strong><p>All verified histories share the latest returned date.</p></div><button className="ov-control" onClick={()=>onFilter('all')}>Show all</button></div></td></tr>}</tbody>
   </table>
  </div>
  <div className="ds-table-note">Earlier dates are compared with the latest date in this watchlist, not an exchange calendar. Sessions are the number of valid daily observations returned.</div>
  {loading?<div className="ds-source-line"><ShieldCheck size={15} aria-hidden="true"/><Skeleton width="75%"/></div>:snapshot?<div className="ds-source-line"><ShieldCheck size={15} aria-hidden="true"/><span>{snapshot.source}</span></div>:<div className="ds-source-line"><ShieldCheck size={15} aria-hidden="true"/><span>Daily-history provider unavailable</span></div>}
 </section>
}
function Sources(){
 return <aside className="ds-providers" aria-labelledby="ds-sources-title">
  <div className="ds-section-head"><div><h2 id="ds-sources-title">Sources &amp; limitations</h2><p>Data provenance, not live provider uptime</p></div></div>
  <section className="ds-source-item"><div className="ds-source-type"><span>Market data</span><span>Unofficial research access</span></div><h3>Yahoo Finance</h3><p>Adjusted daily closes, quote snapshots, reported statements, earnings estimates and news links. Coverage above measures daily history only; quote and event availability may differ.</p><a className="ds-external" href="https://finance.yahoo.com/" target="_blank" rel="noopener noreferrer">Provider website <ExternalLink size={14} aria-hidden="true"/><span className="sr-only"> (opens in new tab)</span></a></section>
  <section className="ds-source-item"><div className="ds-source-type"><span>Filings</span><span>Official public source</span></div><h3>SEC EDGAR</h3><p>Company Facts XBRL annual figures with actual fiscal periods, filing dates, accessions and public filing links. Availability is checked when requested in Financials.</p><a className="ds-external" href="https://www.sec.gov/search-filings" target="_blank" rel="noopener noreferrer">SEC filings <ExternalLink size={14} aria-hidden="true"/><span className="sr-only"> (opens in new tab)</span></a></section>
  <div className="ds-provider-note"><ShieldCheck size={18} aria-hidden="true"/><div><strong>Provider-only observations</strong><p>No bundled reference CSVs, invented prices or forward-filled missing fields. Not a licensed real-time exchange feed.</p></div></div>
 </aside>
}
function Methodology(){
 return <section className="ds-method" aria-labelledby="ds-method-title"><div className="ds-section-head"><div><h2 id="ds-method-title">Methodology</h2><p>How to interpret the figures</p></div></div>
  <div className="ds-method-grid">
   <div><h3>Market observations</h3><p>Adjusted daily closes are filtered to exclude unfinished regular US sessions. Quotes can be delayed or missing; retrieval timestamps are not trade times.</p></div>
   <div><h3>Comparisons &amp; strategy</h3><p>Comparisons use overlapping observed dates. Historical returns, volatility and drawdown are descriptive, not forecasts; strategy results are simulated, not executed trades.</p></div>
   <div><h3>Reported financials</h3><p>Financial observations retain their original fiscal end dates. SEC filings are requested on demand and retain their public source references.</p></div>
  </div>
  <p className="ds-method-foot">Check again may return a cached response; the displayed timestamp is the provider retrieval time. A cold backend may take longer to respond. Research and education only; no trading, payments or personal investment profiles.</p>
 </section>
}
export default function DataStatus({market,onResearch}:{market:Resource<Market>;onResearch:(s:SymbolName)=>void}){
 const [filter,setFilter]=useState<Filter>('all');
 const snapshot=useMemo(()=>coverageSnapshot(market.data),[market.data]);
 const current=market.loading||market.error?null:snapshot;
 const error=market.loading?'':market.error||(!snapshot?'The data service did not return a valid watchlist response.':'');
 return <div className="ds-page">
  <header className="ds-head"><div><h1>Data status</h1><p>Coverage, observation dates and original sources.</p></div><button className="ov-control ds-refresh" aria-disabled={market.loading} onClick={()=>{if(!market.loading)market.refresh()}}><RefreshCw size={15} aria-hidden="true"/> Check again</button></header>
  <Summary snapshot={current} loading={market.loading} error={error}/>
  {current?.warning&&<div className="ds-integrity" role="status"><TriangleAlert size={17} aria-hidden="true"/><span>Response metadata or rows are incomplete or inconsistent. Counts reflect validated daily observations only.</span></div>}
  <div className="ds-grid">
   <CoverageTable snapshot={current} loading={market.loading} error={error} filter={filter} onFilter={setFilter} onResearch={onResearch} onRetry={market.refresh}/>
   <Sources/>
  </div>
  <Methodology/>
 </div>
}
