const {ctx,sheet,rows,post,props,day,sentEmails}=require('./offline.cjs');
const assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('fs');
const vi='Triển lãm Khoa học công nghệ và Đổi mới sáng tạo "Made by VNUHCM"';
const html=fs.readFileSync('index.html','utf8');
assert.equal(html,fs.readFileSync('dangkythamquan.html','utf8'));
assert(!/maxCapacity|sharedCapacity|defaultCapacity|VIH_ADMIN_KEY|VIH_SHEET|@gmail\.com/i.test(html));
const state=()=>ctx.read_(sheet).data;
const login=()=>post({action:'login',user:'admin',key:props.VIH_ADMIN_KEY});
const admin=login();
function save(fn){
 const {rev,data}=post({action:'admin',token:admin.token});
 fn(data);return post({action:'save',token:admin.token,rev,data});
}
const plus=(ymd,n)=>new Date(Date.parse(ymd)+n*86400000).toISOString().slice(0,10);
const week=Array.from({length:7},(_,i)=>ctx.hoursFor_(plus(day,i),state().slots)).flat();
assert.equal(week.length,120);
for(const [i,s] of week.entries()){
 assert.equal(s.date,plus(day,Math.floor(i/24)));
 assert.equal(s.startTime,String(i%24).padStart(2,'0')+':00');
 assert.equal(Date.parse(s.endDate+'T'+s.endTime+'+07:00')-Date.parse(s.date+'T'+s.startTime+'+07:00'),3600000);
 assert.equal(s.status,'open');
}
assert.equal(ctx.hoursFor_('2028-02-29',[])[23].endDate,'2028-03-01');
assert.equal(ctx.hoursFor_('2027-12-31',[])[23].endDate,'2028-01-01');
assert.equal(ctx.hoursFor_('2027-02-29',[]).length,0);
console.log('PASS 120 hourly slots on weekdays only, UTC+7 durations, midnight, leap and New Year');
const send=(slot,extra={})=>post({action:'register',nonce:crypto.randomUUID(),lang:'vi',input:{
 selectedDate:slot.date,selectedSlotId:slot.id,visitorType:'group',organizationName:'=Demo',representativeName:'<b>Demo</b>',purpose:'Test',
 email:'test@example.org',phone:'0900000000',visitorCount:1000000,visitorLanguage:'VI',...extra}});
