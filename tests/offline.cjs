const fs=require('fs'),vm=require('vm'),crypto=require('crypto'),assert=require('node:assert/strict');
const rows=[],cache=new Map(),props={},sentEmails=[];
let mailQuota=100,forceMailError=null;
const range={setValues(a){rows.splice(0,rows.length,...structuredClone(a))},setBackground(){return this},setFontColor(){return this},setFontWeight(){}};
const sheet={setName(){return this},getLastRow:()=>rows.length,getMaxRows:()=>1000,getRange:()=>range,getDataRange:()=>({getValues:()=>structuredClone(rows)}),setFrozenRows(){},setColumnWidths(){},setColumnWidth(){},hideColumns(){}};
const book={getSheets:()=>[sheet],getSheetByName:()=>sheet,getId:()=>1};
const ctx=vm.createContext({
  SpreadsheetApp:{create:()=>book,openById:()=>book,flush(){}},
  LockService:{getScriptLock:()=>({waitLock(){},tryLock:()=>true,releaseLock(){},hasLock:()=>true})},
  CacheService:{getScriptCache:()=>({put:(k,v)=>cache.set(k,v),get:k=>cache.get(k),remove:k=>cache.delete(k)})},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],setProperties:o=>Object.assign(props,o)})},
  Utilities:{getUuid:crypto.randomUUID,base64EncodeWebSafe:b=>b.toString('base64url'),DigestAlgorithm:{SHA_256:1},computeDigest:(_,s)=>crypto.createHash('sha256').update(s).digest()},
  ContentService:{MimeType:{},createTextOutput:text=>({setMimeType:()=>JSON.parse(text)})},
  MailApp:{
    getRemainingDailyQuota:()=>mailQuota,
    sendEmail(opts){
      if(forceMailError) throw new Error(forceMailError);
      if(mailQuota<1) throw new Error('Quota exceeded');
      mailQuota--;
      sentEmails.push(structuredClone(opts));
    }
  }
});
vm.runInContext(fs.readFileSync("backend/Code.gs","utf8"),ctx);
ctx.setup();
assert.equal(props.VIH_ADMIN_NOTIFY_EMAIL,'nshk1109@gmail.com');
const post=body=>ctx.doPost({postData:{contents:JSON.stringify(body)}});
assert.equal(post({action:"login",user:"admin",key:"123456"}).ok,false);
assert.equal(post({action:"admin"}).ok,false);
assert.equal(post({action:"retry_email",emailId:"eml_any"}).unauthorized,true);
const stale=post({action:"login",user:"admin",key:props.VIH_ADMIN_KEY});
assert.equal(stale.data.slots.length,28);
assert.equal(stale.emailQuota,100);
console.log('PASS setup, demo login denied, anonymous admin & retry_email denied');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
let lost=true;
async function device(path){
 const html=fs.readFileSync(path.split('#')[0],'utf8');
 const elements={};
 const element=()=>({style:{},innerHTML:'',setAttribute(){},appendChild(){},addEventListener(name,f){this[name]=f},classList:{remove(){},add(){}}});
 const document={documentElement:{},addEventListener(){},querySelector(){return null},querySelectorAll(){return []},createElement:element,
   getElementById(id){if(!['app','modal-root','toast-root'].includes(id)&&!elements.app?.innerHTML.includes('id="'+id+'"'))return null;return elements[id]??=element()}};
 const window={location:{hash:path.includes('#')?'#admin':'',search:''},addEventListener(){}};
 const c=vm.createContext({window,document,crypto:crypto.webcrypto,clearTimeout,setTimeout(){},setInterval(){},queueMicrotask,structuredClone,AbortController,console,Intl,TextDecoder,URLSearchParams,
   fetch:async (url,opts)=>{const query=JSON.parse(opts.body),r=post(query);
    if(query.action==='register'&&lost){lost=false;throw Error('timeout')}
    return {ok:true,json:async()=>r}}});
 const code=html.split('<script>').pop().split('</script>')[0];
 vm.runInContext(code.replace('window.VIHBookingApp = {','window.VIHBookingApp = {register,refresh,render,signOut,retryEmail,'),c);
 await tick();
 return {api:window.VIHBookingApp,elements,document};
}
(async()=>{
 const a=await device("index.html#admin"),p=await device("dangkythamquan.html");
 a.document.getElementById('adm-email').value='admin';a.document.getElementById('adm-password').value=props.VIH_ADMIN_KEY;
 await a.elements['admin-login-form'].submit({preventDefault(){}});
 const slot=p.api.CalendarService.getSlots()[0];

 // 1. New VI booking -> Admin receives notification at nshk1109@gmail.com; Customer does NOT receive email yet
 const d={visitorType:'group',selectedSlotId:slot.id,selectedDate:slot.date,organizationName:'Khoa Khoa học Máy tính',
   representativeName:'Nguyễn Văn Kiểm Thử',email:'visitor.vi@example.org',phone:'0900000000',visitorCount:120,
   visitorLanguage:'VI',purpose:'Tham quan học tập',notes:'Cần hỗ trợ micro'};
 assert.equal((await p.api.register(d)).ok,false);
 const r=await p.api.register(d);
 assert(r.ok);
 assert.equal(rows.filter(row=>row[0]==='bookings').length,1);
 assert.equal(sentEmails.length,1);
 assert.equal(sentEmails[0].to,'nshk1109@gmail.com');
 assert.equal(sentEmails[0].subject,'[VIH] Đăng ký tham quan triển lãm mới – Khoa Khoa học Máy tính');
 assert(sentEmails[0].htmlBody.includes('XEM VÀ PHÊ DUYỆT ĐĂNG KÝ'));
 assert(sentEmails[0].htmlBody.includes('assets/vih-logo.png'));
 assert(sentEmails[0].body.includes('Chờ phê duyệt') && sentEmails[0].body.includes('120') && sentEmails[0].body.includes('Tham quan học tập'));
 assert(!sentEmails.some(e=>e.to==='visitor.vi@example.org'));
 assert.equal(post({action:'save',rev:stale.rev,data:stale.data,token:stale.token}).error,'conflict');
 console.log("PASS lost response, retry deduplicated, admin notified at nshk1109@gmail.com, no premature customer email");

 // 2. Admin approves VI booking -> Customer receives exact Vietnamese confirmation email; repeated save does NOT duplicate
 await a.api.refresh(true);
 const booking=a.api.BookingService.getAll()[0];assert.equal(booking.status,'pending');
 assert(a.api.BookingService.approveBooking(booking.id,'VIH','vi').ok);
 await tick();
 assert.equal(sentEmails.length,2);
 const custVi=sentEmails[1];
 assert.equal(custVi.to,'visitor.vi@example.org');
 assert.equal(custVi.subject,'[VIH] Xác nhận đăng ký tham quan triển lãm – '+r.booking.reference);
 assert(custVi.body.includes('XÁC NHẬN ĐĂNG KÝ THAM QUAN TRIỂN LÃM'));
 assert(custVi.body.includes('Phường Linh Xuân, TP. Hồ Chí Minh'));
 assert(custVi.body.includes('Trạng thái: Đã xác nhận'));
 assert(custVi.htmlBody.includes('TRA CỨU ĐĂNG KÝ / VIEW BOOKING') && custVi.htmlBody.includes('assets/vih-logo.png'));

 // Simulate saving again after already approved (no duplicate email!)
 a.api.StorageService.logActivity('VIH','NOOP','Re-save after approval');
 await tick();
 assert.equal(sentEmails.length,2);
 console.log("PASS customer VI confirmation sent on Pending->Approved & duplicate prevented");

 // 3. English booking + approval -> English confirmation email
 const pEn=await device("index.html");
 pEn.api.getState().lang='en';
 const dEn={visitorType:'individual',selectedSlotId:slot.id,selectedDate:slot.date,fullName:'Dr. Jane Doe',
   email:'jane.doe@example.edu',phone:'+84909998888',visitorCount:4,visitorLanguage:'EN',notes:'English tour'};
 const rEn=await pEn.api.register(dEn);
 assert(rEn.ok);
 assert.equal(sentEmails.length,3); // admin notified
 await a.api.refresh(true);
 const bkEn=a.api.BookingService.getAll().find(x=>x.reference===rEn.booking.reference);
 assert(a.api.BookingService.approveBooking(bkEn.id,'VIH','en').ok);
 await tick();
 assert.equal(sentEmails.length,4);
 const custEn=sentEmails[3];
 assert.equal(custEn.to,'jane.doe@example.edu');
 assert.equal(custEn.subject,'[VIH] Exhibition Visit Registration Confirmed – '+rEn.booking.reference);
 assert(custEn.body.includes('EXHIBITION VISIT REGISTRATION CONFIRMATION') && custEn.htmlBody.includes('TRA CỨU ĐĂNG KÝ / VIEW BOOKING'));
 console.log("PASS customer EN confirmation template verified");

 // 4. Imported historical record approval does NOT send automatic email
 a.api.StorageService.set('bookings',a.api.BookingService.getAll().concat([{
   id:'imp_hist_1',reference:'IMP-20261215-0001',sourceType:'imported',status:'imported_unverified',
   visitDate:slot.date,startTime:'14:00',endTime:'14:30',organizationName:'Historical Imported Org',
   email:'historical@example.org',visitorCount:20,intervals:[{date:slot.date,startTime:'14:00',endTime:'14:30'}]
 }]));
 await tick();
 assert(a.api.BookingService.approveBooking('imp_hist_1','VIH','vi').ok);
 await tick();
 assert.equal(sentEmails.length,4);
 console.log("PASS historical imported record never triggers automatic emails");

 // 5. MailApp failure preserves booking, logs failure, and authenticated Admin retry succeeds!
 forceMailError='Temporary MailApp failure';
 const dFail={visitorType:'individual',selectedSlotId:slot.id,selectedDate:slot.date,fullName:'Trần Thị C',
   email:'tranthic@example.org',phone:'0912345678',visitorCount:2,visitorLanguage:'VI',notes:'Failure test'};
 const rFail=await p.api.register(dFail);
 assert(rFail.ok); // booking preserved!
 await a.api.refresh(true);
 const failLog=a.api.EmailService.getAll().find(e=>e.bookingReference===rFail.booking.reference && e.deliveryStatus==='failed');
 assert(failLog && failLog.error.includes('Temporary MailApp failure'));
 forceMailError=null;
 const retryOut=await a.api.retryEmail(failLog.id);
 assert(retryOut.ok && retryOut.emailSent===true);
 assert.equal(sentEmails.length,5);
 // Re-retrying already sent email does NOT duplicate!
 const retryDup=await a.api.retryEmail(failLog.id);
 assert(retryDup.ok && sentEmails.length===5);
 console.log("PASS MailApp failure preserved booking, logged error, and authenticated admin retry succeeded without duplicate");

 // 6. Lookup, privacy, 8 admin tabs & logout
 const t=await device('index.html');
 t.document.getElementById('lookup-ref').value=r.booking.reference;
 t.document.getElementById('lookup-email').value=d.email;
 await t.elements['lookup-form'].submit({preventDefault(){}});
 assert.equal(t.api.getState().lookupResult.status,'approved');
 assert.equal(post({action:'lookup',reference:r.booking.reference,email:'wrong@example.org'}).booking,null);
 assert(!JSON.stringify(post({action:'calendar'})).includes(d.email));
 for(const key of ['dashboard','settings','bookings','slots','calendar','operations','import','emails']){
  a.api.getState().adminTab=key; a.api.render();
 }
 a.api.signOut();await tick();assert.equal(a.api.BookingService.getAll().length,0);
 console.log("PASS 3 clients, private lookup, 8 admin views, logout (remainingQuota="+mailQuota+")");
})().catch(e=>{console.error(e);process.exitCode=1});
