// From repository root: node tests/browser.cjs (Playwright + Chromium, all requests intercepted).
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs');
const {post,day,ctx,sheet,props}=require('./offline.cjs');
const out=process.env.EVIDENCE_DIR||'../evidence';
fs.mkdirSync(out,{recursive:true});
const state=()=>ctx.read_(sheet).data;
const titles=['Triển lãm Khoa học công nghệ và Đổi mới sáng tạo "Made by VNUHCM"','"Made by VNUHCM" – Science, Technology and Innovation Exhibition'];
const errors=[];
let browser,fail=false,registerCalls=0;
async function open(width,height,path='index.html'){
 const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',timezoneId:'America/New_York',isMobile:width<500,hasTouch:width<500});
 p.setDefaultTimeout(4500);
 p.on('pageerror',e=>{errors.push(e.message);console.log('JS',e.message)});
 await p.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin==='https://preview.invalid' && /^\/(index.html|dangkythamquan.html|assets\/[\w.-]+)$/.test(u.pathname)) return r.fulfill({path:'.'+u.pathname});
   if(u.hostname==='script.google.com' && req.method()==='POST'){
     const body=JSON.parse(req.postData());
     if(body.action==='register'){registerCalls++;if(fail)return r.abort();}
     return r.fulfill({json:post(body),headers:{'access-control-allow-origin':'*'}});
   }
   errors.push('unexpected request '+u.hostname);
   return r.abort();
 });
 await p.goto('https://preview.invalid/'+path);
 await p.waitForFunction(()=>document.querySelector('#adm-email')||document.querySelector('#day')&&!document.querySelector('#reload'));
 return p;
}
const shot=async(p,name)=>p.screenshot({path:out+'/'+name+'.jpg',quality:90,type:'jpeg'});
const noOverflow=async p=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth&&[...document.querySelectorAll('.visit .wrap')].every(x=>x.scrollWidth<=x.clientWidth+1)));
const lang=async(p,l)=>p.locator('[data-set-lang="'+l+'"]:visible').first().click();
async function visit(p,group){
 const name=group?'desktop':'mobile';
 await noOverflow(p);
 await shot(p,name);
 assert.equal(await p.title(),titles[0]);
 assert.equal(await p.locator('h1').textContent(),titles[0]);
 assert.equal(await p.locator('.ceremony').evaluate(el=>new URL(el.src).pathname),'/assets/hero-led-lobby.webp');
 assert.equal(await p.locator('#spaces img').count(),3);
 assert.equal(await p.locator('.brand').first().evaluate(el=>new URL(el.src).pathname),'/assets/vih-logo.png');
 if(!group)await lang(p,'en');
 assert.equal(await p.title(),titles[group?0:1]);
 for(const id of ['booking','lookup']){
   await p.click('.cover [href="#'+id+'"]');
   assert.equal(new URL(p.url()).hash,'#'+id);
 }
 await p.evaluate(()=>Promise.all([...document.querySelectorAll('.visit img[src]')].map(i=>{i.loading="eager";return i.decode()})));
 await p.click('.map');await p.waitForFunction(()=>document.querySelector('#enlarged').naturalWidth===2048);
 for(let i=0;i<3;i++)await p.click('[data-scale="1"]');
 assert(await p.evaluate(()=>document.querySelector('#canvas').scrollWidth>innerWidth));
 await p.keyboard.press('Escape');
 await p.locator('#map').scrollIntoViewIfNeeded();await shot(p,name+'-map');
 await p.click('#spaces button:first-child');await p.click('#dismiss');
 await p.click('.cover [href="#lookup"]');await p.click('.cover .pill');
 for(const offset of [5,6]){
   const weekend=new Date(Date.parse(day)+offset*86400000).toISOString().slice(0,10);
   await p.fill('#day',weekend);
   assert.equal(await p.locator('[data-hour]').count(),0);
   assert(await p.locator('#slots-panel .holiday-banner').isVisible());
 }
 await p.fill('#day',day);
 const days=await p.locator('.day-chip').evaluateAll(els=>els.map(el=>new Date(el.dataset.quickDay).getUTCDay()));
 assert(days.length===6 && days.every(d=>d>0&&d<6));
 assert.equal(await p.locator('[data-hour]:enabled').count(),group?10:9);
 if(!group)assert(await p.isDisabled('[data-hour$="_09"]'));
 await p.click(group?'[data-hour$="_09"]':'[data-hour$="_10"]');await shot(p,name+'-time');
 await p.click('#advance');
 if(group)await p.click('[data-type="group"]');
 await p.click('#advance');assert((await p.locator('[aria-invalid=true]').count())>=3);
 if(group)await p.fill('[name=organizationName]','=Demo');
 else assert.equal(await p.locator('[name=purpose]').count(),0);
 const email=name+'@example.org';
 await p.fill(group?'[name=representativeName]':'[name=fullName]','Demo');
 await p.fill('[name=email]',email);await p.fill('[name=phone]','0900000000');
 await p.fill('[name=visitorCount]',group?'1000000':'1');
 await p.fill('[name=notes]','<img src=x onerror="window.unsafe=1">');
 await p.selectOption('[name=visitorLanguage]',group?'VI':'EN');
 await shot(p,name+'-form');
 await p.click('#advance');await p.click('#back');
 assert.equal(await p.inputValue('[name=email]'),email);
 await p.click('#back');assert.equal(await p.locator('[aria-pressed=true][data-hour]').count(),1);
 await p.click('#advance');await p.click('#advance');await noOverflow(p);
 assert.equal(await p.locator('.facts img').count(),0);
 await shot(p,name+'-review');
 if(group){
   fail=true;await p.click('#advance');await p.waitForFunction(()=>document.querySelector('#notice')?.textContent);
   assert.equal(await p.locator('#reference').count(),0);assert.equal(state().bookings.length,0);fail=false;
 }
 const count=registerCalls;
 await p.evaluate(()=>{const f=document.querySelector('#visit-form');f.requestSubmit();f.requestSubmit()});
 await p.waitForSelector('#reference');assert.equal(registerCalls-count,1);
 const ref=await p.textContent('#reference');
 assert.equal(state().bookings.find(b=>b.reference===ref).status,'pending');
 await shot(p,name+'-receipt');
 await p.click('#track');await p.waitForSelector('#result .badge-pending');
 assert(!/UTC\s*\+7/i.test(await p.innerText('body')));
 assert((await p.innerText('#result')).includes(ref));
 await p.click('#again');await p.waitForSelector('#day');
 console.log('PASS '+name+': navigation, assets, map zoom, titles, 3 steps, validation, back, escaping, duplicate, reference, lookup');
 return {ref,email};
}
async function admin(){
 const p=await open(1440,960,'index.html#admin');
 await p.fill('#adm-email','admin');await p.fill('#adm-password',props.VIH_ADMIN_KEY);await p.click('#admin-login-form button[type=submit]');
 const tab=async id=>{
   await p.locator('[data-admin-tab="'+id+'"]:visible').first().click();
   assert(!(await p.innerText('body')).includes('undefined'),id+' missing translation');
   assert(!/UTC\s*\+7/i.test(await p.innerText('body')),id+' shows timezone label');
 };
 await tab('emails');assert((await p.innerText('body')).includes('MailApp'));
 await p.locator('[data-preview-email]:enabled').first().click();
 assert(!/UTC\s*\+7/i.test(await p.innerText('#modal-root')));
 await p.click('#modal-root [data-close-modal]');
 await shot(p,'emails');await tab('calendar');
 for(const key of ['week','daily','upcoming','history','month'])await p.click('[data-adm-cal-view="'+key+'"]');
 // Slot controls no longer have their own sidebar entry.
 const toggle=()=>p.evaluate(date=>window.VIHBookingApp.CalendarService.toggleSlotStatus('hr_'+date+'_02','Test'),day);
 await toggle();await p.waitForFunction(()=>!document.getElementById('app').inert);
 assert.equal(ctx.hoursFor_(day,state().slots)[2].status,'closed');
 await toggle();await p.waitForFunction(()=>!document.getElementById('app').inert);
 await tab('bookings');
 const openRow=async email=>{
   const id=state().bookings.find(b=>b.email===email).id;
   await p.locator('[data-open-booking="'+id+'"]').first().click();
 };
 const committed=()=>p.waitForFunction(()=>!document.getElementById('app').inert);
 await openRow("desktop@example.org");await p.click("#bk-act-reschedule");await p.fill("#resch-date",day);
 assert.equal(await p.locator('#resch-slot option[value$="_10"]').count(),0);
 assert(await p.locator('#resch-slot option[value$="_11"]').count());
 await p.locator('#modal-root [data-close-modal]').first().click();
 await openRow("desktop@example.org");await p.click("#bk-act-reject");await p.fill("#confirm-reason-input","Test");await p.click("#confirm-ok-btn");await committed();
 assert.equal(state().bookings.find(b=>b.email==="desktop@example.org").status,"rejected");
 await openRow("mobile@example.org");await p.click("#bk-act-reschedule");await p.fill("#resch-date",day);
 await p.selectOption("#resch-slot","hr_"+day+"_12");await p.click("#btn-confirm-reschedule");await committed();
 await openRow("mobile@example.org");await p.click("#bk-act-approve");await p.click("#confirm-ok-btn");await committed();
 const changed=state().bookings.find(b=>b.email==="mobile@example.org");
 assert.equal(changed.startTime,'12:00');assert.equal(changed.status,'approved');
 assert(state().history.some(h=>h.toStatus==='approved'));
 console.log("PASS browser reject, reschedule, approve, audit history");
 await tab('import');
 const download=async sel=>{const [dl]=await Promise.all([p.waitForEvent('download'),p.click(sel)]);return fs.readFileSync(await dl.path())};
 const template=await download('#btn-dl-synthetic-tpl');
 await p.setInputFiles('#import-file-input',{name:'demo.csv',mimeType:'text/csv',buffer:template});
 await p.click('#btn-commit-import');await p.waitForFunction(()=>!document.getElementById('app').inert);
 const imported=state().bookings.filter(b=>b.sourceType==='imported');
 assert.equal(imported.length,2);assert(imported.every(b=>b.pic&&b.exhibitionGuide));
 await tab('bookings');const csv=(await download('#btn-export-csv')).toString();
 assert(csv.includes("'=Demo") && csv.includes('Synthetic'));
 assert(!csv.includes('UTC+7'));
 await p.locator('[data-open-booking="'+imported[0].id+'"]').first().click();
 assert.equal(await p.locator('#bk-act-edit-count').count(),0);
 await p.click('#bk-act-edit-full');
 await p.fill('#rec-count','42');
 await p.locator('#toast-root .toast').last().waitFor({state:'hidden',timeout:6500});
 await p.click('#btn-save-full-record');await committed();
 assert.equal(state().bookings.find(b=>b.id===imported[0].id).visitorCount,42);
 await p.locator('[data-open-booking="'+imported[0].id+'"]').first().click();
 await p.click('#bk-act-cancel');
 await p.fill('#confirm-reason-input','   ');await p.click('#confirm-ok-btn');
 assert(await p.isVisible('#confirm-reason-err'));
 const note='Đoàn bận, "đổi kế hoạch"';
 await p.fill('#confirm-reason-input',note);await p.click('#confirm-ok-btn');await committed();
 const cancelled=state().bookings.find(b=>b.id===imported[0].id);
 assert.equal(cancelled.status,'cancelled');assert.equal(cancelled.cancellationReason,note);
 const report=(await download('#btn-export-csv')).toString();
 assert(report.includes('Lý do hủy') && report.includes('"Đoàn bận, ""đổi kế hoạch"""'));
 await tab('calendar');await p.click('[data-adm-cal-view="daily"]');
 await p.fill('#daily-tl-date',cancelled.visitDate);
 assert((await p.locator('.ev-cancelled .cancel-note').first().innerText()).includes(note));
 const openCancelled=()=>p.click('[data-open-booking="'+cancelled.id+'"]');
 await tab('bookings');
 await p.click('#btn-add-manual-record');
 assert.equal(await p.locator('#btn-delete-full-record').count(),0);
 await p.click('#modal-root [data-close-modal]');
 await p.click('[data-edit-record="'+cancelled.id+'"]');
 await p.fill('#rec-org','Bản nháp');
 await p.click('#btn-delete-full-record');
 await p.keyboard.press('Escape');
 assert.equal(await p.inputValue('#rec-org'),'Bản nháp');
 await p.click('#btn-delete-full-record');
 assert((await p.innerText('#modal-root')).includes(cancelled.reference));
 const choices=p.locator('.slot-choice input');
 assert.equal(await choices.count(),2);
 assert(await p.isDisabled('#remove-selected'));
 await choices.first().check();
 await p.click('#remove-selected');await p.click('#confirm-ok-btn');await committed();
 const partial=state().bookings.find(b=>b.id===cancelled.id);
 assert.deepEqual(partial.intervals,cancelled.intervals.slice(1));
 assert.equal(partial.startTime,partial.intervals[0].startTime);
 assert.equal(partial.cancellationReason,note);
 assert.equal(partial.organizationName,cancelled.organizationName);
 await tab('bookings');await p.click('#btn-booking-trash');
 assert.match(await p.innerText('#trash-retention'),/7 ngày/);
 assert.match(await p.innerText('.trash-deadline'),/Khôi phục trước .*\d\d:\d\d$/);
 assert(!(await p.innerText('#modal-root')).includes('UTC+7'));
 await p.click('[data-restore-booking="'+partial.removedSlots[0].key+'"]');
 await p.click('#confirm-ok-btn');await committed();
 await openCancelled();await p.click('#bk-act-delete');
 await p.click('#modal-root .modal-footer [data-close-modal]');
 await openCancelled();await p.click('#bk-act-delete');
 await choices.first().check();await choices.last().check();await p.click('#remove-selected');
 await p.click('#confirm-ok-btn');await committed();
 assert.equal(await p.locator('[data-open-booking="'+cancelled.id+'"]').count(),0);
 await tab('bookings');
 assert(!(await download('#btn-export-csv')).toString().includes(cancelled.reference));
 await p.click('#btn-booking-trash');
 assert((await p.innerText('#modal-root')).includes(note));
 await p.click('[data-restore-booking="'+cancelled.id+'"]');await p.click('#confirm-ok-btn');await committed();
 const restored=state().bookings.find(b=>b.id===cancelled.id);
 assert.equal(restored.status,'cancelled');assert.equal(restored.cancellationReason,note);
 assert(!restored.deletedAt);assert.deepEqual(restored.intervals,cancelled.intervals);
 await openCancelled();await p.click('#modal-root [data-close-modal]');
 console.log('PASS trash confirmation, calendar and CSV removal, restore cancelled visit with note');
 for(const id of ['dashboard','bookings','calendar','import','emails','settings'])await tab(id);
 assert.equal(await p.locator('#set-ex-vi').inputValue(),titles[0]);
 console.log('PASS admin: 6 tabs, calendar 5 views, closure, CSV import & safe export, PIC and guide');
}
(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 const p=await open(1440,960);await visit(p,true);
 const m=await open(390,844,'dangkythamquan.html');await visit(m,false);
 for(const width of [320,768,1024]){await m.setViewportSize({width,height:900});await noOverflow(m)}
 await admin();
 const record=state().bookings.find(b=>b.email==="mobile@example.org");
 await m.fill('#lookup-ref',record.reference);await m.fill('#lookup-email',record.email);
 await m.click('#lookup-form button');await m.waitForSelector('#result .badge-approved');
 assert((await m.innerText('#result')).includes('12:00'));
 assert.deepEqual(errors,[]);console.log('PASS responsive 320/390/768/1024/1440, no JS errors or external requests');
})().catch(async e=>{console.error(e);process.exitCode=1;for(const c of browser?.contexts()||[])await shot(c.pages()[0],'failure')}).finally(()=>browser?.close());
