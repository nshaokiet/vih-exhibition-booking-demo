const OFFICIAL = {
  exhibitionNameVi:'Triển lãm Khoa học công nghệ và Đổi mới sáng tạo "Made by VNUHCM"',
  exhibitionNameEn:'"Made by VNUHCM" – Science, Technology and Innovation Exhibition',
  defaultSlotDuration:60
};
function isWeekend_(date) {
  const day = new Date(date + 'T00:00:00Z').getUTCDay();
  return day === 0 || day === 6;
}

// A partial visit reserves every hourly slot it touches, excluding its end.
function bookingHours_(b) {
  if (['cancelled','rejected','archived'].includes(b.status)) return [];
  const ids = new Set();
  const intervals = Array.isArray(b.intervals) && b.intervals.length ? b.intervals : [b];
  for (const i of intervals) {
    const date = i.date || b.visitDate;
    if (!date || !i.startTime || !i.endTime) continue;
    const [startHour] = i.startTime.split(':').map(Number);
    const [endHour,endMinute] = i.endTime.split(':').map(Number);
    const end = endHour === 0 && endMinute === 0 ? 24 : endHour + (endMinute > 0 ? 1 : 0);
    for (let h = startHour; h < end && h < 24; h++) {
      const hh = String(h).padStart(2,'0');
      ids.add('hr_' + date + '_' + hh);
    }
  }
  return [...ids];
}

function occupiedHours_(bookings, fromDate) {
  const taken = new Set();
  for (const b of bookings) {
    for (const id of bookingHours_(b)) {
      if (id.slice(3,13) >= fromDate) taken.add(id);
    }
  }
  return taken;
}

// Virtual hours. Only manual exceptions are saved, never a generated calendar.
function hoursFor_(date,stored){
  if(date>'9999-12-30'||!/^\d{4}-\d\d-\d\d$/.test(date)) return [];
  const ms=Date.parse(date+"T00:00:00Z");
  if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==date||isWeekend_(date)) return [];
  const next=new Date(ms+86400000).toISOString().slice(0,10);
  const rows=stored.filter(s=>s.date===date);
  const clock=h=>String(h%24).padStart(2,"0")+":00";
  return Array.from({length:24},(_,h)=>{
    const id="hr_"+date+"_"+clock(h).slice(0,2), startTime=clock(h), endTime=clock(h+1);
    const override=rows.find(s=>s.id===id);
    const closed=rows.some(s=>s.status==="closed" && s.startTime<(h===23?"24:00":endTime)
      && startTime<(s.endTime==="00:00"?"24:00":s.endTime));
    return {id,date,startTime,endTime,endDate:h===23?next:date,duration:60,
      status:override?override.status:closed?"closed":"open"};
  });
}
// VIH booking API (v0.4.4 — Google Sheets Cloud Sync + Automatic MailApp Email Notifications).
// Existing deployment: keep the current workbook and properties. Never publish Script Properties.
const lists = ['bookings','slots','holidays','history','activity_logs','emails'];
const VIH_LOGO_URL = 'https://exhibition.innovationhub.vnuhcm.edu.vn/assets/vih-logo.png';
const VIH_DEFAULT_SITE_URL = 'https://exhibition.innovationhub.vnuhcm.edu.vn/';