assert.equal(send(ctx.hoursFor_(plus(day,-7),[])[0]).error,'slot');
for (const n of [5,6]) {
 const date=plus(day,n), id='hr_'+date+'_09';
 assert.equal(ctx.hoursFor_(date,[{id,date,status:'open'}]).length,0);
 assert.equal(send({id,date}).error,'slot');
 assert.equal(save(d=>d.bookings.push({id:'manual',visitDate:date,status:'approved',startTime:'09:00',endTime:'10:00'})).error,'slot');
}
assert.equal(send({date:day,id:'future'}).error,'slot');
assert.equal(send(week[23],{email:'a@example.org,b@example.org'}).error,'invalid');
assert.equal(send(week[23],{visitorCount:0}).error,'invalid');
const old={id:'historic',status:'approved',sourceType:'imported',visitDate:day,startTime:'20:30',endTime:'21:15',intervals:[{date:day,startTime:'20:30',endTime:'21:15'}],pic:'demo',exhibitionGuide:'guide'};
assert.equal(save(d=>d.bookings.push(old,{...old,id:'same-hour'})).error,'slot');
assert(save(d=>{d.bookings.push(old);d.settings.exhibitionNameVi='old';d.settings.other=123;d.holidays.push({date:week[24].date});d.slots.push({...week[1],status:'closed'})}).ok);
assert.equal(send(week[1]).error,'slot');assert.equal(send(week[24]).error,'slot');
assert.equal(send(week[20]).error,'slot');
assert.equal(send(week[21]).error,'slot');
// Simulate another client arriving during the read, then retrying after the write.
const originalLock=ctx.LockService.getScriptLock, originalRange=sheet.getDataRange;
let locked=false, contender;
ctx.LockService.getScriptLock=()=>{
 let held=false;
 return {tryLock(){if(locked)return false;return held=locked=true},hasLock:()=>held,releaseLock(){locked=false}};
};
sheet.getDataRange=()=>{
 sheet.getDataRange=originalRange;
 contender=send(week[23],{email:'other@example.org'});
 return originalRange();
};
const first=send(week[23]);assert(first.ok);
assert.equal(contender.error,'busy');
assert.equal(locked,false);
assert.equal(send(week[23],{email:'other@example.org'}).error,'slot');
ctx.LockService.getScriptLock=originalLock;
assert.equal(state().bookings.filter(b=>b.slotId===week[23].id).length,1);
assert.equal(sentEmails.length,1);
assert(post({action:'calendar'}).slots.some(s=>s.id===week[23].id && s.status==='closed'));
assert.equal(first.booking.endDate,plus(day,1));
assert.equal(state().bookings[0].intervals[0].endDate,plus(day,1));
assert(rows.some(r=>r[2]==="'=Demo" && r[4].includes('(+1)')));
assert(sentEmails[0].body.includes(vi)&&sentEmails[0].body.includes('(+1,'));
assert(!sentEmails[0].htmlBody.includes('<b>Demo</b>'));
assert.equal(state().slots.length,2);
assert.equal(state().settings.exhibitionNameVi,vi);
assert.equal(state().settings.other,123);
assert.deepEqual(JSON.parse(JSON.stringify(state().bookings.at(-1))),old);
assert.equal(post({action:'calendar'}).bookings,undefined);
assert(!JSON.stringify(post({action:'calendar'})).includes('historic'));
const b=post({action:'lookup',reference:first.booking.reference,email:'test@example.org'}).booking;
for(const k of ['email','phone','pic','internalNotes','notes','nonce','organizationName'])assert(!(k in b));
for(const action of ['admin','retry_email','save','logout'])assert(post({action,token:'x'.repeat(72)}).unauthorized);
assert.equal(save(d=>d.bookings.pop()).error,'invalid');
assert.equal(save(d=>Object.assign(d.bookings[0],{slotId:week[1].id,startTime:'01:00',endTime:'02:00',endDate:day})).error,'slot');
console.log('PASS closed, weekend, imported, pending and overlapping hours denied, history untouched, public projection, formulas, HTML, auth');
const snapshot=JSON.stringify(rows.slice(1)),meta=JSON.parse(rows[0][8]);meta.settings.exhibitionNameVi='stale';rows[0][8]=JSON.stringify(meta);
const getRange=sheet.getRange;
sheet.getRange=(r,c)=>{assert.equal(r,1);assert.equal(c,9);return {getValue:()=>rows[0][8],setValue:x=>rows[0][8]=x}};
ctx.migrateVIHTitle();ctx.migrateVIHTitle();sheet.getRange=getRange;
assert.equal(JSON.parse(rows[0][8]).rev,meta.rev+1);
assert.equal(JSON.parse(rows[0][8]).settings.exhibitionNameVi,vi);
assert.equal(JSON.stringify(rows.slice(1)),snapshot);
console.log('PASS idempotent metadata-only migration, old title overridden, unrelated settings preserved');
ctx.MailApp.getRemainingDailyQuota=()=>0;
assert.equal(send(week[23]).error,'slot');
assert.equal(save(d=>{d.bookings[0].intervals=[week[21]];d.bookings[0].slotId=null}).error,'slot');
assert.equal(save(d=>{d.bookings.push({...old,id:'other',status:'imported_unverified'})}).error,'slot');
assert(save(d=>d.bookings[0].status='approved').ok);
assert(save(d=>{const s=week[4];Object.assign(d.bookings[0],{slotId:s.id,startTime:s.startTime,endTime:s.endTime,endDate:s.endDate,intervals:[s]})}).ok);
assert(!post({action:'calendar'}).slots.some(s=>s.id===week[23].id));
assert.equal(send(week[4]).error,'slot');
ctx.MailApp.getRemainingDailyQuota=()=>25;
ctx.processVIHQueue();assert.equal(sentEmails.length,1);assert.equal(state().emails[0].error,'superseded');
props.VIH_ADMIN_NOTIFY_EMAIL='';
assert(send(week[6]).ok);
const failed=state().emails[0];
assert.equal(failed.deliveryStatus,'failed');
const retry=id=>post({action:'retry_email',token:admin.token,emailId:id});
retry(failed.id);retry(failed.id);assert.equal(state().emails[0].attempts,3);
assert(!retry(failed.id).ok);
assert(send(week[7]).ok);
props.VIH_ADMIN_NOTIFY_EMAIL='demo@example.org';
const id=state().emails[0].id;assert(retry(id).emailSent);retry(id);assert.equal(sentEmails.length,2);
ctx.MailApp.getRemainingDailyQuota=()=>0;assert(send(week[8]).ok);
let data=state();data.emails[0].deliveryStatus='sending';ctx.save_(sheet,data,ctx.read_(sheet).rev+1);
ctx.MailApp.getRemainingDailyQuota=()=>20;ctx.processVIHQueue();
assert.equal(state().emails[0].deliveryStatus,'uncertain');assert.equal(sentEmails.length,2);
assert(save(d=>{d.bookings.push({id:'done_org',status:'completed',sourceType:'online',visitorType:'group',visitDate:day,startTime:'09:00',endTime:'10:00',organizationName:'ĐH Bách Khoa TP.HCM',representativeName:'Secret Lead',email:'secret@hcmut.edu.vn',phone:'0911111111',visitorCount:50})}).ok);
const calWithDone=post({action:'calendar'});
assert.equal(calWithDone.visitedOrgs.length,1);
assert.equal(calWithDone.visitedOrgs[0].organizationName,'ĐH Bách Khoa TP.HCM');
assert(!JSON.stringify(calWithDone).includes('secret@hcmut.edu.vn')&&!JSON.stringify(calWithDone).includes('Secret Lead'));
// Busy lock check before multi-slot tests
const origLock=ctx.LockService.getScriptLock;
ctx.LockService.getScriptLock=()=>({tryLock:()=>false,hasLock:()=>false});
assert.equal(send(week[9]).error,'busy');ctx.processVIHQueue();assert.equal(sentEmails.length,2);
ctx.LockService.getScriptLock=origLock;
console.log('PASS reschedule suppresses stale mail, authenticated retry capped at 3, crash recovery, busy lock');
// Multi-slot rules: max 2 adjacent OR max 3 spaced 2-3h apart
const sDay=plus(day,3), sHours=ctx.hoursFor_(sDay,[]);
const sendMulti=(hrs)=>post({action:'register',nonce:crypto.randomUUID(),lang:'vi',input:{
  selectedDate:sDay,selectedSlotId:sHours[hrs[0]].id,selectedSlotIds:hrs.map(h=>sHours[h].id),
  visitorType:'individual',fullName:'Multi Slot Tester',email:'multi@example.org',phone:'0900000000',visitorCount:2,visitorLanguage:'VI'}});
