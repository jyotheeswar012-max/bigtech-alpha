'use client';
import {useEffect,useState,useCallback} from 'react';
export type Resource<T>={data:T|null;loading:boolean;error:string;refresh:()=>void};
export function useApi<T>(path:string|null):Resource<T>{
 const [data,setData]=useState<T|null>(null),[loading,setLoading]=useState(Boolean(path)),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const refresh=useCallback(()=>setRevision(v=>v+1),[]);
 useEffect(()=>{
  if(!path){setData(null);setLoading(false);setError('');return;}
  let active=true;const ctl=new AbortController();setLoading(true);setError('');setData(null);
  fetch('/api/alpha/'+path,{signal:ctl.signal,cache:'no-store'}).then(async r=>{let d;try{d=await r.json()}catch{throw Error('The data service did not return a valid response.')}if(!r.ok)throw Error(typeof d.detail==='string'?d.detail:'The data request could not be completed.');return d as T;}).then(d=>{if(active)setData(d)}).catch(e=>{if(active&&!ctl.signal.aborted)setError(String(e.message||e));}).finally(()=>{if(active)setLoading(false)});
  return()=>{active=false;ctl.abort()};
 },[path,revision]);
 return {data,loading,error,refresh};
}
