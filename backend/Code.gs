/**
 * ============================================================================
 * VIH EXHIBITION BOOKING SYSTEM — SHARED DATABASE BACKEND (Google Apps Script)
 * Version: 0.4.0 | Cost: USD 0 | Private Google Sheets Backend
 *
 * SETUP (3 minutes):
 * 1. Create a PRIVATE Google Sheet (do NOT share publicly).
 * 2. Open Extensions -> Apps Script, replace Code.gs with this entire file, Save.
 * 3. (Recommended) Project Settings -> Script Properties -> add:
 *      ADMIN_USER   (e.g. admin)
 *      ADMIN_PASS   (set a strong password)
 *      TOKEN_SECRET (any long random string)
 * 4. Deploy -> New deployment -> Web app:
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 5. Copy the Web App URL (https://script.google.com/macros/s/.../exec)
 *    and paste it into CLOUD_SYNC_API_URL in index.html (or Admin -> Settings).
 * ============================================================================
 */

var SHEET_NAMES = {
  STATE: "KV_State",
  BOOKINGS: "Bookings_Readable",
  SLOTS: "Slots_Readable"
};

function getConfig_() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty("TOKEN_SECRET");
  if (!secret) {
    secret = Utilities.getUuid() + "-" + Utilities.getUuid();
    props.setProperty("TOKEN_SECRET", secret);
  }
  return {
    adminUser: (props.getProperty("ADMIN_USER") || "admin").trim().toLowerCase(),
    adminPass: props.getProperty("ADMIN_PASS") || "123456",
    tokenSecret: secret
  };
}

function getSpreadsheet_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getOrCreateSheet_(name) {
  var ss = getSpreadsheet_();
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  return sh;
}

function readCollection_(key, fallback) {
  var sh = getOrCreateSheet_(SHEET_NAMES.STATE);
  var lastRow = sh.getLastRow();
  if (lastRow < 1) return fallback;
  var values = sh.getRange(1, 1, lastRow, 2).getValues();
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0]) === key) {
      try {
        return JSON.parse(String(values[i][1] || ""));
      } catch (e) {
        return fallback;
      }
    }
  }
  return fallback;
}

function writeCollection_(key, data) {
  var sh = getOrCreateSheet_(SHEET_NAMES.STATE);
  var json = JSON.stringify(data);
  var lastRow = sh.getLastRow();
  if (lastRow >= 1) {
    var keys = sh.getRange(1, 1, lastRow, 1).getValues();
    for (var i = 0; i < keys.length; i++) {
      if (String(keys[i][0]) === key) {
        sh.getRange(i + 1, 2, 1, 2).setValues([[json, new Date().toISOString()]]);
        return;
      }
    }
  }
  sh.appendRow([key, json, new Date().toISOString()]);
}

/**
 * Mirrors bookings to a human-readable tab in the private Google Sheet for easy staff viewing
 */
function syncReadableBookingsSheet_(bookings) {
  var sh = getOrCreateSheet_(SHEET_NAMES.BOOKINGS);
  sh.clearContents();
  var headers = [
    "Mã hồ sơ", "Nguồn", "Trạng thái", "Stt", "Ngày", "Giờ",
    "Đoàn / đơn vị", "Số lượng", "Ngôn ngữ", "Khu vực",
    "Đầu mối / Người đại diện", "PIC", "Thuyết minh", "Email", "SĐT",
    "Mục đích / Ghi chú", "Ghi chú nội bộ", "Cập nhật lúc"
  ];
  var rows = [headers];
  (bookings || []).forEach(function (b) {
    var ints = (b.intervals && b.intervals.length)
      ? b.intervals.map(function (i) { return i.startTime + "-" + i.endTime; }).join("\n")
      : ((b.startTime || "") + "-" + (b.endTime || ""));
    var countDisplay = b.visitorCountUnknown ? "Chưa rõ" : (b.visitorCountRaw || b.visitorCount || "");
    rows.push([
      b.reference || "",
      b.sourceType || "online",
      b.status || "",
      b.sourceStt || "",
      b.visitDate || "",
      ints,
      b.organizationName || b.fullName || "",
      countDisplay,
      b.visitorLanguageRaw || b.visitorLanguage || "",
      b.visitArea || "",
      b.coordinatorLead || b.representativeName || b.fullName || "",
      b.pic || "",
      b.exhibitionGuide || "",
      b.email || "",
      b.phone || "",
      [b.purpose || "", b.notes || ""].filter(Boolean).join(" | "),
      b.internalNotes || "",
      b.updatedAt || b.createdAt || ""
    ]);
  });
  sh.getRange(1, 1, rows.length, headers.length).setValues(rows);
}