const adj2=sendMulti([9,10]);
assert(adj2.ok && adj2.booking.startTime==='09:00' && adj2.booking.endTime==='11:00' && adj2.booking.intervals.length===1);
assert(sentEmails.at(-1).body.includes('09:00 – 11:00'));
assert.equal(sendMulti([9,10,11]).error,'slot'); // 3 adjacent denied
assert.equal(sendMulti([8,9,11]).error,'slot');  // mixed adjacent + spaced denied
assert.equal(sendMulti([8,12]).error,'slot');    // 4h gap denied
assert.equal(sendMulti([8,10,13]).error,'slot'); // second hour of a merged visit
assert(!post({action:'calendar'}).slots.some(s=>s.id===sHours[13].id));
const sp3=sendMulti([8,11,13]);
assert(sp3.ok && sp3.booking.intervals.length===3 && sp3.booking.intervals[2].startTime==='13:00');
assert(sentEmails.at(-1).body.includes('08:00 – 09:00, 11:00 – 12:00, 13:00 – 14:00'));
assert.equal(sendMulti([13]).error,'slot');
assert(sendMulti([12]).ok); // free gap between spaced hours
const cancelVisit=reason=>save(d=>Object.assign(d.bookings.find(b=>b.id===sp3.booking.id),
  {status:'cancelled',cancellationReason:reason}));
