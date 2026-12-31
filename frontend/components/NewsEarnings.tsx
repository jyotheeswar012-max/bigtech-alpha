'use client';

import {useEffect,useMemo,useState} from 'react';
import {CalendarDays,ExternalLink,RefreshCw,Search,ShieldCheck,TriangleAlert,X} from 'lucide-react';
import {COMPANIES,dateLabel,money,pct,timeLabel,tone,type Article,type Events,type Market,type SymbolName} from '@/lib/market';
import type {Resource} from '@/lib/useApi';

const isFiniteNumber=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const dateOnly=(s:unknown):s is string=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const publishedTime=(s:unknown):number=>typeof s==='string'&&Number.isFinite(Date.parse(s))?Date.parse(s):Number.NEGATIVE_INFINITY;
function validArticle(a:unknown):a is Article {
 if(!a||typeof a!=='object')return false;
 const v=a as Article;
 if(typeof v.Headline!=='string'||!v.Headline.trim()||typeof v.Article!=='string'||v.Article.length>2048||typeof v.Publisher!=='string')return false;
 try{const u=new URL(v.Article);return u.protocol==='https:'&&!!u.hostname&&!u.username&&!u.password}catch{return false}
}
function cleanEvents(data:Events|null,selected:SymbolName){
 if(!data)return null;
 if(data.symbol!==selected||!['available','partial','unavailable'].includes(data.status)||!Array.isArray(data.news)||!Array.isArray(data.earnings))return null;
 if(data.status==='unavailable')return {data,articles:[] as Article[],dates:[] as string[]};
 const urls=new Set<string>();
 const articles=data.news.filter(validArticle).filter(a=>{if(urls.has(a.Article))return false;urls.add(a.Article);return true}).sort((a,b)=>publishedTime(b.Published)-publishedTime(a.Published));
 const dates=[...new Set(data.earnings.filter(dateOnly))].sort();
 return {data,articles,dates};
}
function Skeleton({width='100%'}:{width?:string}){return <span className="ov-skeleton" style={{width}} aria-hidden="true"/>}
function DateTime({date}:{date:string|null}){
 const t=publishedTime(date);
 if(!Number.isFinite(t))return <span>Publication date unavailable</span>;
 const time=typeof date==='string'&&date.length>10?new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'UTC',hourCycle:'h23'}).format(t)+' UTC':null;
 return <time dateTime={date!}>{dateLabel(date)}{time?' · '+time:''}</time>;
}
function MarketContext({market,selected}:{market:Resource<Market>;selected:SymbolName}){
 const row=market.data?.companies.find(c=>c.symbol===selected);
 const valid=!!row&&dateOnly(row.date)&&isFiniteNumber(row.price)&&row.price>0;
 const move=valid&&isFiniteNumber(row.change_pct)?row.change_pct:null;
 const prev=valid?row.points.at(-2):undefined;
 return <section className="ne-context" aria-label="Selected company market context" aria-busy={market.loading}>
  <div className="ne-identity"><span className="ov-badge">{selected}</span><span>Last adjusted close</span></div>
  {market.loading&&!valid?<div className="ne-context-values"><Skeleton width="84px"/><Skeleton width="65px"/></div>:<div className="ne-context-values"><strong>{money(valid?row.price:null)}</strong><span className={'ne-move '+tone(move)}>{pct(move)}</span></div>}
  <div className="ne-context-date">{valid?<><time dateTime={row.date!}>{dateLabel(row.date)}</time><span>Adjusted close{prev&&dateOnly(prev.date)?' · vs '+dateLabel(prev.date):''}</span></>:market.loading?<><Skeleton width="96px"/><Skeleton width="145px"/></>:<><span>Price unavailable</span><span>No verified daily close</span></>}</div>
 </section>
}
function Earnings({dates,loading,error,onRetry}:{dates:string[];loading:boolean;error:string;onRetry:()=>void}){
 const earliest=dates[0];
 return <section className="ne-earnings" aria-labelledby="ne-earnings-title" aria-busy={loading}>
  <div className="ne-section-head"><div><h2 id="ne-earnings-title">Earnings</h2></div></div>
  <div className="ne-calendar ov-surface">
   {loading?<div className="ne-earnings-loading" role="status"><span className="sr-only">Loading earnings estimate</span><Skeleton width="48%"/><Skeleton width="62%"/><Skeleton width="40%"/></div>:error?<div className="ne-empty ne-earnings-empty"><TriangleAlert size={20} aria-hidden="true"/><div><strong>Earnings unavailable</strong><p>Provider estimates could not be loaded.</p></div></div>:earliest?<><div className="ne-calendar-main"><span className="ne-date-label"><CalendarDays size={16} aria-hidden="true"/>{dates.length>1?'Earliest returned estimate':'Next estimated earnings'}</span><time dateTime={earliest}>{dateLabel(earliest)}</time><small>Estimated, not confirmed</small></div>{dates.length>1&&<div className="ne-other-dates"><span>Other dates returned</span><ul>{dates.slice(1).map(d=><li key={d}><time dateTime={d}>{dateLabel(d)}</time></li>)}</ul></div>}</>:<div className="ne-empty ne-earnings-empty"><CalendarDays size={20} aria-hidden="true"/><div><strong>No upcoming estimate returned</strong><p>No date has been inferred.</p></div></div>}
   <div className="ne-earnings-note">Estimates can change. Confirm timing with the company&apos;s investor relations materials.</div>
   {error&&<button className="ov-control ne-retry" onClick={onRetry}><RefreshCw size={15} aria-hidden="true"/> Retry events</button>}
  </div>
 </section>
}
function ArticleList({articles,loading,error,query,onQuery,onRetry}:{articles:Article[];loading:boolean;error:string;query:string;onQuery:(q:string)=>void;onRetry:()=>void}){
 const matched=useMemo(()=>{const q=query.trim().toLowerCase();return q?articles.filter(a=>(a.Headline+' '+a.Publisher).toLowerCase().includes(q)):articles},[articles,query]);
 return <section className="ne-news" aria-labelledby="ne-news-title" aria-busy={loading}>
  <div className="ne-section-head"><div><h2 id="ne-news-title">Company headlines</h2><p>Original publisher links</p></div><span className="ne-order">Latest published first</span></div>
  <div className="ne-filter"><div className="ne-search"><Search size={17} aria-hidden="true"/><input aria-label="Filter headlines or publishers" type="search" placeholder="Filter headlines or publishers" value={query} onChange={e=>onQuery(e.target.value)} disabled={loading||!!error}/>{query&&<button aria-label="Clear headline filter" className="ne-clear" onClick={()=>onQuery('')}><X size={16} aria-hidden="true"/></button>}</div><span role="status" className="ne-count">{loading?'Loading…':error?'Unavailable':query.trim()?matched.length+' of '+articles.length:articles.length+' '+(articles.length===1?'article':'articles')}</span></div>
  <div className="ne-list">
   {loading?<div className="ne-news-skeleton" role="status"><span className="sr-only">Loading company headlines</span><Skeleton width="44%"/><Skeleton width="90%"/><Skeleton width="63%"/></div>:error?<div className="ne-empty ne-news-empty" role="status"><TriangleAlert size={22} aria-hidden="true"/><div><strong>Headlines unavailable</strong><p>{error}</p></div><button className="ov-control ne-retry" onClick={onRetry}><RefreshCw size={15} aria-hidden="true"/> Retry</button></div>:matched.length?<ol className="ne-headlines">{matched.map((a,i)=><li key={a.Article}><a className={'ne-article '+(i===0?'ne-lead':'')} href={a.Article} target="_blank" rel="noopener noreferrer"><div><div className="ne-article-meta"><span>{a.Publisher.trim()||'Publisher unavailable'}</span><span aria-hidden="true">·</span><DateTime date={a.Published}/></div><h3>{a.Headline}</h3><span className="sr-only"> (opens in new tab)</span></div><ExternalLink size={18} aria-hidden="true"/></a></li>)}</ol>:<div className="ne-empty ne-news-empty" role="status"><Search size={22} aria-hidden="true"/><div><strong>{articles.length?'No matching headlines':'No article metadata returned'}</strong><p>{articles.length?'Try another headline or publisher.':'The provider did not return any articles for this company.'}</p></div>{articles.length>0&&<button className="ov-control" onClick={()=>onQuery('')}>Clear filter</button>}</div>}
  </div>
 </section>
}
// A result belongs to one symbol and refresh revision. Abort previous requests;
// keep the controls mounted so keyboard focus survives company/refresh changes.
function useEvents(selected:SymbolName){
 const [request,setRequest]=useState({symbol:selected,revision:0});
 // A new symbol increments the revision even when navigating back quickly.
 const revision=request.revision+(request.symbol===selected?0:1);
 if(request.symbol!==selected)setRequest({symbol:selected,revision});
 const key=selected+'-'+revision;
 const [result,setResult]=useState<{key:string;data:Events|null;error:string}|null>(null);
 useEffect(()=>{
  const ctl=new AbortController();
  async function load(){
   try{
    const r=await fetch('/api/alpha/company/'+selected+'/events',{cache:'no-store',signal:ctl.signal});
    let d:Events&{detail?:string};
    try{d=await r.json()}catch{throw Error('The data service did not return a valid response.')}
    if(!r.ok)throw Error(typeof d.detail==='string'?d.detail:'The event data request could not be completed.');
    if(!cleanEvents(d,selected))throw Error('The provider returned inconsistent event data. Please retry.');
    if(!ctl.signal.aborted)setResult({key,data:d,error:''});
   }catch(e){if(!ctl.signal.aborted)setResult({key,data:null,error:e instanceof Error?e.message:'The event data request could not be completed.'})}
  }
  void load();return()=>ctl.abort();
 },[key,selected]);
 const current=result?.key===key?result:null;
 return {data:current?.data??null,error:current?.error??'',loading:!current,refresh:()=>setRequest(prev=>({symbol:selected,revision:prev.revision+1}))};
}
export default function NewsEarnings({selected,onSelect,market}:{selected:SymbolName;onSelect:(s:SymbolName)=>void;market:Resource<Market>}){
 const r=useEvents(selected);
 const [filter,setFilter]=useState({symbol:selected,query:''});
 const query=filter.symbol===selected?filter.query:'';
 const updateQuery=(q:string)=>setFilter({symbol:selected,query:q});
 const verified=useMemo(()=>cleanEvents(r.data,selected),[r.data,selected]);
 const dates=verified?.dates??[],articles=verified?.articles??[];
 return <div className="ne-page">
  <header className="ne-head"><div><h1>News &amp; earnings</h1><p>Company headlines and provider earnings estimates.</p></div><button className="ov-control ne-refresh" onClick={()=>{if(!r.loading)r.refresh()}} aria-disabled={r.loading}><RefreshCw size={15} aria-hidden="true"/> Refresh</button></header>
  <div className="ne-toolbar"><label className="ne-select"><span>Company</span><select aria-label="Company" value={selected} onChange={e=>{setFilter({symbol:e.target.value as SymbolName,query:''});onSelect(e.target.value as SymbolName)}}>{COMPANIES.map(c=><option key={c.symbol} value={c.symbol}>{c.symbol} · {c.name}</option>)}</select></label><MarketContext market={market} selected={selected}/></div>
  <div className="ne-grid">
   <Earnings dates={dates} loading={r.loading} error={r.error} onRetry={r.refresh}/>
   <ArticleList articles={articles} loading={r.loading} error={r.error} query={query} onQuery={updateQuery} onRetry={r.refresh}/>
  </div>
  <section className="ne-source" aria-label="Event data source"><ShieldCheck size={16} aria-hidden="true"/>{r.loading?<Skeleton width="75%"/>:verified?<div><span>{verified.data.source||'Event provider unavailable'}</span><span>Retrieved {timeLabel(verified.data.retrieved_at)}</span></div>:<div><span>Event provider unavailable</span><span>Original headlines and earnings dates only; no estimated market impact.</span></div>}</section>
 </div>;
}
