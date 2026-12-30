import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('market coverage, search, company route and UI access',async({page},testInfo)=>{
 await page.goto('/');
 await expect(page.getByRole('heading',{name:'Technology. In focus.'})).toBeVisible();
 await expect(page.getByText('7 / 8',{exact:true})).toBeVisible();
 await expect(page.getByText('Partial coverage',{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 await page.screenshot({path:testInfo.outputPath('overview.png'),fullPage:false,animations:'disabled'});
 const axe=await new AxeBuilder({page}).withRules(['button-name','link-name','label','image-alt','landmark-one-main']).analyze();
 expect(axe.violations).toEqual([]);
 await page.getByRole('button',{name:'Watchlist',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Market watch',exact:true})).toBeVisible();
 await page.getByRole('textbox',{name:'Search companies'}).fill('NVIDIA');
 await expect(page.getByRole('table').getByText('NVIDIA',{exact:true})).toBeVisible();
 await expect(page.getByRole('table').getByText('Apple',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Explore NVIDIA'}).click();
 await expect(page.getByRole('heading',{name:'NVIDIA',exact:true})).toBeVisible();
 await expect(page.getByText('$230.50',{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 if(testInfo.project.name==='mobile')await page.getByRole('button',{name:'Open navigation'}).click();
 await page.getByRole('button',{name:'Financials',exact:true}).click();
 await expect(page.getByText('$120.0B',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Quarterly',exact:true}).click();
 await expect(page.getByText('$34.0B',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'SEC annual filings',exact:true}).click();
 await page.getByRole('button',{name:'Load SEC filings'}).click();
 await expect(page.getByText('Data unavailable',{exact:true})).toBeVisible();
});

test('comparison, strategy, original news link and mobile navigation',async({page},testInfo)=>{
 await page.goto('/?view=compare&symbol=AAPL');
 await expect(page.getByRole('heading',{name:'Compare with context.'})).toBeVisible();
 await expect(page.getByText('Daily-return correlation',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'3M',exact:true}).click();
 await expect(page.getByText('Daily-return correlation',{exact:true})).toBeVisible();
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export',exact:true}).click();
 expect((await download).suggestedFilename()).toBe('alpha-comparison.csv');
 if(testInfo.project.name==='mobile')await page.getByRole('button',{name:'Open navigation'}).click();
 await page.getByRole('button',{name:'Strategy lab',exact:true}).click();
 await expect(page.getByText(/executed position changes/)).toBeVisible();
 await page.getByRole('combobox',{name:'Moving average',exact:true}).selectOption('20');
 await page.getByRole('button',{name:'Run backtest'}).click();
 await expect(page.getByText(/executed position changes/)).toBeVisible();
 if(testInfo.project.name==='mobile')await page.getByRole('button',{name:'Open navigation'}).click();
 await page.getByRole('button',{name:'News & earnings',exact:true}).click();
 await expect(page.getByRole('link',{name:/Browser-test fixture headline/})).toHaveAttribute('href','https://example.invalid/fixture');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});

test('provider outage displays a retry instead of synthetic values',async({page})=>{
 await page.route('**/api/alpha/market',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({detail:'Provider temporarily unavailable'})}));
 await page.goto('/?view=markets');
 await expect(page.getByText('Provider temporarily unavailable')).toBeVisible();
 await expect(page.getByRole('button',{name:'Retry',exact:true})).toBeVisible();
});

test('global search, themes, and premium overview',async({page},testInfo)=>{
 await page.goto('/');
 await expect(page.getByRole('heading',{name:'Market at a glance'})).toBeVisible();
 await expect(page.getByText('7 / 8',{exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Market movers'})).toBeVisible();
 await page.getByRole('button',{name:'Switch to dark theme'}).click();
 await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await page.reload();
 await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 await page.getByRole('button',{name:'Switch to light theme'}).click();
 await expect(page.locator('html')).toHaveAttribute('data-theme','light');
 await page.keyboard.press('Control+k');
 const dialog=page.getByRole('dialog',{name:'Search workspace'});
 await expect(dialog).toBeVisible();
 await dialog.getByRole('textbox').fill('NVDA');
 await expect(dialog.getByRole('button',{name:/NVIDIA/})).toBeVisible();
 await dialog.getByRole('textbox').press('Enter');
 await expect(dialog).not.toBeVisible();
 await expect(page.getByRole('heading',{name:'NVIDIA',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Search workspace',exact:true}).click();
 await dialog.getByRole('textbox').fill('not-a-real-company');
 await expect(dialog.getByText(/No results for/)).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(dialog).not.toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});
