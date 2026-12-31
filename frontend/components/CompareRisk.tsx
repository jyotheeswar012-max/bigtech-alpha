'use client';

import {useEffect,useId,useMemo,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {ArrowDownRight,ArrowUpRight,ArrowLeftRight,Download,RefreshCw,ShieldCheck,TriangleAlert} from 'lucide-react';
import {COMPANIES,PERIODS,csv,dateLabel,fmt,pct,timeLabel,tone,type Compare,type SymbolName} from '@/lib/market';

const ASSETS=[...COMPANIES.map(c=>({symbol:c.symbol,name:c.name})),{symbol:'QQQ',name:'Invesco QQQ'},{symbol:'SPY',name:'SPDR S&P 500'}];
const BENCHMARKS=[...ASSETS.slice(-2),...ASSETS.slice(0,-2)];
type Mode='return'|'index';
type Point=Compare['points'][number];
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
const signed=(n:number|null|undefined,unit:string)=>finite(n)?(n>0?'+':'')+fmt(n)+unit:'—';
const isDate=(s:unknown):s is string=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s));
const nameOf=(s:string)=>ASSETS.find(x=>x.symbol===s)?.name||s;
const valueOf=(p:Point,k:'a'|'b',mode:Mode)=>mode==='return'?p[k]-100:p[k];

function Skeleton({width='100%'}:{width?:string}){return <span className="ov-skeleton" aria-hidden="true" style={{width}}/>}
function Series({side,symbol}:{side:'a'|'b';symbol:string}){return <span className="cmp-series"><i className={'ov-series-'+side} aria-hidden="true"/><span className="ov-badge">{symbol}</span></span>}
function Move({value}:{value:number|null|undefined}){return <span className={'cmp-move '+tone(value)}>{finite(value)&&value!==0&&(value>0?<ArrowUpRight size={16} aria-hidden="true"/>:<ArrowDownRight size={16} aria-hidden="true"/>)}{pct(value)}</span>}

// A keyed request component prevents an old pair or range from appearing under new labels.
// The backend single-flight response can occur on initial navigation from Overview.
// Retry only that explicit temporary response once, honoring its retry interval.
function useComparison(a:string,b:string,period:string){
 const [data,setData]=useState<Compare|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0);
 useEffect(()=>{
  const ctl=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
  setData(null);setError('');setLoading(true);
  async function load(retried=false){
   try{
    const response=await fetch('/api/alpha/compare?'+new URLSearchParams({a,b,period}),{cache:'no-store',signal:ctl.signal});
    const d=await response.json() as Compare&{detail?:string};
    if(ctl.signal.aborted)return;
    if(!response.ok){
     if(response.status===503&&!retried&&typeof d.detail==='string'&&d.detail.includes('already running')){
      const delay=Number(response.headers.get('Retry-After')||3);
      timer=setTimeout(()=>void load(true),Number.isFinite(delay)?Math.max(1,Math.min(10,delay))*1000:3000);
      return;
     }
     throw Error(typeof d.detail==='string'?d.detail:'The comparison could not be loaded.');
    }
    if(d.status==='unavailable'||!Array.isArray(d.points)||d.points.length<2)throw Error('No overlapping adjusted price history was returned. Choose another pair or range.');
    if(!Array.isArray(d.symbols)||d.symbols[0]!==a||d.symbols[1]!==b||
     !d.points.every((p,i)=>isDate(p.date)&&finite(p.a)&&p.a>0&&finite(p.b)&&p.b>0&&(i===0||p.date>d.points[i-1].date)))
     throw Error('The provider returned inconsistent comparison data. Please retry.');
    setData(d);setLoading(false);
   }catch(e){if(!ctl.signal.aborted){setError(e instanceof Error?e.message:'The comparison could not be loaded.');setLoading(false)}}
  }
  void load();
  return()=>{ctl.abort();if(timer)clearTimeout(timer)};
 },[a,b,period,revision]);
 return {data,error,loading,retry:()=>{setData(null);setError('');setLoading(true);setRevision(v=>v+1)}};
}

