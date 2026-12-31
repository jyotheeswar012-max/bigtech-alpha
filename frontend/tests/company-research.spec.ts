import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {readFile} from 'node:fs/promises';

test('research shows dated adjusted close and distinct quote, keyboard chart, range, export and two themes',async({page},info)=>{
 await page.goto('/?view=research&symbol=NVDA');
 await expect(page.getByRole('heading',{name:'NVIDIA',exact:true})).toBeVisible();
 const chart=page.getByRole('group',{name:'NVDA adjusted price history chart'});
 await expect(chart).toBeVisible();
 const price=page.locator('.cr-latest'),quote=page.getByRole('complementary',{name:'Quote & fundamentals'});
 await expect(price).toContainText('$242.17');await expect(price).toContainText('11 Dec 2025');await expect(price).toContainText('+0.72%');
 await expect(quote).toContainText('$230.50');await expect(quote).toContainText('1 Jan 2025');await expect(quote).toContainText('Different observation');
 await expect(quote).toContainText('$200.0B');await expect(quote).toContainText('25.00%');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 const box=await chart.boundingBox();expect(box).not.toBeNull();
 expect(box!.y).toBeLessThan(info.project.name==='mobile'?540:510);
 expect(box!.y+box!.height).toBeLessThanOrEqual(info.project.name==='mobile'?844:900);
 await chart.focus();await chart.press('Home');
 const inspector=page.locator('.cr-inspected');const first=await inspector.innerText();
 await expect(page.locator('.cr-crosshair')).toBeVisible();await expect(page.locator('.cr-tooltip')).toBeVisible();
 await chart.press('End');await expect(inspector).not.toHaveText(first);await expect(inspector).toContainText('$242.17');
 await chart.press('Escape');await expect(page.locator('.cr-tooltip')).toHaveCount(0);
 await page.getByRole('button',{name:'3M',exact:true}).click();
 await expect(page.getByRole('button',{name:'3M',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('.cr-range-state')).toContainText('3M history');
 await expect(page.locator('.cr-stats')).toContainText('3M · first to last close');
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export price history CSV'}).click();const file=await download;
 expect(file.suggestedFilename()).toBe('NVDA-history.csv');
 const content=await readFile((await file.path())!,'utf8');
 expect(content).toContain('date,price');expect(content).toContain('2025-12-11');
 for(const theme of ['light','dark']){
  if(await page.locator('html').getAttribute('data-theme')!==theme)await page.getByRole('button',{name:'Switch to '+theme+' theme'}).click();
  const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(axe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
 }
});

test('range loading identifies prior displayed range and symbol switch never carries old history or quote',async({page})=>{
 let release!:()=>void;const hold=new Promise<void>(res=>{release=res});
 await page.route('**/api/alpha/company/NVDA/history?period=3M',async route=>{await hold;await route.continue()});
 await page.goto('/?view=research&symbol=NVDA');
 await expect(page.getByRole('group',{name:'NVDA adjusted price history chart'})).toBeVisible();
 await page.getByRole('button',{name:'3M',exact:true}).click();
 await expect(page.locator('.cr-range-state')).toHaveText('Loading 3M; showing 1Y');
 await expect(page.getByRole('button',{name:'Export price history CSV'})).toBeDisabled();
 release();await expect(page.locator('.cr-range-state')).toContainText('3M history');
 let releaseCompany!:()=>void;const waitCompany=new Promise<void>(res=>{releaseCompany=res});
 await page.route('**/api/alpha/company/MSFT/**',async route=>{await waitCompany;await route.continue()});
 await page.getByRole('combobox',{name:'Company',exact:true}).selectOption('MSFT');
 await expect(page.getByRole('heading',{name:'Microsoft',exact:true})).toBeVisible();
 await expect(page.getByRole('group',{name:'NVDA adjusted price history chart'})).toHaveCount(0);
 await expect(page.locator('.cr-quote-primary')).not.toContainText('$230.50');
 await expect(page.getByRole('button',{name:'Export price history CSV'})).toBeDisabled();
 releaseCompany();
 await expect(page.getByRole('group',{name:'MSFT adjusted price history chart'})).toBeVisible();
 await expect(page).toHaveURL(/symbol=MSFT/);
 await page.getByRole('button',{name:'Explore financial statements'}).click();
 await expect(page.getByRole('heading',{name:'Microsoft',exact:true})).toBeVisible();
 await expect(page).toHaveURL(/view=financials&symbol=MSFT/);
});

test('quote and history failures are isolated; retry works; no synthetic fallback',async({page})=>{
 let failQuote=true,failHistory=true;
 await page.route('**/api/alpha/company/NVDA/quote',async route=>{
  if(failQuote)await route.fulfill({status:503,json:{detail:'Quote provider temporarily unavailable'}});else await route.continue();
 });
 await page.route('**/api/alpha/company/NVDA/history?*',async route=>{
  if(failHistory)await route.fulfill({status:503,json:{detail:'History provider temporarily unavailable'}});else await route.continue();
 });
 await page.goto('/?view=research&symbol=NVDA');
 await expect(page.getByText('History provider temporarily unavailable')).toBeVisible();
 await expect(page.getByText('Quote provider temporarily unavailable')).toBeVisible();
 await expect(page.getByRole('button',{name:'Export price history CSV'})).toBeDisabled();
 await expect(page.getByRole('group',{name:'NVDA adjusted price history chart'})).toHaveCount(0);
 failHistory=false;
 await page.locator('.cr-chart').getByRole('button',{name:'Retry',exact:true}).click();
 await expect(page.getByRole('group',{name:'NVDA adjusted price history chart'})).toBeVisible();
 await expect(page.getByText('Quote provider temporarily unavailable')).toBeVisible();
 failQuote=false;await page.locator('.cr-snapshot').getByRole('button',{name:'Retry',exact:true}).click();
 await expect(page.getByText('$230.50',{exact:true})).toBeVisible();
 await page.getByRole('combobox',{name:'Company',exact:true}).selectOption('META');
 await expect(page.getByText('No verified adjusted closes were returned for this company and range.')).toBeVisible();
 await expect(page.getByText('$230.50',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Export price history CSV'})).toBeDisabled();
});
