'use client';

import {useEffect,useId,useMemo,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {ArrowDownRight,ArrowUpRight,Download,Play,RefreshCw,ShieldCheck,TriangleAlert} from 'lucide-react';
import {COMPANIES,csv,dateLabel,fmt,pct,timeLabel,tone,type Strategy,type SymbolName} from '@/lib/market';

type Settings={window:string;fee:string;years:string};
type RunData=Strategy&{window?:number;fee_bps?:number;years?:number};
type Point=Strategy['points'][number];
type Mode='return'|'index';
const DEFAULT:Settings={window:'50',fee:'10',years:'1'};
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
const isDate=(s:unknown):s is string=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s));
const labelPosition=(n:number)=>n===1?'Long':'Cash';
const signed=(n:number|null|undefined,unit:string)=>finite(n)?(n>0?'+':'')+fmt(n)+unit:'—';
const validSettings=(s:Settings)=>['20','50','100','200'].includes(s.window)&&['1','3','5'].includes(s.years)&&s.fee.trim()!==''&&Number.isInteger(Number(s.fee))&&Number(s.fee)>=0&&Number(s.fee)<=100;

function Skeleton({width='100%'}:{width?:string}){return <span className="ov-skeleton" aria-hidden="true" style={{width}}/>}
function Series({side,label}:{side:'a'|'b';label:string}){return <span className="stg-series"><i className={'ov-series-'+side} aria-hidden="true"/>{label}</span>}
function Move({value}:{value:number|null|undefined}){return <span className={'stg-move '+tone(value)}>{finite(value)&&value!==0&&(value>0?<ArrowUpRight size={16} aria-hidden="true"/>:<ArrowDownRight size={16} aria-hidden="true"/>)}{pct(value)}</span>}

// Each committed symbol/settings/revision mounts a fresh result. Never present
// the previous run as the new run; abort fetches if the user changes selection.
function useBacktest(symbol:SymbolName,settings:Settings){
 const [data,setData]=useState<RunData|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 const {window,fee,years}=settings;
 useEffect(()=>{
  const ctl=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
  async function load(retried=false){
   try{
    const response=await fetch('/api/alpha/company/'+symbol+'/strategy?'+new URLSearchParams({window,fee_bps:fee,years}),{cache:'no-store',signal:ctl.signal});
    let d:RunData&{detail?:string};
    try{d=await response.json()}catch{throw Error('The data service did not return a valid response.')}
    if(ctl.signal.aborted)return;
    if(!response.ok){
     if(response.status===503&&!retried&&typeof d.detail==='string'&&d.detail.includes('already running')){
      const delay=Number(response.headers.get('Retry-After')||3);
      timer=setTimeout(()=>void load(true),Number.isFinite(delay)?Math.max(1,Math.min(10,delay))*1000:3000);return;
     }
     throw Error(typeof d.detail==='string'?d.detail:'The backtest could not be loaded.');
    }
    if(d.status==='unavailable'||!Array.isArray(d.points)||d.points.length<2)throw Error('Not enough adjusted daily observations for this rule and evaluation window. Try another selection.');
    if(d.symbol!==symbol||d.window!==Number(window)||d.fee_bps!==Number(fee)||d.years!==Number(years)||
       d.observations!==d.points.length||!d.points.every((p,i)=>isDate(p.date)&&finite(p.strategy)&&p.strategy>0&&finite(p.hold)&&p.hold>0&&(p.position===0||p.position===1)&&(i===0||p.date>d.points[i-1].date)))
      throw Error('The provider returned inconsistent backtest data. Please retry.');
    setData(d);setLoading(false);
   }catch(e){if(!ctl.signal.aborted){setError(e instanceof Error?e.message:'The backtest could not be loaded.');setLoading(false)}}
  }
  void load();return()=>{ctl.abort();if(timer)clearTimeout(timer)};
 },[symbol,window,fee,years]);
 return {data,error,loading};
}