function domain(points:Point[],mode:Mode){
 const origin=mode==='return'?0:100;
 const values=points.flatMap(p=>[valueOf(p,'a',mode),valueOf(p,'b',mode)]);
 const min=Math.min(origin,...values),max=Math.max(origin,...values);
 const range=Math.max(max-min,.002),rough=range/5,power=10**Math.floor(Math.log10(rough));
 const step=[1,2,2.5,5,10].map(x=>x*power).find(x=>x>=rough)??rough;
 const lo=Math.floor((min===max?min-step:min)/step)*step,hi=Math.ceil((min===max?max+step:max)/step)*step;
 let digits=0;while(digits<6&&Math.abs(step*10**digits-Math.round(step*10**digits))>1e-7)digits++;
 return {lo,hi,ticks:Array.from({length:Math.round((hi-lo)/step)+1},(_,i)=>lo+i*step),digits};
}
function PerformancePlot({data,a,b,period,mode}:{data:Compare;a:string;b:string;period:string;mode:Mode}){
 const ref=useRef<HTMLDivElement>(null),help=useId();
 const [width,setWidth]=useState(640),[active,setActive]=useState<number|null>(null),[keyboard,setKeyboard]=useState(false);
 const points=data.points;
 useEffect(()=>{const el=ref.current;if(!el)return;const measure=()=>setWidth(Math.max(220,Math.floor(el.clientWidth)));measure();const ro=new ResizeObserver(measure);ro.observe(el);return()=>ro.disconnect()},[]);
 const {lo,hi,ticks,digits}=useMemo(()=>domain(points,mode),[points,mode]);
 const mobile=width<480,height=mobile?185:260,left=mobile?47:60,right=13,top=12,bottom=29,plotW=width-left-right,plotH=height-top-bottom;
 const x=(i:number)=>left+i/(points.length-1)*plotW,y=(n:number)=>top+(hi-n)/(hi-lo)*plotH;
 const path=(k:'a'|'b')=>points.map((p,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+y(valueOf(p,k,mode)).toFixed(2)).join(' ');
 const tickCount=mobile?4:6;
 const ticksX=Array.from({length:tickCount},(_,i)=>Math.round(i*(points.length-1)/(tickCount-1))).filter((v,i,all)=>i===0||v!==all[i-1]);
 const pointIndex=active===null?points.length-1:Math.min(active,points.length-1),point=points[pointIndex];
 const dateTick=(s:string)=>{const d=new Date(s+'T12:00:00Z');return period.endsWith('Y')?new Intl.DateTimeFormat('en-US',{month:'short',timeZone:'UTC'}).format(d)+' ’'+s.slice(2,4):new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(d)};
 const label=(n:number)=>mode==='return'?pct(n-100):fmt(n);
 const axis=(n:number)=>{const v=Math.abs(n)<1e-9?0:n;return (mode==='return'&&v>0?'+':'')+fmt(v,digits)+(mode==='return'?'%':'')};
 function pointer(e:PointerEvent<HTMLDivElement>){const box=e.currentTarget.getBoundingClientRect();setKeyboard(false);setActive(Math.max(0,Math.min(points.length-1,Math.round((e.clientX-box.left-left)/plotW*(points.length-1)))))}
 function key(e:KeyboardEvent<HTMLDivElement>){if(!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(e.key))return;e.preventDefault();if(e.key==='Escape'){setActive(null);return}setKeyboard(true);setActive(i=>e.key==='Home'?0:e.key==='End'?points.length-1:Math.max(0,Math.min(points.length-1,(i??points.length-1)+(e.key==='ArrowLeft'?-1:1))))}
 return <>
  <div className="cmp-readout" aria-live={keyboard?'polite':'off'}><time dateTime={point.date}>{dateLabel(point.date)}</time><span><i className="ov-series-a" aria-hidden="true"/>{a} <b>{label(point.a)}</b></span><span><i className="ov-series-b" aria-hidden="true"/>{b} <b>{label(point.b)}</b></span></div>
  <div className="cmp-plot" ref={ref} role="group" tabIndex={0} aria-label="Common-date performance chart" aria-describedby={help} onFocus={()=>{setKeyboard(true);setActive(points.length-1)}} onBlur={()=>setActive(null)} onPointerDown={pointer} onPointerMove={pointer} onPointerLeave={()=>{if(!keyboard)setActive(null)}} onKeyDown={key}>
   <svg width="100%" height={height} viewBox={'0 0 '+width+' '+height} aria-hidden="true" focusable="false">
    {ticks.map(t=><g key={t}><line x1={left} x2={width-right} y1={y(t)} y2={y(t)} className="ov-gridline"/><text x={left-7} y={y(t)+4} textAnchor="end" className="ov-axis">{axis(t)}</text></g>)}
    <line x1={left} x2={width-right} y1={y(mode==='return'?0:100)} y2={y(mode==='return'?0:100)} className="ov-baseline"/>
    {ticksX.map((i,j)=><text key={i} x={x(i)} y={height-6} textAnchor={j===0?'start':j===ticksX.length-1?'end':'middle'} className="ov-axis">{dateTick(points[i].date)}</text>)}
    <path d={path('a')} className="ov-line-a" strokeWidth={2.35} fill="none" strokeLinecap="round" strokeLinejoin="round"/>
    <path d={path('b')} className="ov-line-b" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round"/>
    {active!==null&&<g className="cmp-crosshair"><line x1={x(pointIndex)} x2={x(pointIndex)} y1={top} y2={height-bottom} className="ov-crosshair"/><line x1={left} x2={width-right} y1={y(valueOf(point,'a',mode))} y2={y(valueOf(point,'a',mode))} className="ov-crosshair"/><circle cx={x(pointIndex)} cy={y(valueOf(point,'a',mode))} r={4} className="ov-dot-a"/><circle cx={x(pointIndex)} cy={y(valueOf(point,'b',mode))} r={4} className="ov-dot-b"/></g>}
   </svg>
   {active!==null&&<div className="ov-tooltip cmp-tooltip" aria-hidden="true" style={{left:Math.max(2,Math.min(width-152,x(pointIndex)+(x(pointIndex)>width-168?-150:10))),top:8}}><span>{dateLabel(point.date)}</span><div><i className="ov-series-a"/>{a}<b>{label(point.a)}</b></div><div><i className="ov-series-b"/>{b}<b>{label(point.b)}</b></div></div>}
  </div>
  <p id={help} className="cmp-help">{mode==='return'?'Return since first matched close.':'Index rebased to 100 at first matched close.'} Hover, tap or use ← → to inspect.</p>
 </>;
}

function Summary({data,loading,a,b,period}:{data:Compare|null;loading:boolean;a:string;b:string;period:string}){
 const ar=data?.stats?.[a]?.return_pct,br=data?.stats?.[b]?.return_pct;
 const spread=finite(ar)&&finite(br)?ar-br:null;
 return <section className="cmp-summary" aria-label="Selected period returns" aria-busy={loading}>
  <div className="cmp-summary-head"><span>{period} period return</span><span className="cmp-date">{data?<><time dateTime={data.points[0].date}>{dateLabel(data.points[0].date)}</time><span aria-hidden="true"> – </span><time dateTime={data.points.at(-1)!.date}>{dateLabel(data.points.at(-1)!.date)}</time></>:loading?'Loading matched dates…':'Matched dates unavailable'}</span></div>
  <div className="cmp-metrics">
   <div><span><Series side="a" symbol={a}/><span className="cmp-asset-name">{nameOf(a)}</span></span>{loading?<Skeleton width="100px"/>:<strong><Move value={ar}/></strong>}</div>
   <div><span><Series side="b" symbol={b}/><span className="cmp-asset-name">{nameOf(b)}</span></span>{loading?<Skeleton width="100px"/>:<strong><Move value={br}/></strong>}</div>
   <div><span className="cmp-spread-label" title={a+' minus '+b}>Return difference</span>{loading?<Skeleton width="90px"/>:<strong>{signed(spread,' pp')}</strong>}<span className="sr-only">{a} minus {b}</span></div>
  </div>
 </section>
}
function RiskProfile({data,loading,a,b}:{data:Compare|null;loading:boolean;a:string;b:string}){
 const stats=data?.stats;
 return <section className="cmp-risk" aria-labelledby="cmp-risk-title" aria-busy={loading}>
  <div className="cmp-section-head"><div><h2 id="cmp-risk-title">Risk profile</h2><p>Calculated over the same matched sessions</p></div></div>
  <div className="cmp-risk-table"><table aria-label="Common-date risk metrics"><thead><tr><th scope="col">Metric</th><th scope="col"><Series side="a" symbol={a}/></th><th scope="col"><Series side="b" symbol={b}/></th></tr></thead>
   <tbody>{([{label:'Total return',key:'return_pct'},{label:'Annualized volatility',key:'volatility_pct'},{label:'Max drawdown',key:'drawdown_pct'}] as const).map(row=><tr key={row.key}><th scope="row">{row.label}</th>{[a,b].map(s=><td key={s} className={row.key==='volatility_pct'?'':tone(stats?.[s]?.[row.key])}>{loading?<Skeleton width="52px"/>:row.key==='volatility_pct'?(finite(stats?.[s]?.volatility_pct)?fmt(stats[s].volatility_pct)+'%':'—'):pct(stats?.[s]?.[row.key])}</td>)}</tr>)}</tbody>
  </table></div>
  <div className="cmp-correlation"><div><span>Daily-return correlation</span>{loading?<Skeleton width="82px"/>:<strong>{fmt(data?.correlation)}</strong>}</div><p>{data?data.points.length+' shared observations':loading?'Loading shared observations…':'Shared observations unavailable'}<br/>−1 to +1 · correlation is not causation.</p></div>
  <p className="cmp-risk-note">Volatility uses daily-return standard deviation × √252. Max drawdown is the largest peak-to-trough decline.</p>
 </section>
}
function ComparisonBody({a,b,period,mode,onMode}:{a:string;b:string;period:string;mode:Mode;onMode:(mode:Mode)=>void}){
 const r=useComparison(a,b,period);
 return <ComparisonLayout a={a} b={b} period={period} mode={mode} onMode={onMode} data={r.data} loading={r.loading} error={r.error} retry={r.retry}/>;
}
function ComparisonLayout({a,b,period,mode,onMode,data,loading,error,retry}:{a:string;b:string;period:string;mode:Mode;onMode:(m:Mode)=>void;data:Compare|null;loading:boolean;error:string;retry?:()=>void}){
 const ready=!!data&&!loading&&!error;
 return <>
  <Summary data={ready?data:null} loading={loading} a={a} b={b} period={period}/>
  <div className="cmp-grid">
   <section className="cmp-chart ov-surface" aria-labelledby="cmp-chart-title">
    <div className="cmp-section-head"><div><h2 id="cmp-chart-title">Common-date performance</h2><p>Adjusted daily closes · {mode==='return'?'cumulative return (%)':'rebased index (100)'}</p></div><button className="ov-control cmp-export" onClick={()=>csv('alpha-comparison.csv',data?.points||[])} disabled={!ready}><Download size={15} aria-hidden="true"/> Export</button></div>
    <div className="cmp-chart-toolbar"><div role="group" aria-label="Chart display" className="ov-ranges cmp-mode"><button aria-pressed={mode==='return'} onClick={()=>onMode('return')}>Return %</button><button aria-pressed={mode==='index'} onClick={()=>onMode('index')}>Index 100</button></div><span>{ready?data.points.length+' matched sessions':loading?'Loading sessions…':'No matched sessions'}</span></div>
    <div className="cmp-chart-body" aria-busy={loading}>
     {loading?<div className="cmp-chart-placeholder" role="status"><span className="sr-only">Loading comparison</span><div className="cmp-chart-skeleton"><Skeleton width="74%"/><Skeleton/><Skeleton/><Skeleton/><Skeleton/></div></div>:ready?<PerformancePlot data={data} a={a} b={b} period={period} mode={mode}/>:<div className="cmp-chart-placeholder cmp-error" role="status"><TriangleAlert size={22} aria-hidden="true"/><div><strong>{a===b?'Choose different assets':'Data unavailable'}</strong><p>{error||'No verified comparison data was returned.'}</p></div>{retry&&<button className="ov-control" onClick={retry}><RefreshCw size={15} aria-hidden="true"/> Retry</button>}</div>}
    </div>
    <div className="cmp-source"><ShieldCheck size={14} aria-hidden="true"/>{ready?<span>{data.source} · Retrieved {timeLabel(data.retrieved_at)}</span>:loading?<Skeleton width="85%"/>:<span>Historical provider observations · unavailable</span>}</div>
   </section>
   <RiskProfile data={ready?data:null} loading={loading} a={a} b={b}/>
  </div>
 </>;
}

export default function CompareRisk({selected}:{selected:SymbolName}){
 const [a,setA]=useState<string>(selected),[b,setB]=useState('QQQ'),[period,setPeriod]=useState('1Y'),[mode,setMode]=useState<Mode>('return');
 return <div className="cmp-page">
  <header className="cmp-head"><div><h1>Compare with context.</h1><p>Relative performance and historical risk on matching dates.</p></div><div className="cmp-header-note"><ShieldCheck size={15} aria-hidden="true"/> Historical adjusted closes</div></header>
  <div className="cmp-controls">
   <div className="cmp-pair"><label><span>Asset A</span><select aria-label="Asset A" value={a} onChange={e=>setA(e.target.value)}>{ASSETS.map(x=><option key={x.symbol} value={x.symbol}>{x.symbol} · {x.name}</option>)}</select></label><button className="ov-control cmp-swap" aria-label="Swap assets" title="Swap assets" onClick={()=>{setA(b);setB(a)}} disabled={a===b}><ArrowLeftRight size={17} aria-hidden="true"/></button><label><span>Asset B / benchmark</span><select aria-label="Asset B / benchmark" value={b} onChange={e=>setB(e.target.value)}>{BENCHMARKS.map(x=><option key={x.symbol} value={x.symbol}>{x.symbol} · {x.name}</option>)}</select></label></div>
   <div className="ov-ranges cmp-ranges" role="group" aria-label="Time range">{PERIODS.map(p=><button key={p} aria-pressed={period===p} onClick={()=>setPeriod(p)}>{p}</button>)}</div>
  </div>
  {a===b?<ComparisonLayout a={a} b={b} period={period} mode={mode} onMode={setMode} data={null} loading={false} error="Select two different symbols to compare matching observations."/>:<ComparisonBody key={a+'|'+b+'|'+period} a={a} b={b} period={period} mode={mode} onMode={setMode}/>}
  <section className="cmp-method"><h2>Source &amp; methodology</h2><p>QQQ and SPY are ETF proxies. Prices are adjusted daily closes, aligned on common observed dates; no missing dates are forward-filled. Return difference is Asset A minus Asset B in percentage points. CSV contains the original rebased index observations. Historical risk is descriptive, not a forecast.</p></section>
 </div>;
}
