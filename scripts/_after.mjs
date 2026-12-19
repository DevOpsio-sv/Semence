import { chromium } from '@playwright/test';
import fs from 'node:fs';
const base='http://127.0.0.1:4187';
const out='docs/evidence/audit-after';
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true});
for (const [name,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]) {
  const context=await browser.newContext({viewport});
  const page=await context.newPage();
  await page.goto(base+'/',{waitUntil:'networkidle'});
  await page.screenshot({path:`${out}/home-${name}.png`,fullPage:true});
  await page.goto(base+'/calendar?month=12',{waitUntil:'networkidle'});
  await page.screenshot({path:`${out}/calendar-month-${name}.png`,fullPage:true});
  await page.goto(base+'/calendar?month=12&view=year',{waitUntil:'networkidle'});
  await page.screenshot({path:`${out}/calendar-year-${name}.png`,fullPage:true});
  await context.close();
}
await browser.close();
process.stdout.write('ok\n');
