import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {readFile} from 'node:fs/promises';

const response=(a='NVDA',b='QQQ',period='1Y')=>({
 status:'available',source:'Test provider · overlapping adjusted daily dates',retrieved_at:'2025-12-11T15:00:00Z',symbols:[a,b],
 points:period==='3M'?[{date:'2025-10-01',a:100,b:100},{date:'2025-12-11',a:105,b:104}]:[{date:'2025-01-02',a:100,b:100},{date:'2025-06-02',a:90,b:105},{date:'2025-12-11',a:120,b:110}],
 stats:{[a]:{return_pct:period==='3M'?5:20,volatility_pct:25,drawdown_pct:-10},[b]:{return_pct:period==='3M'?4:10,volatility_pct:null,drawdown_pct:0}},
 observations:period==='3M'?2:3,correlation:period==='3M'?null:-.45
});

test('comparison exposes same-date returns, risk metrics, chart inspection and indexed CSV in both themes',async({page},info)=>{
 await page.route('**/api/alpha/compare?**',route=>{const u=new URL(route.request().url());return route.fulfill({json:response(u.searchParams.get('a')!,u.searchParams.get('b')!,u.searchParams.get('period')!)})});
 await page.goto('/?view=compare&symbol=NVDA');
 const chart=page.getByRole('group',{name:'Common-date performance chart'});
 await expect(chart).toBeVisible();
 const summary=page.getByRole('region',{name:'Selected period returns'});
 await expect(summary).toContainText('+20.00%');
 await expect(summary).toContainText('+10.00%');
 await expect(summary).toContainText('+10.00 pp');
 await expect(summary).toContainText('2 Jan 2025');
 await expect(summary).toContainText('11 Dec 2025');
 const risk=page.getByRole('table',{name:'Common-date risk metrics'});
 await expect(risk.getByRole('row',{name:'Annualized volatility'})).toContainText('25.00%');
 await expect(risk.getByRole('row',{name:'Annualized volatility'})).toContainText('—');
 await expect(risk.getByRole('row',{name:'Max drawdown'})).toContainText('-10.00%');
 await expect(page.locator('.cmp-correlation')).toContainText('-0.45');
 const box=await chart.boundingBox();expect(box).not.toBeNull();expect(box!.y+box!.height).toBeLessThanOrEqual(info.project.name==='mobile'?844:900);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 await chart.focus();await chart.press('Home');
 await expect(page.locator('.cmp-readout')).toContainText('2 Jan 2025');
 await chart.press('ArrowRight');await expect(page.locator('.cmp-readout')).toContainText('-10.00%');
 await expect(page.locator('.cmp-tooltip')).toBeVisible();
 await expect(page.locator('.cmp-crosshair')).toBeVisible();
 await chart.press('End');await expect(page.locator('.cmp-readout')).toContainText('+20.00%');
 await chart.press('Escape');await expect(page.locator('.cmp-tooltip')).toHaveCount(0);
 await page.getByRole('button',{name:'Index 100'}).click();
 await expect(page.locator('.cmp-readout')).toContainText('120.00');
 await expect(page.getByRole('button',{name:'Index 100'})).toHaveAttribute('aria-pressed','true');
 const d=page.waitForEvent('download');await page.getByRole('button',{name:'Export',exact:true}).click();const file=await d;
 expect(file.suggestedFilename()).toBe('alpha-comparison.csv');
 const csv=await readFile((await file.path())!,'utf8');expect(csv).toContain('date,a,b');expect(csv).toContain('"2025-12-11","120","110"');
 await page.getByRole('button',{name:'3M',exact:true}).click();
 await expect(summary).toContainText('+5.00%');
 await expect(summary).not.toContainText('+20.00%');
 await expect(page.locator('.cmp-correlation strong')).toHaveText('—');
 await expect(page.locator('.cmp-chart-toolbar')).toContainText('2 matched sessions');
 for(const theme of ['light','dark']){
  if(await page.locator('html').getAttribute('data-theme')!==theme)await page.getByRole('button',{name:'Switch to '+theme+' theme'}).click();
  const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(axe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
 }
});

test('pair or range change clears prior data and export, duplicate selection avoids requests and swap works',async({page})=>{
 let release!:()=>void;const hold=new Promise<void>(resolve=>{release=resolve});let duplicates=0;
 await page.route('**/api/alpha/compare?**',async route=>{
  const u=new URL(route.request().url()),a=u.searchParams.get('a')!,b=u.searchParams.get('b')!,period=u.searchParams.get('period')!;
  if(a===b)duplicates++;
  if(a==='MSFT'&&b==='QQQ')await hold;
  await route.fulfill({json:response(a,b,period)});
 });
 await page.goto('/?view=compare&symbol=NVDA');
 const summary=page.getByRole('region',{name:'Selected period returns'});
 await expect(summary).toContainText('+20.00%');
 const assetA=page.getByRole('combobox',{name:'Asset A',exact:true}),assetB=page.getByRole('combobox',{name:'Asset B / benchmark',exact:true});
 await assetA.selectOption('MSFT');
 await expect(summary).not.toContainText('+20.00%');
 await expect(page.getByRole('button',{name:'Export',exact:true})).toBeDisabled();
 await expect(page.getByRole('group',{name:'Common-date performance chart'})).toHaveCount(0);
 release();
 await expect(summary).toContainText('+20.00%');
 await assetB.selectOption('MSFT');
 await expect(page.getByText('Choose different assets',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Export',exact:true})).toBeDisabled();
 expect(duplicates).toBe(0);
 await assetB.selectOption('SPY');
 await expect(page.getByRole('group',{name:'Common-date performance chart'})).toBeVisible();
 await page.getByRole('button',{name:'Swap assets'}).click();
 await expect(assetA).toHaveValue('SPY');await expect(assetB).toHaveValue('MSFT');
 await expect(page.getByRole('group',{name:'Common-date performance chart'})).toBeVisible();
 await expect(summary).toContainText('SPY minus MSFT');
});

test('unavailable and inconsistent comparisons show no values and retry recovers',async({page})=>{
 let scenario='outage';
 await page.route('**/api/alpha/compare?**',async route=>{
  const u=new URL(route.request().url()),a=u.searchParams.get('a')!,b=u.searchParams.get('b')!;
  if(a!=='NVDA')return route.fulfill({json:response(a,b)});
  if(scenario==='outage')return route.fulfill({status:503,json:{detail:'Comparison provider is unavailable'}});
  if(scenario==='empty')return route.fulfill({json:{status:'unavailable',symbols:[a,b],points:[],stats:{},observations:0}});
  if(scenario==='wrong')return route.fulfill({json:response('MSFT',b)});
  return route.fulfill({json:response(a,b)});
 });
 await page.goto('/?view=compare&symbol=NVDA');
 await expect(page.getByText('Comparison provider is unavailable')).toBeVisible();
 await expect(page.getByRole('button',{name:'Export',exact:true})).toBeDisabled();
 await expect(page.getByRole('group',{name:'Common-date performance chart'})).toHaveCount(0);
 scenario='empty';await page.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(page.getByText(/No overlapping adjusted price history/)).toBeVisible();
 scenario='wrong';await page.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(page.getByText(/inconsistent comparison data/)).toBeVisible();
 scenario='ok';await page.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(page.getByRole('group',{name:'Common-date performance chart'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Export',exact:true})).toBeEnabled();
});
