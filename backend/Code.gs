// VIH booking API (v0.4.3 — Google Sheets Cloud Sync + Automatic MailApp Email Notifications).
// Run setup() once as the owner. Never publish Script Properties.
const lists = ['bookings','slots','holidays','history','activity_logs','emails'];
const VIH_LOGO_URL = 'https://nshaokiet.github.io/vih-exhibition-booking-demo/assets/vih-logo.png';
const VIH_DEFAULT_SITE_URL = 'https://nshaokiet.github.io/vih-exhibition-booking-demo/dangkythamquan.html';
const VIH_DEFAULT_ADMIN_EMAIL = 'nshk1109@gmail.com';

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
  if (!props.getProperty('VIH_ADMIN_NOTIFY_EMAIL')) toSet.VIH_ADMIN_NOTIFY_EMAIL = VIH_DEFAULT_ADMIN_EMAIL;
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

// Workflow 1: NEW BOOKING -> NOTIFY ADMIN
function buildAdminNewBookingEmail_(b, settings, siteUrl) {
  const orgOrVisitor = fmtDisplayName_(b);
  const contactLead = b.visitorType === 'group' ? (b.representativeName || b.coordinatorLead || b.fullName || '—') : (b.fullName || '—');
  const dateStr = fmtDateVN_(b.visitDate);
  const timeStr = (b.startTime || '') + ' – ' + (b.endTime || '');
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
  const htmlBody = '<!DOCTYPE html><html><body style="margin:0;padding:0;background:#F4F7FA;font-family:Arial,Helvetica,sans-serif;color:#0F172A;">'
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
    + '<a href="' + escHtml_(adminUrl) + '" style="display:inline-block;background:#F06020;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:13px 26px;border-radius:8px;letter-spacing:0.3px;">XEM VÀ PHÊ DUYỆT ĐĂNG KÝ</a>'
    + '</td></tr></table>'
    + '</td></tr>'
    + '<tr><td style="background:#F8FAFC;padding:16px 24px;border-top:1px solid #E5ECF3;font-size:12px;color:#64748B;line-height:1.6;">'
    + '<strong style="color:#003875;">TRUNG TÂM ĐỔI MỚI SÁNG TẠO ĐHQG-HCM</strong> — VNUHCM Innovation Hub (VIH)<br/>'
    + escHtml_(s.addressVi || 'Khu Đô thị ĐHQG-HCM, Phường Linh Xuân, TP. Hồ Chí Minh')
    + (s.contactPhone || s.contactEmail ? '<br/>' + escHtml_([s.contactPerson, s.contactPhone, s.contactEmail].filter(Boolean).join(' • ')) : '')
    + '</td></tr></table></td></tr></table></body></html>';

  return { subject: subject, plainBody: plainBody, htmlBody: htmlBody };
}

