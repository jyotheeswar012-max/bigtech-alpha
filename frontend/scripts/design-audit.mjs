import { chromium, request } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs/promises';
const base = process.env.AUDIT_URL || 'http://127.0.0.1:3100';
const provider = 'https://bigtech-alpha.vercel.app';
const names = ['overview','markets','research','financials','compare','strategy','news','sources'];
const sizes = [{width:1440,height:900},{width:390,height:844}];
const stage = process.env.AUDIT_STAGE || 'before';
const out = 'design-audit/'+stage;
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const api=await request.newContext({timeout:65000});
const cache=new Map();
const summaries=[];
async function actual(url){
 const path=new URL(url).pathname+new URL(url).search;
 if(!cache.has(path))cache.set(path,(async()=>{try{const r=await api.get(provider+path);const body=await r.text();return {status:r.status(),contentType:'application/json',body}}catch(e){return {status:503,contentType:'application/json',body:JSON.stringify({detail:'Live provider unavailable during design audit'})}}})());
 return cache.get(path);
}
try{
 for(const size of sizes)for(const theme of ['dark','light']){
  const context=await browser.newContext({viewport:size,deviceScaleFactor:1,isMobile:size.width===390,hasTouch:size.width===390,reducedMotion:'reduce'});
  await context.addInitScript(t=>localStorage.setItem('alpha-theme',t),theme);
  await context.route('**/api/alpha/**',async route=>{await route.fulfill(await actual(route.request().url()))});
  const page=await context.newPage();
  for(const view of names){
   if(stage==='after'&&view!=='overview')continue;
   await page.goto(base+'/?view='+view+'&symbol=AAPL',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.querySelector('html').dataset.theme!==undefined);
   await page.waitForLoadState('networkidle',{timeout:75000}).catch(()=>{});
   await page.waitForFunction(()=>!document.querySelector('.spinner'),{timeout:75000}).catch(()=>{});
   await page.evaluate(()=>document.fonts.ready);
   const prefix=out+'/'+view+'-'+size.width+'-'+theme;
   await page.screenshot({path:prefix+'.png',animations:'disabled',fullPage:false});
   await page.screenshot({path:prefix+'-full.png',animations:'disabled',fullPage:true});
   const metrics=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,firstChart:document.querySelector('.chart-area')?.getBoundingClientRect().top??null,firstChartBottom:document.querySelector('.chart-area')?.getBoundingClientRect().bottom??null,mainHeading:document.querySelector('h1')?.innerText??'',buttons:[...document.querySelectorAll('main button,header button')].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&Math.min(r.width,r.height)<44}).length,errors:[...document.querySelectorAll('.empty-state strong')].map(e=>e.textContent),sourceLines:[...document.querySelectorAll('.source-line')].map(e=>e.textContent)}));
   const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze().catch(e=>({violations:[{id:'audit-error',description:String(e),nodes:[]}]}));
   const violations=axe.violations.map(v=>({id:v.id,impact:v.impact,description:v.description,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary})).slice(0,12)}));
   summaries.push({view,theme,viewport:size.width,...metrics,violations});
  }
  await context.close();
 }
 await fs.writeFile(out+'/metrics.json',JSON.stringify(summaries,null,2));
 console.log(JSON.stringify(summaries.map(({view,theme,viewport,scrollWidth,firstChart,firstChartBottom,buttons,errors,violations})=>({view,theme,viewport,scrollWidth,firstChart,firstChartBottom,buttons,errors,violations:violations.map(v=>({id:v.id,count:v.nodes.length,targets:v.nodes.slice(0,3).map(n=>n.target)}))})),null,2));
}finally{await browser.close();await api.dispose()}
