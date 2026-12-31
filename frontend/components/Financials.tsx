'use client';

import {useEffect,useId,useMemo,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {ArrowDownRight,ArrowUpRight,Download,ExternalLink,RefreshCw,ShieldCheck,TriangleAlert,FileText} from 'lucide-react';
import {COMPANIES,billions,csv,dateLabel,fmt,pct,timeLabel,type Fact,type Financials as StatementData,type SymbolName} from '@/lib/market';
import {useApi} from '@/lib/useApi';

type Kind='annual'|'quarterly'|'sec';
const KINDS:{id:Kind;label:string}[]=[{id:'annual',label:'Annual'},{id:'quarterly',label:'Quarterly'},{id:'sec',label:'SEC annual filings'}];
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const margin=(f:Fact|undefined)=>f&&finite(f.revenue)&&f.revenue>0&&finite(f.income)?f.income/f.revenue*100:null;
const marginLabel=(f:Fact|undefined)=>finite(margin(f))?fmt(margin(f),2)+'%':'—';
const validDate=(s:unknown):s is string=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s));
const secLink=(s:unknown):s is string=>typeof s==='string'&&s.startsWith('https://www.sec.gov/');
function Skeleton({width='100%'}:{width?:string}){return <span className="ov-skeleton" aria-hidden="true" style={{width}}/>}
function Move({value}:{value:number|null}){return <span className="fin-move">{finite(value)&&value!==0&&(value>0?<ArrowUpRight size={14} aria-hidden="true"/>:<ArrowDownRight size={14} aria-hidden="true"/>)}{pct(value)}</span>}
function revenueGrowth(latest:Fact|undefined,prior:Fact|undefined,kind:Kind){
 if(!latest||!prior||!finite(latest.revenue)||!finite(prior.revenue)||prior.revenue<=0)return null;
 const days=(Date.parse(latest.date)-Date.parse(prior.date))/86400000;
 // Do not compare non-adjacent fiscal periods or claim that a missing period is zero.
 if(kind==='quarterly'?(days<65||days>115):(days<330||days>400))return null;
 const change=(latest.revenue/prior.revenue-1)*100;
 return finite(change)?change:null;
}