// Workflow 2: BOOKING APPROVED (Pending -> Approved) -> NOTIFY CUSTOMER
function buildCustomerApprovedEmail_(b, settings, siteUrl) {
  const isEn = String(b.language || 'vi').toLowerCase() === 'en';
  const orgOrVisitor = fmtDisplayName_(b);
  const dateStr = fmtDateVN_(b.visitDate);
  const timeStr = (b.startTime || '') + ' – ' + (b.endTime || '');
  const countStr = b.visitorCountUnknown
    ? (isEn ? 'To be confirmed' : 'Chưa rõ')
    : (String(b.visitorCountRaw || b.visitorCount || 1) + (isEn ? ' visitor(s)' : ' khách'));
  const langStr = fmtLangLabel_(b, isEn);
  const locationStr = fmtVerifiedLocation_(settings, isEn);
  const lookupUrl = String(siteUrl || VIH_DEFAULT_SITE_URL).replace(/#.*$/, '') + '?ref=' + encodeURIComponent(b.reference) + '#lookup';

  const subject = isEn
    ? '[VIH] Exhibition Visit Registration Confirmed – ' + b.reference
    : '[VIH] Xác nhận đăng ký tham quan triển lãm – ' + b.reference;

  const plainBody = isEn ? [
    'EXHIBITION VISIT REGISTRATION CONFIRMATION',
    '',
    'Dear Visitor / Organization,',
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
    'Kính gửi Quý khách / Quý đơn vị,',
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
  const htmlBody = '<!DOCTYPE html><html><body style="margin:0;padding:0;background:#F4F7FA;font-family:Arial,Helvetica,sans-serif;color:#0F172A;">'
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
    + '<p style="margin:0 0 12px;font-size:14px;line-height:1.6;">' + (isEn ? 'Dear Visitor / Organization,' : 'Kính gửi Quý khách / Quý đơn vị,') + '</p>'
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
    + '<a href="' + escHtml_(lookupUrl) + '" style="display:inline-block;background:#F06020;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:13px 26px;border-radius:8px;letter-spacing:0.3px;">TRA CỨU ĐĂNG KÝ / VIEW BOOKING</a>'
    + '</td></tr></table>'
    + '</td></tr>'
    + '<tr><td style="background:#F8FAFC;padding:16px 24px;border-top:1px solid #E5ECF3;font-size:12px;color:#64748B;line-height:1.6;">'
    + '<strong style="color:#003875;">TRUNG TÂM ĐỔI MỚI SÁNG TẠO ĐHQG-HCM</strong><br/>'
    + '<strong>VNUHCM Innovation Hub (VIH)</strong><br/>'
    + escHtml_(isEn ? (s.addressEn || 'VNU-HCM Urban Area, Linh Xuan Ward, Ho Chi Minh City') : (s.addressVi || 'Khu Đô thị ĐHQG-HCM, Phường Linh Xuân, TP. Hồ Chí Minh'))
    + (s.contactPhone || s.contactEmail ? '<br/>' + escHtml_([s.contactPerson, s.contactPhone, s.contactEmail].filter(Boolean).join(' • ')) : '')
    + '</td></tr></table></td></tr></table></body></html>';

  return { subject: subject, plainBody: plainBody, htmlBody: htmlBody };
}

// Idempotent, quota-aware MailApp dispatcher. Never throws — preserves booking even on MailApp error.
function sendEmailOnce_(emailType, booking, state, props) {
  if (!booking || booking.sourceType !== 'online') return { ok: true, skipped: true };
  if (!Array.isArray(state.emails)) state.emails = [];
  const dedupKey = emailType + ':' + booking.id;
  const alreadySent = state.emails.find(function (e) {
    return e && e.dedupKey === dedupKey && e.deliveryStatus === 'sent';
  });
  if (alreadySent) return { ok: true, duplicateSkipped: true, log: alreadySent };

  ensureEmailProperties_(props);
  const siteUrl = props.getProperty('VIH_PUBLIC_SITE_URL') || VIH_DEFAULT_SITE_URL;
  const adminEmail = String(props.getProperty('VIH_ADMIN_NOTIFY_EMAIL') || '').trim().toLowerCase();
  const recipient = emailType === 'admin_new_booking' ? adminEmail : String(booking.email || '').trim().toLowerCase();
  const rendered = emailType === 'admin_new_booking'
    ? buildAdminNewBookingEmail_(booking, state.settings, siteUrl)
    : buildCustomerApprovedEmail_(booking, state.settings, siteUrl);

  const now = localTime_(Date.now());
  const log = {
    id: 'eml_' + Utilities.getUuid(),
    bookingId: booking.id,
    bookingReference: booking.reference,
    reference: booking.reference,
    templateType: emailType,
    type: emailType,
    to: recipient,
    recipient: recipient,
    recipientName: emailType === 'admin_new_booking' ? 'VIH Administrator' : fmtDisplayName_(booking),
    language: emailType === 'admin_new_booking' ? 'vi' : (String(booking.language || 'vi').toLowerCase() === 'en' ? 'en' : 'vi'),
    subject: rendered.subject,
    body: rendered.plainBody,
    sentAt: now,
    timestamp: now,
    updatedAt: now,
    status: 'failed',
    deliveryStatus: 'failed',
    error: '',
    dedupKey: dedupKey
  };

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(recipient)) {
    log.error = 'Invalid or missing recipient email address.';
    state.emails.unshift(log);
    return { ok: false, log: log };
  }

  try {
    if (typeof MailApp === 'undefined') {
      throw new Error('MailApp service unavailable in current runtime.');
    }
    const quota = MailApp.getRemainingDailyQuota();
    if (quota < 1) {
      log.status = 'failed_quota';
      log.deliveryStatus = 'failed_quota';
      log.error = 'Google Apps Script MailApp daily quota exceeded (remaining: 0).';
      state.emails.unshift(log);
      return { ok: false, log: log };
    }
    MailApp.sendEmail({
      to: recipient,
      subject: rendered.subject,
      body: rendered.plainBody,
      htmlBody: rendered.htmlBody,
      name: 'VNUHCM Innovation Hub (VIH)'
    });
    log.status = 'sent';
    log.deliveryStatus = 'sent';
    log.error = '';
    state.emails.unshift(log);
    return { ok: true, sent: true, log: log };
  } catch (err) {
    log.status = 'failed';
    log.deliveryStatus = 'failed';
    log.error = String(err && err.message ? err.message : err);
    state.emails.unshift(log);
    return { ok: false, log: log };
  }
}

// One range write includes the revision. JSON is authoritative. Label columns are read-only projections.
function save_(sheet,state,rev) {
  const rows = [['Loại','Mã đăng ký','Đoàn / Khách','Ngày','Giờ','Số khách','Trạng thái','Cập nhật',JSON.stringify({rev,settings:state.settings})]];
  const safe = value => value == null ? '' : /^[\s]*[=+@-]/.test(String(value)) ? "'"+value : String(value);
  for(const key of lists) for(const item of state[key]) {
    const row = [key,item.reference||item.bookingReference,item.organizationName||item.fullName||item.recipient||item.to,item.visitDate||item.date,item.startTime||item.type,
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
  return pick_(b,'id reference status visitorType visitDate startTime endTime visitorCount visitorCountMin visitorCountMax visitorCountRaw visitorLanguage visitorLanguageRaw updatedAt');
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
  const vLangRaw=String(input.visitorLanguage||'').trim().toUpperCase();
  const visitorLanguage=(vLangRaw==='EN'||vLangRaw==='VI')?vLangRaw:language.toUpperCase();
  const interval=pick_(slot,'date startTime endTime');
  Object.assign(b,{id:'bk_'+Utilities.getUuid(),nonce:q.nonce,fingerprint,
    reference:q.legacyRef||'VIH-'+slot.date.replace(/-/g,'')+'-'+Utilities.getUuid().replace(/-/g,'').slice(0,20).toUpperCase(),
    status:'pending',sourceType:'online',createdAt:now,updatedAt:now,slotId:slot.id,visitDate:slot.date,
    startTime:slot.startTime,endTime:slot.endTime,language,visitorLanguage,
    visitorLanguageRaw:visitorLanguage==='EN'?'English':'Tiếng Việt',visitorCountMin:b.visitorCount,visitorCountMax:b.visitorCount,
    visitorCountRaw:String(b.visitorCount),visitorCountUnknown:false,internalNotes:'',infoSource:'Online Booking Portal',
    coordinatorLead:b.representativeName,intervals:[Object.assign(interval,{id:Utilities.getUuid(),sharedCapacityEnabled:true})]});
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
  return reply_({service:'vih-sync',version:'0.4.3'});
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
    if(!['calendar','register','lookup','login','logout','admin','save','retry_email'].includes(q.action)) return reply_({error:'invalid'});
    if(q.action==='login' && (q.user!=='admin'||q.key!==key)) return reply_({error:'auth'});
    if(['admin','save','logout','retry_email'].includes(q.action)) {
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
        if(result.created) {
          // 1. Save booking to Google Sheets FIRST (preserve booking even if MailApp fails)
          save_(sheet,data,rev+1);
          // 2. Workflow 1: Notify Admin ONLY after booking is saved (no customer email yet)
          sendEmailOnce_('admin_new_booking', result.createdBooking, data, props);
          save_(sheet,data,rev+1);
        }
        return reply_({booking:result.booking,created:result.created,error:result.error});
      }
      case 'lookup': {
        const b=data.bookings.find(x=>x.sourceType==='online' && x.reference===String(q.reference).trim().toUpperCase() &&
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
        if(!next || !next.settings || lists.some(k=>!Array.isArray(next[k]))) return reply_({error:'invalid'});
        const ids=new Set(next.bookings.map(b=>b.id));
        if(ids.size!==next.bookings.length || data.bookings.some(b=>!ids.has(b.id))) return reply_({error:'invalid'});
        // Detect online bookings transitioning strictly Pending -> Approved (never imported records)
        const prevById={};
        data.bookings.forEach(function(b){prevById[b.id]=b;});
        const newlyApproved=next.bookings.filter(function(b){
          return b.sourceType==='online' && b.status==='approved' && prevById[b.id] && prevById[b.id].status==='pending';
        });
        // Preserve existing backend email logs even if client submitted stale emails list
        const existingEmailIds=new Set(next.emails.map(function(e){return e.id;}));
        data.emails.forEach(function(e){if(!existingEmailIds.has(e.id)) next.emails.push(e);});
        // 1. Persist approval first
        save_(sheet,next,rev+1);
        // 2. Workflow 2: Send Customer Confirmation email for each newly approved online booking
        let emailLogged=false;
        newlyApproved.forEach(function(b){
          const res=sendEmailOnce_('customer_booking_approved', b, next, props);
          if(res && res.log && !res.duplicateSkipped) emailLogged=true;
        });
        if(emailLogged) save_(sheet,next,rev+1);
        cache.put('revision-'+q.token,String(rev+1),3600);
        return reply_({rev:rev+1,emails:next.emails,emailQuota:safeEmailQuota_()});
      }
      case 'retry_email': {
        const targetId=String(q.emailId||'');
        const log=data.emails.find(function(e){return e && e.id===targetId;});
        if(!log) return reply_({error:'invalid'});
        const emailType=log.type||log.templateType;
        if(emailType!=='admin_new_booking' && emailType!=='customer_booking_approved') return reply_({error:'invalid'});
        const booking=data.bookings.find(function(b){return b.id===log.bookingId;});
        if(!booking || booking.sourceType!=='online') return reply_({error:'invalid'});
        const res=sendEmailOnce_(emailType, booking, data, props);
        save_(sheet,data,rev+1);
        cache.put('revision-'+q.token,String(rev+1),3600);
        return reply_({rev:rev+1,data,emailLog:res.log,emailSent:Boolean(res.sent||res.duplicateSkipped),emailQuota:safeEmailQuota_()});
      }
    }
  } catch(err) {return reply_({error:'server'});}
  finally {if(lock.hasLock()) lock.releaseLock();}
}
