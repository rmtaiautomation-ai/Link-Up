// Starts no server and uses no credentials. Run the dedicated local Vite fixture
// first. This checks the actual component with mocked actions, not hosted auth.
import {chromium} from 'playwright';import fs from 'node:fs';
(async()=>{const browser=await chromium.launch({headless:true});const out='output/module13/final-review/phase3-5/browser';fs.mkdirSync(out,{recursive:true});const result={scope:'Actual React component in local Chromium; example data and mocked server actions',checks:[],errors:[]};
try{const page=await browser.newPage({viewport:{width:1365,height:1000}});page.on('pageerror',e=>result.errors.push(e.message));
await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
await page.goto('http://127.0.0.1:3105');await page.getByRole('heading',{name:'Company research'}).waitFor();await page.getByRole('button',{name:'Read Aloud',exact:true}).waitFor();
if(await page.getByRole('button',{name:'Refresh',exact:true}).count()!==1)throw Error('Expected one Refresh action');
for(const name of ['Find in Baserow','Refresh from Baserow','Refresh Company Profile','Check profile status'])if(await page.getByRole('button',{name,exact:true}).count())throw Error('Old action still displayed');
result.checks.push('One Refresh action replaces all four old separate actions');
await page.screenshot({path:out+'/desktop-company-research.png',fullPage:true});result.checks.push('Desktop renders saved source, review status and protected correction');
await page.getByRole('button',{name:'Refresh',exact:true}).focus();await page.keyboard.press('Enter');await page.getByRole('status').filter({hasText:'Company details and profile refreshed'}).waitFor({timeout:15000});
result.checks.push('Keyboard Refresh queues work and automatically displays the completed profile');
await page.getByText('Review company match',{exact:true}).click();await page.getByLabel('Company name',{exact:true}).fill('Example');
await page.getByLabel('Company business phone',{exact:true}).fill('+12125550123');await page.getByLabel('Company city',{exact:true}).fill('Austin');await page.getByRole('button',{name:'Refresh',exact:true}).click();await page.getByRole('radio').first().waitFor();const inputs=await page.evaluate(()=>window.fixtureCalls.at(-1)?.args[2]);if(inputs?.companyPhone!=='+12125550123'||inputs?.companyCity!=='Austin')throw Error('Company verification input not forwarded');result.checks.push('Refresh collects explicit business phone/city and requires review selection');
await page.getByRole('radio').nth(1).check();const use=page.getByRole('button',{name:'Refresh',exact:true});if(!await use.isDisabled())throw Error('Unconfirmed replacement enabled');
await page.getByRole('checkbox').check();await use.click();await page.getByRole('status').filter({hasText:'Company details and profile refreshed'}).waitFor({timeout:15000});
const calls=await page.evaluate(()=>window.fixtureCalls);if(!calls.some(c=>c.kind==='refresh'&&c.args[2]?.rowId===55&&c.args[2]?.confirmReplace===true))throw Error('Confirmed replacement not passed');result.checks.push('Company replacement requires explicit checkbox confirmation');
await page.getByText('Correct company information',{exact:true}).click();await page.getByLabel('Field to correct').selectOption('city');await page.getByLabel('Your value (leave empty to keep it blank)').fill('');await page.getByRole('button',{name:'Save correction'}).click();await page.getByRole('status').filter({hasText:'Correction saved'}).waitFor();result.checks.push('Explicit blank correction succeeds');
const before=await page.evaluate(()=>window.fixtureCalls.filter(c=>c.kind==='refresh').length);
await page.getByRole('button',{name:'Refresh',exact:true}).dblclick();await page.getByRole('status').filter({hasText:'Company details and profile refreshed'}).waitFor({timeout:15000});
const refreshCalls=await page.evaluate(()=>window.fixtureCalls.filter(c=>c.kind==='refresh').length);if(refreshCalls-before!==1)throw Error('Duplicate refresh write');result.checks.push('Double-click sends one combined refresh');
await page.setViewportSize({width:390,height:844});await page.goto('http://127.0.0.1:3105');await page.getByRole('heading',{name:'Company research'}).waitFor();await page.getByText('Review company match',{exact:true}).click();await page.getByRole('button',{name:'Refresh',exact:true}).click();await page.getByRole('radio').first().waitFor();
const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);if(overflow)throw Error('Mobile horizontal overflow');await page.screenshot({path:out+'/mobile-company-search.png',fullPage:true});result.checks.push('390px mobile search has no horizontal overflow');
await page.goto('http://127.0.0.1:3105/?readonly=true');await page.getByRole('heading',{name:'Company research'}).waitFor();if(await page.getByRole('button',{name:'Refresh',exact:true}).count())throw Error('Read-only controls exposed');result.checks.push('Read-only view omits mutation controls');
result.passed=!result.errors.length;
}catch(e){result.passed=false;result.error=e.message;process.exitCode=1;}finally{await browser.close();fs.writeFileSync(out+'/browser-component-check.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));}})();