function valueOf(p:Point,k:'strategy'|'hold',mode:Mode){return mode==='return'?p[k]-100:p[k]}
function domain(points:Point[],mode:Mode){
 const origin=mode==='return'?0:100,values=points.flatMap(p=>[valueOf(p,'strategy',mode),valueOf(p,'hold',mode)]);
 const min=Math.min(origin,...values),max=Math.max(origin,...values),range=Math.max(max-min,.002),rough=range/5,power=10**Math.floor(Math.log10(rough));
 const step=[1,2,2.5,5,10].map(v=>v*power).find(v=>v>=rough)??rough;
 const lo=Math.floor((min===max?min-step:min)/step)*step,hi=Math.ceil((min===max?max+step:max)/step)*step;
 let digits=0;while(digits<6&&Math.abs(step*10**digits-Math.round(step*10**digits))>1e-7)digits++;
 return {lo,hi,digits,ticks:Array.from({length:Math.round((hi-lo)/step)+1},(_,i)=>lo+i*step)};
}
function PerformancePlot({data,mode}:{data:RunData;mode:Mode}){
 const ref=useRef<HTMLDivElement>(null),help=useId();
 const [width,setWidth]=useState(640),[active,setActive]=useState<number|null>(null),[keyboard,setKeyboard]=useState(false);
 const points=data.points;
 useEffect(()=>{const el=ref.current;if(!el)return;const measure=()=>setWidth(Math.max(220,Math.floor(el.clientWidth)));measure();const ro=new ResizeObserver(measure);ro.observe(el);return()=>ro.disconnect()},[]);
 const {lo,hi,ticks,digits}=useMemo(()=>domain(points,mode),[points,mode]);
 const mobile=width<480,height=mobile?190:258,left=mobile?47:58,right=12,top=9,bottom=48,plotW=width-left-right,plotH=height-top-bottom;
 const x=(i:number)=>left+i/(points.length-1)*plotW,y=(n:number)=>top+(hi-n)/(hi-lo)*plotH;
 const lines=(k:'strategy'|'hold')=>points.map((p,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+y(valueOf(p,k,mode)).toFixed(2)).join(' ');
 const count=mobile?4:6,ticksX=Array.from({length:count},(_,i)=>Math.round(i*(points.length-1)/(count-1))).filter((v,i,all)=>i===0||v!==all[i-1]);
 const index=active===null?points.length-1:Math.min(active,points.length-1),point=points[index];
 const dateTick=(s:string)=>new Intl.DateTimeFormat('en-US',{month:'short',timeZone:'UTC'}).format(new Date(s+'T12:00:00Z'))+' ’'+s.slice(2,4);
 const label=(n:number)=>mode==='return'?pct(n-100):fmt(n);
 const axis=(n:number)=>{const v=Math.abs(n)<1e-9?0:n;return(mode==='return'&&v>0?'+':'')+fmt(v,digits)+(mode==='return'?'%':'')};
 // The strip represents actual returned modeled positions after each observed
 // close, not interpolated trading signals; group contiguous long sessions.
 const runs=useMemo(()=>{const out:{start:number;end:number}[]=[];let start=-1;for(let i=0;i<points.length;i++){if(points[i].position===1&&start<0)start=i;if(start>=0&&(points[i].position!==1||i===points.length-1)){out.push({start,end:points[i].position===1?i:i-1});start=-1}}return out},[points]);
 const half=plotW/(points.length-1)/2;
 function pointer(e:PointerEvent<HTMLDivElement>){const box=e.currentTarget.getBoundingClientRect();setKeyboard(false);setActive(Math.max(0,Math.min(points.length-1,Math.round((e.clientX-box.left-left)/plotW*(points.length-1)))))}
 function key(e:KeyboardEvent<HTMLDivElement>){if(!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(e.key))return;e.preventDefault();if(e.key==='Escape'){setActive(null);return}setKeyboard(true);setActive(i=>e.key==='Home'?0:e.key==='End'?points.length-1:Math.max(0,Math.min(points.length-1,(i??points.length-1)+(e.key==='ArrowLeft'?-1:1))))}
 return <>
  <div className="stg-readout" aria-live={keyboard?'polite':'off'}><span className="stg-readout-date"><time dateTime={point.date}>{dateLabel(point.date)}</time><span className="stg-position">Position: <b>{labelPosition(point.position)}</b></span></span><span className="stg-readout-series"><span><i className="ov-series-a" aria-hidden="true"/> Rule <b>{label(point.strategy)}</b></span><span><i className="ov-series-b" aria-hidden="true"/> Hold <b>{label(point.hold)}</b></span></span></div>
  <div className="stg-plot" ref={ref} role="group" tabIndex={0} aria-label="Historical strategy performance chart" aria-describedby={help} onFocus={()=>{setKeyboard(true);setActive(points.length-1)}} onBlur={()=>setActive(null)} onPointerDown={pointer} onPointerMove={pointer} onPointerLeave={()=>{if(!keyboard)setActive(null)}} onKeyDown={key}>
   <svg width="100%" height={height} viewBox={'0 0 '+width+' '+height} aria-hidden="true" focusable="false">
    {ticks.map(t=><g key={t}><line x1={left} x2={width-right} y1={y(t)} y2={y(t)} className="ov-gridline"/><text x={left-7} y={y(t)+4} textAnchor="end" className="ov-axis">{axis(t)}</text></g>)}
    <line x1={left} x2={width-right} y1={y(mode==='return'?0:100)} y2={y(mode==='return'?0:100)} className="ov-baseline"/>
    <path d={lines('strategy')} className="ov-line-a" strokeWidth={2.35} fill="none" strokeLinecap="round" strokeLinejoin="round"/><path d={lines('hold')} className="ov-line-b" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round"/>
    <rect x={left} y={height-36} width={plotW} height={11} className="stg-cash" rx={1}/>
    {runs.map(r=>{const start=Math.max(left,x(r.start)-half),end=Math.min(width-right,x(r.end)+half);return <rect key={r.start} x={start} y={height-36} width={end-start} height={11} className="stg-long"/>})}
    {ticksX.map((i,j)=><text key={i} x={x(i)} y={height-6} textAnchor={j===0?'start':j===ticksX.length-1?'end':'middle'} className="ov-axis">{dateTick(points[i].date)}</text>)}
    {active!==null&&<g className="stg-crosshair"><line x1={x(index)} x2={x(index)} y1={top} y2={height-23} className="ov-crosshair"/><line x1={left} x2={width-right} y1={y(valueOf(point,'strategy',mode))} y2={y(valueOf(point,'strategy',mode))} className="ov-crosshair"/><circle cx={x(index)} cy={y(valueOf(point,'strategy',mode))} r={4} className="ov-dot-a"/><circle cx={x(index)} cy={y(valueOf(point,'hold',mode))} r={4} className="ov-dot-b"/></g>}
   </svg>
   {active!==null&&<div className="ov-tooltip stg-tooltip" aria-hidden="true" style={{left:Math.max(2,Math.min(width-165,x(index)+(x(index)>width-180?-164:10))),top:8}}><span>{dateLabel(point.date)}</span><div><i className="ov-series-a"/>Rule<b>{label(point.strategy)}</b></div><div><i className="ov-series-b"/>Hold<b>{label(point.hold)}</b></div><div className="stg-tooltip-position">After close<b>{labelPosition(point.position)}</b></div></div>}
  </div>
  <div className="stg-plot-foot" id={help}><span className="stg-position-key">Modeled position after close: <span><i className="stg-long-key" aria-hidden="true"/>Long</span><span><i className="stg-cash-key" aria-hidden="true"/>Cash</span></span><span>Hover, tap or use ← → to inspect.</span></div>
 </>;
}

function Summary({data,loading,settings}:{data:RunData|null;loading:boolean;settings:Settings}){
 const rule=data?.stats?.strategy?.return_pct,hold=data?.stats?.hold?.return_pct,spread=finite(rule)&&finite(hold)?rule-hold:null;
 return <section className="stg-summary" aria-label="Backtest returns" aria-busy={loading}>
  <div className="stg-summary-head"><span>{settings.years}Y requested · {data?data.points.length+' observed sessions':loading?'Loading sessions…':'Sessions unavailable'}</span><span className="stg-date">{data?<><time dateTime={data.points[0].date}>{dateLabel(data.points[0].date)}</time><span aria-hidden="true"> – </span><time dateTime={data.points.at(-1)!.date}>{dateLabel(data.points.at(-1)!.date)}</time></>:loading?'Loading actual dates…':'Actual dates unavailable'}</span></div>
  <div className="stg-metrics">
   <div><Series side="a" label="Historical rule"/>{loading?<Skeleton width="100px"/>:<strong><Move value={rule}/></strong>}<small>After modeled costs</small></div>
   <div><Series side="b" label="Buy & hold"/>{loading?<Skeleton width="100px"/>:<strong><Move value={hold}/></strong>}<small>Same equity</small></div>
   <div><span>Rule minus hold</span>{loading?<Skeleton width="90px"/>:<strong>{signed(spread,' pp')}</strong>}<small>Percentage points</small></div>
  </div>
 </section>
}
function RiskProfile({data,loading,settings}:{data:RunData|null;loading:boolean;settings:Settings}){
 return <section className="stg-risk" aria-labelledby="stg-risk-title" aria-busy={loading}>
  <div className="stg-section-head"><div><h2 id="stg-risk-title">Risk &amp; activity</h2><p>Same observed evaluation period</p></div></div>
  <div className="stg-risk-table"><table aria-label="Historical strategy risk metrics"><thead><tr><th scope="col">Metric</th><th scope="col"><Series side="a" label="Rule"/></th><th scope="col"><Series side="b" label="Hold"/></th></tr></thead><tbody>{([{label:'Total return',key:'return_pct'},{label:'Annualized volatility',key:'volatility_pct'},{label:'Max drawdown',key:'drawdown_pct'}] as const).map(row=><tr key={row.key}><th scope="row">{row.label}</th>{(['strategy','hold'] as const).map(s=>{const value=data?.stats?.[s]?.[row.key];return <td key={s} className={row.key==='volatility_pct'?'':tone(value)}>{loading?<Skeleton width="52px"/>:row.key==='volatility_pct'?(finite(value)?fmt(value)+'%':'—'):pct(value)}</td>})}</tr>)}</tbody></table></div>
  <div className="stg-activity"><div><span>Position changes</span>{loading?<Skeleton width="60px"/>:<strong>{finite(data?.switches)?fmt(data.switches,0):'—'}</strong>}<small>{data?(finite(data.switches)?'executed position changes':'Position change count unavailable'):loading?'Loading activity…':'Position changes unavailable'}</small></div><div><span>Cost per change</span><strong>{fmt(Number(settings.fee)/100)}%</strong><small>{settings.fee} bps · rule only</small></div></div>
  <div className="stg-assumptions"><h3>Execution assumptions</h3><ul><li>Signal at close; execution at next observed close.</li><li>Costs charged on each modeled position change.</li><li>Long or cash only; cash earns zero interest.</li><li>Taxes and other costs excluded; hold excludes strategy fees.</li></ul></div>
 </section>
}
function BacktestResults({symbol,settings,mode,onMode,onRetry}:{symbol:SymbolName;settings:Settings;mode:Mode;onMode:(m:Mode)=>void;onRetry:()=>void}){
 const r=useBacktest(symbol,settings),ready=!!r.data&&!r.loading&&!r.error;
 const data=ready?r.data:null;
 return <>
  <Summary data={data} loading={r.loading} settings={settings}/>
  <div className="stg-grid">
   <section className="stg-chart ov-surface" aria-labelledby="stg-chart-title">
    <div className="stg-section-head"><div><h2 id="stg-chart-title">Historical performance</h2><p>{symbol} · {settings.window}-session moving average · {mode==='return'?'return (%)':'index (100)'}</p></div><button className="ov-control stg-export" onClick={()=>csv(symbol+'-strategy.csv',data?.points||[])} disabled={!ready}><Download size={15} aria-hidden="true"/> Export</button></div>
    <div className="stg-chart-toolbar"><div role="group" aria-label="Chart display" className="ov-ranges stg-mode"><button aria-pressed={mode==='return'} onClick={()=>onMode('return')}>Return %</button><button aria-pressed={mode==='index'} onClick={()=>onMode('index')}>Index 100</button></div><span>{settings.fee} bps / change</span></div>
    <div className="stg-chart-body" aria-busy={r.loading}>
     {r.loading?<div className="stg-chart-placeholder" role="status"><span className="sr-only">Loading backtest</span><div className="stg-chart-skeleton"><Skeleton width="74%"/><Skeleton/><Skeleton/><Skeleton/><Skeleton/></div></div>:data?<PerformancePlot data={data} mode={mode}/>:<div className="stg-chart-placeholder stg-error" role="status"><TriangleAlert size={22} aria-hidden="true"/><div><strong>Backtest unavailable</strong><p>{r.error||'No verified backtest data was returned.'}</p></div><button className="ov-control" onClick={onRetry}><RefreshCw size={15} aria-hidden="true"/> Retry</button></div>}
    </div>
    <div className="stg-source"><ShieldCheck size={14} aria-hidden="true"/>{data?<span>{data.source} · Retrieved {timeLabel(data.retrieved_at)}</span>:r.loading?<Skeleton width="85%"/>:<span>Historical provider observations · unavailable</span>}</div>
   </section>
   <RiskProfile data={data} loading={r.loading} settings={settings}/>
  </div>
 </>;
}

export default function StrategyLab({selected,onSelect}:{selected:SymbolName;onSelect:(s:SymbolName)=>void}){
 const [draft,setDraft]=useState<Settings>(DEFAULT),[applied,setApplied]=useState<Settings>(DEFAULT),[revision,setRevision]=useState(0),[mode,setMode]=useState<Mode>('return');
 const dirty=draft.window!==applied.window||draft.fee!==applied.fee||draft.years!==applied.years;
 const company=COMPANIES.find(c=>c.symbol===selected)!;
 return <div className="stg-page">
  <header className="stg-head"><div><h1>Strategy lab</h1><p>Compare a historical moving-average rule with buy &amp; hold.</p></div><div className="stg-header-note"><ShieldCheck size={15} aria-hidden="true"/> Historical simulation · no live execution</div></header>
  <form className="stg-controls" onSubmit={e=>{e.preventDefault();if(!validSettings(draft))return;const next={...draft,fee:String(Number(draft.fee))};setDraft(next);setApplied(next);setRevision(v=>v+1)}}>
   <div className="stg-fields">
    <label><span>Company</span><select aria-label="Company" value={selected} onChange={e=>onSelect(e.target.value as SymbolName)}>{COMPANIES.map(c=><option value={c.symbol} key={c.symbol}>{c.symbol} · {c.name}</option>)}</select></label>
    <label><span>Moving average</span><select aria-label="Moving average" value={draft.window} onChange={e=>setDraft(d=>({...d,window:e.target.value}))}>{[20,50,100,200].map(v=><option key={v} value={v}>{v} sessions</option>)}</select></label>
    <label><span>Cost per transaction (bps)</span><input aria-label="Cost per transaction (bps)" type="number" min={0} max={100} step={1} value={draft.fee} onChange={e=>setDraft(d=>({...d,fee:e.target.value}))} required/></label>
    <label><span>Evaluation window</span><select aria-label="Evaluation window" value={draft.years} onChange={e=>setDraft(d=>({...d,years:e.target.value}))}>{[1,3,5].map(v=><option key={v} value={v}>{v} year{v===1?'':'s'}</option>)}</select></label>
    <button className="ov-control stg-run" type="submit"><Play size={15} aria-hidden="true"/> Run backtest</button>
   </div>
   <div className="stg-applied" role="status"><span><span className="ov-badge">{selected}</span> <b>{company.name}</b> · {applied.window}-session MA · {applied.fee} bps · {applied.years}Y</span><span className={dirty?'stg-dirty':''}>{dirty?'Draft changed · Run to apply':'Applied settings'}</span></div>
  </form>
  <BacktestResults key={selected+'|'+applied.window+'|'+applied.fee+'|'+applied.years+'|'+revision} symbol={selected} settings={applied} mode={mode} onMode={setMode} onRetry={()=>setRevision(v=>v+1)}/>
  <section className="stg-method"><h2>Source &amp; methodology</h2><p>Adjusted daily history, with the evaluation period beginning after the moving-average warm-up. Actual dates and session count are shown above; a long requested window may have fewer observations. Both series are rebased to 100 at the first displayed observation. Position changes count executed changes after that first observation. The CSV contains original index values and modeled position (1 = long, 0 = cash).</p><p>Historical outcomes are descriptive, not forecasts, recommendations or real transactions. Annualized volatility uses daily-return standard deviation × √252; maximum drawdown is the largest historical peak-to-trough decline.</p></section>
 </div>;
}
