import {defineConfig,devices} from '@playwright/test';
export default defineConfig({
 testDir:'./tests',timeout:45_000,expect:{timeout:15_000},fullyParallel:false,workers:1,
 use:{baseURL:'http://127.0.0.1:3100',trace:'retain-on-failure',launchOptions:process.env.LOCAL_CHROMIUM?{executablePath:process.env.LOCAL_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{}},
 projects:[{name:'desktop',use:{viewport:{width:1440,height:900}}},{name:'mobile',use:{...devices['Pixel 7'],viewport:{width:390,height:844}}}],
 webServer:{command:'npm run start -- --hostname 127.0.0.1 --port 3100',url:'http://127.0.0.1:3100',reuseExistingServer:!process.env.CI,timeout:30_000,env:{ALPHA_API_URL:'http://127.0.0.1:8080'}}
});
