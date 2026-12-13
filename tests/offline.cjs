const fs=require('fs'),vm=require('vm'),crypto=require('crypto'),assert=require('node:assert/strict');
const rows=[],cache=new Map(),props={};
const range={setValues(a){rows.splice(0,rows.length,...structuredClone(a))},setBackground(){return this},setFontColor(){return this},setFontWeight(){}};
const sheet={setName(){return this},getLastRow:()=>rows.length,getMaxRows:()=>1000,getRange:()=>range,getDataRange:()=>({getValues:()=>structuredClone(rows)}),setFrozenRows(){},setColumnWidths(){},setColumnWidth(){},hideColumns(){}};
const book={getSheets:()=>[sheet],getSheetByName:()=>sheet,getId:()=>1};
const ctx=vm.createContext({
  SpreadsheetApp:{create:()=>book,openById:()=>book,flush(){}},
  LockService:{getScriptLock:()=>({waitLock(){},tryLock:()=>true,releaseLock(){},hasLock:()=>true})},
  CacheService:{getScriptCache:()=>({put:(k,v)=>cache.set(k,v),get:k=>cache.get(k),remove:k=>cache.delete(k)})},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],setProperties:o=>Object.assign(props,o)})},
  Utilities:{getUuid:crypto.randomUUID,base64EncodeWebSafe:b=>b.toString('base64url'),DigestAlgorithm:{SHA_256:1},computeDigest:(_,s)=>crypto.createHash('sha256').update(s).digest()},
  ContentService:{MimeType:{},createTextOutput:text=>({setMimeType:()=>JSON.parse(text)})}
});
vm.runInContext(fs.readFileSync("backend/Code.gs","utf8"),ctx);
ctx.setup();
const post=body=>ctx.doPost({postData:{contents:JSON.stringify(body)}});
assert.equal(post({action:"login",user:"admin",key:"123456"}).ok,false);
assert.equal(post({action:"admin"}).ok,false);
const stale=post({action:"login",user:"admin",key:props.VIH_ADMIN_KEY});
assert.equal(stale.data.slots.length,28);
console.log('PASS setup, demo login denied, anonymous admin denied');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
let lost=true;
async function device(path){
 const html=fs.readFileSync(path.split('#')[0],'utf8');
 const elements={};
 const element=()=>({style:{},innerHTML:'',setAttribute(){},appendChild(){},addEventListener(name,f){this[name]=f},classList:{remove(){},add(){}}});
 const document={documentElement:{},addEventListener(){},querySelector(){return null},querySelectorAll(){return []},createElement:element,
   getElementById(id){if(!['app','modal-root','toast-root'].includes(id)&&!elements.app?.innerHTML.includes('id="'+id+'"'))return null;return elements[id]??=element()}};
 const window={location:{hash:path.includes('#')?'#admin':''},addEventListener(){}};
 const c=vm.createContext({window,document,crypto:crypto.webcrypto,clearTimeout,setTimeout(){},setInterval(){},queueMicrotask,structuredClone,AbortController,console,Intl,TextDecoder,
   fetch:async (url,opts)=>{const query=JSON.parse(opts.body),r=post(query);
    if(query.action==='register'&&lost){lost=false;throw Error('timeout')}
    return {ok:true,json:async()=>r}}});
 const code=html.split('<script>').pop().split('</script>')[0];
 vm.runInContext(code.replace('window.VIHBookingApp = {','window.VIHBookingApp = {register,refresh,render,signOut,'),c);
 await tick();
 return {api:window.VIHBookingApp,elements,document};
}
(async()=>{
 const a=await device("index.html#admin"),p=await device("dangkythamquan.html");
 a.document.getElementById('adm-email').value='admin';a.document.getElementById('adm-password').value=props.VIH_ADMIN_KEY;
 await a.elements['admin-login-form'].submit({preventDefault(){}});
 const slot=p.api.CalendarService.getSlots()[0];
 const d={visitorType:'individual',selectedSlotId:slot.id,selectedDate:slot.date,fullName:'Test Visitor',email:'visitor@example.org',phone:'0900000000',visitorCount:1};
 assert.equal((await p.api.register(d)).ok,false);
 const r=await p.api.register(d);
 assert(r.ok);assert.equal(rows.filter(row=>row[0]==='bookings').length,1);
 assert.equal(post({action:'save',rev:stale.rev,data:stale.data,token:stale.token}).error,'conflict');
 console.log("PASS lost response, retry deduplicated, stale changes blocked");
 await a.api.refresh(true);
 const booking=a.api.BookingService.getAll()[0];assert.equal(booking.status,'pending');
 assert(a.api.BookingService.approveBooking(booking.id,'VIH','vi').ok);
 await tick();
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
 console.log("PASS 3 clients, admin approval, private lookup, 8 admin views, logout");
})().catch(e=>{console.error(e);process.exitCode=1});
