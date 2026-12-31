import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const original='https://example.invalid/news/original';
const newer='https://example.invalid/news/newer';
const undated='https://example.invalid/news/no-date';
type Story={Headline:string;Publisher:string;Published:string|null;Article:string};
const story=(Headline:string,Publisher:string,Published:string|null,Article:string):Story=>({Headline,Publisher,Published,Article});
const stories=[
 story('Earlier product report','Test Publisher A','2025-12-08T10:00:00Z',original),
 story('Latest company filing','Test Publisher B','2025-12-11T13:30:00Z',newer),
 story('Undated article','Test Publisher A',null,undated),
 story('Duplicate earlier article','Test Publisher A','2025-12-09T10:00:00Z',original),
 story('Unsafe article','Test Publisher A','2025-12-09T10:00:00Z','javascript:alert(1)')
];
function payload(symbol='NVDA',news=stories,earnings=['2090-02-03','2090-02-01','2090-02-01','2090-02-31'],status='available'){
 return {status,symbol,source:'Test provider · estimates and publisher links',retrieved_at:'2025-12-11T15:00:00Z',news,earnings}
}
function symbolFrom(url:string){return new URL(url).pathname.split('/').at(-2)!}
const routePattern='**/api/alpha/company/*/events';

test('dated market context, provider estimates and original links, chronological filtering and both accessible themes',async({page},info)=>{
 await page.route(routePattern,r=>r.fulfill({json:payload(symbolFrom(r.request().url()))}));
 await page.goto('/?view=news&symbol=NVDA');
 const feed=page.getByRole('region',{name:'Company headlines'});
 await expect(feed.getByRole('link')).toHaveCount(3);
 await expect(feed.getByRole('link').first()).toContainText('Latest company filing');
 await expect(feed.getByRole('link').first()).toHaveAttribute('href',newer);
 await expect(feed.getByRole('link').first()).toHaveAttribute('target','_blank');
 await expect(feed.getByRole('link').last()).toContainText('Publication date unavailable');
 await expect(feed.getByText(/11 Dec 2025 · 13:30 UTC/)).toBeVisible();
 const earnings=page.getByRole('region',{name:'Earnings'});
 await expect(earnings.getByText('1 Feb 2090',{exact:true})).toBeVisible();
 await expect(earnings.getByText('3 Feb 2090',{exact:true})).toBeVisible();
 await expect(earnings.getByText('Estimated, not confirmed')).toBeVisible();
 await expect(earnings.getByText('Other dates returned')).toBeVisible();
 const context=page.getByRole('region',{name:'Selected company market context'});
 await expect(context).toContainText('11 Dec 2025');
 await expect(context).toContainText('Adjusted close');
 await expect(page.getByLabel('Event data source')).toContainText('Test provider');
 const search=page.getByRole('searchbox',{name:'Filter headlines or publishers'});
 await search.focus();await search.fill('publisher a');
 await expect(feed.getByRole('link')).toHaveCount(2);
 await expect(feed.getByRole('link').first()).toHaveAttribute('href',original);
 await search.fill('does not exist');await expect(feed.getByText('No matching headlines')).toBeVisible();
 await page.getByRole('button',{name:'Clear headline filter'}).click();await expect(feed.getByRole('link')).toHaveCount(3);
 const first=feed.getByRole('link').first();await first.focus();await expect(first).toBeFocused();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 if(info.project.name==='mobile'){const box=await first.boundingBox();expect(box!.y+box!.height).toBeLessThanOrEqual(844)}
 for(const theme of ['light','dark']){
  if(await page.locator('html').getAttribute('data-theme')!==theme)await page.getByRole('button',{name:'Switch to '+theme+' theme'}).click();
  const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  expect(axe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
 }
});

test('earnings and headlines are independently absent, outage and mismatched response retry without fabricated results',async({page})=>{
 let scenario='news-only';
 await page.route(routePattern,r=>{
  const symbol=symbolFrom(r.request().url());
  if(scenario==='news-only')return r.fulfill({json:payload(symbol,stories,[])});
  if(scenario==='earnings-only')return r.fulfill({json:payload(symbol,[],['2090-02-01'])});
  if(scenario==='empty')return r.fulfill({json:payload(symbol,[],[],'unavailable')});
  if(scenario==='mismatch')return r.fulfill({json:payload('MSFT')});
  if(scenario==='outage')return r.fulfill({status:503,json:{detail:'Event provider is unavailable'}});
  return r.fulfill({json:payload(symbol)});
 });
 await page.goto('/?view=news&symbol=NVDA');
 await expect(page.getByText('No upcoming estimate returned')).toBeVisible();
 await expect(page.getByRole('link',{name:/Latest company filing/})).toBeVisible();
 scenario='earnings-only';await page.getByRole('button',{name:'Refresh',exact:true}).click();
 await expect(page.getByText('No article metadata returned')).toBeVisible();
 await expect(page.getByText('1 Feb 2090',{exact:true})).toBeVisible();
 scenario='empty';await page.getByRole('button',{name:'Refresh',exact:true}).click();
 await expect(page.getByText('No upcoming estimate returned')).toBeVisible();
 await expect(page.getByText('No article metadata returned')).toBeVisible();
 scenario='mismatch';await page.getByRole('button',{name:'Refresh',exact:true}).click();
 await expect(page.getByText(/inconsistent event data/)).toBeVisible();
 await expect(page.getByRole('link',{name:/Latest company filing/})).toHaveCount(0);
 scenario='outage';await page.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(page.getByText('Event provider is unavailable')).toBeVisible();
 await expect(page.getByText('Earnings unavailable',{exact:true})).toBeVisible();
 scenario='valid';await page.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(page.getByRole('link',{name:/Latest company filing/})).toBeVisible();
});

test('symbol changes and refresh reserve loading state, clear previous data and preserve keyboard focus',async({page})=>{
 let nvdaCalls=0;
 let releaseRefresh!:()=>void;const refreshPromise=new Promise<void>(r=>releaseRefresh=r);
 let releaseCompany!:()=>void;const companyPromise=new Promise<void>(r=>releaseCompany=r);
 await page.route(routePattern,async r=>{
  const symbol=symbolFrom(r.request().url());
  if(symbol==='NVDA'&&++nvdaCalls===2)await refreshPromise;
  if(symbol==='META')await companyPromise;
  await r.fulfill({json:payload(symbol,[story(symbol==='NVDA'?'NVIDIA test headline':'Meta test headline','Fixture publisher','2025-12-11T10:00:00Z',original)],symbol==='NVDA'?['2090-01-01']:['2090-03-01'])});
 });
 await page.goto('/?view=news&symbol=NVDA');
 await expect(page.getByRole('link',{name:/NVIDIA test headline/})).toBeVisible();
 const refresh=page.getByRole('button',{name:'Refresh',exact:true});await refresh.focus();await refresh.press('Enter');
 await expect(refresh).toBeFocused();await expect(refresh).toHaveAttribute('aria-disabled','true');
 await expect(page.getByText('Loading company headlines')).toBeAttached();
 await expect(page.getByRole('link',{name:/NVIDIA test headline/})).toHaveCount(0);
 releaseRefresh();await expect(page.getByRole('link',{name:/NVIDIA test headline/})).toBeVisible();
 const select=page.getByRole('combobox',{name:'Company'});await select.focus();await select.selectOption('META');
 await expect(select).toBeFocused();
 await expect(page.getByRole('link',{name:/NVIDIA test headline/})).toHaveCount(0);
 await expect(page.getByText('1 Jan 2090',{exact:true})).toHaveCount(0);
 await expect(page.getByRole('region',{name:'Selected company market context'})).toContainText('Price unavailable');
 releaseCompany();await expect(page.getByRole('link',{name:/Meta test headline/})).toBeVisible();
 await expect(page.getByText('1 Mar 2090',{exact:true})).toBeVisible();
});
