export const COMPANIES=[
 {symbol:'AAPL',name:'Apple',sector:'Consumer hardware',color:'#aebbcf'},
 {symbol:'MSFT',name:'Microsoft',sector:'Cloud & software',color:'#82b7fc'},
 {symbol:'GOOGL',name:'Alphabet',sector:'Search & advertising',color:'#fbd275'},
 {symbol:'AMZN',name:'Amazon',sector:'Commerce & cloud',color:'#f6ad55'},
 {symbol:'META',name:'Meta',sector:'Social platforms',color:'#6d9bff'},
 {symbol:'NVDA',name:'NVIDIA',sector:'Semiconductors',color:'#bde96c'},
 {symbol:'TSLA',name:'Tesla',sector:'Electric vehicles',color:'#fb8290'},
 {symbol:'NFLX',name:'Netflix',sector:'Streaming',color:'#f87983'}
] as const;
export const PERIODS=['1M','3M','6M','1Y','3Y','5Y'] as const;
export type SymbolName=typeof COMPANIES[number]['symbol'];
export type Stat={return_pct:number|null;volatility_pct:number|null;drawdown_pct:number|null};
export type Point={date:string;price:number};
export type Base={status:'available'|'partial'|'unavailable';source:string;retrieved_at:string;symbol?:string};
export type MarketRow={symbol:SymbolName;name:string;sector:string;color:string;price:number|null;date:string|null;change_pct:number|null;points:Point[]};
export type Market=Base&{companies:MarketRow[];coverage:number;total:number};
export type Quote=Base&{quote:Record<string,number|string|null>};
export type History=Base&{points:Point[];stats:Stat};
export type Compare=Base&{points:{date:string;a:number;b:number}[];stats:Record<string,Stat>;symbols:string[];observations:number;correlation:number|null};
export type Fact={date:string;revenue:number|null;income:number|null;filed?:string;filing?:string;accession?:string;revenue_tag?:string;income_tag?:string|null};
export type Financials=Base&{facts:Fact[];filings_url:string;kind:string};
export type Article={Headline:string;Publisher:string;Published:string|null;Article:string};
export type Events=Base&{earnings:string[];news:Article[]};
export type Strategy=Base&{points:{date:string;strategy:number;hold:number;position:number}[];stats:Record<string,Stat>;observations:number;switches:number};
export const fmt=(v:number|null|undefined,d=2)=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
export const money=(v:number|null|undefined)=>typeof v==='number'&&Number.isFinite(v)?'$'+fmt(v):'—';
export const pct=(v:number|null|undefined)=>typeof v==='number'&&Number.isFinite(v)?(v>0?'+':'')+fmt(v)+'%':'—';
export const billions=(v:number|null|undefined)=>typeof v==='number'?v>=1000?'$'+fmt(v/1000,2)+'T':'$'+fmt(v,1)+'B':'—';
export const tone=(v:number|null|undefined)=>typeof v==='number'?(v>0?'positive':v<0?'negative':'muted'):'muted';
export function dateLabel(s:string|null|undefined){if(!s)return 'Unavailable';const d=new Date(s.length===10?s+'T12:00:00Z':s);return isNaN(+d)?'Unavailable':d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})}
export function timeLabel(s:string|null|undefined){if(!s)return 'Unavailable';const d=new Date(s);return isNaN(+d)?'Unavailable':d.toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})+' IST'}
export function csv(filename:string,rows:Record<string,unknown>[]){if(!rows.length)return;const fields=Object.keys(rows[0]);const escape=(v:unknown)=>{let x=String(v??'');if(typeof v==='string'&&/^[=+\-@\t\r]/.test(x))x="'"+x;return '"'+x.replaceAll('"','""')+'"';};const blob=new Blob([[fields.join(','),...rows.map(row=>fields.map(k=>escape(row[k])).join(','))].join('\n')],{type:'text/csv;charset=utf-8;'});const uri=URL.createObjectURL(blob),link=document.createElement('a');link.href=uri;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(uri),1000)}
