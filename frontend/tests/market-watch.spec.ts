import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {readFile} from 'node:fs/promises';

test('market watch shows dated summary, filters, sorts, exports, and works in both themes',async({page},info)=>{
 await page.goto('/?view=markets');
 const watch=page.getByRole('table',{name:'Company watchlist'});
 await expect(watch).toBeVisible();
 await expect(page.locator('.mw-headline')).toHaveText('7 of 7 stocks rose');
 await expect(page.locator('.mw-session')).toContainText('11 Dec 2025');
 await expect(page.locator('.mw-summary')).toContainText('+0.71%');
 await expect(page.locator('.mw-summary')).toContainText('7 / 8');
 await expect(watch.getByRole('row').filter({hasText:'META'})).toContainText('No close');
 await expect(watch.getByRole('row').filter({hasText:'META'})).toContainText('Unavailable');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 const first=watch.getByRole('row').filter({has:page.getByText('Apple',{exact:true})});
 const close=first.locator('.mw-price'),change=first.locator('.mw-change');
 for(const locator of [close,change]){
  const box=await locator.boundingBox();expect(box).not.toBeNull();expect(box!.x+box!.width).toBeLessThanOrEqual(info.project.name==='mobile'?390:1440);
 }
 const chart=first.getByRole('group',{name:/AAPL recent adjusted close history/});
 await chart.focus();await chart.press('Home');
 const readout=chart.getByRole('status');
 const earliest=await readout.innerText();
 await chart.press('End');await expect(readout).not.toHaveText(earliest);
 await expect(readout).toContainText('$242.17');
 await chart.press('Escape');await expect(readout).toHaveCount(0);
 await page.getByRole('button',{name:/(No latest move|Missing) 1/}).click();
 await expect(watch.getByRole('row').filter({hasText:'META'})).toBeVisible();
 await expect(watch.getByRole('row')).toHaveCount(2);
 await page.getByRole('button',{name:/(Declining|Down) 0/}).click();
 await expect(page.getByRole('heading',{name:'No matching companies'})).toBeVisible();
 await page.getByRole('button',{name:'Clear filters'}).click();
 await expect(watch.getByRole('row')).toHaveCount(9);
 await page.getByRole('combobox',{name:'Sort companies'}).selectOption('price');
 await expect(watch.locator('tbody tr').first()).toContainText('GOOGL');
 await page.getByRole('combobox',{name:'Sort companies'}).selectOption('change');
 await expect(watch.locator('tbody tr').last()).toContainText('META');
 await page.getByRole('textbox',{name:'Search companies'}).fill('NVIDIA');
 await expect(watch.getByRole('row')).toHaveCount(2);
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export CSV'}).click();
 const file=await download;
 expect(file.suggestedFilename()).toBe('alpha-market-watch.csv');
 const contents=await readFile((await file.path())!,'utf8');
 expect(contents).toContain('NVDA');expect(contents).not.toContain('AAPL');expect(contents).toContain('observation_date');
 await page.getByRole('button',{name:'Clear company search'}).click();
 for(const theme of ['light','dark']){
  if(await page.locator('html').getAttribute('data-theme')!==theme)await page.getByRole('button',{name:'Switch to '+theme+' theme'}).click();
  const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(axe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
 }
 await page.getByRole('button',{name:'Explore NVIDIA'}).focus();
 await page.keyboard.press('Enter');
 await expect(page.getByRole('heading',{name:'NVIDIA',exact:true})).toBeVisible();
});

test('latest session filters exclude older moves and retain missing quotes',async({page})=>{
 await page.route('**/api/alpha/market',async route=>{
  const response=await route.fetch();const data=await response.json();
  data.companies[0].date='2025-12-10';data.companies[0].change_pct=99;
  data.companies[1].change_pct=-2;data.companies[2].change_pct=0;
  await route.fulfill({response,json:data});
 });
 await page.goto('/?view=markets');
 const watch=page.getByRole('table',{name:'Company watchlist'});
 await expect(watch).toBeVisible();
 await expect(page.locator('.mw-headline')).toHaveText('4 of 6 stocks rose');
 await expect(page.locator('.mw-summary')).toContainText('6 / 8');
 await expect(watch.getByRole('row').filter({hasText:'AAPL'})).toContainText('Older session');
 await page.getByRole('combobox',{name:'Sort companies'}).selectOption('change');
 await expect(watch.locator('tbody tr').first()).not.toContainText('AAPL');
 await page.getByRole('button',{name:/(Declining|Down) 1/}).click();
 await expect(watch.locator('tbody tr')).toHaveCount(1);
 await expect(watch.locator('tbody tr')).toContainText('MSFT');
 await expect(watch.locator('tbody tr')).toContainText('-2.00%');
 await page.getByRole('button',{name:'Flat 1'}).click();
 await expect(watch.locator('tbody tr')).toContainText('GOOGL');
 await page.getByRole('button',{name:/(No latest move|Missing) 2/}).click();
 await expect(watch.locator('tbody tr')).toHaveCount(2);
 await expect(watch.locator('tbody tr').first()).toContainText('AAPL');
});

test('loading skeleton, provider outage and retry recover without fabricated values',async({page})=>{
 let release!:()=>void;const hold=new Promise<void>(res=>{release=res});let fail=true;
 await page.route('**/api/alpha/market',async route=>{
  if(fail){await hold;await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({detail:'Provider temporarily unavailable'})})}
  else await route.continue();
 });
 await page.goto('/?view=markets');
 await expect(page.getByRole('status',{name:'Loading watchlist'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Export CSV'})).toBeDisabled();
 release();
 await expect(page.getByText('Provider temporarily unavailable')).toBeVisible();
 await expect(page.getByRole('table',{name:'Company watchlist'})).toHaveCount(0);
 fail=false;
 await page.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(page.getByRole('table',{name:'Company watchlist'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Export CSV'})).toBeEnabled();
});