function chartDomain(facts:Fact[]){
 const values=facts.flatMap(f=>[f.revenue,f.income]).filter(finite);
 const rawLow=Math.min(0,...values),rawHigh=Math.max(0,...values);
 const range=rawHigh-rawLow||1,rough=range/5,base=10**Math.floor(Math.log10(rough));
 const step=[1,2,2.5,5,10].map(v=>v*base).find(v=>v>=rough)??rough;
 const low=Math.floor(rawLow/step)*step,high=Math.max(low+step,Math.ceil(rawHigh/step)*step);
 const ticks=Array.from({length:Math.round((high-low)/step)+1},(_,i)=>low+i*step);
 let decimals=0;while(decimals<6&&Math.abs(step*10**decimals-Math.round(step*10**decimals))>1e-7)decimals++;
 return {low,high,ticks,decimals};
}
function StatementChart({facts,kind,symbol}:{facts:Fact[];kind:Kind;symbol:SymbolName}){
 const ref=useRef<HTMLDivElement>(null),help=useId();
 const [width,setWidth]=useState(640),[active,setActive]=useState<number|null>(null),[keyboard,setKeyboard]=useState(false);
 useEffect(()=>{const el=ref.current;if(!el)return;const measure=()=>setWidth(Math.max(220,Math.floor(el.clientWidth)));measure();const ro=new ResizeObserver(measure);ro.observe(el);return()=>ro.disconnect()},[]);
 const {low,high,ticks,decimals}=useMemo(()=>chartDomain(facts),[facts]);
 const mobile=width<480,height=mobile?190:268,left=mobile?39:48,right=9,top=10,bottom=31,plotW=width-left-right,plotH=height-top-bottom;
 const band=plotW/facts.length,barW=Math.min(mobile?31:51,band*.34),gap=Math.max(3,Math.min(8,band*.085));
 const center=(i:number)=>left+(i+.5)*band;
 const y=(v:number)=>top+(high-v)/(high-low)*plotH,zero=y(0);
 const index=active===null?facts.length-1:Math.min(active,facts.length-1),fact=facts[index];
 const label=(date:string)=>kind==='quarterly'||facts.some((f,i)=>i>0&&f.date.slice(0,4)===facts[i-1].date.slice(0,4))?new Intl.DateTimeFormat('en-US',{month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z')):date.slice(0,4);
 const tickEvery=Math.max(1,Math.ceil(facts.length/(mobile?4:8)));
 function pointer(e:PointerEvent<HTMLDivElement>){const r=e.currentTarget.getBoundingClientRect();setKeyboard(false);setActive(Math.max(0,Math.min(facts.length-1,Math.floor((e.clientX-r.left-left)/band))))}
 function key(e:KeyboardEvent<HTMLDivElement>){if(!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(e.key))return;e.preventDefault();if(e.key==='Escape'){setActive(null);return}setKeyboard(true);setActive(i=>e.key==='Home'?0:e.key==='End'?facts.length-1:Math.max(0,Math.min(facts.length-1,(i??facts.length-1)+(e.key==='ArrowLeft'?-1:1))))}
 return <>
  <div className="fin-chart-readout" aria-live={keyboard?'polite':'off'}><span className="fin-readout-date"><time dateTime={fact.date}>{dateLabel(fact.date)}</time></span><span><i className="fin-key-revenue" aria-hidden="true"/>Revenue <b>{fmt(fact.revenue,2)}</b></span><span><i className="fin-key-income" aria-hidden="true"/>Net income <b>{fmt(fact.income,2)}</b></span></div>
  <div ref={ref} className="fin-plot" role="group" tabIndex={0} aria-label={symbol+' revenue and net income chart'} aria-describedby={help} onKeyDown={key} onFocus={()=>{setKeyboard(true);setActive(facts.length-1)}} onBlur={()=>setActive(null)} onPointerDown={pointer} onPointerMove={pointer} onPointerLeave={()=>{if(!keyboard)setActive(null)}}>
   <svg viewBox={'0 0 '+width+' '+height} width="100%" height={height} aria-hidden="true" focusable="false">
    {ticks.map(t=><g key={t}><line x1={left} x2={width-right} y1={y(t)} y2={y(t)} className={Math.abs(t)<1e-9?'ov-baseline':'ov-gridline'}/><text x={left-6} y={y(t)+4} textAnchor="end" className="ov-axis">{fmt(Math.abs(t)<1e-9?0:t,decimals)}</text></g>)}
    {active!==null&&<rect x={center(index)-band*.43} y={top} width={band*.86} height={plotH} rx="3" className="fin-highlight"/>}
    {facts.map((f,i)=><g key={f.date+'-'+i}>
      {([['revenue',f.revenue],['income',f.income]] as const).map(([name,value],j)=>{
       const x=center(i)+(j===0?-barW-gap/2:gap/2);
       if(!finite(value))return <text key={name} x={x+barW/2} y={zero-5} textAnchor="middle" className="ov-axis">—</text>;
       return value===0?<line key={name} x1={x} x2={x+barW} y1={zero} y2={zero} className={'fin-zero-'+name}/>:<rect key={name} x={x} y={Math.min(y(value),zero)} width={barW} height={Math.abs(y(value)-zero)} rx="1.5" className={'fin-bar-'+name}/>;
      })}
      {(i===facts.length-1||i%tickEvery===0&&i<facts.length-tickEvery/2)&&<text x={center(i)} y={height-8} textAnchor="middle" className="ov-axis">{label(f.date)}</text>}
    </g>)}
   </svg>
   {active!==null&&<div className="fin-tooltip ov-tooltip" aria-hidden="true" style={{left:Math.max(4,Math.min(width-153,center(index)+(center(index)>width-163?-154:10))),top:5}}><span>{dateLabel(fact.date)}</span><div><i className="fin-key-revenue"/>Revenue <b>{fmt(fact.revenue,2)}</b></div><div><i className="fin-key-income"/>Net income <b>{fmt(fact.income,2)}</b></div><span>USD billions</span></div>}
  </div>
  <p id={help} className="fin-chart-help">USD billions · fiscal-period observations. Hover, tap or use ← → to inspect. — means not reported.</p>
 </>
}

function Summary({facts,kind,loading}:{facts:Fact[];kind:Kind;loading:boolean}){
 const latest=facts.at(-1),prior=facts.at(-2),growth=revenueGrowth(latest,prior,kind);
 return <section className="fin-summary" aria-label="Latest reported fiscal period" aria-busy={loading}>
  <div className="fin-summary-head"><span>Latest reported {kind==='quarterly'?'quarter':'fiscal year'}</span>{latest?<time dateTime={latest.date}>{dateLabel(latest.date)}</time>:<span>{loading?'Loading…':'Unavailable'}</span>}</div>
  <div className="fin-metrics">
   <div><span>Revenue</span>{loading?<Skeleton width="114px"/>:<strong>{billions(latest?.revenue)}</strong>}<small className="fin-growth">{growth!==null?<><Move value={growth}/><span>{kind==='quarterly'?'QoQ':'YoY'} · vs {dateLabel(prior?.date)}</span></>:<span>No comparable prior period</span>}</small></div>
   <div><span>Net income</span>{loading?<Skeleton width="100px"/>:<strong>{billions(latest?.income)}</strong>}<small>Reported profitability</small></div>
   <div><span>Net margin</span>{loading?<Skeleton width="84px"/>:<strong>{marginLabel(latest)}</strong>}<small>Net income / revenue</small></div>
  </div>
 </section>
}

function StatementsTable({facts,kind}:{facts:Fact[];kind:Kind}){
 return <section className="fin-table-section" aria-labelledby="fin-table-title">
  <div className="fin-section-head"><div><h2 id="fin-table-title">Reported statements</h2><p>USD billions · newest fiscal periods first</p></div><span>{facts.length} {facts.length===1?'period':'periods'}</span></div>
  <div className="fin-table-wrap"><table aria-label="Reported financial statements" className="fin-table"><thead><tr><th scope="col">Fiscal end</th><th scope="col">Revenue</th><th scope="col">Net income</th><th scope="col">Net margin</th></tr></thead><tbody>{[...facts].reverse().map((f,i)=><tr key={f.date+'-'+i}><th scope="row"><time dateTime={f.date}>{dateLabel(f.date)}</time>{kind==='sec'&&<div className="fin-filing"><small>Filed {dateLabel(f.filed)}</small>{secLink(f.filing)&&<a href={f.filing} target="_blank" rel="noreferrer" aria-label={'Open SEC filing for '+dateLabel(f.date)}>Original filing <ExternalLink size={11} aria-hidden="true"/></a>}{f.accession&&<small className="fin-accession">{f.accession}</small>}</div>}</th><td>{fmt(f.revenue,2)}</td><td>{fmt(f.income,2)}</td><td>{marginLabel(f)}</td></tr>)}</tbody></table></div>
  <p className="fin-fine">— means no reported value; net margin calculated only when revenue is positive and both fields are available.</p>
 </section>
}
function FinancialData({selected,kind}:{selected:SymbolName;kind:Kind}){
 const r=useApi<StatementData>('company/'+selected+'/financials?kind='+kind);
 const data=r.data?.symbol&&r.data.symbol!==selected||r.data?.kind&&r.data.kind!==kind?null:r.data;
 const facts=useMemo(()=>data?.status!=='unavailable'&&Array.isArray(data?.facts)?data.facts.filter(f=>validDate(f.date)&&(finite(f.revenue)||finite(f.income))).sort((a,b)=>a.date.localeCompare(b.date)):[],[data]);
 const unavailable=!r.loading&&(!facts.length||!!r.error),ready=!r.loading&&!unavailable;
 return <>
  <Summary facts={ready?facts:[]} kind={kind} loading={r.loading}/>
  <div className={'fin-grid'+(ready||r.loading?' fin-grid-ready':'')}>
  <section className="fin-chart ov-surface" aria-labelledby="fin-chart-title">
   <div className="fin-section-head"><div><h2 id="fin-chart-title">Revenue &amp; net income</h2><p>Reported {kind==='quarterly'?'quarterly':'annual'} results · USD billions</p></div><button className="ov-control" aria-label="Export financial statements CSV" disabled={!ready} onClick={()=>csv(selected+'-'+kind+'.csv',facts)}><Download size={15} aria-hidden="true"/> <span>Export</span></button></div>
   <div className="fin-chart-body" aria-busy={r.loading}>
    {r.loading?<div className="fin-chart-placeholder" role="status"><span className="sr-only">Loading financial statements</span><div className="fin-skeleton-chart"><Skeleton width="72%"/><Skeleton/><Skeleton/><Skeleton/></div></div>:unavailable?<div className="fin-notice" role="status"><TriangleAlert size={23} aria-hidden="true"/><div><strong>Data unavailable</strong><p>{r.error||'No verified reported financial periods were returned by this source. No values are estimated.'}</p></div><button className="ov-control" onClick={r.refresh}><RefreshCw size={15} aria-hidden="true"/> Retry</button></div>:<StatementChart key={selected+'-'+kind} symbol={selected} facts={facts} kind={kind}/>}
   </div>
   {data&&<div className="fin-source"><ShieldCheck size={14} aria-hidden="true"/><span>{data.source} · Retrieved {timeLabel(data.retrieved_at)}</span></div>}{r.loading&&<div className="fin-source fin-source-loading" aria-hidden="true"><Skeleton width="80%"/></div>}
  </section>
  {ready&&<StatementsTable facts={facts} kind={kind}/>}
  {r.loading&&<section className="fin-table-section fin-table-loading" aria-hidden="true"><div className="fin-section-head"><div><h2>Reported statements</h2><p>USD billions · newest fiscal periods first</p></div></div><div className="fin-table-wrap fin-table-skeleton">{[0,1,2].map(i=><div key={i}><Skeleton width="24%"/><Skeleton width="15%"/><Skeleton width="15%"/><Skeleton width="15%"/></div>)}</div></section>}
  </div>
  <section className="fin-method" aria-labelledby="fin-method-title"><div><h2 id="fin-method-title">Source &amp; methodology</h2><p>{kind==='sec'?'Annual consolidated USD facts from SEC EDGAR, matched by fiscal period and accession.':'Provider-reported income statement periods, not trailing twelve-month estimates.'} Sources may differ; periods are never merged.</p></div>{secLink(data?.filings_url)&&<a className="ov-control" href={data.filings_url} target="_blank" rel="noreferrer">Open company on SEC EDGAR <ExternalLink size={14} aria-hidden="true"/></a>}{r.loading&&<span className="fin-method-loading" aria-hidden="true"/>}</section>
 </>
}
export default function FinancialStatements({selected,onSelect}:{selected:SymbolName;onSelect:(symbol:SymbolName)=>void}){
 const company=COMPANIES.find(c=>c.symbol===selected)!;
 const [kind,setKind]=useState<Kind>('annual'),[secConsent,setSecConsent]=useState<SymbolName|null>(null);
 function changeKind(next:Kind){setKind(next);if(next==='sec')setSecConsent(null)}
 return <div className="fin-page">
  <header className="fin-head"><div><div className="fin-meta"><span className="ov-badge">{selected}</span><span>Financial statements · US equity</span></div><h1>{company.name}</h1></div><label className="fin-company-select"><span>Company</span><select aria-label="Company" value={selected} onChange={e=>{setSecConsent(null);onSelect(e.target.value as SymbolName)}}>{COMPANIES.map(c=><option key={c.symbol} value={c.symbol}>{c.name} · {c.symbol}</option>)}</select></label></header>
  <div className="fin-toolbar"><div className="ov-ranges fin-tabs" role="group" aria-label="Statement provider">{KINDS.map(k=><button key={k.id} aria-pressed={kind===k.id} onClick={()=>changeKind(k.id)}>{k.label}</button>)}</div><span className="fin-provider"><ShieldCheck size={13} aria-hidden="true"/>{kind==='sec'?'SEC EDGAR · official filings':'Yahoo Finance · reported statements'}</span></div>
  {kind==='sec'&&secConsent!==selected?<section className="fin-sec-gate ov-surface" aria-labelledby="fin-sec-title"><FileText size={26} aria-hidden="true"/><div><h2 id="fin-sec-title">Official SEC EDGAR facts</h2><p>Load annual USD XBRL facts on demand, including exact filing dates, accessions and original filings. This source is kept separate from provider statements.</p><button className="ov-control fin-primary" onClick={()=>setSecConsent(selected)}>Load SEC filings <ArrowUpRight size={15} aria-hidden="true"/></button></div></section>:<FinancialData key={selected+'-'+kind} selected={selected} kind={kind}/>}
 </div>
}
