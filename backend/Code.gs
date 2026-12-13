// VIH booking API. Run setup once as the owner. Never publish script properties.
const lists = ['bookings','slots','holidays','history','activity_logs','emails'];
function setup() {
  const props = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (props.getProperty('VIH_SHEET')) return;
    const book = SpreadsheetApp.create('VIH – Lịch và đăng ký tham quan');
    const sheet = book.getSheets()[0].setName('Bookings_Readable');
    const state = {settings:{
            exhibitionNameVi: "Triển lãm Đổi mới Sáng tạo VIH – ĐHQG-HCM",
            exhibitionNameEn: "VNUHCM Innovation Hub Exhibition",
            contactPerson: "ThS. Phạm Thị Luyến",
            venueVi: "Trung tâm Đổi mới sáng tạo ĐHQG-HCM",
            venueEn: "VNUHCM Innovation Hub (VNU-HCM)",
            addressVi: "Khu Đô thị ĐHQG-HCM, Phường Linh Xuân, TP. Hồ Chí Minh",
            addressEn: "VNU-HCM Urban Area, Linh Xuan Ward, Ho Chi Minh City",
            contactEmail: "ptluyen.vih@vnuhcm.edu.vn",
            contactPhone: "0917.393.363",
            hoursVi: "Thứ 2 – Thứ 6: 08:30 – 17:00 (UTC+7)",
            hoursEn: "Mon – Fri: 08:30 – 17:00 (UTC+7)",
            defaultSlotDuration: 90,
            defaultCapacity: null,
            defaultLanguage: "vi"
          }, bookings:[],slots:[],holidays:[],history:[],activity_logs:[],emails:[]};
    for (let day=1; day<=7; day++) {
      const date = localTime_(Date.now()+day*86400000).slice(0,10);
      ['08:30','10:30','13:30','15:30'].forEach((startTime,i)=>{
        state.slots.push({id:'sl_'+date+'_'+i,date,startTime,endTime:['10:00','12:00','15:00','17:00'][i],
          duration:90,maxCapacity:null,status:'open'});
      });
    }
    save_(sheet,state,1);
    sheet.setFrozenRows(1);
    sheet.getRange(1,1,1,8).setBackground('#12385a').setFontColor('#ffffff').setFontWeight('bold');
    sheet.setColumnWidths(1,8,160);
    sheet.setColumnWidth(3,280);
    sheet.hideColumns(9);
    SpreadsheetApp.flush();
    props.setProperties({VIH_SHEET:book.getId(),VIH_ADMIN_KEY:Utilities.getUuid()+Utilities.getUuid()});
  } finally {lock.releaseLock();}
}
function localTime_(t) {
  return new Date(t+7*3600000).toISOString().slice(0,19)+'+07:00';
}
// One range write includes the revision. JSON is authoritative. Label columns are read-only projections.
function save_(sheet,state,rev) {
  const rows = [['Loại','Mã đăng ký','Đoàn / Khách','Ngày','Giờ','Số khách','Trạng thái','Cập nhật',JSON.stringify({rev,settings:state.settings})]];
  const safe = value => value == null ? '' : /^[\s]*[=+@-]/.test(String(value)) ? "'"+value : String(value);
  for(const key of lists) for(const item of state[key]) {
    const row = [key,item.reference,item.organizationName||item.fullName,item.visitDate||item.date,item.startTime,
      item.visitorCountRaw||item.visitorCount,item.status,item.updatedAt||item.timestamp].map(safe);
    rows.push(row.concat(JSON.stringify(item)));
  }
  const n = Math.max(sheet.getLastRow(),rows.length);
  if(n>sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(),n-sheet.getMaxRows());
  while(rows.length<n) rows.push(Array(9).fill(''));
  sheet.getRange(1,1,n,9).setValues(rows);
  SpreadsheetApp.flush();
}
function read_(sheet) {
  const rows=sheet.getDataRange().getValues();
  const {rev,settings}=JSON.parse(rows[0][8]);
  if(!Number.isSafeInteger(rev)) throw Error();
  const data={settings};
  for(const name of lists) data[name]=[];
  for(const row of rows.slice(1)) {
    if(!row[0] && !row[8]) continue;
    if(!lists.includes(row[0])) throw Error();
    data[row[0]].push(JSON.parse(row[8]));
  }
  return {rev,data};
}
function pick_(obj,keys) {
  const out={};
  for(const key of keys.split(' ')) if(obj[key]!==undefined) out[key]=obj[key];
  return out;
}
function blocked_(state,s) {
  return state.bookings.some(b=>b.sourceType==='imported' &&
    !['rejected','cancelled','archived'].includes(b.status) && !b.sharedCapacityEnabled &&
    (b.intervals && b.intervals.length ? b.intervals : [b]).some(i=>!i.sharedCapacityEnabled &&
      (i.date||i.visitDate)===s.date && i.startTime<s.endTime && s.startTime<i.endTime));
}
function calendar_(state) {
  return {
    slots:state.slots.map(s=>Object.assign(pick_(s,'id date startTime endTime duration'),
      {status:blocked_(state,s)?'closed':s.status})),
    holidays:state.holidays.map(h=>({date:h.date})),
    settings:pick_(state.settings,'exhibitionNameVi exhibitionNameEn contactPerson venueVi venueEn addressVi addressEn contactEmail contactPhone hoursVi hoursEn defaultSlotDuration defaultLanguage')
  };
}
function receipt_(b) {
  return pick_(b,'id reference status visitorType visitDate startTime endTime visitorCount visitorCountMin visitorCountMax visitorCountRaw updatedAt');
}
function register_(q,state) {
  const input=q.input;
  if(!input || !/^[a-f0-9-]{36}$/.test(String(q.nonce))) return {error:'invalid'};
  const group=input.visitorType==='group';
  const b={visitorType:input.visitorType,visitorCount:Number(input.visitorCount)};
  for(const key of ['fullName','organizationName','representativeName','email','phone','notes','purpose']) {
    b[key]=String(input[key]||'').trim();
    if(b[key].length>(['notes','purpose'].includes(key)?2000:254)) return {error:'invalid'};
  }
  if(group) b.fullName=b.representativeName;
  else b.organizationName=b.representativeName=b.purpose='';
  b.email=b.email.toLowerCase();
  if(!['individual','group'].includes(b.visitorType)|| !b.fullName || (group && (!b.organizationName||!b.purpose)) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(b.email)|| !/^[+\d\s().-]{8,20}$/.test(b.phone) ||
    !/^\d{8,15}$/.test(b.phone.replace(/\D/g,'')) || !Number.isSafeInteger(b.visitorCount)|| b.visitorCount<1) return {error:'invalid'};
  const fingerprint=Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    JSON.stringify([b,input.selectedSlotId,input.selectedDate])));
  const old=state.bookings.find(x=>x.nonce===q.nonce);
  if(old) return old.fingerprint===fingerprint ? {booking:receipt_(old)} : {error:'invalid'};
  const slot=state.slots.find(s=>s.id===input.selectedSlotId && s.date===input.selectedDate);
  const now=localTime_(Date.now());
  if(!slot || slot.status!=='open' || slot.date+'T'+slot.startTime<=now.slice(0,16) ||
    state.holidays.some(h=>h.date===slot.date) || blocked_(state,slot)) return {error:'slot'};
  if(q.legacyRef && (!/^VIH-[0-9]{8}-[0-9]{4,14}$/.test(q.legacyRef) || state.bookings.some(x=>x.reference===q.legacyRef))) return {error:'invalid'};
  const language=q.lang==='en'?'en':'vi';
  const interval=pick_(slot,'date startTime endTime');
  Object.assign(b,{id:'bk_'+Utilities.getUuid(),nonce:q.nonce,fingerprint,
    reference:q.legacyRef||'VIH-'+slot.date.replace(/-/g,'')+'-'+Utilities.getUuid().replace(/-/g,'').slice(0,20).toUpperCase(),
    status:'pending',sourceType:'online',createdAt:now,updatedAt:now,slotId:slot.id,visitDate:slot.date,
    startTime:slot.startTime,endTime:slot.endTime,language,visitorLanguage:language.toUpperCase(),
    visitorLanguageRaw:language==='vi'?'Tiếng Việt':'English',visitorCountMin:b.visitorCount,visitorCountMax:b.visitorCount,
    visitorCountRaw:String(b.visitorCount),visitorCountUnknown:false,internalNotes:'',infoSource:'Online Booking Portal',
    coordinatorLead:b.representativeName,intervals:[Object.assign(interval,{id:Utilities.getUuid(),sharedCapacityEnabled:true})]});
  state.bookings.unshift(b);
  state.history.push({id:Utilities.getUuid(),bookingId:b.id,fromStatus:null,toStatus:'pending',timestamp:now,actor:b.fullName,note:''});
  return {booking:receipt_(b),created:true};
}
function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(Object.assign({ok:!obj.error, unauthorized:obj.error==='auth'},obj))).setMimeType(ContentService.MimeType.JSON);
}
function doGet(e) {
  const p=(e && e.parameter)||{};
  if(p.action==='public_state') return doPost({postData:{contents:'{"action":"calendar"}'}});
  if(p.action==='lookup_booking') return doPost({postData:{contents:JSON.stringify({action:'lookup',reference:p.reference,email:p.email})}});
  return reply_({service:'vih-sync',version:'0.4.2'});
}
function doPost(e) {
  const lock=LockService.getScriptLock();
  try {
    if(e.postData.length>5000000) return reply_({error:'size'});
    const q=JSON.parse(e.postData.contents);
    delete q.legacyRef;
    if(q.action==='admin_login') Object.assign(q,{action:'login',user:q.username,key:q.password});
    if(q.action==='admin_pull') q.action='admin';
    if(q.action==='admin_push') q.action='save';
    if(q.action==='create_booking') {
      const b=q.booking;
      q.input=Object.assign({},b,{selectedSlotId:b.slotId,selectedDate:b.visitDate});
      q.action='register';
      q.lang=b.language;
      q.nonce=q.nonce||Utilities.getUuid();
      if(/^VIH-[0-9]{8}-[0-9]{4,14}$/.test(b.reference)) q.legacyRef=b.reference;
    }
    const props=PropertiesService.getScriptProperties();
    const cache=CacheService.getScriptCache();
    const key=props.getProperty('VIH_ADMIN_KEY');
    if(!key || key.length<32) return reply_({error:'setup'});
    if(!['calendar','register','lookup','login','logout','admin','save'].includes(q.action)) return reply_({error:'invalid'});
    if(q.action==='login' && (q.user!=='admin'||q.key!==key)) return reply_({error:'auth'});
    if(['admin','save','logout'].includes(q.action)) {
      if(typeof q.token!=='string'||q.token.length!==72||!cache.get('session-'+q.token)) return reply_({error:'auth'});
      if(q.action==='logout') {cache.remove('session-'+q.token);return reply_({ok:true});}
    }
    if(!lock.tryLock(15000)) return reply_({error:'busy'});
    const sheet=SpreadsheetApp.openById(props.getProperty('VIH_SHEET')).getSheetByName('Bookings_Readable');
    const {rev,data}=read_(sheet);
    switch(q.action) {
      case 'calendar': return reply_(q.rev===rev?{rev}:Object.assign({rev},calendar_(data)));
      case 'register': {
        const result=register_(q,data);
        if(result.created) save_(sheet,data,rev+1);
        return reply_(result);
      }
      case 'lookup': {
        const b=data.bookings.find(x=>x.sourceType==='online' && x.reference===String(q.reference).trim().toUpperCase() &&
          x.email && x.email===String(q.email).trim().toLowerCase());
        return reply_({booking:b?receipt_(b):null});
      }
      case 'login': {
        const token=Utilities.getUuid()+Utilities.getUuid();
        cache.put('session-'+token,'1',3600);
        return reply_({token,rev,data,session:{id:'adm_cloud',name:'Quản trị viên VIH',username:'admin',role:'VIH Administrator'}});
      }
      case 'admin':
        cache.put('revision-'+q.token,String(rev),3600);
        return reply_(q.rev===rev?{rev}:{rev,data});
      case 'save': {
        if((q.rev===undefined?Number(cache.get('revision-'+q.token)):q.rev)!==rev) return reply_({error:'conflict'});
        const next=q.data;
        if(!next || !next.settings || lists.some(k=>!Array.isArray(next[k]))) return reply_({error:'invalid'});
        const ids=new Set(next.bookings.map(b=>b.id));
        if(ids.size!==next.bookings.length || data.bookings.some(b=>!ids.has(b.id))) return reply_({error:'invalid'});
        save_(sheet,next,rev+1);
        cache.put('revision-'+q.token,String(rev+1),3600);
        return reply_({rev:rev+1});
      }
    }
  } catch(err) {return reply_({error:'server'});}
  finally {if(lock.hasLock()) lock.releaseLock();}
}
