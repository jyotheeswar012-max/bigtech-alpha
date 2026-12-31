import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {readFile} from 'node:fs/promises';

function payload(symbol='NVDA',window=50,fee=10,years=1){
 const rule=window===20?95:80;
 return {status:'available',symbol,source:'Test provider · adjusted daily history',retrieved_at:'2025-12-11T15:00:00Z',window,fee_bps:fee,years,
  points:[{date:'2025-01-02',strategy:100,hold:100,position:0},{date:'2025-06-02',strategy:90,hold:105,position:1},{date:'2025-12-11',strategy:rule,hold:110,position:0}],
  stats:{strategy:{return_pct:rule-100,volatility_pct:25,drawdown_pct:rule===80?-20:-10},hold:{return_pct:10,volatility_pct:null,drawdown_pct:0}},observations:3,switches:2};
}
function params(url:string){const u=new URL(url);return {symbol:u.pathname.split('/').at(-2)!,window:Number(u.searchParams.get('window')),fee:Number(u.searchParams.get('fee_bps')),years:Number(u.searchParams.get('years'))}}
const fromUrl=(url:string)=>{const p=params(url);return payload(p.symbol,p.window,p.fee,p.years)};

test('historical outcomes and assumptions are explicit, chart and modeled positions are keyboard accessible, CSV is unchanged',async({page},info)=>{
 await page.route('**/api/alpha/company/*/strategy?**',route=>route.fulfill({json:fromUrl(route.request().url())}));
 await page.goto('/?view=strategy&symbol=NVDA');
 const chart=page.getByRole('group',{name:'Historical strategy performance chart'});
 await expect(chart).toBeVisible();
 const summary=page.getByRole('region',{name:'Backtest returns'});
 await expect(summary).toContainText('-20.00%');
 await expect(summary).toContainText('+10.00%');
 await expect(summary).toContainText('-30.00 pp');
 await expect(summary).toContainText('2 Jan 2025');
 await expect(summary).toContainText('11 Dec 2025');
 await expect(summary).toContainText('3 observed sessions');
 const risk=page.getByRole('table',{name:'Historical strategy risk metrics'});
 await expect(risk.getByRole('row',{name:'Annualized volatility'})).toContainText('25.00%');
 await expect(risk.getByRole('row',{name:'Annualized volatility'})).toContainText('—');
 await expect(risk.getByRole('row',{name:'Max drawdown'})).toContainText('-20.00%');
 await expect(page.locator('.stg-activity').getByText('executed position changes',{exact:true})).toBeVisible();
 await expect(page.locator('.stg-activity strong').first()).toHaveText('2');
 await expect(page.locator('.stg-activity')).toContainText('0.10%');
 await expect(page.getByText('Signal at close; execution at next observed close.',{exact:true})).toBeVisible();
 const box=await chart.boundingBox();expect(box).not.toBeNull();expect(box!.y+box!.height).toBeLessThanOrEqual(info.project.name==='mobile'?844:900);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 await chart.focus();await chart.press('Home');
 await expect(page.locator('.stg-readout')).toContainText('Cash');
 await expect(page.locator('.stg-readout')).toContainText('2 Jan 2025');
 await chart.press('ArrowRight');await expect(page.locator('.stg-readout')).toContainText('Long');await expect(page.locator('.stg-readout')).toContainText('-10.00%');
 await expect(page.locator('.stg-crosshair')).toBeVisible();await expect(page.locator('.stg-tooltip')).toBeVisible();
 await chart.press('End');await expect(page.locator('.stg-readout')).toContainText('Cash');
 await chart.press('Escape');await expect(page.locator('.stg-tooltip')).toHaveCount(0);
 await page.getByRole('button',{name:'Index 100'}).click();await expect(page.locator('.stg-readout')).toContainText('80.00');
 const d=page.waitForEvent('download');await page.getByRole('button',{name:'Export',exact:true}).click();const file=await d;
 expect(file.suggestedFilename()).toBe('NVDA-strategy.csv');
 const csv=await readFile((await file.path())!,'utf8');expect(csv).toContain('date,strategy,hold,position');expect(csv).toContain('"2025-06-02","90","105","1"');
 for(const theme of ['light','dark']){
  if(await page.locator('html').getAttribute('data-theme')!==theme)await page.getByRole('button',{name:'Switch to '+theme+' theme'}).click();
  const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(axe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
 }
});

test('draft changes do not mutate displayed results; applying settings clears stale values and company switch uses applied settings',async({page})=>{
 const requests:{symbol:string;window:number;fee:number;years:number}[]=[];
 let release!:()=>void;const hold=new Promise<void>(resolve=>{release=resolve});
 await page.route('**/api/alpha/company/*/strategy?**',async route=>{
  const p=params(route.request().url());requests.push(p);
  if(p.symbol==='NVDA'&&p.window===20)await hold;
  await route.fulfill({json:payload(p.symbol,p.window,p.fee,p.years)});
 });
 await page.goto('/?view=strategy&symbol=NVDA');
 const summary=page.getByRole('region',{name:'Backtest returns'});
 await expect(summary).toContainText('-20.00%');
 await page.getByRole('combobox',{name:'Moving average'}).selectOption('20');
 const fee=page.getByRole('spinbutton',{name:'Cost per transaction (bps)'});
 await fee.fill('150');
 await page.getByRole('button',{name:'Run backtest'}).click();
 expect(await fee.evaluate((el:HTMLInputElement)=>el.validity.rangeOverflow)).toBeTruthy();
 expect(requests.length).toBe(1);
 await fee.fill('25');
 await page.getByRole('combobox',{name:'Evaluation window'}).selectOption('5');
 await expect(page.getByText('Draft changed · Run to apply')).toBeVisible();
 await expect(summary).toContainText('-20.00%');
 await expect(page.locator('.stg-applied')).toContainText('50-session MA · 10 bps · 1Y');
 expect(requests.length).toBe(1);
 await page.getByRole('button',{name:'Run backtest'}).click();
 await expect(summary).not.toContainText('-20.00%');
 await expect(page.getByRole('button',{name:'Export',exact:true})).toBeDisabled();
 await expect(page.getByRole('group',{name:'Historical strategy performance chart'})).toHaveCount(0);
 await expect(page.locator('.stg-applied')).toContainText('20-session MA · 25 bps · 5Y');
 release();
 await expect(summary).toContainText('-5.00%');await expect(summary).toContainText('5Y requested');await expect(summary).toContainText('3 observed sessions');
 expect(requests.at(-1)).toEqual({symbol:'NVDA',window:20,fee:25,years:5});
 await fee.fill('5');
 await page.getByRole('combobox',{name:'Company',exact:true}).selectOption('MSFT');
 await expect(page.getByRole('group',{name:'Historical strategy performance chart'})).toBeVisible();
 await expect(page.locator('.stg-applied')).toContainText('MSFT');
 await expect(page.locator('.stg-applied')).toContainText('25 bps');
 await expect(page.getByText('Draft changed · Run to apply')).toBeVisible();
 expect(requests.at(-1)).toEqual({symbol:'MSFT',window:20,fee:25,years:5});
});

test('provider outage, insufficient observations, mismatched run metadata and explicit retry',async({page})=>{
 let scenario='outage';
 await page.route('**/api/alpha/company/*/strategy?**',route=>{
  const p=params(route.request().url());
  if(scenario==='outage')return route.fulfill({status:503,json:{detail:'Backtest provider is unavailable'}});
  if(scenario==='empty')return route.fulfill({json:{status:'unavailable',symbol:p.symbol,points:[],stats:{},observations:0}});
  if(scenario==='wrong')return route.fulfill({json:payload(p.symbol,p.window,99,p.years)});
  return route.fulfill({json:payload(p.symbol,p.window,p.fee,p.years)});
 });
 await page.goto('/?view=strategy&symbol=NVDA');
 await expect(page.getByText('Backtest provider is unavailable')).toBeVisible();
 await expect(page.getByRole('button',{name:'Export',exact:true})).toBeDisabled();
 await expect(page.getByRole('group',{name:'Historical strategy performance chart'})).toHaveCount(0);
 scenario='empty';await page.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(page.getByText(/Not enough adjusted daily observations/)).toBeVisible();
 scenario='wrong';await page.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(page.getByText(/inconsistent backtest data/)).toBeVisible();
 scenario='ok';await page.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(page.getByRole('group',{name:'Historical strategy performance chart'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Export',exact:true})).toBeEnabled();
});