/* ---------------- HMAC Token Auth (Admin Endpoints) ---------------- */
function signToken_(username) {
  var cfg = getConfig_();
  var exp = Date.now() + 12 * 60 * 60 * 1000; // 12 hours
  var payload = username + "|" + exp;
  var sigBytes = Utilities.computeHmacSha256Signature(payload, cfg.tokenSecret);
  var sig = Utilities.base64EncodeWebSafe(sigBytes);
  return Utilities.base64EncodeWebSafe(payload) + "." + sig;
}

function verifyToken_(token) {
  if (!token || typeof token !== "string" || token.indexOf(".") === -1) return null;
  var cfg = getConfig_();
  var parts = token.split(".");
  try {
    var payload = Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString();
    var expectedSig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(payload, cfg.tokenSecret));
    if (parts[1] !== expectedSig) return null;
    var segs = payload.split("|");
    if (Date.now() > Number(segs[1])) return null;
    return segs[0];
  } catch (e) {
    return null;
  }
}

/* ---------------- Sanitized Public State (ZERO Private Leaks) ---------------- */
function buildPublicState_() {
  var settings = readCollection_("settings", null);
  var slots = readCollection_("slots", []);
  var holidays = readCollection_("holidays", []);
  var bookings = readCollection_("bookings", []);

  // Only expose blocked time ranges (date + startTime + endTime) for imported internal schedules — NEVER names/staff/notes!
  var blockedRanges = [];
  bookings.forEach(function (b) {
    if (b.sourceType !== "imported") return;
    if (b.status === "rejected" || b.status === "cancelled" || b.status === "archived") return;
    var ints = (b.intervals && b.intervals.length) ? b.intervals : [{ date: b.visitDate, startTime: b.startTime, endTime: b.endTime, sharedCapacityEnabled: b.sharedCapacityEnabled }];
    ints.forEach(function (intv) {
      if (!intv.sharedCapacityEnabled && !b.sharedCapacityEnabled) {
        blockedRanges.push({ date: intv.date, startTime: intv.startTime, endTime: intv.endTime });
      }
    });
  });

  return {
    ok: true,
    serverTime: new Date().toISOString(),
    settings: settings,
    slots: slots,
    holidays: holidays,
    blockedRanges: blockedRanges
  };
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- HTTP Entrypoints ---------------- */
function doGet(e) {
  var params = (e && e.parameter) || {};
  var action = params.action || "ping";

  if (action === "ping") {
    return jsonResponse_({ ok: true, service: "VIH Exhibition Booking Sync API", version: "0.4.0", serverTime: new Date().toISOString() });
  }

  if (action === "public_state") {
    return jsonResponse_(buildPublicState_());
  }

  if (action === "lookup_booking") {
    var ref = String(params.reference || "").trim().toUpperCase();
    var email = String(params.email || "").trim().toLowerCase();
    if (!ref || !email) return jsonResponse_({ ok: true, booking: null, history: [], emails: [] });
    var bookings = readCollection_("bookings", []);
    var found = null;
    for (var i = 0; i < bookings.length; i++) {
      var b = bookings[i];
      if (b.sourceType !== "imported" && String(b.reference || "").toUpperCase() === ref && String(b.email || "").toLowerCase() === email) {
        found = b;
        break;
      }
    }
    if (!found) return jsonResponse_({ ok: true, booking: null, history: [], emails: [] });
    var history = readCollection_("history", []).filter(function (h) { return h.bookingId === found.id; });
    var emails = readCollection_("emails", []).filter(function (em) { return em.bookingId === found.id; });
    // Strip internal staff notes before returning to public visitor
    var publicCopy = JSON.parse(JSON.stringify(found));
    publicCopy.internalNotes = "";
    publicCopy.pic = "";
    publicCopy.exhibitionGuide = "";
    return jsonResponse_({ ok: true, booking: publicCopy, history: history, emails: emails });
  }

  return jsonResponse_({ ok: false, error: "Unknown GET action: " + action });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return jsonResponse_({ ok: false, error: "Server busy, please retry in a moment." });
  }
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    var body = JSON.parse(raw);
    var action = body.action || "";

    /* 1. Public online registration submission (atomic append) */
    if (action === "create_booking") {
      var booking = body.booking;
      if (!booking || !booking.reference || !booking.visitDate || !booking.email) {
        return jsonResponse_({ ok: false, error: "Invalid booking payload." });
      }
      var bookings = readCollection_("bookings", []);
      // Guard duplicate submission by id or reference
      for (var i = 0; i < bookings.length; i++) {
        if (bookings[i].id === booking.id || bookings[i].reference === booking.reference) {
          return jsonResponse_({ ok: true, duplicate: true, booking: bookings[i] });
        }
      }
      booking.sourceType = "online";
      booking.status = "pending";
      bookings.unshift(booking);
      writeCollection_("bookings", bookings);
      syncReadableBookingsSheet_(bookings);

      if (body.historyEntry) {
        var hist = readCollection_("history", []);
        hist.push(body.historyEntry);
        writeCollection_("history", hist);
      }
      if (body.emailRecord) {
        var emails = readCollection_("emails", []);
        emails.unshift(body.emailRecord);
        writeCollection_("emails", emails);
      }
      return jsonResponse_({ ok: true, booking: booking, serverTime: new Date().toISOString() });
    }

    /* 2. Admin server-side login */
    if (action === "admin_login") {
      var cfg = getConfig_();
      var u = String(body.username || "").trim().toLowerCase();
      var p = String(body.password || "");
      if (u !== cfg.adminUser || p !== cfg.adminPass) {
        return jsonResponse_({ ok: false, error: "Invalid credentials." });
      }
      var token = signToken_(u);
      return jsonResponse_({
        ok: true,
        token: token,
        session: { id: "adm_cloud", name: "Quản trị viên VIH", username: u, email: u, role: "VIH Exhibition Administrator" }
      });
    }

    /* 3. Authenticated admin state pull */
    if (action === "admin_pull") {
      var actor = verifyToken_(body.token);
      if (!actor) return jsonResponse_({ ok: false, unauthorized: true, error: "Unauthorized or expired session." });
      return jsonResponse_({
        ok: true,
        serverTime: new Date().toISOString(),
        data: {
          settings: readCollection_("settings", null),
          slots: readCollection_("slots", []),
          holidays: readCollection_("holidays", []),
          bookings: readCollection_("bookings", []),
          history: readCollection_("history", []),
          emails: readCollection_("emails", []),
          activity_logs: readCollection_("activity_logs", [])
        }
      });
    }

    /* 4. Authenticated admin state push (saves changes & updates readable Google Sheet) */
    if (action === "admin_push") {
      var actorPush = verifyToken_(body.token);
      if (!actorPush) return jsonResponse_({ ok: false, unauthorized: true, error: "Unauthorized or expired session." });
      var d = body.data || {};
      if (d.settings !== undefined) writeCollection_("settings", d.settings);
      if (d.slots !== undefined) writeCollection_("slots", d.slots);
      if (d.holidays !== undefined) writeCollection_("holidays", d.holidays);
      if (d.bookings !== undefined) {
        // Merge in any online bookings created concurrently on another device since admin's last pull
        var existingBookings = readCollection_("bookings", []);
        var incomingIds = {};
        d.bookings.forEach(function (b) { incomingIds[b.id] = true; });
        var merged = d.bookings.slice();
        var clientSyncTime = body.lastPulledAt || "";
        existingBookings.forEach(function (eb) {
          if (!incomingIds[eb.id] && eb.sourceType === "online" && eb.createdAt && clientSyncTime && eb.createdAt > clientSyncTime) {
            merged.unshift(eb);
          }
        });
        writeCollection_("bookings", merged);
        syncReadableBookingsSheet_(merged);
      }
      if (d.history !== undefined) writeCollection_("history", d.history);
      if (d.emails !== undefined) writeCollection_("emails", d.emails);
      if (d.activity_logs !== undefined) writeCollection_("activity_logs", d.activity_logs);
      return jsonResponse_({ ok: true, serverTime: new Date().toISOString() });
    }

    return jsonResponse_({ ok: false, error: "Unknown POST action: " + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
