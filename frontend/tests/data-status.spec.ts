import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {COMPANIES} from '../lib/market';

function row(c:typeof COMPANIES[number],date:string|null='2025-12-11'){
 return {...c,price:date?105:null,date,change_pct:date?5:null,points:date?[{date:'2025-12-05',price:100},{date,price:105}]:[]};
}
function payload(rows=COMPANIES.map(c=>row(c)),status='available',coverage=rows.filter(r=>r.price!==null).length){
 return {status,source:'Test provider · adjusted daily history',retrieved_at:'2025-12-12T10:00:00Z',coverage,total:COMPANIES.length,companies:rows};
}
const routePattern='**/api/alpha/market';
test('validated coverage, exact dates, missing and earlier rows, attention filter and keyboard-accessible provider links in both themes',async({page})=>{
 const rows=COMPANIES.filter(c=>c.symbol!=='NFLX').map(c=>row(c,c.symbol==='META'?null:c.symbol==='MSFT'?'2025-12-09':'2025-12-11'));
 await page.route(routePattern,r=>r.fulfill({json:payload(rows,'partial',6)}));
 await page.goto('/?view=sources&symbol=NVDA');
 const summary=page.getByRole('region',{name:'Watchlist coverage summary'});
 await expect(summary).toContainText('6 / 8');
 await expect(summary).toContainText('75.0%');
 await expect(summary).toContainText('2 without verified history · 1 earlier');
 await expect(summary).toContainText('5 of 6 covered at this date');
 await expect(summary).toContainText('11 Dec 2025');
 await expect(summary).toContainText('12 Dec 2025');
 await expect(summary).toContainText('May be cached · not a trade time');
 await expect(page.getByText(/Response metadata or rows are incomplete/)).toBeVisible();
 const table=page.getByRole('table',{name:'Daily history coverage by company'});
 await expect(table.getByRole('row')).toHaveCount(9);
 const msft=table.getByRole('row').filter({hasText:'MSFT'});
 await expect(msft).toContainText('Earlier date');await expect(msft).toContainText('9 Dec 2025');await expect(msft.getByRole('cell').last()).toHaveText('2');
 const meta=table.getByRole('row').filter({hasText:'META'});
 await expect(meta).toContainText('Unavailable');await expect(meta.getByRole('cell').last()).toHaveText('0');
 const nflx=table.getByRole('row').filter({hasText:'NFLX'});
 await expect(nflx).toContainText('Not returned');await expect(nflx.getByRole('cell').last()).toContainText('Unknown');
 const attention=page.getByRole('button',{name:'Needs attention (3)',exact:true});
 await attention.focus();await attention.press('Enter');await expect(attention).toHaveAttribute('aria-pressed','true');
 await expect(table.getByRole('row')).toHaveCount(4);await expect(msft).toBeVisible();await expect(meta).toBeVisible();await expect(nflx).toBeVisible();
 await page.getByRole('button',{name:'All 8',exact:true}).click();await expect(table.getByRole('row')).toHaveCount(9);
 await expect(page.getByRole('link',{name:/Provider website/})).toHaveAttribute('href','https://finance.yahoo.com/');
 await expect(page.getByRole('link',{name:/SEC filings/})).toHaveAttribute('href','https://www.sec.gov/search-filings');
 await expect(page.getByText('Data provenance, not live provider uptime')).toBeVisible();
 await expect(page.getByRole('heading',{name:'Methodology',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 const last=await table.getByRole('columnheader',{name:'Sessions'}).boundingBox();expect(last!.x+last!.width).toBeLessThanOrEqual(await page.evaluate(()=>innerWidth));
 for(const theme of ['light','dark']){
  if(await page.locator('html').getAttribute('data-theme')!==theme)await page.getByRole('button',{name:'Switch to '+theme+' theme'}).click();
  const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(axe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
 }
});

test('refresh clears stale metrics, preserves keyboard focus and distinguishes an outage from real zero coverage',async({page})=>{
 let scenario='ok';
 let release!:()=>void;const hold=new Promise<void>(r=>release=r);
 await page.route(routePattern,async r=>{
  if(scenario==='outage'){await hold;return r.fulfill({status:503,json:{detail:'Daily history provider unavailable'}})}
  if(scenario==='none')return r.fulfill({json:payload(COMPANIES.map(c=>row(c,null)),'unavailable',0)});
  return r.fulfill({json:payload()});
 });
 await page.goto('/?view=sources');
 const summary=page.getByRole('region',{name:'Watchlist coverage summary'});
 await expect(summary).toContainText('8 / 8');
 const refresh=page.getByRole('button',{name:'Check again',exact:true});
 scenario='outage';await refresh.focus();await refresh.press('Enter');
 await expect(refresh).toBeFocused();await expect(refresh).toHaveAttribute('aria-disabled','true');
 await expect(summary).not.toContainText('8 / 8');await expect(summary).toContainText('Checking daily history');
 release();await expect(page.getByText('Daily history provider unavailable',{exact:true})).toBeVisible();
 await expect(summary).toContainText('— / 8');await expect(summary).not.toContainText('0 / 8');
 await expect(page.getByText('Watchlist unavailable',{exact:true})).toBeVisible();
 scenario='none';await page.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(summary).toContainText('0 / 8');
 await expect(summary).toContainText('8 without verified history');
 await expect(page.getByRole('table',{name:'Daily history coverage by company'}).getByRole('row')).toHaveCount(9);
 scenario='ok';await refresh.click();await expect(summary).toContainText('8 / 8');
 await page.getByRole('button',{name:'Needs attention (0)',exact:true}).click();
 await expect(page.getByText('No symbols need attention')).toBeVisible();
 await page.getByRole('button',{name:'Show all',exact:true}).click();
 await expect(page.getByRole('table',{name:'Daily history coverage by company'}).getByRole('row')).toHaveCount(9);
});

test('inconsistent dates, observations, duplicate symbols and response counts never create false coverage; company research navigation works',async({page})=>{
 const rows=COMPANIES.map(c=>row(c));
 const bad=rows.find(c=>c.symbol==='META')!;bad.date='2025-12-09';
 const duplicate=rows.find(c=>c.symbol==='TSLA')!;rows.push({...duplicate});
 const invalid=rows.find(c=>c.symbol==='NFLX')!;invalid.price=999;
 await page.route(routePattern,r=>r.fulfill({json:payload(rows,'available',8)}));
 await page.goto('/?view=sources');
 const summary=page.getByRole('region',{name:'Watchlist coverage summary'});
 await expect(summary).toContainText('5 / 8');
 await expect(page.getByText(/Response metadata or rows are incomplete/)).toBeVisible();
 await expect(page.getByText('Watchlist partial',{exact:true})).toBeVisible();
 const table=page.getByRole('table',{name:'Daily history coverage by company'});
 for(const symbol of ['META','TSLA','NFLX']){
  const checked=table.getByRole('row').filter({hasText:symbol});
  await expect(checked).toContainText('Inconsistent');await expect(checked.getByRole('cell').last()).toContainText('Unknown');
 }
 await page.getByRole('button',{name:'Open NVIDIA company research'}).click();
 await expect(page).toHaveURL(/view=research&symbol=NVDA/);
 await expect(page.getByRole('heading',{name:'NVIDIA',exact:true})).toBeVisible();
});
