import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {readFile} from 'node:fs/promises';

test('financials shows latest reported periods, chart keyboard access, quarterly switch, export and two themes',async({page},info)=>{
 await page.goto('/?view=financials&symbol=NVDA');
 await expect(page.getByRole('heading',{name:'NVIDIA',exact:true})).toBeVisible();
 const summary=page.getByRole('region',{name:'Latest reported fiscal period'});
 await expect(summary).toContainText('30 Sept 2024');
 await expect(summary).toContainText('$120.0B');
 await expect(summary).toContainText('$22.0B');
 await expect(summary).toContainText('18.33%');
 await expect(summary).toContainText('+20.00%');
 await expect(summary).toContainText('YoY');
 const chart=page.getByRole('group',{name:'NVDA revenue and net income chart'});
 await expect(chart).toBeVisible();
 const box=await chart.boundingBox();expect(box).not.toBeNull();expect(box!.y+box!.height).toBeLessThanOrEqual(info.project.name==='mobile'?844:900);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 const table=page.getByRole('table',{name:'Reported financial statements'});
 await expect(table.getByRole('row').nth(1)).toContainText('30 Sept 2024');
 await expect(table.getByRole('row').nth(1)).toContainText('120.00');
 await chart.focus();await chart.press('Home');
 await expect(page.locator('.fin-chart-readout')).toContainText('30 Sept 2023');
 await expect(page.locator('.fin-tooltip')).toBeVisible();
 await chart.press('End');await expect(page.locator('.fin-chart-readout')).toContainText('30 Sept 2024');
 await chart.press('Escape');await expect(page.locator('.fin-tooltip')).toHaveCount(0);
 await page.getByRole('button',{name:'Quarterly',exact:true}).click();
 await expect(summary).toContainText('Latest reported quarter');
 await expect(summary).toContainText('$34.0B');
 await expect(summary).toContainText('QoQ');
 await expect(summary).toContainText('+13.33%');
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export financial statements CSV'}).click();const file=await download;
 expect(file.suggestedFilename()).toBe('NVDA-quarterly.csv');
 const data=await readFile((await file.path())!,'utf8');expect(data).toContain('date,revenue,income');expect(data).toContain('2024-09-30');expect(data).not.toContain('2023-09-30');
 for(const theme of ['light','dark']){
  if(await page.locator('html').getAttribute('data-theme')!==theme)await page.getByRole('button',{name:'Switch to '+theme+' theme'}).click();
  const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(axe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
 }
});

test('SEC is opt-in per company, keeps filing provenance and handles losses and missing periods',async({page})=>{
 let secRequests=0;
 const source='SEC EDGAR Company Facts · annual reported USD';
 const filing='https://www.sec.gov/Archives/edgar/data/1045810/000104581025000001/0001045810-25-000001-index.htm';
 await page.route('**/api/alpha/company/*/financials?kind=sec',async route=>{
  secRequests++;
  await route.fulfill({json:{status:'available',symbol:'NVDA',kind:'sec',source,retrieved_at:'2025-12-11T15:00:00Z',filings_url:'https://www.sec.gov/edgar/browse/?CIK=1045810',facts:[
   {date:'2021-01-31',revenue:70,income:null,filed:'2021-03-01',filing,accession:'0001045810-25-000001'},
   {date:'2023-01-31',revenue:90,income:-10,filed:'2023-03-01',filing,accession:'0001045810-25-000001'},
   {date:'2025-01-31',revenue:110,income:null,filed:'2025-03-01',filing,accession:'0001045810-25-000001'}
  ]}});
 });
 await page.goto('/?view=financials&symbol=NVDA');
 await expect(page.getByText('$120.0B',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'SEC annual filings'}).click();
 await expect(page.getByRole('heading',{name:'Official SEC EDGAR facts'})).toBeVisible();
 expect(secRequests).toBe(0);
 await page.getByRole('button',{name:'Load SEC filings'}).click();
 const summary=page.getByRole('region',{name:'Latest reported fiscal period'});
 await expect(summary).toContainText('$110.0B');
 await expect(summary).toContainText('No comparable prior period');
 await expect(summary.locator('.fin-metrics>div:nth-child(2) strong')).toHaveText('—');
 await expect(summary.locator('.fin-metrics>div:nth-child(3) strong')).toHaveText('—');
 expect(secRequests).toBe(1);
 const table=page.getByRole('table',{name:'Reported financial statements'});
 await expect(table).toContainText('-10.00');
 await expect(table).toContainText('-11.11%');
 await expect(table.getByRole('link',{name:'Open SEC filing for 31 Jan 2025'})).toHaveAttribute('href',filing);
 await expect(table).toContainText('0001045810-25-000001');
 await expect(page.getByRole('link',{name:'Open company on SEC EDGAR'})).toHaveAttribute('href','https://www.sec.gov/edgar/browse/?CIK=1045810');
 const chart=page.getByRole('group',{name:'NVDA revenue and net income chart'});
 await expect(chart.locator('.fin-bar-income')).toHaveCount(1);
 await expect(chart.locator('.fin-bar-revenue')).toHaveCount(3);
 // Negative income extends below the zero baseline rather than being hidden.
 const negative=await chart.locator('.fin-bar-income').getAttribute('y');
 const baseline=await chart.locator('.ov-baseline').getAttribute('y1');
 expect(Number(negative)).toBeGreaterThanOrEqual(Number(baseline)-.01);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 await page.getByRole('combobox',{name:'Company',exact:true}).selectOption('MSFT');
 await expect(page.getByRole('heading',{name:'Microsoft',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Load SEC filings'})).toBeVisible();
 expect(secRequests).toBe(1);
});

test('switching company or source never exposes previous values or export; retry recovers',async({page})=>{
 let release!:()=>void;const hold=new Promise<void>(resolve=>{release=resolve});let fail=true;
 await page.route('**/api/alpha/company/MSFT/financials?kind=quarterly',async route=>{
  if(fail){await hold;await route.fulfill({status:503,json:{detail:'Statements provider temporarily unavailable'}})}else await route.continue();
 });
 await page.goto('/?view=financials&symbol=NVDA');
 await expect(page.getByText('$120.0B',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Quarterly',exact:true}).click();
 await expect(page.getByText('$34.0B',{exact:true})).toBeVisible();
 await page.getByRole('combobox',{name:'Company',exact:true}).selectOption('MSFT');
 await expect(page.getByRole('heading',{name:'Microsoft',exact:true})).toBeVisible();
 await expect(page.getByText('$34.0B',{exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Export financial statements CSV'})).toBeDisabled();
 await expect(page.getByRole('group',{name:'NVDA revenue and net income chart'})).toHaveCount(0);
 release();
 await expect(page.getByText('Statements provider temporarily unavailable')).toBeVisible();
 await expect(page.getByText('Data unavailable',{exact:true})).toBeVisible();
 fail=false;await page.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(page.getByRole('group',{name:'MSFT revenue and net income chart'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Export financial statements CSV'})).toBeEnabled();
 await expect(page).toHaveURL(/symbol=MSFT/);
});