function setup() {
  const props = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    ensureEmailProperties_(props);
    if (props.getProperty('VIH_SHEET')) return;
    const book = SpreadsheetApp.create('VIH – Lịch và đăng ký tham quan');
    const sheet = book.getSheets()[0].setName('Bookings_Readable');
    const state = {settings:{
            ...OFFICIAL,
            contactPerson: "ThS. Phạm Thị Luyến",
            venueVi: "Trung tâm Đổi mới sáng tạo ĐHQG-HCM",
            venueEn: "VNUHCM Innovation Hub (VNU-HCM)",
            addressVi: "Khu Đô thị ĐHQG-HCM, Phường Linh Xuân, TP. Hồ Chí Minh",
            addressEn: "VNU-HCM Urban Area, Linh Xuan Ward, Ho Chi Minh City",
            contactEmail: "ptluyen.vih@vnuhcm.edu.vn",
            contactPhone: "0917.393.363",
            hoursVi: "Thứ 2 – Thứ 6: 08:30 – 17:00 (UTC+7)",
            hoursEn: "Mon – Fri: 08:30 – 17:00 (UTC+7)",
            defaultLanguage: "vi"
          }, bookings:[],slots:[],holidays:[],history:[],activity_logs:[],emails:[]};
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

// Run once in Apps Script Editor after updating Code.gs to authorize MailApp scope and verify Script Properties.
function authorizeEmailNotifications() {
  const props = PropertiesService.getScriptProperties();
  ensureEmailProperties_(props);
  const quota = safeEmailQuota_();
  return {
    ok: true,
    adminNotifyEmailConfigured: Boolean(props.getProperty('VIH_ADMIN_NOTIFY_EMAIL')),
    publicSiteUrl: props.getProperty('VIH_PUBLIC_SITE_URL') || VIH_DEFAULT_SITE_URL,
    remainingDailyQuota: quota
  };
}

function ensureEmailProperties_(props) {
  const toSet = {};
  if (!props.getProperty('VIH_PUBLIC_SITE_URL')) toSet.VIH_PUBLIC_SITE_URL = VIH_DEFAULT_SITE_URL;
  if (Object.keys(toSet).length) props.setProperties(toSet);
}

function localTime_(t) {
  return new Date(t+7*3600000).toISOString().slice(0,19)+'+07:00';
}

function safeEmailQuota_() {
  try { return typeof MailApp !== 'undefined' ? MailApp.getRemainingDailyQuota() : -1; }
  catch (e) { return -1; }
}

function escHtml_(v) {
  return String(v == null ? '' : v)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

function fmtDateVN_(ymd) {
  const s = String(ymd || '');
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? (m[3] + '/' + m[2] + '/' + m[1]) : s;
}

function fmtLangLabel_(b, isEn) {
  const raw = String(b.visitorLanguage || b.visitorLanguageRaw || b.language || 'VI').toUpperCase();
  if (raw === 'EN' || raw.indexOf('ENGLISH') >= 0 || raw.indexOf('ANH') >= 0) {
    return isEn ? 'English' : 'Tiếng Anh (English)';
  }
  return isEn ? 'Vietnamese' : 'Tiếng Việt';
}

function fmtDisplayName_(b) {
  return b.visitorType === 'group'
    ? (b.organizationName || b.representativeName || b.fullName || '')
    : (b.fullName || b.organizationName || '');
}

function fmtVerifiedLocation_(settings, isEn) {
  const s = settings || {};
  const venue = isEn ? (s.venueEn || 'VNUHCM Innovation Hub (VNU-HCM)') : (s.venueVi || 'Trung tâm Đổi mới sáng tạo ĐHQG-HCM');
  const addr = isEn ? (s.addressEn || 'VNU-HCM Urban Area, Linh Xuan Ward, Ho Chi Minh City') : (s.addressVi || 'Khu Đô thị ĐHQG-HCM, Phường Linh Xuân, TP. Hồ Chí Minh');
  return [venue, addr].filter(Boolean).join(' — ');
}

function fmtIntervalLabel_(i, includeDate) {
  const s = (i.startTime || '') + ' – ' + (i.endTime || '');
  if (i.endTime === '00:00') return s + (includeDate ? ' (+1, ' + fmtDateVN_(i.endDate) + ')' : ' (+1)');
  return s;
}
function fmtBookingTimeStr_(b, includeDate) {
  const ints = Array.isArray(b.intervals) && b.intervals.length ? b.intervals : (b.startTime ? [{ startTime: b.startTime, endTime: b.endTime, endDate: b.endDate }] : []);
  return ints.map(i => fmtIntervalLabel_(i, includeDate)).join(', ');
}
function isValidSlotHours_(hours) {
  if (!Array.isArray(hours) || hours.length < 1 || hours.length > 3) return false;
  for (let i = 0; i < hours.length; i++) {
    if (!Number.isInteger(hours[i]) || hours[i] < 0 || hours[i] > 23) return false;
    if (i > 0 && hours[i] <= hours[i - 1]) return false;
  }
  if (hours.length === 1) return true;
  if (hours.length === 2) {
    const d = hours[1] - hours[0];
    return d === 1 || d === 2 || d === 3;
  }
  const d1 = hours[1] - hours[0], d2 = hours[2] - hours[1];
  return (d1 === 2 || d1 === 3) && (d2 === 2 || d2 === 3);
}

// Workflow 1: NEW BOOKING -> NOTIFY ADMIN
function buildAdminNewBookingEmail_(b, settings, siteUrl) {
  const orgOrVisitor = fmtDisplayName_(b);
  const contactLead = b.visitorType === 'group' ? (b.representativeName || b.coordinatorLead || b.fullName || '—') : (b.fullName || '—');
  const dateStr = fmtDateVN_(b.visitDate);
  const timeStr = fmtBookingTimeStr_(b, true);
  const countStr = b.visitorCountUnknown ? 'Chưa rõ' : (String(b.visitorCountRaw || b.visitorCount || 1) + ' khách');
  const langStr = fmtLangLabel_(b, false);
  const adminUrl = String(siteUrl || VIH_DEFAULT_SITE_URL).replace(/#.*$/, '') + '#admin';
  const subject = '[VIH] Đăng ký tham quan triển lãm mới – ' + orgOrVisitor;

  const plainBody = [
    'THÔNG BÁO ĐĂNG KÝ THAM QUAN TRIỂN LÃM MỚI',
    '',
    'Hệ thống vừa tiếp nhận đăng ký tham quan mới và đã lưu thành công vào cơ sở dữ liệu dùng chung.',
    '',
    'Thông tin đăng ký:',
    '- Mã đăng ký: ' + b.reference,
    '- Cá nhân / Đoàn, đơn vị: ' + orgOrVisitor,
    '- Họ tên người phụ trách: ' + contactLead,
    '- Email liên hệ: ' + (b.email || '—'),
    '- Số điện thoại: ' + (b.phone || '—'),
    '- Ngày tham quan: ' + dateStr,
    '- Khung giờ tham quan: ' + timeStr + ' (UTC+7)',
    '- Số lượng khách: ' + countStr,
    '- Ngôn ngữ thuyết minh: ' + langStr,
    '- Mục đích tham quan: ' + (b.purpose || '—'),
    '- Ghi chú: ' + (b.notes || '—'),
    '- Thời gian đăng ký: ' + (b.createdAt || localTime_(Date.now())),
    '- Trạng thái: Chờ phê duyệt',
    '',
    'Xem và phê duyệt đăng ký tại:',
    adminUrl,
    '',
    'TRUNG TÂM ĐỔI MỚI SÁNG TẠO ĐHQG-HCM',
    'VNUHCM Innovation Hub (VIH)'
  ].join('\n');

  const rowsHtml = [
    ['Mã đăng ký', '<strong style="color:#003875;font-size:15px;">' + escHtml_(b.reference) + '</strong>'],
    ['Cá nhân / Đoàn, đơn vị', '<strong>' + escHtml_(orgOrVisitor) + '</strong>'],
    ['Họ tên người phụ trách', escHtml_(contactLead)],
    ['Email liên hệ', escHtml_(b.email || '—')],
    ['Số điện thoại', escHtml_(b.phone || '—')],
    ['Ngày tham quan', '<strong>' + escHtml_(dateStr) + '</strong>'],
    ['Khung giờ tham quan', '<strong>' + escHtml_(timeStr) + ' (UTC+7)</strong>'],
    ['Số lượng khách', escHtml_(countStr)],
    ['Ngôn ngữ thuyết minh', escHtml_(langStr)],
    ['Mục đích tham quan', escHtml_(b.purpose || '—')],
    ['Ghi chú', escHtml_(b.notes || '—')],
    ['Thời gian đăng ký', escHtml_(b.createdAt || localTime_(Date.now()))],
    ['Trạng thái', '<span style="display:inline-block;background:#FFF4ED;color:#C4430E;border:1px solid #FDBA74;padding:3px 10px;border-radius:999px;font-weight:700;font-size:12px;">Chờ phê duyệt</span>']
  ].map(function (r) {
    return '<tr><td style="padding:9px 12px;border-bottom:1px solid #E5ECF3;color:#475569;font-size:13px;width:38%;vertical-align:top;">' + r[0] + '</td>'
      + '<td style="padding:9px 12px;border-bottom:1px solid #E5ECF3;color:#0F172A;font-size:13px;vertical-align:top;">' + r[1] + '</td></tr>';
  }).join('');

  const s = settings || {};
  const htmlBody = '<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>' + escHtml_(subject) + '</title></head><body style="margin:0;padding:0;background:#F4F7FA;font-family:Arial,Helvetica,sans-serif;color:#0F172A;">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F4F7FA;padding:24px 12px;">'
    + '<tr><td align="center">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #D9E2EC;">'
    + '<tr><td style="background:#FFFFFF;padding:20px 24px 14px;border-bottom:3px solid #0050A0;">'
    + '<img src="' + VIH_LOGO_URL + '" alt="VNUHCM Innovation Hub (VIH)" style="height:40px;width:auto;display:block;" />'
    + '</td></tr>'
    + '<tr><td style="background:#003875;padding:18px 24px;color:#FFFFFF;">'
    + '<div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#93C5FD;font-weight:700;">THÔNG BÁO QUẢN TRỊ VIÊN</div>'
    + '<div style="font-size:19px;font-weight:700;margin-top:4px;">Đăng ký tham quan triển lãm mới</div>'
    + '</td></tr>'
    + '<tr><td style="padding:22px 24px;">'
    + '<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">Hệ thống vừa ghi nhận một hồ sơ đăng ký tham quan triển lãm mới trong cơ sở dữ liệu Google Sheets:</p>'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #E5ECF3;border-collapse:collapse;">' + rowsHtml + '</table>'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0 8px;"><tr><td align="center">'
    + '<a href="' + escHtml_(adminUrl) + '" style="display:inline-block;background:#0050A0;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:8px;letter-spacing:0.2px;">XEM VÀ PHÊ DUYỆT ĐĂNG KÝ</a>'
    + '</td></tr></table>'
    + '<p style="margin:12px 0 0;font-size:12px;color:#64748B;text-align:center;word-break:break-all;">' + escHtml_(adminUrl) + '</p>'
    + '</td></tr>'
    + '<tr><td style="background:#F8FAFC;padding:16px 24px;border-top:1px solid #E5ECF3;font-size:12px;color:#64748B;line-height:1.6;">'
    + '<strong style="color:#003875;">TRUNG TÂM ĐỔI MỚI SÁNG TẠO ĐHQG-HCM</strong> — VNUHCM Innovation Hub (VIH)<br/>'
    + escHtml_(s.addressVi || 'Khu Đô thị ĐHQG-HCM, Phường Linh Xuân, TP. Hồ Chí Minh')
    + (s.contactPhone || s.contactEmail ? '<br/>' + escHtml_([s.contactPerson, s.contactPhone, s.contactEmail].filter(Boolean).join(' • ')) : '')
    + '</td></tr></table></td></tr></table></body></html>';

  const exhibition=OFFICIAL.exhibitionNameVi;
  return { subject:subject.replace(/[\r\n]+/g,' ').slice(0,240), plainBody:exhibition+'\n'+plainBody,
    htmlBody:htmlBody.replace('margin-top:4px;">','margin-top:4px;">'+escHtml_(exhibition)+'<br/>') };
}

// Workflow 2: BOOKING APPROVED (Pending -> Approved) -> NOTIFY CUSTOMER
function buildCustomerApprovedEmail_(b, settings, siteUrl) {
  const isEn = String(b.language || 'vi').toLowerCase() === 'en';
  const orgOrVisitor = fmtDisplayName_(b);
  const dateStr = fmtDateVN_(b.visitDate);
  const timeStr = fmtBookingTimeStr_(b, true);
  const countStr = b.visitorCountUnknown
    ? (isEn ? 'To be confirmed' : 'Chưa rõ')
    : (String(b.visitorCountRaw || b.visitorCount || 1) + (isEn ? ' visitor(s)' : ' khách'));
  const langStr = fmtLangLabel_(b, isEn);
  const locationStr = fmtVerifiedLocation_(settings, isEn);
  const lookupUrl = String(siteUrl || VIH_DEFAULT_SITE_URL).replace(/#.*$/, '') + '?ref=' + encodeURIComponent(b.reference) + '#lookup';

  const subject = isEn
    ? '[VIH] Exhibition Visit Registration Confirmed – ' + b.reference
    : '[VIH] Xác nhận đăng ký tham quan triển lãm – ' + b.reference;

  const greetingEn = orgOrVisitor ? ('Dear ' + orgOrVisitor + ',') : 'Dear Visitor / Organization,';
  const greetingVi = orgOrVisitor ? ('Kính gửi ' + orgOrVisitor + ',') : 'Kính gửi Quý khách / Quý đơn vị,';
  const plainBody = isEn ? [
    'EXHIBITION VISIT REGISTRATION CONFIRMATION',
    '',
    greetingEn,
    '',
    'VNUHCM Innovation Hub (VIH) is pleased to confirm that your exhibition visit registration has been approved.',
    '',
    'Visit Information:',
    '- Booking ID: ' + b.reference,
    '- Visitor / Organization: ' + orgOrVisitor,
    '- Visit Date: ' + dateStr,
    '- Time Slot: ' + timeStr + ' (UTC+7)',
    '- Visitor Count: ' + countStr,
    '- Guided Tour Language: ' + langStr,
    '- Location: ' + locationStr,
    '- Status: Confirmed',
    '',
    'Please arrive on time according to your registered schedule so our team can welcome and facilitate your visit smoothly.',
    '',
    'Thank you and we look forward to welcoming you at the exhibition.',
    '',
    'View Booking: ' + lookupUrl,
    '',
    'VNUHCM INNOVATION HUB (VIH)',
    'Vietnam National University Ho Chi Minh City'
  ].join('\n') : [
    'XÁC NHẬN ĐĂNG KÝ THAM QUAN TRIỂN LÃM',
    '',
    greetingVi,
    '',
    'Trung tâm Đổi mới sáng tạo ĐHQG-HCM (VIH) trân trọng thông báo đăng ký tham quan triển lãm của Quý khách / Quý đơn vị đã được xác nhận.',
    '',
    'Thông tin tham quan:',
    '- Mã đăng ký: ' + b.reference,
    '- Cá nhân / Đơn vị: ' + orgOrVisitor,
    '- Ngày tham quan: ' + dateStr,
    '- Khung giờ: ' + timeStr + ' (UTC+7)',
    '- Số lượng khách: ' + countStr,
    '- Ngôn ngữ thuyết minh: ' + langStr,
    '- Địa điểm: ' + locationStr,
    '- Trạng thái: Đã xác nhận',
    '',
    'Kính mong Quý khách / Quý đơn vị có mặt đúng thời gian đã đăng ký để công tác đón tiếp và tham quan được diễn ra thuận lợi.',
    '',
    'Trân trọng cảm ơn và hẹn gặp lại Quý khách / Quý đơn vị tại triển lãm.',
    '',
    'Tra cứu đăng ký: ' + lookupUrl,
    '',
    'TRUNG TÂM ĐỔI MỚI SÁNG TẠO ĐHQG-HCM',
    'VNUHCM Innovation Hub (VIH)'
  ].join('\n');

  const rowsData = isEn ? [
    ['Booking ID', '<strong style="color:#003875;font-size:15px;">' + escHtml_(b.reference) + '</strong>'],
    ['Visitor / Organization', '<strong>' + escHtml_(orgOrVisitor) + '</strong>'],
    ['Visit Date', '<strong>' + escHtml_(dateStr) + '</strong>'],
    ['Time Slot', '<strong>' + escHtml_(timeStr) + ' (UTC+7)</strong>'],
    ['Visitor Count', escHtml_(countStr)],
    ['Guided Tour Language', escHtml_(langStr)],
    ['Location', escHtml_(locationStr)],
    ['Status', '<span style="display:inline-block;background:#ECFDF5;color:#047857;border:1px solid #6EE7B7;padding:3px 10px;border-radius:999px;font-weight:700;font-size:12px;">Confirmed</span>']
  ] : [
    ['Mã đăng ký', '<strong style="color:#003875;font-size:15px;">' + escHtml_(b.reference) + '</strong>'],
    ['Cá nhân / Đơn vị', '<strong>' + escHtml_(orgOrVisitor) + '</strong>'],
    ['Ngày tham quan', '<strong>' + escHtml_(dateStr) + '</strong>'],
    ['Khung giờ', '<strong>' + escHtml_(timeStr) + ' (UTC+7)</strong>'],
    ['Số lượng khách', escHtml_(countStr)],
    ['Ngôn ngữ thuyết minh', escHtml_(langStr)],
    ['Địa điểm', escHtml_(locationStr)],
    ['Trạng thái', '<span style="display:inline-block;background:#ECFDF5;color:#047857;border:1px solid #6EE7B7;padding:3px 10px;border-radius:999px;font-weight:700;font-size:12px;">Đã xác nhận</span>']
  ];

  const rowsHtml = rowsData.map(function (r) {
    return '<tr><td style="padding:9px 12px;border-bottom:1px solid #E5ECF3;color:#475569;font-size:13px;width:38%;vertical-align:top;">' + r[0] + '</td>'
      + '<td style="padding:9px 12px;border-bottom:1px solid #E5ECF3;color:#0F172A;font-size:13px;vertical-align:top;">' + r[1] + '</td></tr>';
  }).join('');

  const s = settings || {};
  const htmlBody = '<!DOCTYPE html><html lang="' + (isEn ? 'en' : 'vi') + '"><head><meta charset="UTF-8"><title>' + escHtml_(subject) + '</title></head><body style="margin:0;padding:0;background:#F4F7FA;font-family:Arial,Helvetica,sans-serif;color:#0F172A;">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F4F7FA;padding:24px 12px;">'
    + '<tr><td align="center">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #D9E2EC;">'
    + '<tr><td style="background:#FFFFFF;padding:20px 24px 14px;border-bottom:3px solid #0050A0;">'
    + '<img src="' + VIH_LOGO_URL + '" alt="VNUHCM Innovation Hub (VIH)" style="height:40px;width:auto;display:block;" />'
    + '</td></tr>'
    + '<tr><td style="background:#0050A0;padding:18px 24px;color:#FFFFFF;">'
    + '<div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#BAE6FD;font-weight:700;">VNUHCM INNOVATION HUB (VIH)</div>'
    + '<div style="font-size:18px;font-weight:700;margin-top:4px;">' + (isEn ? 'EXHIBITION VISIT REGISTRATION CONFIRMATION' : 'XÁC NHẬN ĐĂNG KÝ THAM QUAN TRIỂN LÃM') + '</div>'
    + '</td></tr>'
    + '<tr><td style="padding:22px 24px;">'
    + '<p style="margin:0 0 12px;font-size:14px;line-height:1.6;">' + escHtml_(isEn ? greetingEn : greetingVi) + '</p>'
    + '<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">' + (isEn
        ? 'VNUHCM Innovation Hub (VIH) is pleased to confirm that your exhibition visit registration has been approved.'
        : 'Trung tâm Đổi mới sáng tạo ĐHQG-HCM (VIH) trân trọng thông báo đăng ký tham quan triển lãm của Quý khách / Quý đơn vị đã được xác nhận.') + '</p>'
    + '<div style="font-size:13px;font-weight:700;color:#003875;text-transform:uppercase;letter-spacing:0.4px;margin-bottom:8px;">' + (isEn ? 'Visit Information' : 'Thông tin tham quan') + '</div>'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #E5ECF3;border-collapse:collapse;">' + rowsHtml + '</table>'
    + '<p style="margin:18px 0 10px;font-size:14px;line-height:1.6;color:#334155;">' + (isEn
        ? 'Please arrive on time according to your registered schedule so our team can welcome and facilitate your visit smoothly.'
        : 'Kính mong Quý khách / Quý đơn vị có mặt đúng thời gian đã đăng ký để công tác đón tiếp và tham quan được diễn ra thuận lợi.') + '</p>'
    + '<p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">' + (isEn
        ? 'Thank you and we look forward to welcoming you at the exhibition.'
        : 'Trân trọng cảm ơn và hẹn gặp lại Quý khách / Quý đơn vị tại triển lãm.') + '</p>'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0 8px;"><tr><td align="center">'
    + '<a href="' + escHtml_(lookupUrl) + '" style="display:inline-block;background:#0050A0;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:8px;letter-spacing:0.2px;">TRA CỨU ĐĂNG KÝ / VIEW BOOKING</a>'
    + '</td></tr></table>'
    + '<p style="margin:12px 0 0;font-size:12px;color:#64748B;text-align:center;word-break:break-all;">' + escHtml_(lookupUrl) + '</p>'
    + '</td></tr>'
    + '<tr><td style="background:#F8FAFC;padding:16px 24px;border-top:1px solid #E5ECF3;font-size:12px;color:#64748B;line-height:1.6;">'
    + '<strong style="color:#003875;">TRUNG TÂM ĐỔI MỚI SÁNG TẠO ĐHQG-HCM</strong><br/>'
    + '<strong>VNUHCM Innovation Hub (VIH)</strong><br/>'
    + escHtml_(isEn ? (s.addressEn || 'VNU-HCM Urban Area, Linh Xuan Ward, Ho Chi Minh City') : (s.addressVi || 'Khu Đô thị ĐHQG-HCM, Phường Linh Xuân, TP. Hồ Chí Minh'))
    + (s.contactPhone || s.contactEmail ? '<br/>' + escHtml_([s.contactPerson, s.contactPhone, s.contactEmail].filter(Boolean).join(' • ')) : '')
    + '</td></tr></table></td></tr></table></body></html>';

  const exhibition=isEn?OFFICIAL.exhibitionNameEn:OFFICIAL.exhibitionNameVi;
  return { subject:subject.replace(/[\r\n]+/g,' ').slice(0,240), plainBody:exhibition+'\n'+plainBody,
    htmlBody:htmlBody.replace('margin-top:4px;">','margin-top:4px;">'+escHtml_(exhibition)+'<br/>') };
}

// Idempotent, quota-aware MailApp dispatcher. Never throws — preserves booking even on MailApp error.
// All queue transitions run under the same script lock as booking mutations.
// A crash after persisting "sending" must never trigger automatic redelivery.
function mailVersion_(b) {
  return JSON.stringify([b.email,b.visitDate,b.startTime,b.endTime,b.slotId,b.visitorCount,b.visitorLanguage,b.language,(b.intervals||[]).map(i=>[i.date,i.startTime,i.endTime])]);
}
function enqueue_(type,b,state) {
  const dedupKey=type+':'+b.id;
  if(state.emails.some(e=>e.dedupKey===dedupKey)) return;
  const timestamp=localTime_(Date.now());
  state.emails.unshift({id:'eml_'+Utilities.getUuid(),bookingId:b.id,bookingReference:b.reference,
    type,templateType:type,dedupKey,timestamp,updatedAt:timestamp,attempts:0,
    deliveryStatus:'queued',status:'queued',version:mailVersion_(b),language:type==='admin_new_booking'?'vi':b.language});
}
function drain_(sheet,data,rev,props,manualId) {
  let dirty=false;
  function flush(){
    if(dirty){save_(sheet,data,++rev); dirty=false;}
  }
  function set(e,status,error=''){
    Object.assign(e,{deliveryStatus:status,status,error,updatedAt:localTime_(Date.now())});
    dirty=true;
  }
  const protectedKeys=new Set();
  for(const e of data.emails){
    if(e.deliveryStatus==='sending') set(e,'uncertain','interrupted');
    if(['uncertain','sent'].includes(e.deliveryStatus)) protectedKeys.add(e.dedupKey);
  }
  const jobs=data.emails.filter(e=>e.deliveryStatus==='queued' || e.deliveryStatus==='failed_quota' ||
    (manualId===e.id && e.deliveryStatus==='failed' && e.retryable))
    .sort((a,b)=>Number(b.type==='customer_booking_approved')-Number(a.type==='customer_booking_approved') ||
      String(a.timestamp).localeCompare(String(b.timestamp)));
  let budget=manualId?10:5;
  for(const e of jobs){
    const b=data.bookings.find(x=>x.id===e.bookingId);
    const customer=e.type==='customer_booking_approved';
    if(customer && !e.version){set(e,'uncertain','unconfirmed');continue;}
    if(!b || b.deletedAt || b.sourceType!=='online' || (!customer && e.type!=='admin_new_booking') ||
      e.dedupKey!==e.type+':'+b.id || protectedKeys.has(e.dedupKey) ||
      (customer && (b.status!=='approved' || e.version!==mailVersion_(b)))){
      e.retryable=false; set(e,'failed','superseded'); continue;
    }
    if(e.deliveryStatus==='failed_quota') set(e,'queued');
    if((e.attempts||0)>=3){e.retryable=false;set(e,'failed','limit');continue;}
    if(budget<=0 || safeEmailQuota_()<=0) break;
    budget--;
    e.attempts=(e.attempts||0)+1;
    e.lastAttempt=localTime_(Date.now());
    let message;
    try {
      const url=props.getProperty('VIH_PUBLIC_SITE_URL')||VIH_DEFAULT_SITE_URL;
      const emailRe=/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
      const parseAdminEmails=(raw,strict)=>{
        const parts=String(raw||'').split(/[,;\n]+/).map(s=>s.trim()).filter(Boolean);
        const dedup=[], seen=new Set();
        for(const addr of parts){
          if(!emailRe.test(addr)){if(strict)throw Error();continue;}
          const low=addr.toLowerCase();
          if(!seen.has(low)){seen.add(low);dedup.push(addr);}
        }
        return dedup;
      };
      let to='', bcc='';
      if(customer){
        to=String(b.email||'').trim();
        if(!emailRe.test(to)) throw Error();
        const copies=parseAdminEmails(props.getProperty('VIH_ADMIN_NOTIFY_EMAIL'),false)
          .filter(addr=>addr.toLowerCase()!==to.toLowerCase());
        if(copies.length) bcc=copies.join(', ');
      }else{
        const admins=parseAdminEmails(props.getProperty('VIH_ADMIN_NOTIFY_EMAIL'),true);
        if(!admins.length) throw Error();
        to=admins.join(', ');
      }
      const mail=customer?buildCustomerApprovedEmail_(b,data.settings,url):buildAdminNewBookingEmail_(b,data.settings,url);
      Object.assign(e,{subject:mail.subject,body:mail.plainBody,to,bcc,recipient:to,recipientName:customer?fmtDisplayName_(b):'VIH'});
      const senderName=String(props.getProperty('VIH_SENDER_NAME')||'VNUHCM Innovation Hub (VIH)').trim();
      const replyTo=String(data.settings?.contactEmail||'').trim();
      message={to,subject:mail.subject,body:mail.plainBody,htmlBody:mail.htmlBody,name:senderName};
      if(bcc) message.bcc=bcc;
      if(emailRe.test(replyTo)) message.replyTo=replyTo;
    } catch (_) {
      e.retryable=e.attempts<3;set(e,'failed','preflight');continue;
    }
    set(e,'sending');flush();
    protectedKeys.add(e.dedupKey);
    try {
      MailApp.sendEmail(message);
      e.sentAt=localTime_(Date.now());set(e,'sent');
    } catch (_) { set(e,'uncertain','unconfirmed'); }
    flush();
  }
  flush();
  return rev;
}
// Call only while holding the script lock. A cleanup invalidates older admin snapshots.
function readAndCleanTrash_(sheet, now = Date.now()) {
  const {data,rev} = read_(sheet);
  const cutoff = now - 7 * 86400000;
  const expired = value => typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Date.parse(value) <= cutoff;
  let changed = false;
  data.bookings = data.bookings.filter(b => {
    if (b.status === 'archived' && expired(b.deletedAt)) {
      changed = true;
      return false;
    }
    if (Array.isArray(b.removedSlots)) {
      const kept = b.removedSlots.filter(slot => !expired(slot.deletedAt));
      if (kept.length !== b.removedSlots.length) {
        b.removedSlots = kept;
        changed = true;
      }
    }
    return true;
  });
  if (!changed) return {data,rev};
  save_(sheet,data,rev+1);
  return {data,rev:rev+1};
}

function processVIHQueue(){
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(5000)) return;
  try {
    const props=PropertiesService.getScriptProperties();
    const sheet=SpreadsheetApp.openById(props.getProperty('VIH_SHEET')).getSheetByName('Bookings_Readable');
    const {data,rev}=readAndCleanTrash_(sheet);
    drain_(sheet,data,rev,props);
  } finally {lock.releaseLock();}
}
function installVIHQueue(){
  const lock=LockService.getScriptLock();
  lock.waitLock(15000);
  try{
    const found=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='processVIHQueue');
    found.slice(1).forEach(t=>ScriptApp.deleteTrigger(t));
    if(!found.length) ScriptApp.newTrigger('processVIHQueue').timeBased().everyMinutes(30).create();
  }finally{lock.releaseLock();}
}
// One range write includes the revision. JSON is authoritative. Label columns are read-only projections.
function save_(sheet,state,rev) {
  const rows = [['Loại','Mã đăng ký','Đoàn / Khách','Ngày','Giờ','Số khách','Trạng thái','Cập nhật',JSON.stringify({rev,settings:state.settings})]];
  const safe = value => value == null ? '' : /^[\s]*[=+@-]/.test(String(value)) ? "'"+value : String(value);
  for(const key of lists) for(const item of state[key]) {
    const timeCol = item.startTime
      ? ((Array.isArray(item.intervals) && item.intervals.length > 1)
          ? item.intervals.map(i => i.startTime + '–' + i.endTime + (i.endTime === '00:00' ? ' (+1)' : '')).join(', ')
          : item.startTime + '–' + item.endTime + (item.endTime === '00:00' ? ' (+1)' : ''))
      : item.type;
    const row = [key,item.reference||item.bookingReference,item.organizationName||item.fullName||item.recipient||item.to,item.visitDate||item.date,timeCol,
      item.visitorCountRaw||item.visitorCount||'',item.deliveryStatus||item.status,item.updatedAt||item.timestamp||item.sentAt].map(safe);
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
  const data={settings:{...settings,...OFFICIAL}};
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
// Owner-only maintenance. Update just the metadata cell, never recreate the workbook.
function migrateVIHTitle(){
  const lock=LockService.getScriptLock();
  lock.waitLock(15000);
  try{
    const sheet=SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('VIH_SHEET')).getSheetByName('Bookings_Readable');
    const cell=sheet.getRange(1,9);
    const meta=JSON.parse(cell.getValue());
    if(!Number.isSafeInteger(meta.rev)||!meta.settings)throw Error('Invalid metadata');
    if(Object.keys(OFFICIAL).every(k=>meta.settings[k]===OFFICIAL[k]))return;
    Object.assign(meta.settings,OFFICIAL);
    meta.rev++;
    cell.setValue(JSON.stringify(meta));
    SpreadsheetApp.flush();
  }finally{lock.releaseLock();}
}
function calendar_(state) {
  const occupied = occupiedHours_(state.bookings,localTime_(Date.now()).slice(0,10));
  const slots = state.slots.filter(s=>!occupied.has(s.id) && (s.status==='closed'||s.id.startsWith('hr_')))
    .map(s=>pick_(s,'id date startTime endTime status'));
  // Project anonymous closures only. Never persist these as manual overrides.
  for (const id of occupied) {
    const hour = Number(id.slice(-2));
    slots.push({id,date:id.slice(3,13),startTime:id.slice(-2)+':00',
      endTime:String((hour+1)%24).padStart(2,'0')+':00',status:'closed',booked:true});
  }
  const visitedOrgs=[];
  const seen=new Set();
  const completed=(state.bookings||[])
    .filter(b=>b && b.status==='completed' && String(b.organizationName||'').trim())
    .sort((a,b)=>String(b.visitDate||'').localeCompare(String(a.visitDate||''))||String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
  for(const b of completed){
    const org=String(b.organizationName).trim();
    const key=org.toLowerCase()+'|'+(b.visitDate||'');
    if(seen.has(key))continue;
    seen.add(key);
    visitedOrgs.push({id:b.id,organizationName:org,visitDate:b.visitDate||''});
  }
  return {
    slots, bookingPolicy:'weekday-exclusive',
    holidays:state.holidays.map(h=>({date:h.date})),
    settings:pick_(state.settings,'exhibitionNameVi exhibitionNameEn contactPerson venueVi venueEn addressVi addressEn contactEmail contactPhone hoursVi hoursEn defaultSlotDuration defaultLanguage'),
    visitedOrgs
  };
}
// Check the proposed schedule as a whole so moves release the old hour and
// two rows in one import cannot claim the same hour. Preserve legacy records.
function validSchedule_(next, prevById) {
  const now = localTime_(Date.now()).slice(0,16);
  const today = now.slice(0,10);
  const taken = new Set();
  const changed = [];
  for (const b of next.bookings) {
    const old = prevById[b.id];
    const ids = bookingHours_(b);
    if (old && old.deletedAt && !b.deletedAt) {
      for (const id of ids) {
        const date = id.slice(3,13);
        if (date < today) continue;
        if (next.holidays.some(h=>h.date===date) ||
            !hoursFor_(date,next.slots).some(s=>s.id===id && s.status==='open')) return false;
      }
    }
    const approving = old && old.status !== 'approved' && b.status === 'approved';
    const moved = !old || b.visitDate!==old.visitDate || b.startTime!==old.startTime || b.endTime!==old.endTime;
    if (moved || approving || JSON.stringify(ids) !== JSON.stringify(bookingHours_(old))) {
      changed.push({b,ids});
    } else {
      for (const id of ids) taken.add(id);
    }
    if (old && b.slotId !== old.slotId && String(b.slotId).startsWith('hr_')) {
      const s=hoursFor_(b.visitDate,next.slots).find(s=>s.id===b.slotId);
      if(!s || s.status!=='open' || next.holidays.some(h=>h.date===s.date) ||
        s.date+'T'+s.startTime<=now || s.startTime!==b.startTime ||
        s.endTime!==b.endTime || s.endDate!==b.endDate || !ids.includes(s.id)) return false;
    }
  }
  for (const {b,ids} of changed) {
    if (['cancelled','rejected','archived'].includes(b.status)) continue;
    if (b.visitDate >= today) {
      const first = b.intervals?.[0] || b;
      if (!ids.length || (first.date || b.visitDate)!==b.visitDate ||
          first.startTime!==b.startTime || first.endTime!==b.endTime) return false;
    }
    for (const id of ids) {
      const date = id.slice(3,13);
      if (date < today) continue;
      if (isWeekend_(date) || taken.has(id)) return false;
      taken.add(id);
    }
  }
  return true;
}
function receipt_(b) {
  const r=pick_(b,'id reference status visitorType visitDate startTime endTime endDate visitorCount visitorCountMin visitorCountMax visitorCountRaw visitorLanguage visitorLanguageRaw updatedAt');
  if(Array.isArray(b.intervals)&&b.intervals.length) r.intervals=b.intervals.map(i=>pick_(i,'date startTime endTime endDate'));
  return r;
}
function register_(q,state) {
  const input=q.input;
  if(!input || typeof q.nonce!=='string' || !/^[a-f0-9-]{36}$/.test(q.nonce) || typeof input.selectedDate!=='string' || !['string','number'].includes(typeof input.visitorCount)) return {error:'invalid'};
  const group=input.visitorType==='group';
  const b={visitorType:input.visitorType,visitorCount:Number(input.visitorCount)};
  for(const key of ['fullName','organizationName','representativeName','email','phone','notes','purpose']) {
    b[key]=String(input[key]||'').trim();
    if(b[key].length>(['notes','purpose'].includes(key)?2000:254)) return {error:'invalid'};
  }
  if(group) b.fullName=b.representativeName;
  else b.organizationName=b.representativeName=b.purpose='';
  b.email=b.email.toLowerCase();
  if(!['individual','group'].includes(b.visitorType)|| !b.fullName || (group && !b.organizationName) ||
    !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(b.email)|| !/^[+\d\s().-]{8,20}$/.test(b.phone) ||
    !/^\d{8,15}$/.test(b.phone.replace(/\D/g,'')) || !Number.isSafeInteger(b.visitorCount)|| b.visitorCount<1) return {error:'invalid'};
  const rawSlotIds=Array.isArray(input.selectedSlotIds)&&input.selectedSlotIds.length
    ? input.selectedSlotIds.map(x=>String(x||'').trim()).filter(Boolean)
    : (input.selectedSlotId?[String(input.selectedSlotId).trim()]:[]);
  const uniqueSlotIds=[...new Set(rawSlotIds)].sort();
  if(!uniqueSlotIds.length || uniqueSlotIds.length>3) return {error:'slot'};
  const fingerprint=Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    JSON.stringify([b,uniqueSlotIds.length===1?uniqueSlotIds[0]:uniqueSlotIds,input.selectedDate,input.visitorLanguage])));
  const old=state.bookings.find(x=>x.nonce===q.nonce);
  if(old) return !old.deletedAt && old.fingerprint===fingerprint ? {booking:receipt_(old)} : {error:'invalid'};
  const daySlots=hoursFor_(input.selectedDate,state.slots);
  const picked=uniqueSlotIds.map(id=>daySlots.find(s=>s.id===id)).filter(Boolean);
  const now=localTime_(Date.now());
  if(picked.length!==uniqueSlotIds.length || state.holidays.some(h=>h.date===input.selectedDate)) return {error:'slot'};
  picked.sort((a,c)=>a.startTime.localeCompare(c.startTime));
  const pickedHours=picked.map(s=>Number(s.startTime.slice(0,2)));
  if(!isValidSlotHours_(pickedHours)) return {error:'slot'};
  // doPost holds the script lock from read_ through save_ and SpreadsheetApp.flush().
  const occupied=occupiedHours_(state.bookings,input.selectedDate);
  for(const s of picked){
    if(occupied.has(s.id) || s.status!=='open' || s.date+'T'+s.startTime<=now.slice(0,16)) return {error:'slot'};
  }
  if(q.legacyRef && (!/^VIH-[0-9]{8}-[0-9]{4,14}$/.test(q.legacyRef) || state.bookings.some(x=>x.reference===q.legacyRef))) return {error:'invalid'};
  const language=q.lang==='en'?'en':'vi';
  const vLangRaw=String(input.visitorLanguage||'').trim().toUpperCase();
  const visitorLanguage=(vLangRaw==='EN'||vLangRaw==='VI')?vLangRaw:language.toUpperCase();
  const first=picked[0], last=picked[picked.length-1];
  const isAdjacent=picked.length===2 && pickedHours[1]-pickedHours[0]===1;
  const intervals=isAdjacent
    ? [{date:first.date,startTime:first.startTime,endTime:last.endTime,endDate:last.endDate,id:Utilities.getUuid()}]
    : picked.map(s=>Object.assign(pick_(s,'date startTime endTime endDate'),{id:Utilities.getUuid()}));
  const makeShortRef = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let tries = 0; tries < 20; tries++) {
      let code = 'VIH-';
      for (let i = 0; i < 6; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
      if (!state.bookings.some(x => x.reference === code)) return code;
    }
    return 'VIH-' + Utilities.getUuid().replace(/-/g, '').slice(0, 6).toUpperCase();
  };
  Object.assign(b,{id:'bk_'+Utilities.getUuid(),nonce:q.nonce,fingerprint,
    reference:q.legacyRef||makeShortRef(),
    status:'pending',sourceType:'online',createdAt:now,updatedAt:now,slotId:first.id,slotIds:picked.map(s=>s.id),visitDate:first.date,
    startTime:intervals[0].startTime,endTime:intervals[0].endTime,endDate:intervals[intervals.length-1].endDate,language,visitorLanguage,
    visitorLanguageRaw:visitorLanguage==='EN'?'English':'Tiếng Việt',visitorCountMin:b.visitorCount,visitorCountMax:b.visitorCount,
    visitorCountRaw:String(b.visitorCount),visitorCountUnknown:false,internalNotes:'',infoSource:'Online Booking Portal',
    coordinatorLead:b.representativeName,intervals});
  state.bookings.unshift(b);
  state.history.push({id:Utilities.getUuid(),bookingId:b.id,fromStatus:null,toStatus:'pending',timestamp:now,actor:b.fullName,note:''});
  return {booking:receipt_(b),created:true,createdBooking:b};
}
function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(Object.assign({ok:!obj.error, unauthorized:obj.error==='auth'},obj))).setMimeType(ContentService.MimeType.JSON);
}
function doGet(e) {
  const p=(e && e.parameter)||{};
  if(p.action==='public_state') return doPost({postData:{contents:'{"action":"calendar"}'}});
  if(p.action==='lookup_booking') return doPost({postData:{contents:JSON.stringify({action:'lookup',reference:p.reference,email:p.email})}});
  return reply_({service:'vih-sync',version:'0.5.1',bookingPolicy:'weekday-exclusive'});
}
function doPost(e) {
  const lock=LockService.getScriptLock();
  try {
    if(e.postData.contents.length>5000000) return reply_({error:'size'});
    const q=JSON.parse(e.postData.contents);
    if(['register','create_booking','lookup','login'].includes(q.action) && e.postData.contents.length>24000)return reply_({error:'size'});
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
    if(!key || key.length<8) return reply_({error:'setup'});
    if(!['calendar','register','lookup','login','logout','admin','save','retry_email'].includes(q.action)) return reply_({error:'invalid'});
    if(q.action==='login'){
      const count=Number(cache.get('bad-login')||0);
      if(count>=15)return reply_({error:'busy'});
      if(q.user!=='admin'||q.key!==key){
        cache.put('bad-login',String(count+1),60);
        return reply_({error:'auth'});
      }
    }
    if(['admin','save','logout','retry_email'].includes(q.action)) {
      if(typeof q.token!=='string'||q.token.length!==72||!cache.get('session-'+q.token)) return reply_({error:'auth'});
      if(q.action==='logout') {cache.remove('session-'+q.token);return reply_({ok:true});}
    }
    if(['lookup','register'].includes(q.action)){
      const value=q.action==='lookup'?q.reference:q.input?.email;
      const digest=Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(value).trim().toLowerCase()));
      const bucket=q.action+digest+Math.floor(Date.now()/60000);
      const n=Number(cache.get(bucket)||0);
      if(n>=30)return reply_({error:'busy'});
      cache.put(bucket,String(n+1),65);
    }
    if(!lock.tryLock(15000)) return reply_({error:'busy'});
    const sheet=SpreadsheetApp.openById(props.getProperty('VIH_SHEET')).getSheetByName('Bookings_Readable');
    const {rev,data}=['login','admin','save'].includes(q.action) ? readAndCleanTrash_(sheet) : read_(sheet);
    switch(q.action) {
      case 'calendar': return reply_(q.rev===rev?{rev}:Object.assign({rev},calendar_(data)));
      case 'register': {
        const result=register_(q,data);
        if(result.created) {
          enqueue_('admin_new_booking',result.createdBooking,data);
          save_(sheet,data,rev+1);
          try {drain_(sheet,data,rev+1,props);} catch (_) { /* Already durable. */ }
        }
        return reply_({booking:result.booking,created:result.created,error:result.error});
      }
      case 'lookup': {
        const b=data.bookings.find(x=>!x.deletedAt && x.sourceType==='online' && x.reference===String(q.reference).trim().toUpperCase() &&
          x.email && x.email===String(q.email).trim().toLowerCase());
        return reply_({booking:b?receipt_(b):null});
      }
      case 'login': {
        const token=Utilities.getUuid()+Utilities.getUuid();
        cache.put('session-'+token,'1',3600);
        return reply_({token,rev,data,emailQuota:safeEmailQuota_(),session:{id:'adm_cloud',name:'Quản trị viên VIH',username:'admin',role:'VIH Administrator'}});
      }
      case 'admin':
        cache.put('revision-'+q.token,String(rev),3600);
        return reply_(q.rev===rev?{rev,emailQuota:safeEmailQuota_()}:{rev,data,emailQuota:safeEmailQuota_()});
      case 'save': {
        if((q.rev===undefined?Number(cache.get('revision-'+q.token)):q.rev)!==rev) return reply_({error:'conflict'});
        const next=q.data;
        if(!Number.isSafeInteger(q.rev) && !cache.get('revision-'+q.token)) return reply_({error:'conflict'});
        if(!next || !next.settings || lists.some(k=>!Array.isArray(next[k]))) return reply_({error:'invalid'});
        const ids=new Set(next.bookings.map(b=>b.id));
        if(ids.size!==next.bookings.length || data.bookings.some(b=>!ids.has(b.id))) return reply_({error:'invalid'});
        // Detect online bookings transitioning strictly Pending -> Approved (never imported records)
        const prevById=Object.create(null);
        data.bookings.forEach(function(b){prevById[b.id]=b;});
        // Retention starts on the server even if an administrator's clock is wrong.
        const trashTime=localTime_(Date.now());
        let reloadTrash=false;
        function stampTrash(item, previous) {
          const stamp=previous || trashTime;
          if (item.deletedAt !== stamp) {
            item.deletedAt=stamp;
            reloadTrash=true;
          }
        }
        for (const b of next.bookings) {
          const old = prevById[b.id];
          if (b.deletedAt && (b.status !== 'archived' || !old ||
              b.statusBeforeTrash !== (old.deletedAt ? old.statusBeforeTrash : old.status))) return reply_({error:'invalid'});
          if (old && old.deletedAt && !b.deletedAt && b.status !== old.statusBeforeTrash) return reply_({error:'invalid'});
          if (b.deletedAt) stampTrash(b,old.deletedAt);
          if (b.removedSlots?.length) {
            const prior=new Map((old?.removedSlots || []).map(s=>[s.key,s.deletedAt]));
            for (const slot of b.removedSlots) stampTrash(slot,prior.get(slot.key));
          }
        }
        // Keep legacy cancellations readable without requiring a retroactive note.
        if (next.bookings.some(b => b.status === 'cancelled' &&
            (!prevById[b.id] || (prevById[b.id].deletedAt ? prevById[b.id].statusBeforeTrash : prevById[b.id].status) !== 'cancelled') &&
            (typeof b.cancellationReason !== 'string' || !b.cancellationReason.trim()))) {
          return reply_({error:'invalid'});
        }
        if (!validSchedule_(next,prevById)) return reply_({error:'slot'});
        const newlyApproved=next.bookings.filter(function(b){
          return b.sourceType==='online' && b.status==='approved' && prevById[b.id] && prevById[b.id].status==='pending';
        });
        next.settings={...data.settings,...next.settings,...OFFICIAL};
        next.emails=data.emails;
        newlyApproved.forEach(b=>enqueue_('customer_booking_approved',b,next));
        let version=rev+1;
        save_(sheet,next,version);
        try {version=drain_(sheet,next,version,props);} catch (_) {return reply_({rev:version,reload:true});}
        cache.put('revision-'+q.token,String(version),3600);
        return reply_({rev:version,emails:next.emails,emailQuota:safeEmailQuota_(),reload:reloadTrash});
      }
      case 'retry_email': {
        const log=data.emails.find(e=>e.id===q.emailId);
        if(!log || !['queued','failed_quota','failed','sent'].includes(log.deliveryStatus) ||
          (log.deliveryStatus==='failed' && !log.retryable)) return reply_({error:'invalid'});
        const version=log.deliveryStatus==='sent'?rev:drain_(sheet,data,rev,props,log.id);
        return reply_({rev:version,data,emailLog:log,emailSent:log.deliveryStatus==='sent',emailQuota:safeEmailQuota_()});
      }
    }
  } catch(err) {return reply_({error:'server'});}
  finally {if(lock.hasLock()) lock.releaseLock();}
}