assert.equal(cancelVisit('  ').error,'invalid');
assert(cancelVisit('Đoàn đổi kế hoạch').ok);
assert(sendMulti([13]).ok);
assert(save(d=>{d.bookings[0].status='rejected'}).ok);
assert(sendMulti([13]).ok);
assert.equal(save(d=>{d.bookings.find(b=>b.id===sp3.booking.id).status='approved'}).error,'slot');
console.log('PASS atomic multi-slot conflicts, free gaps, cancellation, rejection and reactivation');
assert.equal(sendMulti([8,10,12,14]).error,'slot'); // 4 slots denied
// Multi-recipient admin notification (comma-separated VIH_ADMIN_NOTIFY_EMAIL) + BCC on approval
props.VIH_ADMIN_NOTIFY_EMAIL='nshkiet.vih@vnuhcm.edu.vn, ptluyen.vih@vnuhcm.edu.vn';
const multiNotify=sendMulti([15]);
assert(multiNotify.ok && sentEmails.at(-1).to==='nshkiet.vih@vnuhcm.edu.vn, ptluyen.vih@vnuhcm.edu.vn');
assert(save(d=>{const row=d.bookings.find(x=>x.reference===multiNotify.booking.reference);row.status='approved';}).ok);
assert.equal(sentEmails.at(-1).to,'multi@example.org');
assert.equal(sentEmails.at(-1).bcc,'nshkiet.vih@vnuhcm.edu.vn, ptluyen.vih@vnuhcm.edu.vn');
console.log('PASS multi-slot rules (max 2 adjacent merged, max 3 spaced 2-3h, invalid combos denied) & multi-admin notify + approval BCC');
const lookupVisit=()=>post({action:'lookup',reference:multiNotify.booking.reference,email:'multi@example.org'}).booking;
const trashVisit=()=>save(d=>{
  const row=d.bookings.find(b=>b.id===multiNotify.booking.id);
  Object.assign(row,{statusBeforeTrash:row.status,status:'archived',deletedAt:new Date().toISOString()});
});
const restoreVisit=()=>save(d=>{
  const row=d.bookings.find(b=>b.id===multiNotify.booking.id);
  row.status=row.statusBeforeTrash;
  delete row.statusBeforeTrash;
  delete row.deletedAt;
});
const mailCount=sentEmails.length;
assert(trashVisit().ok);assert.equal(lookupVisit(),null);
assert(restoreVisit().ok);assert.equal(lookupVisit().status,'approved');
assert.equal(sentEmails.length,mailCount);
assert(trashVisit().ok);assert(sendMulti([15]).ok);
assert.equal(restoreVisit().error,'slot');assert.equal(lookupVisit(),null);
console.log('PASS trash hides lookup, releases hours, avoids duplicate email and blocks overlapping restores');
// A slot has its own deadline, independent of the booking's status or last edit.
const now=Date.parse('2027-01-01T09:00:00+07:00');
const deadline=now-7*86400000;
const oldStamp=ctx.localTime_(deadline), freshStamp=ctx.localTime_(deadline+1000);
const fixture=state();
fixture.bookings=[
 {id:'expired',status:'archived',deletedAt:oldStamp},
 {id:'fresh',status:'archived',deletedAt:freshStamp},
 {id:'archive',status:'archived',updatedAt:oldStamp},
 {id:'cancel',status:'cancelled',updatedAt:oldStamp},
 {id:'invalid',status:'archived',deletedAt:'unknown'},
 {id:'active',status:'approved',removedSlots:[{deletedAt:oldStamp},{deletedAt:freshStamp}]}
];
ctx.save_(sheet,fixture,100);
assert.equal(ctx.readAndCleanTrash_(sheet,now-1).rev,100);
assert.equal(ctx.readAndCleanTrash_(sheet,now).rev,101);
assert.equal(ctx.readAndCleanTrash_(sheet,now).rev,101);
assert.equal(state().bookings.map(b=>b.id).join(),'fresh,archive,cancel,invalid,active');
assert.equal(state().bookings.at(-1).removedSlots.length,1);
assert.equal(state().bookings.at(-1).removedSlots[0].deletedAt,freshStamp);
const trashSnapshot=ctx.read_(sheet);
trashSnapshot.data.bookings[0].deletedAt=ctx.localTime_(Date.now()-8*86400000);
ctx.save_(sheet,trashSnapshot.data,101);
ctx.processVIHQueue();
assert(!state().bookings.some(b=>b.id==='fresh'));
assert.equal(post({action:'save',token:admin.token,rev:101,data:trashSnapshot.data}).error,'conflict');
console.log('PASS seven-day trash expiry, scheduled cleanup and stale restore protection');
