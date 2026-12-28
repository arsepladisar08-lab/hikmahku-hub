/**
 * ============================================================================
 * HIKMAHKU HUB — HEADLESS APPS SCRIPT API ENGINE (code.gs)
 * KB_VERSION: 2.1.0 | SCHEMA_VERSION: 1.0.0 | ACCESS_PROFILE: P4 (internal-only)
 * Transport: HTTP POST text/plain;charset=utf-8 (doPost) & public-only doGet
 * ============================================================================
 */

/* ============================================================================
 * 1. ENVELOPE, FORMATTER & ROUTER (doPost / doGet)
 * ============================================================================ */

function formatIsoOffset_(dateObj) {
  var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
  return Utilities.formatDate(dateObj || new Date(), tz, "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function sanitizeForClient_(val) {
  if (val === null || val === undefined) return val;
  if (val instanceof Date) return formatIsoOffset_(val);
  if (Array.isArray(val)) {
    return val.map(function(item) {
      return sanitizeForClient_(item);
    });
  }
  if (typeof val === 'object') {
    var out = {};
    var keys = Object.keys(val);
    for (var i = 0; i < keys.length; i++) {
      out[keys[i]] = sanitizeForClient_(val[keys[i]]);
    }
    return out;
  }
  return val;
}

function createResponse_(status, data, message, code, extraMeta) {
  var safeStatus = status === 'success' ? 'success' : 'error';
  var meta = {
    schemaVersion: SCHEMA_VERSION,
    timestamp: formatIsoOffset_(new Date())
  };
  if (extraMeta && typeof extraMeta === 'object') {
    var keys = Object.keys(extraMeta);
    for (var i = 0; i < keys.length; i++) {
      meta[keys[i]] = extraMeta[keys[i]];
    }
  }
  return {
    status: safeStatus,
    data: sanitizeForClient_(data === undefined ? null : data),
    message: String(message || ''),
    code: String(code || (safeStatus === 'success' ? 'OK' : 'INTERNAL_ERROR')),
    meta: meta
  };
}

function sendJsonOutput_(envelope) {
  return ContentService.createTextOutput(JSON.stringify(envelope))
    .setMimeType(ContentService.MimeType.JSON);
}

function getActionRegistry_() {
  return {
    'auth.login':          { method: 'POST', minRole: 'PUBLIC', requireIdem: false, rateLimited: true,  handler: handleAuthLogin_ },
    'auth.google':         { method: 'POST', minRole: 'PUBLIC', requireIdem: false, rateLimited: true,  handler: handleAuthGoogle_ },
    'auth.confirmAlternateEmail': { method: 'POST', minRole: 'PUBLIC', requireIdem: false, rateLimited: true, handler: handleAuthConfirmAlternateEmail_ },
    'auth.logout':         { method: 'POST', minRole: 'MEMBER', requireIdem: false, rateLimited: false, handler: handleAuthLogout_ },
    'auth.me':             { method: 'POST', minRole: 'MEMBER', requireIdem: false, rateLimited: false, handler: handleAuthMe_ },
    'auth.verifyPin':      { method: 'POST', minRole: 'LEAD',   requireIdem: false, rateLimited: true,  handler: handleAuthVerifyPin_ },
    'auth.setCredentials': { method: 'POST', minRole: 'ADMIN',  requireIdem: true,  rateLimited: true,  handler: handleAuthSetCredentials_ },

    'projects.list':       { method: 'POST', minRole: 'MEMBER', requireIdem: false, rateLimited: false, handler: handleProjectsList_ },
    'projects.get':        { method: 'POST', minRole: 'MEMBER', requireIdem: false, rateLimited: false, handler: handleProjectsGet_ },
    'projects.create':     { method: 'POST', minRole: 'LEAD',   requireIdem: true,  rateLimited: false, handler: handleProjectsCreate_ },
    'projects.update':     { method: 'POST', minRole: 'LEAD',   requireIdem: true,  rateLimited: false, handler: handleProjectsUpdate_ },
    'projects.delete':     { method: 'POST', minRole: 'ADMIN',  requireIdem: true,  rateLimited: false, handler: handleProjectsDelete_ },

    'tasks.list':          { method: 'POST', minRole: 'MEMBER', requireIdem: false, rateLimited: false, handler: handleTasksList_ },
    'tasks.get':           { method: 'POST', minRole: 'MEMBER', requireIdem: false, rateLimited: false, handler: handleTasksGet_ },
    'tasks.create':        { method: 'POST', minRole: 'MEMBER', requireIdem: true,  rateLimited: false, handler: handleTasksCreate_ },
    'tasks.update':        { method: 'POST', minRole: 'MEMBER', requireIdem: true,  rateLimited: false, handler: handleTasksUpdate_ },
    'tasks.moveStatus':    { method: 'POST', minRole: 'MEMBER', requireIdem: true,  rateLimited: false, handler: handleTasksMoveStatus_ },
    'tasks.delete':        { method: 'POST', minRole: 'LEAD',   requireIdem: true,  rateLimited: false, handler: handleTasksDelete_ },

    'docs.list':           { method: 'POST', minRole: 'MEMBER', requireIdem: false, rateLimited: false, handler: handleDocsList_ },
    'docs.get':            { method: 'POST', minRole: 'MEMBER', requireIdem: false, rateLimited: false, handler: handleDocsGet_ },
    'docs.create':         { method: 'POST', minRole: 'MEMBER', requireIdem: true,  rateLimited: false, handler: handleDocsCreate_ },
    'docs.update':         { method: 'POST', minRole: 'MEMBER', requireIdem: true,  rateLimited: false, handler: handleDocsUpdate_ },
    'docs.delete':         { method: 'POST', minRole: 'LEAD',   requireIdem: true,  rateLimited: false, handler: handleDocsDelete_ },

    'activity.list':       { method: 'POST', minRole: 'MEMBER', requireIdem: false, rateLimited: false, handler: handleActivityList_ },
    'comments.create':     { method: 'POST', minRole: 'MEMBER', requireIdem: true,  rateLimited: true,  handler: handleCommentsCreate_ },

    'file.ticket':         { method: 'POST', minRole: 'MEMBER', requireIdem: false, rateLimited: true,  handler: handleFileTicket_ },
    'file.upload':         { method: 'POST', minRole: 'MEMBER', requireIdem: true,  rateLimited: true,  handler: handleFileUpload_ },
    'file.replace':        { method: 'POST', minRole: 'MEMBER', requireIdem: true,  rateLimited: true,  handler: handleFileReplace_ },
    'file.delete':         { method: 'POST', minRole: 'LEAD',   requireIdem: true,  rateLimited: false, handler: handleFileDelete_ },

    'team.list':           { method: 'POST', minRole: 'MEMBER', requireIdem: false, rateLimited: false, handler: handleTeamList_ },
    'team.upsert':         { method: 'POST', minRole: 'ADMIN',  requireIdem: true,  rateLimited: false, handler: handleTeamUpsert_ },
    'profile.update':      { method: 'POST', minRole: 'MEMBER', requireIdem: false, rateLimited: false, handler: handleProfileUpdate_ },
    'admin.diagnostics':   { method: 'POST', minRole: 'ADMIN',  requireIdem: false, rateLimited: false, handler: handleAdminDiagnostics_ },
    'admin.purgeSeed':     { method: 'POST', minRole: 'ADMIN',  requireIdem: true,  rateLimited: false, handler: handleAdminPurgeSeed_ },
    'admin.syncSupabase':  { method: 'POST', minRole: 'ADMIN',  requireIdem: false, rateLimited: true,  handler: handleAdminSyncSupabase_ }
  };
}

function dispatchRequest_(httpMethod, rawReq) {
  if (!rawReq || typeof rawReq !== 'object') {
    return createResponse_('error', null, 'Payload JSON request tidak valid.', 'VALIDATION_ERROR');
  }

  var action = String(rawReq.action || '').trim();
  var version = Number(rawReq.v || 1);
  if (!action) {
    return createResponse_('error', null, 'Parameter action wajib diisi.', 'VALIDATION_ERROR');
  }
  if (version !== 1) {
    return createResponse_('error', null, 'Versi protokol v=' + version + ' tidak didukung.', 'VALIDATION_ERROR');
  }

  // Keamanan: doGet() khusus baca publik tanpa auth; P4 tidak membuka aksi data publik
  if (httpMethod === 'GET') {
    if (rawReq.auth) {
      return createResponse_('error', null, 'Token sesi dilarang dikirim melalui query GET.', 'FORBIDDEN');
    }
    return createResponse_(
      'error',
      { accessProfile: ACCESS_PROFILE, app: APP_NAME },
      'Aplikasi Hikmahku Hub berprofil P4 (internal-only). Gunakan HTTP POST text/plain dengan sesi terotentikasi.',
      'FORBIDDEN'
    );
  }

  var registry = getActionRegistry_();
  var route = registry[action];
  if (!route) {
    return createResponse_('error', null, 'Action tidak terdaftar: ' + action, 'NOT_FOUND');
  }

  var req = {
    action: action,
    v: version,
    auth: rawReq.auth ? String(rawReq.auth) : null,
    idem: rawReq.idem ? String(rawReq.idem).trim() : null,
    payload: rawReq.payload && typeof rawReq.payload === 'object' ? rawReq.payload : {},
    session: null
  };

  if (route.minRole !== 'PUBLIC') {
    var verified = verifySessionToken_(req.auth);
    if (!verified.valid) {
      return createResponse_('error', null, verified.message || 'Sesi tidak valid atau telah berakhir.', 'FORBIDDEN', {
        sessionExpired: Boolean(verified.expired)
      });
    }
    var userWeight = ENUMS.ROLE_WEIGHTS[verified.session.role] || 0;
    var reqWeight = ENUMS.ROLE_WEIGHTS[route.minRole] || 99;
    if (userWeight < reqWeight) {
      return createResponse_('error', null, 'Peran ' + verified.session.role + ' tidak memiliki izin untuk aksi ' + action + '.', 'FORBIDDEN');
    }
    req.session = verified.session;
  }

  if (route.requireIdem) {
    if (!req.idem || req.idem.length < 8) {
      return createResponse_('error', null, 'Kunci idempotensi (idem) minimal 8 karakter wajib disertakan untuk ' + action + '.', 'VALIDATION_ERROR');
    }
    var cached = getIdempotentResponse_(action, req.idem);
    if (cached) {
      cached.meta = cached.meta || {};
      cached.meta.idempotentReplay = true;
      return cached;
    }
  }

  return route.handler(req);
}

function doPost(e) {
  try {
    var bodyText = e && e.postData && e.postData.contents ? e.postData.contents : '';
    if (!bodyText) {
      return sendJsonOutput_(createResponse_('error', null, 'Body POST kosong.', 'VALIDATION_ERROR'));
    }
    var parsed;
    try {
      parsed = JSON.parse(bodyText);
    } catch (parseErr) {
      return sendJsonOutput_(createResponse_('error', null, 'Format JSON body tidak valid.', 'VALIDATION_ERROR'));
    }
    return sendJsonOutput_(dispatchRequest_('POST', parsed));
  } catch (err) {
    console.error('doPost uncaught error:', err && err.stack ? err.stack : err);
    return sendJsonOutput_(createResponse_('error', null, 'Terjadi kesalahan internal pada server.', 'INTERNAL_ERROR'));
  }
}

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    if (params.auth) {
      return sendJsonOutput_(createResponse_('error', null, 'Parameter auth dilarang pada HTTP GET.', 'FORBIDDEN'));
    }
    if (!params.action || params.action === 'system.ping') {
      return sendJsonOutput_(createResponse_(
        'success',
        {
          app: APP_NAME,
          kbVersion: KB_VERSION,
          schemaVersion: SCHEMA_VERSION,
          accessProfile: ACCESS_PROFILE,
          mode: 'headless-api'
        },
        'Endpoint Hikmahku Hub aktif (P4 internal-only; gunakan POST text/plain untuk akses data).',
        'OK'
      ));
    }
    var payloadObj = {};
    if (params.payload) {
      try {
        payloadObj = JSON.parse(params.payload);
      } catch (err) {
        return sendJsonOutput_(createResponse_('error', null, 'Parameter payload GET bukan JSON valid.', 'VALIDATION_ERROR'));
      }
    }
    return sendJsonOutput_(dispatchRequest_('GET', {
      action: params.action,
      v: params.v ? Number(params.v) : 1,
      auth: null,
      idem: null,
      payload: payloadObj
    }));
  } catch (err) {
    console.error('doGet uncaught error:', err && err.stack ? err.stack : err);
    return sendJsonOutput_(createResponse_('error', null, 'Terjadi kesalahan internal pada server.', 'INTERNAL_ERROR'));
  }
}

/* ============================================================================
 * 2. KRIPTOGRAFI, CHUNKED CACHE, RATE LIMIT & OTENTIKASI (P4 + GOOGLE + PIN)
 * ============================================================================ */

function base64UrlEncodeBytes_(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function base64UrlEncodeString_(str) {
  return base64UrlEncodeBytes_(Utilities.newBlob(String(str), 'text/plain').getBytes());
}

function base64UrlDecodeToString_(b64Url) {
  var padded = String(b64Url || '').replace(/-/g, '+').replace(/_/g, '/');
  while (padded.length % 4 !== 0) {
    padded += '=';
  }
  var bytes = Utilities.base64Decode(padded);
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}

function constantTimeEqual_(a, b) {
  var sA = String(a || '');
  var sB = String(b || '');
  var diff = sA.length ^ sB.length;
  var len = Math.max(sA.length, sB.length);
  for (var i = 0; i < len; i++) {
    var cA = i < sA.length ? sA.charCodeAt(i) : 0;
    var cB = i < sB.length ? sB.charCodeAt(i) : 0;
    diff |= (cA ^ cB);
  }
  return diff === 0;
}

function computeIteratedHash_(secret, salt, pepper, iterations) {
  var rounds = Math.max(1000, Number(iterations || DEFAULT_PASSPHRASE_ITERATIONS));
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + ':' + secret + ':' + pepper
  );
  for (var i = 1; i < rounds; i++) {
    digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, digest);
  }
  return base64UrlEncodeBytes_(digest);
}

function computeHmacSignature_(dataStr, secretStr) {
  var sigBytes = Utilities.computeHmacSha256Signature(String(dataStr), String(secretStr));
  return base64UrlEncodeBytes_(sigBytes);
}

function cachePutChunked_(key, jsonStr, ttlSeconds) {
  var cache = CacheService.getScriptCache();
  var chunkSize = 85000;
  var ttl = Math.min(21600, Math.max(60, Number(ttlSeconds || 600)));
  if (jsonStr.length <= chunkSize) {
    cache.put(key, jsonStr, ttl);
    return;
  }
  var parts = Math.ceil(jsonStr.length / chunkSize);
  var batch = {};
  batch[key] = JSON.stringify({ __chunked: true, parts: parts });
  for (var i = 0; i < parts; i++) {
    batch[key + ':p' + i] = jsonStr.slice(i * chunkSize, (i + 1) * chunkSize);
  }
  cache.putAll(batch, ttl);
}

function cacheGetChunked_(key) {
  var cache = CacheService.getScriptCache();
  var raw = cache.get(key);
  if (!raw) return null;
  if (raw.indexOf('{"__chunked":true') === 0) {
    var meta = JSON.parse(raw);
    var keys = [];
    for (var i = 0; i < meta.parts; i++) {
      keys.push(key + ':p' + i);
    }
    var map = cache.getAll(keys);
    var joined = '';
    for (var j = 0; j < keys.length; j++) {
      if (!map[keys[j]]) return null;
      joined += map[keys[j]];
    }
    return joined;
  }
  return raw;
}

function checkRateLimitWindow_(bucketKey, maxHits, windowSeconds) {
  var cache = CacheService.getScriptCache();
  var raw = cache.get(bucketKey);
  var nowSec = Math.floor(Date.now() / 1000);
  var state = raw ? JSON.parse(raw) : { count: 0, resetAt: nowSec + windowSeconds };
  if (nowSec >= state.resetAt) {
    state = { count: 0, resetAt: nowSec + windowSeconds };
  }
  if (state.count >= maxHits) {
    return { allowed: false, retryAfterSeconds: Math.max(1, state.resetAt - nowSec) };
  }
  state.count += 1;
  cache.put(bucketKey, JSON.stringify(state), Math.max(10, state.resetAt - nowSec));
  return { allowed: true, retryAfterSeconds: 0 };
}

function checkAuthRateLimit_(accountKey) {
  var cache = CacheService.getScriptCache();
  var nowSec = Math.floor(Date.now() / 1000);
  var acctLockRaw = cache.get('rl:lock:' + accountKey);
  if (acctLockRaw) {
    var unlockAt = Number(acctLockRaw);
    if (nowSec < unlockAt) {
      return { blocked: true, retryAfterSeconds: unlockAt - nowSec };
    }
  }
  var globalRaw = cache.get('rl:fail:global');
  if (globalRaw) {
    var g = JSON.parse(globalRaw);
    if (nowSec < g.resetAt && g.count >= 30) {
      return { blocked: true, retryAfterSeconds: g.resetAt - nowSec };
    }
  }
  return { blocked: false, accountKey: accountKey };
}

function recordAuthFailure_(accountKey) {
  var cache = CacheService.getScriptCache();
  var nowSec = Math.floor(Date.now() / 1000);

  var acctKey = 'rl:fail:' + accountKey;
  var acctCount = Number(cache.get(acctKey) || '0') + 1;
  if (acctCount >= 5) {
    cache.put('rl:lock:' + accountKey, String(nowSec + 900), 900);
    cache.remove(acctKey);
  } else {
    cache.put(acctKey, String(acctCount), 900);
  }

  var gRaw = cache.get('rl:fail:global');
  var g = gRaw ? JSON.parse(gRaw) : { count: 0, resetAt: nowSec + 600 };
  if (nowSec >= g.resetAt) {
    g = { count: 0, resetAt: nowSec + 600 };
  }
  g.count += 1;
  cache.put('rl:fail:global', JSON.stringify(g), Math.max(10, g.resetAt - nowSec));
}

function clearAuthFailures_(accountKey) {
  var cache = CacheService.getScriptCache();
  cache.remove('rl:fail:' + accountKey);
  cache.remove('rl:lock:' + accountKey);
}

function issueSessionToken_(email, fullName, role) {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('AUTH_HMAC_SECRET');
  if (!secret) {
    throw new Error('AUTH_HMAC_SECRET belum diinisialisasi. Jalankan setupAppEnvironment().');
  }
  var nowSec = Math.floor(Date.now() / 1000);
  var configuredTtl = (typeof DEFAULT_SESSION_TTL_SECONDS !== 'undefined') ? Number(DEFAULT_SESSION_TTL_SECONDS || 0) : 0;
  var persistentTtl = Math.max(configuredTtl, 30 * 24 * 60 * 60); // Minimal 30 hari agar sesi tetap aktif di perangkat yang sama
  var payload = {
    sub: email,
    email: email,
    name: fullName || email,
    role: role,
    iat: nowSec,
    exp: nowSec + persistentTtl,
    jti: Utilities.getUuid()
  };
  var encodedPayload = base64UrlEncodeString_(JSON.stringify(payload));
  var sig = computeHmacSignature_(encodedPayload, secret);
  return {
    token: encodedPayload + '.' + sig,
    session: payload
  };
}

function verifySessionToken_(tokenStr) {
  if (!tokenStr || typeof tokenStr !== 'string') {
    return { valid: false, message: 'Token sesi wajib disertakan.' };
  }
  var parts = tokenStr.split('.');
  if (parts.length !== 2) {
    return { valid: false, message: 'Format token sesi tidak valid.' };
  }
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('AUTH_HMAC_SECRET');
  if (!secret) {
    return { valid: false, message: 'Konfigurasi otentikasi server belum lengkap.' };
  }
  var expectedSig = computeHmacSignature_(parts[0], secret);
  if (!constantTimeEqual_(parts[1], expectedSig)) {
    return { valid: false, message: 'Tanda tangan token sesi tidak valid.' };
  }
  var payload;
  try {
    payload = JSON.parse(base64UrlDecodeToString_(parts[0]));
  } catch (err) {
    return { valid: false, message: 'Payload token sesi rusak.' };
  }
  var nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || nowSec >= Number(payload.exp)) {
    return { valid: false, expired: true, message: 'Sesi Anda telah kedaluwarsa. Silakan masuk kembali.' };
  }
  if (payload.jti && CacheService.getScriptCache().get('revoked:' + payload.jti)) {
    return { valid: false, expired: true, message: 'Sesi telah dicabut. Silakan masuk kembali.' };
  }
  return { valid: true, session: payload };
}

function findActiveAllowlistMember_(email) {
  var norm = String(email || '').trim().toLowerCase();
  if (!norm) return null;
  var rows = readSheetObjects_('ALLOWLIST');
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].status || '').toUpperCase() !== 'ACTIVE') continue;
    var primary = String(rows[i].email || '').trim().toLowerCase();
    var alts = String(rows[i].alt_emails || '').split(',').map(function(s) { return s.trim().toLowerCase(); });
    if (primary === norm || alts.indexOf(norm) !== -1) {
      return rows[i];
    }
  }
  return null;
}

function handleAuthLogin_(req) {
  var email = String(req.payload.email || '').trim().toLowerCase();
  var passphrase = String(req.payload.passphrase || '');
  if (!email || !passphrase) {
    return createResponse_('error', null, 'Email dan passphrase internal wajib diisi.', 'VALIDATION_ERROR');
  }
  var rl = checkAuthRateLimit_(email);
  if (rl.blocked) {
    return createResponse_(
      'error',
      null,
      'Terlalu banyak percobaan login gagal. Coba lagi nanti.',
      'FORBIDDEN',
      { retryAfterSeconds: rl.retryAfterSeconds }
    );
  }

  var props = PropertiesService.getScriptProperties();
  var salt = props.getProperty('ADMIN_PASSPHRASE_SALT');
  var expectedHash = props.getProperty('ADMIN_PASSPHRASE_HASH');
  var pepper = props.getProperty('AUTH_PEPPER');
  var iterations = Number(props.getProperty('ADMIN_PASSPHRASE_ITERATIONS') || DEFAULT_PASSPHRASE_ITERATIONS);

  if (!salt || !expectedHash || !pepper) {
    return createResponse_('error', null, 'Passphrase server belum dikonfigurasi oleh Admin.', 'INTERNAL_ERROR');
  }

  var actualHash = computeIteratedHash_(passphrase, salt, pepper, iterations);
  var member = findActiveAllowlistMember_(email);
  if (!constantTimeEqual_(actualHash, expectedHash)) {
    recordAuthFailure_(email);
    return createResponse_('error', null, 'Passphrase internal tidak cocok.', 'FORBIDDEN');
  }
  if (!member) {
    return createResponse_('error', { email: email }, 'Email belum terdaftar di ALLOWLIST. Konfirmasi dengan Nama Lengkap & PIN 6 digit untuk menautkan email alternatif Anda.', 'FORBIDDEN', {
      requiresAlternateConfirm: true
    });
  }

  clearAuthFailures_(email);
  var issued = issueSessionToken_(member.email, member.full_name, member.role);
  return createResponse_('success', {
    token: issued.token,
    user: {
      email: member.email,
      full_name: member.full_name,
      role: member.role,
      department: member.department
    },
    expiresAt: formatIsoOffset_(new Date(issued.session.exp * 1000))
  }, 'Berhasil masuk ke Hikmahku Hub.', 'OK');
}

function handleAuthGoogle_(req) {
  var idToken = String(req.payload.idToken || '').trim();
  if (!idToken) {
    return createResponse_('error', null, 'Google ID Token wajib disertakan.', 'VALIDATION_ERROR');
  }

  var rlGlobal = checkAuthRateLimit_('google_global');
  if (rlGlobal.blocked) {
    return createResponse_('error', null, 'Layanan login Google sedang dibatasi sementara.', 'FORBIDDEN', {
      retryAfterSeconds: rlGlobal.retryAfterSeconds
    });
  }

  var props = PropertiesService.getScriptProperties();
  var clientId = String(props.getProperty('GOOGLE_CLIENT_ID') || '').trim();
  if (!clientId) {
    return createResponse_('error', null, 'GOOGLE_CLIENT_ID belum dikonfigurasi di server.', 'INTERNAL_ERROR');
  }

  var resp = UrlFetchApp.fetch(
    'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken),
    { muteHttpExceptions: true }
  );
  if (resp.getResponseCode() !== 200) {
    recordAuthFailure_('google_global');
    return createResponse_('error', null, 'Token Google tidak valid atau kedaluwarsa.', 'FORBIDDEN');
  }

  var info = JSON.parse(resp.getContentText());
  var verifiedEmail = String(info.email_verified) === 'true' || info.email_verified === true;
  var nowSec = Math.floor(Date.now() / 1000);
  if (String(info.aud || '') !== clientId || !verifiedEmail || Number(info.exp || 0) <= nowSec) {
    recordAuthFailure_('google_global');
    return createResponse_('error', null, 'Verifikasi klaim Google ID Token gagal.', 'FORBIDDEN');
  }

  var email = String(info.email || '').trim().toLowerCase();
  var member = findActiveAllowlistMember_(email);
  if (!member) {
    return createResponse_('error', { email: email }, 'Email Google belum terdaftar di ALLOWLIST. Konfirmasi dengan Nama Lengkap & PIN 6 digit untuk menautkan email alternatif Anda.', 'FORBIDDEN', {
      requiresAlternateConfirm: true
    });
  }

  clearAuthFailures_(email);
  var issued = issueSessionToken_(member.email, member.full_name || info.name, member.role);
  return createResponse_('success', {
    token: issued.token,
    user: {
      email: member.email,
      full_name: member.full_name || info.name,
      role: member.role,
      department: member.department
    },
    expiresAt: formatIsoOffset_(new Date(issued.session.exp * 1000))
  }, 'Berhasil masuk dengan akun Google.', 'OK');
}


function handleAuthConfirmAlternateEmail_(req) {
  var email = String(req.payload.email || '').trim().toLowerCase();
  var fullName = String(req.payload.full_name || '').trim().toLowerCase();
  var pin = String(req.payload.pin || '').trim();

  if (!email || email.indexOf('@') === -1 || !fullName || !/^\d{6}$/.test(pin)) {
    return createResponse_('error', null, 'Email valid, Nama Lengkap terdaftar, dan PIN 6 digit wajib diisi.', 'VALIDATION_ERROR');
  }

  var rlKey = 'alt:' + email;
  var rl = checkAuthRateLimit_(rlKey);
  if (rl.blocked) {
    return createResponse_('error', null, 'Terlalu banyak percobaan konfirmasi gagal. Tunggu 15 menit.', 'FORBIDDEN', {
      retryAfterSeconds: rl.retryAfterSeconds
    });
  }

  var props = PropertiesService.getScriptProperties();
  var salt = props.getProperty('ADMIN_PIN_SALT');
  var expectedHash = props.getProperty('ADMIN_PIN_HASH');
  var pepper = props.getProperty('AUTH_PEPPER');
  var iterations = Number(props.getProperty('ADMIN_PIN_ITERATIONS') || DEFAULT_PASSPHRASE_ITERATIONS);
  if (!salt || !expectedHash || !pepper) {
    return createResponse_('error', null, 'PIN verifikasi server belum dikonfigurasi oleh Admin.', 'INTERNAL_ERROR');
  }

  var actualHash = computeIteratedHash_(pin, salt, pepper, iterations);
  if (!constantTimeEqual_(actualHash, expectedHash)) {
    recordAuthFailure_(rlKey);
    return createResponse_('error', null, 'PIN verifikasi tidak cocok.', 'FORBIDDEN');
  }

  return withScriptLock_(req.action, null, function() {
    var ctx = getSheetContext_('ALLOWLIST');
    var targetRow = -1;
    var targetRec = null;
    for (var i = 0; i < ctx.values.length; i++) {
      var rec = rowToObject_(ctx.headers, ctx.values[i]);
      if (String(rec.status || '').toUpperCase() === 'ACTIVE' && String(rec.full_name || '').trim().toLowerCase() === fullName) {
        targetRow = i + 2;
        targetRec = rec;
        break;
      }
    }
    if (!targetRec) {
      recordAuthFailure_(rlKey);
      return createResponse_('error', null, 'Nama lengkap tidak ditemukan pada daftar anggota aktif ALLOWLIST.', 'FORBIDDEN');
    }

    var alts = String(targetRec.alt_emails || '').split(',').map(function(s) { return s.trim().toLowerCase(); }).filter(Boolean);
    if (String(targetRec.email || '').trim().toLowerCase() !== email && alts.indexOf(email) === -1) {
      alts.push(email);
      targetRec.alt_emails = escapeFormula_(alts.join(', '));
      targetRec.updated_at = formatIsoOffset_(new Date());
      ctx.sheet.getRange(targetRow, 1, 1, ctx.headers.length).setValues([buildRowFromObject_(ctx.headers, targetRec)]);
    }

    clearAuthFailures_(rlKey);
    var issued = issueSessionToken_(email, targetRec.full_name, targetRec.role);
    return createResponse_('success', {
      token: issued.token,
      user: {
        email: email,
        full_name: targetRec.full_name,
        role: targetRec.role,
        department: targetRec.department
      },
      expiresAt: formatIsoOffset_(new Date(issued.session.exp * 1000))
    }, 'Email alternatif berhasil ditautkan dan login berhasil.', 'OK');
  });
}

function handleAuthLogout_(req) {
  var session = req.session;
  var nowSec = Math.floor(Date.now() / 1000);
  var remaining = Math.max(60, Number(session.exp) - nowSec);
  if (session.jti) {
    CacheService.getScriptCache().put('revoked:' + session.jti, '1', Math.min(21600, remaining));
  }
  return createResponse_('success', { loggedOut: true }, 'Sesi berhasil diakhiri.', 'OK');
}

function handleAuthMe_(req) {
  var member = findActiveAllowlistMember_(req.session.email);
  if (!member) {
    return createResponse_('error', null, 'Akun tidak lagi aktif pada ALLOWLIST.', 'FORBIDDEN', {
      sessionExpired: true
    });
  }
  // Sliding session renewal: perpanjang otomatis token 30 hari setiap kali aplikasi dibuka
  var renewed = issueSessionToken_(member.email, member.full_name, member.role);
  return createResponse_('success', {
    token: renewed.token,
    user: {
      email: member.email,
      full_name: member.full_name,
      role: member.role,
      department: member.department
    },
    expiresAt: formatIsoOffset_(new Date(renewed.session.exp * 1000))
  }, 'Profil sesi aktif.', 'OK');
}

function handleAuthVerifyPin_(req) {
  var pin = String(req.payload.pin || '').trim();
  var targetAction = String(req.payload.targetAction || '').trim();
  if (!/^\d{6}$/.test(pin) || !STEP_UP_ALLOWED_ACTIONS_[targetAction]) {
    return createResponse_('error', null, 'PIN (6 digit) dan targetAction sensitif wajib valid.', 'VALIDATION_ERROR');
  }

  var accountKey = 'pin:' + req.session.email;
  var rl = checkAuthRateLimit_(accountKey);
  if (rl.blocked) {
    return createResponse_('error', null, 'Terlalu banyak percobaan PIN gagal.', 'FORBIDDEN', {
      retryAfterSeconds: rl.retryAfterSeconds
    });
  }

  var props = PropertiesService.getScriptProperties();
  var salt = props.getProperty('ADMIN_PIN_SALT');
  var expectedHash = props.getProperty('ADMIN_PIN_HASH');
  var pepper = props.getProperty('AUTH_PEPPER');
  var iterations = Number(props.getProperty('ADMIN_PIN_ITERATIONS') || DEFAULT_PASSPHRASE_ITERATIONS);
  if (!salt || !expectedHash || !pepper) {
    return createResponse_('error', null, 'PIN Step-Up belum dikonfigurasi di server.', 'INTERNAL_ERROR');
  }

  var actualHash = computeIteratedHash_(pin, salt, pepper, iterations);
  if (!constantTimeEqual_(actualHash, expectedHash)) {
    recordAuthFailure_(accountKey);
    return createResponse_('error', null, 'PIN keamanan tidak cocok.', 'FORBIDDEN');
  }

  clearAuthFailures_(accountKey);
  var stepUpToken = generateRandomSecret_(32);
  CacheService.getScriptCache().put(
    'stepup:' + stepUpToken,
    JSON.stringify({ email: req.session.email, targetAction: targetAction }),
    300
  );
  return createResponse_('success', { stepUpToken: stepUpToken, expiresInSeconds: 300 }, 'Verifikasi PIN berhasil.', 'OK');
}

function verifyAndConsumeStepUp_(req, expectedAction) {
  var token = String(req.payload.stepUpToken || '').trim();
  if (!token) {
    return { ok: false, message: 'Aksi ini memerlukan verifikasi PIN (stepUpToken).' };
  }
  var cache = CacheService.getScriptCache();
  var key = 'stepup:' + token;
  var raw = cache.get(key);
  if (!raw) {
    return { ok: false, message: 'stepUpToken tidak valid atau telah kedaluwarsa.' };
  }
  var info = JSON.parse(raw);
  if (info.email !== req.session.email || info.targetAction !== expectedAction) {
    return { ok: false, message: 'stepUpToken tidak sesuai dengan pengguna atau aksi tujuan.' };
  }
  cache.remove(key);
  return { ok: true };
}

function handleAuthSetCredentials_(req) {
  var stepCheck = verifyAndConsumeStepUp_(req, 'auth.setCredentials');
  if (!stepCheck.ok) {
    return createResponse_('error', null, stepCheck.message, 'FORBIDDEN');
  }
  var newPass = req.payload.newPassphrase ? String(req.payload.newPassphrase) : '';
  var newPin = req.payload.newPin ? String(req.payload.newPin).trim() : '';
  if (!newPass && !newPin) {
    return createResponse_('error', null, 'Sertakan minimal newPassphrase atau newPin.', 'VALIDATION_ERROR');
  }
  if (newPass && newPass.length < 12) {
    return createResponse_('error', null, 'Passphrase baru wajib minimal 12 karakter.', 'VALIDATION_ERROR');
  }
  if (newPin && !/^\d{6}$/.test(newPin)) {
    return createResponse_('error', null, 'PIN baru wajib 6 digit angka.', 'VALIDATION_ERROR');
  }

  return withScriptLock_(req.action, req.idem, function() {
    var updated = [];
    if (newPass) {
      configureAdminPassphrase_(newPass);
      updated.push('passphrase');
    }
    if (newPin) {
      configureAdminPin_(newPin);
      updated.push('pin');
    }
    return createResponse_('success', { updated: updated }, 'Kredensial keamanan berhasil diperbarui.', 'OK');
  });
}

/* ============================================================================
 * 3. SHEETS REPOSITORY, LOCKING, IDEMPOTENCY & BUSINESS HELPERS
 * ============================================================================ */

function escapeFormula_(val) {
  if (val === null || val === undefined) return '';
  var str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function getIdempotentResponse_(action, idemKey) {
  if (!idemKey) return null;
  var raw = cacheGetChunked_('idem:' + action + ':' + idemKey);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

function saveIdempotentResponse_(action, idemKey, envelope) {
  if (!idemKey || !envelope || envelope.status !== 'success') return;
  cachePutChunked_('idem:' + action + ':' + idemKey, JSON.stringify(envelope), 600);
}

function withScriptLock_(action, idemKey, fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    return createResponse_('error', null, 'Server sedang sibuk memproses permintaan tim lain. Silakan coba lagi.', 'LOCK_TIMEOUT');
  }
  try {
    if (idemKey) {
      var replay = getIdempotentResponse_(action, idemKey);
      if (replay) {
        replay.meta = replay.meta || {};
        replay.meta.idempotentReplay = true;
        return replay;
      }
    }
    _IN_WRITE_LOCK_ = true;
    var result = fn();
    SpreadsheetApp.flush();
    invalidateSheetCache_();
    if (result && result.status === 'success' && typeof syncAffectedSheetsToSupabase_ === 'function') {
      syncAffectedSheetsToSupabase_(action);
    }
    if (idemKey && result && result.status === 'success') {
      saveIdempotentResponse_(action, idemKey, result);
    }
    return result;
  } finally {
    _IN_WRITE_LOCK_ = false;
    lock.releaseLock();
  }
}

function getSheetContext_(sheetName) {
  var ss = getAppSpreadsheet_(false);
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw new Error('Sheet ' + sheetName + ' tidak ditemukan. Jalankan setupAppEnvironment().');
  }
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    throw new Error('Header sheet ' + sheetName + ' kosong.');
  }
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h || '').trim().toLowerCase();
  });
  var values = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, lastCol).getValues() : [];
  return { ss: ss, sheet: sheet, headers: headers, values: values };
}

function rowToObject_(headers, rowValues) {
  var obj = {};
  for (var i = 0; i < headers.length; i++) {
    var val = rowValues[i];
    if (val instanceof Date) {
      obj[headers[i]] = formatIsoOffset_(val);
    } else {
      obj[headers[i]] = val;
    }
  }
  return obj;
}

var _IN_WRITE_LOCK_ = false;
var SHEET_CACHE_TTL_SEC = 45;
var SHEET_CACHE_CHUNK_SIZE = 90000;
var CACHEABLE_SHEETS = { PROJECTS: true, TASKS: true, DOCUMENTS: true, ALLOWLIST: true, ACTIVITY_COMMENTS: true };

function getCachedSheetObjects_(sheetName) {
  if (_IN_WRITE_LOCK_ || !CACHEABLE_SHEETS[sheetName]) return null;
  try {
    var cache = CacheService.getScriptCache();
    var metaRaw = cache.get('hk_sc_' + sheetName + '_n');
    if (!metaRaw) return null;
    var count = parseInt(metaRaw, 10);
    if (isNaN(count) || count < 1 || count > 10) return null;
    var keys = [];
    for (var i = 0; i < count; i++) keys.push('hk_sc_' + sheetName + '_' + i);
    var map = cache.getAll(keys);
    var joined = '';
    for (var j = 0; j < keys.length; j++) {
      if (typeof map[keys[j]] !== 'string') return null;
      joined += map[keys[j]];
    }
    return JSON.parse(joined);
  } catch (e) {
    return null;
  }
}

function setCachedSheetObjects_(sheetName, list) {
  if (_IN_WRITE_LOCK_ || !CACHEABLE_SHEETS[sheetName]) return;
  try {
    var raw = JSON.stringify(list);
    var chunks = Math.ceil(raw.length / SHEET_CACHE_CHUNK_SIZE) || 1;
    // shortcut: skip caching if sheet exceeds ~900 KB (>10 chunks) to stay well within CacheService quota
    if (chunks > 10) return;
    var payload = {};
    payload['hk_sc_' + sheetName + '_n'] = String(chunks);
    for (var i = 0; i < chunks; i++) {
      payload['hk_sc_' + sheetName + '_' + i] = raw.slice(i * SHEET_CACHE_CHUNK_SIZE, (i + 1) * SHEET_CACHE_CHUNK_SIZE);
    }
    CacheService.getScriptCache().putAll(payload, SHEET_CACHE_TTL_SEC);
  } catch (e) {
    // Non-fatal: fall back to direct Spreadsheet reads
  }
}

function invalidateSheetCache_(sheetNames) {
  try {
    var targets = sheetNames || Object.keys(CACHEABLE_SHEETS);
    var keys = [];
    for (var i = 0; i < targets.length; i++) {
      keys.push('hk_sc_' + targets[i] + '_n');
    }
    CacheService.getScriptCache().removeAll(keys);
  } catch (e) {
    // Ignore cache clear failure
  }
}

function readSheetObjects_(sheetName, bypassCache) {
  if (!bypassCache) {
    var cached = getCachedSheetObjects_(sheetName);
    if (cached) return cached;
  }
  var ctx = getSheetContext_(sheetName);
  var out = [];
  for (var i = 0; i < ctx.values.length; i++) {
    var obj = rowToObject_(ctx.headers, ctx.values[i]);
    if (obj.id) {
      out.push(obj);
    }
  }
  if (!bypassCache) {
    setCachedSheetObjects_(sheetName, out);
  }
  return out;
}

function findRowById_(ctx, id) {
  var idIdx = ctx.headers.indexOf('id');
  for (var i = 0; i < ctx.values.length; i++) {
    if (String(ctx.values[i][idIdx]) === String(id)) {
      return {
        rowNumber: i + 2,
        record: rowToObject_(ctx.headers, ctx.values[i])
      };
    }
  }
  return null;
}

function generateNextId_(ctx, prefix) {
  var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
  var dateKey = Utilities.formatDate(new Date(), tz, 'yyyyMMdd');
  var pattern = prefix + '-' + dateKey + '-';
  var idIdx = ctx.headers.indexOf('id');
  var maxSeq = 0;
  for (var i = 0; i < ctx.values.length; i++) {
    var val = String(ctx.values[i][idIdx] || '');
    if (val.indexOf(pattern) === 0) {
      var seq = parseInt(val.slice(pattern.length), 10);
      if (!isNaN(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  var nextNum = String(maxSeq + 1);
  while (nextNum.length < 4) {
    nextNum = '0' + nextNum;
  }
  return pattern + nextNum;
}

function addBusinessDaysIsoDate_(businessDays) {
  var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
  var d = new Date();
  var remaining = Math.max(1, Number(businessDays || 3));
  while (remaining > 0) {
    d.setDate(d.getDate() + 1);
    var day = d.getDay();
    if (day !== 0 && day !== 6) {
      remaining -= 1;
    }
  }
  return Utilities.formatDate(d, tz, 'yyyy-MM-dd');
}


function calcBusinessDaysBetween_(startStr, endStr) {
  if (!startStr || !endStr) return 0;
  var s = new Date(String(startStr).slice(0, 10) + 'T00:00:00Z');
  var e = new Date(String(endStr).slice(0, 10) + 'T00:00:00Z');
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) return 0;
  var days = 0;
  var cur = new Date(s.getTime());
  while (cur <= e) {
    var wd = cur.getUTCDay();
    if (wd !== 0 && wd !== 6) days += 1;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return days;
}

function addBusinessDaysFromDate_(startStr, totalDays) {
  if (!startStr) return '';
  var d = new Date(String(startStr).slice(0, 10) + 'T00:00:00Z');
  if (isNaN(d.getTime())) return '';
  var days = Math.max(0, Math.floor(Number(totalDays || 0)));
  if (days <= 0) return d.toISOString().slice(0, 10);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  var rem = days - 1;
  while (rem > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    var wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) rem -= 1;
  }
  return d.toISOString().slice(0, 10);
}

function getDefaultDurationForJenis_(jenis) {
  var map = {
    'Animasi': 4,
    'Footage': 4,
    'Gambar': 1,
    'Simulasi Interaktif': 4
  };
  return map[String(jenis || '').trim()] || 4;
}

function getOfficialProjectIdForJenis_(jenis) {
  var map = {
    'Animasi': 'PRJ-NOTION-ANIM',
    'Footage': 'PRJ-NOTION-FOOT',
    'Gambar': 'PRJ-NOTION-GMBR',
    'Simulasi Interaktif': 'PRJ-NOTION-SIMUL'
  };
  return map[String(jenis || '').trim()] || '';
}

function addCalendarDaysStr_(isoDateStr, daysToAdd) {
  var parts = String(isoDateStr || '').split('-');
  if (parts.length !== 3) return '';
  var d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  if (isNaN(d.getTime())) return '';
  d.setUTCDate(d.getUTCDate() + Number(daysToAdd || 0));
  return d.toISOString().slice(0, 10);
}

function computeAutoPriority_(rec, todayStr, pct, hasHold, hasRevisi) {
  var status = String(rec.status || '').toUpperCase();
  if (pct >= 100 || status === 'DONE' || hasHold) {
    return 'LOW';
  }
  var due = String(rec.due_date || '').trim().slice(0, 10);
  if (due && due <= todayStr) {
    return 'URGENT';
  }
  var plus2 = addCalendarDaysStr_(todayStr, 2);
  if ((due && plus2 && due <= plus2) || hasRevisi) {
    return 'HIGH';
  }
  return 'MEDIUM';
}

function computeAutoKanbanStatus_(rec, pct, stages, hasHold, hasRevisi) {
  var cur = String(rec.status || '').toUpperCase();
  if (pct >= 100 || cur === 'DONE') return 'DONE';
  if (stages.indexOf('Finishing') !== -1 || hasRevisi) return 'IN_REVIEW';
  if (hasHold || (pct === 0 && stages.length === 0)) return 'TODO';
  return 'IN_PROGRESS';
}

function applyNotionTaskFormulas_(rec, preserveStatus) {
  var jenis = String(rec.jenis_tugas || '').trim();
  var required = ENUMS.STAGE_PIPELINES[jenis] || [];
  var rawStages = Array.isArray(rec.status_stages)
    ? rec.status_stages
    : String(rec.status_stages || '').split(',');
  var stages = rawStages.map(function(s) { return String(s || '').trim(); }).filter(function(s) { return s.length > 0; });
  rec.status_stages = stages.join(', ');

  // Sinkronkan project_id resmi agar kode proyek selalu sesuai Jenis Tugas
  var mappedProjectId = getOfficialProjectIdForJenis_(jenis);
  if (mappedProjectId) {
    rec.project_id = mappedProjectId;
  }

  var validasi = 'Sesuai alur pengerjaan';
  if (!jenis) {
    validasi = 'Pilih Jenis tugas dulu';
  } else if (stages.length === 0) {
    validasi = 'Belum ada status';
  } else {
    var invalid = stages.filter(function(st) {
      return required.indexOf(st) === -1 && st !== 'Revisi' && st !== 'Hold';
    });
    if (invalid.length > 0) validasi = 'Tidak sesuai: ' + invalid.join(', ');
  }

  var pct = 0;
  var nextStage = '—';
  if (required.length > 0) {
    var doneReq = required.filter(function(r) { return stages.indexOf(r) !== -1; });
    pct = Math.round((doneReq.length / required.length) * 100);
    for (var i = 0; i < required.length; i++) {
      if (stages.indexOf(required[i]) === -1) {
        nextStage = required[i];
        break;
      }
    }
    if (pct === 100) nextStage = 'Tugas selesai';
  } else if (String(rec.status || '').toUpperCase() === 'DONE') {
    pct = 100;
    nextStage = 'Tugas selesai';
  }

  var tz = Session.getScriptTimeZone() || 'Asia/Jakarta';
  var todayStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');

  var hasHold = stages.indexOf('Hold') !== -1 || (Boolean(rec.mulai_hold) && !rec.selesai_hold);
  var hasRevisi = stages.indexOf('Revisi') !== -1 || Number(rec.durasi_revisi || 0) > 0;

  var mulaiHoldStr = String(rec.mulai_hold || '').trim().slice(0, 10);
  var selesaiHoldStr = String(rec.selesai_hold || '').trim().slice(0, 10);
  rec.mulai_hold = mulaiHoldStr;
  rec.selesai_hold = selesaiHoldStr;
  var holdDays = 0;
  if (mulaiHoldStr) {
    holdDays = calcBusinessDaysBetween_(mulaiHoldStr, selesaiHoldStr || todayStr);
  } else if (stages.indexOf('Hold') !== -1) {
    holdDays = Math.max(1, Number(rec.hold_hari_kerja || 0));
  } else {
    holdDays = 0;
  }

  var durasi = Math.max(0, Math.floor(Number(rec.durasi_pengerjaan || 0)));
  if (durasi <= 0 && (hasHold || hasRevisi) && jenis) {
    durasi = getDefaultDurationForJenis_(jenis);
    rec.durasi_pengerjaan = durasi;
  }
  var revisi = Math.max(0, Math.floor(Number(rec.durasi_revisi || 0)));
  if (stages.indexOf('Revisi') !== -1 && revisi <= 0) {
    revisi = 1;
    rec.durasi_revisi = 1;
  }
  var totalDays = durasi + revisi + holdDays;
  if (String(rec.auto_deadline_rule || '').toUpperCase() !== 'MANUAL' && rec.tanggal_mulai && totalDays > 0) {
    rec.due_date = addBusinessDaysFromDate_(rec.tanggal_mulai, totalDays);
  }
  if (!preserveStatus) {
    rec.status = computeAutoKanbanStatus_(rec, pct, stages, hasHold, hasRevisi);
  }
  var dueIso10 = String(rec.due_date || '').trim().slice(0, 10);
  var isRevisionStillActive = stages.indexOf('Revisi') !== -1 || (revisi > 0 && dueIso10 && dueIso10 >= todayStr);
  if (String(rec.status) === 'DONE' && (hasHold || isRevisionStillActive)) {
    rec.status = hasHold ? 'TODO' : 'IN_PROGRESS';
  }

  var warn = 'On Progress';
  if (String(rec.status) === 'DONE') {
    warn = 'Done';
  } else if (dueIso10) {
    if (dueIso10 < todayStr) warn = 'Terlambat';
    else if (dueIso10 === todayStr) warn = 'Hari Ini!';
  }
  rec.priority = computeAutoPriority_(rec, todayStr, pct, hasHold, hasRevisi);
  rec.hold_hari_kerja = holdDays;
  rec.progress_pct = pct;
  rec.tahap_berikutnya = nextStage;
  rec.validasi_status = validasi;
  rec.peringatan_deadline = warn;
  return rec;
}
function appendActivityEvent_(entryObj) {
  var ctx = getSheetContext_('ACTIVITY_COMMENTS');
  var id = generateNextId_(ctx, 'ACT');
  var nowIso = formatIsoOffset_(new Date());
  var rec = {
    id: id,
    entity_type: entryObj.entity_type,
    entity_id: entryObj.entity_id,
    project_id: entryObj.project_id || '',
    entry_type: entryObj.entry_type || 'SYSTEM_EVENT',
    body: escapeFormula_(entryObj.body || ''),
    field_changed: escapeFormula_(entryObj.field_changed || ''),
    old_value: escapeFormula_(entryObj.old_value || ''),
    new_value: escapeFormula_(entryObj.new_value || ''),
    actor_email: escapeFormula_(entryObj.actor_email || ''),
    actor_name: escapeFormula_(entryObj.actor_name || ''),
    created_at: nowIso,
    is_seed: false
  };
  ctx.sheet.appendRow(buildRowFromObject_(ctx.headers, rec));
  return rec;
}

function recalculateProjectTaskCounters_(projectId) {
  if (!projectId) return;
  var pCtx = getSheetContext_('PROJECTS');
  var pFound = findRowById_(pCtx, projectId);
  if (!pFound) return;

  var tasks = readSheetObjects_('TASKS');
  var total = 0;
  var done = 0;
  for (var i = 0; i < tasks.length; i++) {
    if (String(tasks[i].project_id) === String(projectId) && tasks[i].is_archived !== true && String(tasks[i].is_archived) !== 'true') {
      total += 1;
      if (String(tasks[i].status) === 'DONE') {
        done += 1;
      }
    }
  }
  var rec = pFound.record;
  rec.task_count = total;
  rec.completed_task_count = done;
  pCtx.sheet.getRange(pFound.rowNumber, 1, 1, pCtx.headers.length).setValues([buildRowFromObject_(pCtx.headers, rec)]);
}

function isTruthyBool_(val) {
  return val === true || String(val).toLowerCase() === 'true';
}

/* ============================================================================
 * 4. HANDLER PROYEK (PROJECTS — OPTIMISTIC_VERSION)
 * ============================================================================ */

function handleProjectsList_(req) {
  var items = readSheetObjects_('PROJECTS');
  var includeArchived = isTruthyBool_(req.payload.includeArchived);
  var statusFilter = String(req.payload.status || '').trim().toUpperCase();
  var q = String(req.payload.q || '').trim().toLowerCase();

  var filtered = items.filter(function(item) {
    if (!includeArchived && isTruthyBool_(item.is_archived)) return false;
    if (statusFilter && String(item.status).toUpperCase() !== statusFilter) return false;
    if (q) {
      var hay = (item.project_code + ' ' + item.name + ' ' + item.description + ' ' + item.lead_email).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  return createResponse_('success', { items: filtered, total: filtered.length }, 'Daftar proyek dimuat.', 'OK');
}

function handleProjectsGet_(req) {
  var id = String(req.payload.id || '').trim();
  if (!id) return createResponse_('error', null, 'Parameter id proyek wajib diisi.', 'VALIDATION_ERROR');
  var ctx = getSheetContext_('PROJECTS');
  var found = findRowById_(ctx, id);
  if (!found) return createResponse_('error', null, 'Proyek tidak ditemukan.', 'NOT_FOUND');
  return createResponse_('success', { item: found.record }, 'Detail proyek dimuat.', 'OK');
}

function handleProjectsCreate_(req) {
  var p = req.payload;
  var code = String(p.project_code || '').trim().toUpperCase();
  var name = String(p.name || '').trim();
  var leadEmail = String(p.lead_email || req.session.email).trim().toLowerCase();
  var status = String(p.status || 'ACTIVE').trim().toUpperCase();

  if (!/^[A-Z0-9]{2,10}$/.test(code)) {
    return createResponse_('error', null, 'project_code wajib 2-10 huruf/angka kapital tanpa spasi.', 'VALIDATION_ERROR');
  }
  if (!name) {
    return createResponse_('error', null, 'Nama proyek wajib diisi.', 'VALIDATION_ERROR');
  }
  if (ENUMS.PROJECT_STATUS.indexOf(status) === -1) {
    return createResponse_('error', null, 'Status proyek tidak valid.', 'VALIDATION_ERROR');
  }

  return withScriptLock_(req.action, req.idem, function() {
    var ctx = getSheetContext_('PROJECTS');
    var existing = readSheetObjects_('PROJECTS');
    for (var i = 0; i < existing.length; i++) {
      if (String(existing[i].project_code).toUpperCase() === code && !isTruthyBool_(existing[i].is_archived)) {
        return createResponse_('error', null, 'Kode proyek ' + code + ' sudah digunakan.', 'CONFLICT');
      }
    }
    var nowIso = formatIsoOffset_(new Date());
    var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd');
    var rec = {
      id: generateNextId_(ctx, 'PRJ'),
      project_code: escapeFormula_(code),
      name: escapeFormula_(name),
      description: escapeFormula_(p.description || ''),
      lead_email: escapeFormula_(leadEmail),
      status: status,
      start_date: String(p.start_date || today),
      target_end_date: String(p.target_end_date || ''),
      task_count: 0,
      completed_task_count: 0,
      is_archived: false,
      created_by: escapeFormula_(req.session.email),
      created_at: nowIso,
      updated_at: nowIso,
      is_seed: false,
      sub_projects: escapeFormula_(p.sub_projects || '')
    };
    ctx.sheet.appendRow(buildRowFromObject_(ctx.headers, rec));
    appendActivityEvent_({
      entity_type: 'PROJECTS',
      entity_id: rec.id,
      project_id: rec.id,
      entry_type: 'SYSTEM_EVENT',
      body: 'Proyek ' + name + ' (' + code + ') dibuat.',
      field_changed: 'status',
      old_value: '',
      new_value: status,
      actor_email: req.session.email,
      actor_name: req.session.name
    });
    return createResponse_('success', { item: rec }, 'Proyek berhasil dibuat.', 'OK');
  });
}

function handleProjectsUpdate_(req) {
  var p = req.payload;
  var id = String(p.id || '').trim();
  var expectedUpdatedAt = String(p.expected_updated_at || '').trim();
  if (!id || !expectedUpdatedAt) {
    return createResponse_('error', null, 'id dan expected_updated_at wajib disertakan.', 'VALIDATION_ERROR');
  }

  return withScriptLock_(req.action, req.idem, function() {
    var ctx = getSheetContext_('PROJECTS');
    var found = findRowById_(ctx, id);
    if (!found) return createResponse_('error', null, 'Proyek tidak ditemukan.', 'NOT_FOUND');

    var rec = found.record;
    if (String(rec.updated_at) !== expectedUpdatedAt) {
      return createResponse_('error', { latestRecord: rec }, 'Proyek telah diubah oleh anggota lain. Muat ulang data terbaru.', 'CONFLICT');
    }

    var oldStatus = rec.status;
    if (p.name !== undefined) rec.name = escapeFormula_(String(p.name).trim());
    if (p.description !== undefined) rec.description = escapeFormula_(String(p.description));
    if (p.lead_email !== undefined) rec.lead_email = escapeFormula_(String(p.lead_email).trim().toLowerCase());
    if (p.target_end_date !== undefined) rec.target_end_date = String(p.target_end_date);
    if (p.sub_projects !== undefined) rec.sub_projects = escapeFormula_(String(p.sub_projects || '').trim());
    if (p.status !== undefined) {
      var st = String(p.status).trim().toUpperCase();
      if (ENUMS.PROJECT_STATUS.indexOf(st) === -1) {
        return createResponse_('error', null, 'Status proyek tidak valid.', 'VALIDATION_ERROR');
      }
      rec.status = st;
    }
    rec.updated_at = formatIsoOffset_(new Date());

    ctx.sheet.getRange(found.rowNumber, 1, 1, ctx.headers.length).setValues([buildRowFromObject_(ctx.headers, rec)]);
    if (oldStatus !== rec.status) {
      appendActivityEvent_({
        entity_type: 'PROJECTS',
        entity_id: rec.id,
        project_id: rec.id,
        entry_type: 'SYSTEM_EVENT',
        body: 'Status proyek diubah dari ' + oldStatus + ' ke ' + rec.status + '.',
        field_changed: 'status',
        old_value: oldStatus,
        new_value: rec.status,
        actor_email: req.session.email,
        actor_name: req.session.name
      });
    }
    return createResponse_('success', { item: rec }, 'Proyek berhasil diperbarui.', 'OK');
  });
}

function handleProjectsDelete_(req) {
  var stepCheck = verifyAndConsumeStepUp_(req, 'projects.delete');
  if (!stepCheck.ok) return createResponse_('error', null, stepCheck.message, 'FORBIDDEN');

  var id = String(req.payload.id || '').trim();
  var expectedUpdatedAt = String(req.payload.expected_updated_at || '').trim();
  if (!id || !expectedUpdatedAt) {
    return createResponse_('error', null, 'id dan expected_updated_at wajib disertakan.', 'VALIDATION_ERROR');
  }

  return withScriptLock_(req.action, req.idem, function() {
    var ctx = getSheetContext_('PROJECTS');
    var found = findRowById_(ctx, id);
    if (!found) return createResponse_('error', null, 'Proyek tidak ditemukan.', 'NOT_FOUND');
    var rec = found.record;
    if (String(rec.updated_at) !== expectedUpdatedAt) {
      return createResponse_('error', { latestRecord: rec }, 'Konflik versi saat mengarsipkan proyek.', 'CONFLICT');
    }
    rec.is_archived = true;
    rec.status = 'ARCHIVED';
    rec.updated_at = formatIsoOffset_(new Date());
    ctx.sheet.getRange(found.rowNumber, 1, 1, ctx.headers.length).setValues([buildRowFromObject_(ctx.headers, rec)]);
    appendActivityEvent_({
      entity_type: 'PROJECTS',
      entity_id: rec.id,
      project_id: rec.id,
      entry_type: 'SYSTEM_EVENT',
      body: 'Proyek ' + rec.name + ' diarsipkan.',
      field_changed: 'is_archived',
      old_value: 'false',
      new_value: 'true',
      actor_email: req.session.email,
      actor_name: req.session.name
    });
    return createResponse_('success', { item: rec }, 'Proyek berhasil diarsipkan.', 'OK');
  });
}

/* ============================================================================
 * 5. HANDLER TUGAS KANBAN & SLA OTOMATIS (TASKS — OPTIMISTIC_VERSION)
 * ============================================================================ */

function handleTasksList_(req) {
  var items = readSheetObjects_('TASKS');
  var p = req.payload;
  var includeArchived = isTruthyBool_(p.includeArchived);
  var projectId = String(p.project_id || '').trim();
  var status = String(p.status || '').trim().toUpperCase();
  var priority = String(p.priority || '').trim().toUpperCase();
  var assignee = String(p.assignee_email || '').trim().toLowerCase();
  var overdueOnly = isTruthyBool_(p.overdueOnly);
  var q = String(p.q || '').trim().toLowerCase();
  var todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd');

  var filtered = items.filter(function(t) {
    if (!includeArchived && isTruthyBool_(t.is_archived)) return false;
    if (projectId && String(t.project_id) !== projectId) return false;
    if (status && String(t.status).toUpperCase() !== status) return false;
    if (priority && String(t.priority).toUpperCase() !== priority) return false;
    if (assignee && String(t.assignee_email || '').toLowerCase() !== assignee) return false;
    if (overdueOnly) {
      if (!t.due_date || String(t.status) === 'DONE' || String(t.due_date) >= todayStr) return false;
    }
    if (q) {
      var hay = (t.task_key + ' ' + t.title + ' ' + t.description + ' ' + t.assignee_name).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  filtered.sort(function(a, b) {
    return Number(a.board_order || 0) - Number(b.board_order || 0);
  });

  var total = filtered.length;
  var offset = Math.max(0, Number(p.offset || 0));
  var limit = Number(p.limit || 0);
  var sliced = limit > 0 ? filtered.slice(offset, offset + limit) : filtered;
  var hasMore = limit > 0 ? (offset + sliced.length < total) : false;
  return createResponse_('success', { items: sliced, total: total, offset: offset, hasMore: hasMore }, 'Daftar tugas dimuat.', 'OK');
}

function handleTasksGet_(req) {
  var id = String(req.payload.id || '').trim();
  if (!id) return createResponse_('error', null, 'Parameter id tugas wajib diisi.', 'VALIDATION_ERROR');
  var ctx = getSheetContext_('TASKS');
  var found = findRowById_(ctx, id);
  if (!found) return createResponse_('error', null, 'Tugas tidak ditemukan.', 'NOT_FOUND');
  return createResponse_('success', { item: found.record }, 'Detail tugas dimuat.', 'OK');
}

function normalizeDocUrl_(url) {
  var u = String(url || '').trim();
  if (!u) return '';
  if (/^(?:docs|drive)\.google\.com\//i.test(u)) {
    u = 'https://' + u;
  } else if (/^http:\/\/(?:docs|drive)\.google\.com\//i.test(u)) {
    u = 'https://' + u.slice(7);
  }
  if (!/^https?:\/\//i.test(u)) return '';
  return u.replace(/[.,;!?]+$/, '');
}

function isSupportedDocLink_(url) {
  var u = normalizeDocUrl_(url);
  return u.indexOf('https://') === 0 || u.indexOf('http://') === 0;
}

function extractTaskDocUrl_(rawUrl, description) {
  var direct = normalizeDocUrl_(rawUrl);
  if (direct) return direct;
  var text = String(description || '');
  var match = text.match(/(?:https?:\/\/)?(?:docs|drive)\.google\.com\/[^\s<>"')\]]+/i);
  return match ? normalizeDocUrl_(match[0]) : '';
}

function ensureSheetColumn_(ctx, colName) {
  if (ctx.headers.indexOf(colName) !== -1) return ctx;
  var nextCol = ctx.headers.length + 1;
  ctx.sheet.getRange(1, nextCol).setValue(colName);
  ctx.headers.push(colName);
  return ctx;
}

function upsertDocumentFromTaskLink_(taskRec, docUrl, session) {
  var cleanUrl = normalizeDocUrl_(docUrl);
  if (!cleanUrl) return null;
  var dCtx = getSheetContext_('DOCUMENTS');
  ensureSheetColumn_(dCtx, 'gdocs_url');
  var existingDocs = readSheetObjects_('DOCUMENTS');
  var normTarget = cleanUrl.toLowerCase();
  for (var i = 0; i < existingDocs.length; i++) {
    var d = existingDocs[i];
    if (!isTruthyBool_(d.is_archived) && normalizeDocUrl_(d.gdocs_url).toLowerCase() === normTarget) {
      return d;
    }
  }
  var nowIso = formatIsoOffset_(new Date());
  var tagParts = [];
  if (taskRec.task_key) tagParts.push(taskRec.task_key);
  if (taskRec.jenis_tugas) tagParts.push(taskRec.jenis_tugas);
  if (taskRec.sub_project) tagParts.push(taskRec.sub_project);
  var docRec = {
    id: generateNextId_(dCtx, 'DOC'),
    project_id: taskRec.project_id,
    parent_doc_id: '',
    title: escapeFormula_(String(taskRec.title || 'Dokumen Tugas').trim()),
    category: escapeFormula_(String(taskRec.jenis_tugas || 'Tugas').trim()),
    content_markdown: escapeFormula_('Dokumen terhubung otomatis dari tugas ' + (taskRec.task_key || taskRec.id) + ' — ' + String(taskRec.title || '').trim()),
    gdocs_url: cleanUrl,
    tags: escapeFormula_(tagParts.join(', ')),
    status: 'PUBLISHED',
    file_id: '',
    file_url: '',
    file_name: '',
    author_email: escapeFormula_(session.email),
    last_editor_email: escapeFormula_(session.email),
    is_archived: false,
    created_at: nowIso,
    updated_at: nowIso,
    is_seed: false
  };
  dCtx.sheet.appendRow(buildRowFromObject_(dCtx.headers, docRec));
  appendActivityEvent_({
    entity_type: 'DOCUMENTS',
    entity_id: docRec.id,
    project_id: docRec.project_id,
    entry_type: 'SYSTEM_EVENT',
    body: session.name + ' menautkan dokumen "' + docRec.title + '" otomatis dari tugas ' + (taskRec.task_key || taskRec.id) + '.',
    field_changed: 'gdocs_url',
    old_value: '',
    new_value: cleanUrl,
    actor_email: session.email,
    actor_name: session.name
  });
  return docRec;
}

function handleTasksCreate_(req) {
  var p = req.payload;
  var projectId = String(p.project_id || '').trim();
  var title = String(p.title || '').trim();
  var status = String(p.status || 'TODO').trim().toUpperCase();
  var priority = String(p.priority || 'MEDIUM').trim().toUpperCase();

  if (!projectId || !title) {
    return createResponse_('error', null, 'project_id dan title tugas wajib diisi.', 'VALIDATION_ERROR');
  }
  if (ENUMS.TASK_STATUS.indexOf(status) === -1) {
    return createResponse_('error', null, 'Status Kanban tidak valid.', 'VALIDATION_ERROR');
  }
  if (ENUMS.TASK_PRIORITY.indexOf(priority) === -1) {
    return createResponse_('error', null, 'Prioritas tugas tidak valid.', 'VALIDATION_ERROR');
  }
  var jenisTugas = String(p.jenis_tugas || '').trim();
  var syncedPrjId = getOfficialProjectIdForJenis_(jenisTugas);
  if (syncedPrjId) {
    projectId = syncedPrjId;
  }
  if (jenisTugas && ENUMS.JENIS_TUGAS.indexOf(jenisTugas) === -1) {
    return createResponse_('error', null, 'Jenis tugas hanya boleh: Animasi, Footage, Gambar, atau Simulasi Interaktif.', 'VALIDATION_ERROR');
  }

  return withScriptLock_(req.action, req.idem, function() {
    var pCtx = getSheetContext_('PROJECTS');
    var pFound = findRowById_(pCtx, projectId);
    if (!pFound || isTruthyBool_(pFound.record.is_archived)) {
      return createResponse_('error', null, 'Proyek tujuan tidak ditemukan atau sudah diarsipkan.', 'NOT_FOUND');
    }

    var tCtx = getSheetContext_('TASKS');
    var allTasks = readSheetObjects_('TASKS');
    var projectCode = String(pFound.record.project_code || 'TSK').toUpperCase();
    var maxTaskNum = 0;
    var maxOrder = 0;
    for (var i = 0; i < allTasks.length; i++) {
      if (String(allTasks[i].project_id) === projectId) {
        var parts = String(allTasks[i].task_key || '').split('-');
        var num = parseInt(parts[parts.length - 1], 10);
        if (!isNaN(num) && num > maxTaskNum) maxTaskNum = num;
        if (String(allTasks[i].status) === status && Number(allTasks[i].board_order || 0) > maxOrder) {
          maxOrder = Number(allTasks[i].board_order || 0);
        }
      }
    }

    var assigneeEmail = String(p.assignee_email || '').trim().toLowerCase();
    var assigneeName = '';
    if (assigneeEmail) {
      var member = findActiveAllowlistMember_(assigneeEmail);
      assigneeName = member ? member.full_name : assigneeEmail;
    }

    var rule = String(p.auto_deadline_rule || (p.due_date ? 'MANUAL' : 'PRIORITY_SLA')).toUpperCase();
    if (ENUMS.AUTO_DEADLINE_RULE.indexOf(rule) === -1) rule = 'PRIORITY_SLA';

    var slaDays = Number(p.sla_days || ENUMS.SLA_DAYS_BY_PRIORITY[priority] || 5);
    var dueDate = String(p.due_date || '').trim();
    if (!dueDate) {
      dueDate = addBusinessDaysIsoDate_(rule === 'CUSTOM_SLA' ? slaDays : ENUMS.SLA_DAYS_BY_PRIORITY[priority]);
    }

    var nowIso = formatIsoOffset_(new Date());
    var rec = {
      id: generateNextId_(tCtx, 'TSK'),
      project_id: projectId,
      task_key: escapeFormula_(projectCode + '-' + (maxTaskNum + 1)),
      title: escapeFormula_(title),
      description: escapeFormula_(p.description || ''),
      status: status,
      priority: priority,
      assignee_email: escapeFormula_(assigneeEmail),
      assignee_name: escapeFormula_(assigneeName),
      due_date: dueDate,
      auto_deadline_rule: rule,
      sla_days: Number(slaDays),
      board_order: maxOrder + 1,
      file_id: '',
      file_url: '',
      file_name: '',
      comment_count: 0,
      is_archived: false,
      created_by: escapeFormula_(req.session.email),
      created_at: nowIso,
      updated_at: nowIso,
      is_seed: false,
      jenis_tugas: escapeFormula_(p.jenis_tugas || ''),
      modul: isTruthyBool_(p.modul),
      status_stages: Array.isArray(p.status_stages) ? p.status_stages.join(', ') : String(p.status_stages || ''),
      durasi_pengerjaan: Number(p.durasi_pengerjaan || 0),
      durasi_revisi: Number(p.durasi_revisi || 0),
      mulai_hold: String(p.mulai_hold || ''),
      selesai_hold: String(p.selesai_hold || ''),
      hold_hari_kerja: Number(p.hold_hari_kerja || 0),
      tanggal_mulai: String(p.tanggal_mulai || Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd')),
      tanggal_digunakan: String(p.tanggal_digunakan || ''),
      progress_pct: 0,
      tahap_berikutnya: '—',
      validasi_status: '',
      peringatan_deadline: 'On Progress',
      sub_project: escapeFormula_(String(p.sub_project || '').trim()),
      gdocs_url: extractTaskDocUrl_(p.gdocs_url, p.description)
    };
    applyNotionTaskFormulas_(rec);

    ensureSheetColumn_(tCtx, 'sub_project');
    ensureSheetColumn_(tCtx, 'gdocs_url');
    tCtx.sheet.appendRow(buildRowFromObject_(tCtx.headers, rec));
    var syncedDoc = null;
    if (rec.gdocs_url) {
      syncedDoc = upsertDocumentFromTaskLink_(rec, rec.gdocs_url, req.session);
    }
    recalculateProjectTaskCounters_(projectId);
    appendActivityEvent_({
      entity_type: 'TASKS',
      entity_id: rec.id,
      project_id: projectId,
      entry_type: 'SYSTEM_EVENT',
      body: req.session.name + ' membuat tugas baru "' + rec.title + '" (' + rec.task_key + ') dengan tenggat ' + rec.due_date + '.',
      field_changed: 'status',
      old_value: '',
      new_value: rec.status,
      actor_email: req.session.email,
      actor_name: req.session.name
    });

    return createResponse_('success', { item: rec, syncedDoc: syncedDoc }, 'Tugas berhasil dibuat.', 'OK');
  });
}

function handleTasksUpdate_(req) {
  var p = req.payload;
  var id = String(p.id || '').trim();
  var expectedUpdatedAt = String(p.expected_updated_at || '').trim();
  if (!id || !expectedUpdatedAt) {
    return createResponse_('error', null, 'id dan expected_updated_at wajib disertakan.', 'VALIDATION_ERROR');
  }

  return withScriptLock_(req.action, req.idem, function() {
    var ctx = getSheetContext_('TASKS');
    var found = findRowById_(ctx, id);
    if (!found) return createResponse_('error', null, 'Tugas tidak ditemukan.', 'NOT_FOUND');

    var rec = found.record;
    if (String(rec.updated_at) !== expectedUpdatedAt) {
      return createResponse_('error', { latestRecord: rec }, 'Tugas ini baru saja diperbarui oleh anggota lain. Muat data terbaru.', 'CONFLICT');
    }

    var changes = [];
    var fieldLabels = {
      title: 'Nama Tugas',
      description: 'Catatan Tugas',
      priority: 'Prioritas',
      assignee_email: 'Personel',
      tanggal_mulai: 'Tanggal Mulai',
      due_date: 'Tanggal Tenggat',
      tanggal_digunakan: 'Tanggal Digunakan',
      jenis_tugas: 'Jenis Tugas',
      sub_project: 'Sub Project',
      status_stages: 'Tahap Pengerjaan',
      gdocs_url: 'Link Dokumen',
      durasi_pengerjaan: 'Durasi Pengerjaan',
      durasi_revisi: 'Durasi Revisi',
      hold_hari_kerja: 'Durasi Hold',
      status: 'Status Kanban'
    };
    var prevStagesRaw = String(rec.status_stages || '');
    var prevDurasiRaw = Number(rec.durasi_pengerjaan || 0);
    var prevRevisiRaw = Number(rec.durasi_revisi || 0);
    var prevMulaiHoldRaw = String(rec.mulai_hold || '');
    var prevSelesaiHoldRaw = String(rec.selesai_hold || '');
    var prevHoldDaysRaw = Number(rec.hold_hari_kerja || 0);
    var prevStartRaw = String(rec.tanggal_mulai || '').slice(0, 10);
    if (p.title !== undefined) {
      var newTitleVal = String(p.title || '').trim();
      if (newTitleVal && String(rec.title || '').trim() !== newTitleVal) {
        changes.push({ field: 'title', oldVal: String(rec.title || ''), newVal: newTitleVal });
        rec.title = escapeFormula_(newTitleVal);
      }
    }
    if (p.description !== undefined) {
      var newDescVal = String(p.description || '');
      if (String(rec.description || '') !== newDescVal) {
        changes.push({ field: 'description', oldVal: String(rec.description || '').slice(0, 80), newVal: newDescVal.slice(0, 80) });
        rec.description = escapeFormula_(newDescVal);
      }
    }
    if (p.priority !== undefined) {
      var pr = String(p.priority).trim().toUpperCase();
      if (ENUMS.TASK_PRIORITY.indexOf(pr) === -1) {
        return createResponse_('error', null, 'Prioritas tugas tidak valid.', 'VALIDATION_ERROR');
      }
      if (rec.priority !== pr) {
        changes.push({ field: 'priority', oldVal: rec.priority, newVal: pr });
        rec.priority = pr;
      }
    }
    if (p.assignee_email !== undefined) {
      var newEmail = String(p.assignee_email || '').trim().toLowerCase();
      if (String(rec.assignee_email || '').toLowerCase() !== newEmail) {
        var oldAssigneeLabel = rec.assignee_name || rec.assignee_email || '(kosong)';
        rec.assignee_email = escapeFormula_(newEmail);
        var mem = newEmail ? findActiveAllowlistMember_(newEmail) : null;
        rec.assignee_name = escapeFormula_(mem ? mem.full_name : newEmail);
        changes.push({ field: 'assignee_email', oldVal: oldAssigneeLabel, newVal: rec.assignee_name || '(kosong)' });
      }
    }
    if (p.auto_deadline_rule !== undefined) {
      var rl = String(p.auto_deadline_rule).toUpperCase();
      if (ENUMS.AUTO_DEADLINE_RULE.indexOf(rl) !== -1) rec.auto_deadline_rule = rl;
    }
    if (p.sla_days !== undefined) rec.sla_days = Number(p.sla_days);
    if (p.tanggal_mulai !== undefined) {
      var newStart = String(p.tanggal_mulai || '').trim();
      if (String(rec.tanggal_mulai || '').slice(0, 10) !== newStart) {
        changes.push({ field: 'tanggal_mulai', oldVal: String(rec.tanggal_mulai || '').slice(0, 10), newVal: newStart });
        rec.tanggal_mulai = newStart;
      }
    }
    if (p.due_date !== undefined) {
      var newDue = String(p.due_date || '').trim();
      if (!newDue && rec.auto_deadline_rule !== 'MANUAL') {
        newDue = addBusinessDaysIsoDate_(rec.auto_deadline_rule === 'CUSTOM_SLA' ? rec.sla_days : ENUMS.SLA_DAYS_BY_PRIORITY[rec.priority]);
      }
      if (String(rec.due_date || '').slice(0, 10) !== newDue) {
        changes.push({ field: 'due_date', oldVal: String(rec.due_date || '').slice(0, 10), newVal: newDue });
        rec.due_date = newDue;
      }
    }
    if (p.jenis_tugas !== undefined) {
      var newJenis = String(p.jenis_tugas || '').trim();
      if (String(rec.jenis_tugas || '').trim() !== newJenis) {
        changes.push({ field: 'jenis_tugas', oldVal: String(rec.jenis_tugas || ''), newVal: newJenis });
        rec.jenis_tugas = escapeFormula_(newJenis);
      }
    }
    if (p.modul !== undefined) rec.modul = isTruthyBool_(p.modul);
    if (p.status_stages !== undefined) {
      var newStagesStr = Array.isArray(p.status_stages) ? p.status_stages.join(', ') : String(p.status_stages || '').trim();
      if (String(rec.status_stages || '').trim() !== newStagesStr) {
        changes.push({ field: 'status_stages', oldVal: String(rec.status_stages || ''), newVal: newStagesStr });
        rec.status_stages = newStagesStr;
      }
    }
    if (p.durasi_pengerjaan !== undefined) {
      var newDur = Math.max(0, Math.floor(Number(p.durasi_pengerjaan || 0)));
      if (Number(rec.durasi_pengerjaan || 0) !== newDur) {
        changes.push({ field: 'durasi_pengerjaan', oldVal: String(rec.durasi_pengerjaan || 0) + ' hari', newVal: String(newDur) + ' hari' });
        rec.durasi_pengerjaan = newDur;
      }
    }
    if (p.durasi_revisi !== undefined) {
      var newRev = Number(p.durasi_revisi || 0);
      if (Number(rec.durasi_revisi || 0) !== newRev) {
        changes.push({ field: 'durasi_revisi', oldVal: String(rec.durasi_revisi || 0) + ' hari', newVal: String(newRev) + ' hari' });
        rec.durasi_revisi = newRev;
      }
    }
    if (p.mulai_hold !== undefined) rec.mulai_hold = String(p.mulai_hold || '').trim().slice(0, 10);
    if (p.selesai_hold !== undefined) rec.selesai_hold = String(p.selesai_hold || '').trim().slice(0, 10);
    if (p.hold_hari_kerja !== undefined) rec.hold_hari_kerja = Number(p.hold_hari_kerja || 0);
    if (p.tanggal_digunakan !== undefined) {
      var newTglDig = String(p.tanggal_digunakan || '').trim();
      if (String(rec.tanggal_digunakan || '').slice(0, 10) !== newTglDig) {
        changes.push({ field: 'tanggal_digunakan', oldVal: String(rec.tanggal_digunakan || '').slice(0, 10), newVal: newTglDig });
        rec.tanggal_digunakan = newTglDig;
      }
    }
    if (p.sub_project !== undefined) {
      var newSub = String(p.sub_project || '').trim();
      if (String(rec.sub_project || '').trim() !== newSub) {
        changes.push({ field: 'sub_project', oldVal: String(rec.sub_project || ''), newVal: newSub });
        rec.sub_project = escapeFormula_(newSub);
      }
    }
    if (p.gdocs_url !== undefined) {
      var rawDocUrl = String(p.gdocs_url || '').trim();
      var newDocUrl = rawDocUrl ? normalizeDocUrl_(rawDocUrl) : '';
      if (rawDocUrl && !newDocUrl) {
        return createResponse_('error', null, 'Link dokumen tidak valid. Awali dengan https:// (mis. Google Docs/Drive).', 'VALIDATION_ERROR');
      }
      if (String(rec.gdocs_url || '').trim() !== newDocUrl) {
        changes.push({ field: 'gdocs_url', oldVal: String(rec.gdocs_url || ''), newVal: newDocUrl });
        rec.gdocs_url = newDocUrl;
      }
    }

    var holdOrRevisiChanged =
      String(rec.mulai_hold || '') !== prevMulaiHoldRaw ||
      String(rec.selesai_hold || '') !== prevSelesaiHoldRaw ||
      Number(rec.hold_hari_kerja || 0) !== prevHoldDaysRaw ||
      Number(rec.durasi_revisi || 0) !== prevRevisiRaw ||
      Number(rec.durasi_pengerjaan || 0) !== prevDurasiRaw ||
      String(rec.tanggal_mulai || '').slice(0, 10) !== prevStartRaw ||
      ((String(rec.status_stages || '').indexOf('Hold') !== -1) !== (prevStagesRaw.indexOf('Hold') !== -1)) ||
      ((String(rec.status_stages || '').indexOf('Revisi') !== -1) !== (prevStagesRaw.indexOf('Revisi') !== -1));

    if (holdOrRevisiChanged && String(p.auto_deadline_rule || '').toUpperCase() !== 'MANUAL') {
      rec.auto_deadline_rule = 'CUSTOM_SLA';
    }

    var prevStatus = rec.status;
    var prevDueBeforeFormula = String(rec.due_date || '').slice(0, 10);
    applyNotionTaskFormulas_(rec);
    if (Number(rec.hold_hari_kerja || 0) !== prevHoldDaysRaw) {
      changes.push({ field: 'hold_hari_kerja', oldVal: String(prevHoldDaysRaw) + ' hari', newVal: String(rec.hold_hari_kerja || 0) + ' hari' });
    }
    var newDueAfterFormula = String(rec.due_date || '').slice(0, 10);
    if (newDueAfterFormula !== prevDueBeforeFormula) {
      var dueLogged = false;
      for (var ci = 0; ci < changes.length; ci++) {
        if (changes[ci].field === 'due_date') {
          changes[ci].newVal = newDueAfterFormula;
          dueLogged = true;
          break;
        }
      }
      if (!dueLogged) {
        changes.push({ field: 'due_date', oldVal: prevDueBeforeFormula, newVal: newDueAfterFormula });
      }
    }
    if (rec.status !== prevStatus) {
      changes.push({ field: 'status', oldVal: prevStatus, newVal: rec.status });
    }

    ensureSheetColumn_(ctx, 'sub_project');
    ensureSheetColumn_(ctx, 'gdocs_url');
    ensureSheetColumn_(ctx, 'mulai_hold');
    ensureSheetColumn_(ctx, 'selesai_hold');
    ensureSheetColumn_(ctx, 'hold_hari_kerja');
    var linkedDocUrl = extractTaskDocUrl_(rec.gdocs_url, rec.description);
    if (linkedDocUrl && !rec.gdocs_url) {
      rec.gdocs_url = linkedDocUrl;
    }
    rec.updated_at = formatIsoOffset_(new Date());
    ctx.sheet.getRange(found.rowNumber, 1, 1, ctx.headers.length).setValues([buildRowFromObject_(ctx.headers, rec)]);

    var syncedDoc = null;
    if (linkedDocUrl) {
      syncedDoc = upsertDocumentFromTaskLink_(rec, linkedDocUrl, req.session);
    }

    for (var i = 0; i < changes.length; i++) {
      var lbl = fieldLabels[changes[i].field] || changes[i].field;
      appendActivityEvent_({
        entity_type: 'TASKS',
        entity_id: rec.id,
        project_id: rec.project_id,
        entry_type: 'SYSTEM_EVENT',
        body: req.session.name + ' mengubah ' + lbl + ' pada tugas "' + rec.title + '" (' + rec.task_key + ').',
        field_changed: changes[i].field,
        old_value: changes[i].oldVal,
        new_value: changes[i].newVal,
        actor_email: req.session.email,
        actor_name: req.session.name
      });
    }

    return createResponse_('success', { item: rec, syncedDoc: syncedDoc }, 'Tugas berhasil diperbarui.', 'OK');
  });
}

function handleTasksMoveStatus_(req) {
  var p = req.payload;
  var id = String(p.id || '').trim();
  var expectedUpdatedAt = String(p.expected_updated_at || '').trim();
  var newStatus = String(p.status || '').trim().toUpperCase();

  if (!id || !expectedUpdatedAt || ENUMS.TASK_STATUS.indexOf(newStatus) === -1) {
    return createResponse_('error', null, 'id, expected_updated_at, dan status Kanban valid wajib diisi.', 'VALIDATION_ERROR');
  }

  return withScriptLock_(req.action, req.idem, function() {
    var ctx = getSheetContext_('TASKS');
    var found = findRowById_(ctx, id);
    if (!found) return createResponse_('error', null, 'Tugas tidak ditemukan.', 'NOT_FOUND');

    var rec = found.record;
    if (String(rec.updated_at) !== expectedUpdatedAt) {
      return createResponse_('error', { latestRecord: rec }, 'Status tugas telah dipindahkan oleh anggota lain. Muat data terbaru.', 'CONFLICT');
    }

    var oldStatus = rec.status;
    rec.status = newStatus;
    if (newStatus === 'DONE') {
      // ACC Leader -> bersihkan flag Revisi/Hold agar otomatis pindah ke Tugas Sudah Selesai
      var stageList = String(rec.status_stages || '')
        .split(',')
        .map(function(s) { return s.trim(); })
        .filter(function(s) { return Boolean(s) && s !== 'Revisi' && s !== 'Hold'; });
      rec.status_stages = stageList.join(', ');
      if (String(rec.mulai_hold || '').trim() && !String(rec.selesai_hold || '').trim()) {
        var tzNow = Session.getScriptTimeZone() || 'Asia/Jakarta';
        rec.selesai_hold = Utilities.formatDate(new Date(), tzNow, 'yyyy-MM-dd');
      }
      rec.progress_pct = 100;
      rec.tahap_berikutnya = 'Selesai';
      rec.peringatan_deadline = 'Done';
    }
    if (p.board_order !== undefined && !isNaN(Number(p.board_order))) {
      rec.board_order = Number(p.board_order);
    }
    rec.updated_at = formatIsoOffset_(new Date());
    ctx.sheet.getRange(found.rowNumber, 1, 1, ctx.headers.length).setValues([buildRowFromObject_(ctx.headers, rec)]);

    recalculateProjectTaskCounters_(rec.project_id);
    appendActivityEvent_({
      entity_type: 'TASKS',
      entity_id: rec.id,
      project_id: rec.project_id,
      entry_type: 'SYSTEM_EVENT',
      body: newStatus === 'DONE'
        ? 'ACC Leader: Menyetujui ' + rec.task_key + ' sebagai Selesai (DONE).'
        : 'Memindahkan ' + rec.task_key + ' dari ' + oldStatus + ' ke ' + newStatus + '.',
      field_changed: 'status',
      old_value: oldStatus,
      new_value: newStatus,
      actor_email: req.session.email,
      actor_name: req.session.name
    });

    return createResponse_('success', { item: rec }, 'Status tugas berhasil dipindahkan.', 'OK');
  });
}

function handleTasksDelete_(req) {
  var stepCheck = verifyAndConsumeStepUp_(req, 'tasks.delete');
  if (!stepCheck.ok) return createResponse_('error', null, stepCheck.message, 'FORBIDDEN');

  var id = String(req.payload.id || '').trim();
  var expectedUpdatedAt = String(req.payload.expected_updated_at || '').trim();
  if (!id || !expectedUpdatedAt) {
    return createResponse_('error', null, 'id dan expected_updated_at wajib disertakan.', 'VALIDATION_ERROR');
  }

  return withScriptLock_(req.action, req.idem, function() {
    var ctx = getSheetContext_('TASKS');
    var found = findRowById_(ctx, id);
    if (!found) return createResponse_('error', null, 'Tugas tidak ditemukan.', 'NOT_FOUND');
    var rec = found.record;
    if (String(rec.updated_at) !== expectedUpdatedAt) {
      return createResponse_('error', { latestRecord: rec }, 'Konflik versi saat mengarsipkan tugas.', 'CONFLICT');
    }
    rec.is_archived = true;
    rec.updated_at = formatIsoOffset_(new Date());
    ctx.sheet.getRange(found.rowNumber, 1, 1, ctx.headers.length).setValues([buildRowFromObject_(ctx.headers, rec)]);
    recalculateProjectTaskCounters_(rec.project_id);
    appendActivityEvent_({
      entity_type: 'TASKS',
      entity_id: rec.id,
      project_id: rec.project_id,
      entry_type: 'SYSTEM_EVENT',
      body: 'Tugas ' + rec.task_key + ' diarsipkan.',
      field_changed: 'is_archived',
      old_value: 'false',
      new_value: 'true',
      actor_email: req.session.email,
      actor_name: req.session.name
    });
    return createResponse_('success', { item: rec }, 'Tugas berhasil diarsipkan.', 'OK');
  });
}

/* ============================================================================
 * 6. HANDLER BASIS DATA DOKUMEN (DOCUMENTS — OPTIMISTIC_VERSION)
 * ============================================================================ */

function handleDocsList_(req) {
  var items = readSheetObjects_('DOCUMENTS');
  var p = req.payload;
  var includeArchived = isTruthyBool_(p.includeArchived);
  var projectId = String(p.project_id || '').trim();
  var category = String(p.category || '').trim().toLowerCase();
  var status = String(p.status || '').trim().toUpperCase();
  var tag = String(p.tag || '').trim().toLowerCase();
  var q = String(p.q || '').trim().toLowerCase();

  var filtered = items.filter(function(d) {
    if (!includeArchived && isTruthyBool_(d.is_archived)) return false;
    if (projectId && String(d.project_id) !== projectId) return false;
    if (category && String(d.category || '').toLowerCase() !== category) return false;
    if (status && String(d.status || '').toUpperCase() !== status) return false;
    if (tag && String(d.tags || '').toLowerCase().indexOf(tag) === -1) return false;
    if (q) {
      var hay = (d.title + ' ' + d.category + ' ' + d.tags + ' ' + d.content_markdown).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  return createResponse_('success', { items: filtered, total: filtered.length }, 'Daftar dokumen dimuat.', 'OK');
}

function handleDocsGet_(req) {
  var id = String(req.payload.id || '').trim();
  if (!id) return createResponse_('error', null, 'Parameter id dokumen wajib diisi.', 'VALIDATION_ERROR');
  var ctx = getSheetContext_('DOCUMENTS');
  var found = findRowById_(ctx, id);
  if (!found) return createResponse_('error', null, 'Dokumen tidak ditemukan.', 'NOT_FOUND');
  return createResponse_('success', { item: found.record }, 'Detail dokumen dimuat.', 'OK');
}

function handleDocsCreate_(req) {
  var p = req.payload;
  var projectId = String(p.project_id || '').trim();
  var title = String(p.title || '').trim();
  var category = String(p.category || 'Umum').trim();
  var content = String(p.content_markdown || '');
  var status = String(p.status || 'DRAFT').trim().toUpperCase();

  if (!projectId || !title) {
    return createResponse_('error', null, 'project_id dan title dokumen wajib diisi.', 'VALIDATION_ERROR');
  }
  if (content.length > MAX_DOC_CONTENT_CHARS) {
    return createResponse_('error', null, 'Konten Markdown melebihi batas aman 45.000 karakter.', 'VALIDATION_ERROR');
  }
  if (ENUMS.DOC_STATUS.indexOf(status) === -1) {
    return createResponse_('error', null, 'Status dokumen tidak valid.', 'VALIDATION_ERROR');
  }

  return withScriptLock_(req.action, req.idem, function() {
    var pCtx = getSheetContext_('PROJECTS');
    var pFound = findRowById_(pCtx, projectId);
    if (!pFound || isTruthyBool_(pFound.record.is_archived)) {
      return createResponse_('error', null, 'Proyek tujuan tidak ditemukan.', 'NOT_FOUND');
    }
    var dCtx = getSheetContext_('DOCUMENTS');
    ensureSheetColumn_(dCtx, 'gdocs_url');
    var nowIso = formatIsoOffset_(new Date());
    var rec = {
      id: generateNextId_(dCtx, 'DOC'),
      project_id: projectId,
      parent_doc_id: String(p.parent_doc_id || '').trim(),
      title: escapeFormula_(title),
      category: escapeFormula_(category),
      content_markdown: escapeFormula_(content),
      gdocs_url: normalizeDocUrl_(p.gdocs_url),
      tags: escapeFormula_(p.tags || ''),
      status: status,
      file_id: '',
      file_url: '',
      file_name: '',
      author_email: escapeFormula_(req.session.email),
      last_editor_email: escapeFormula_(req.session.email),
      is_archived: false,
      created_at: nowIso,
      updated_at: nowIso,
      is_seed: false
    };
    dCtx.sheet.appendRow(buildRowFromObject_(dCtx.headers, rec));
    appendActivityEvent_({
      entity_type: 'DOCUMENTS',
      entity_id: rec.id,
      project_id: projectId,
      entry_type: 'SYSTEM_EVENT',
      body: 'Dokumen "' + title + '" dibuat.',
      field_changed: 'status',
      old_value: '',
      new_value: status,
      actor_email: req.session.email,
      actor_name: req.session.name
    });
    return createResponse_('success', { item: rec }, 'Dokumen berhasil dibuat.', 'OK');
  });
}

function handleDocsUpdate_(req) {
  var p = req.payload;
  var id = String(p.id || '').trim();
  var expectedUpdatedAt = String(p.expected_updated_at || '').trim();
  if (!id || !expectedUpdatedAt) {
    return createResponse_('error', null, 'id dan expected_updated_at wajib disertakan.', 'VALIDATION_ERROR');
  }
  if (p.content_markdown !== undefined && String(p.content_markdown).length > MAX_DOC_CONTENT_CHARS) {
    return createResponse_('error', null, 'Konten Markdown melebihi batas 45.000 karakter.', 'VALIDATION_ERROR');
  }

  return withScriptLock_(req.action, req.idem, function() {
    var ctx = getSheetContext_('DOCUMENTS');
    var found = findRowById_(ctx, id);
    if (!found) return createResponse_('error', null, 'Dokumen tidak ditemukan.', 'NOT_FOUND');

    var rec = found.record;
    if (String(rec.updated_at) !== expectedUpdatedAt) {
      return createResponse_('error', { latestRecord: rec }, 'Dokumen telah disunting oleh anggota lain. Muat versi terbaru.', 'CONFLICT');
    }

    var docChanges = [];
    if (p.title !== undefined) {
      var nt = String(p.title || '').trim();
      if (nt && String(rec.title || '').trim() !== nt) {
        docChanges.push({ field: 'title', label: 'Judul Dokumen', oldVal: String(rec.title || ''), newVal: nt });
        rec.title = escapeFormula_(nt);
      }
    }
    if (p.category !== undefined) {
      var nc = String(p.category || '').trim();
      if (String(rec.category || '').trim() !== nc) {
        docChanges.push({ field: 'category', label: 'Kategori', oldVal: String(rec.category || ''), newVal: nc });
        rec.category = escapeFormula_(nc);
      }
    }
    if (p.content_markdown !== undefined) {
      var nmd = String(p.content_markdown || '');
      if (String(rec.content_markdown || '') !== nmd) {
        docChanges.push({ field: 'content_markdown', label: 'Catatan & Ringkasan', oldVal: String(rec.content_markdown || '').slice(0, 60), newVal: nmd.slice(0, 60) || '(dikosongkan)' });
        rec.content_markdown = escapeFormula_(nmd);
      }
    }
    if (p.gdocs_url !== undefined) {
      var rawGdUrl = String(p.gdocs_url || '').trim();
      var gdUrl = rawGdUrl ? normalizeDocUrl_(rawGdUrl) : '';
      if (rawGdUrl && !gdUrl) {
        return createResponse_('error', null, 'Link dokumen tidak valid. Awali dengan https:// (mis. Google Docs/Drive).', 'VALIDATION_ERROR');
      }
      if (String(rec.gdocs_url || '').trim() !== gdUrl) {
        docChanges.push({ field: 'gdocs_url', label: 'Link Dokumen', oldVal: String(rec.gdocs_url || ''), newVal: gdUrl });
        rec.gdocs_url = gdUrl;
      }
    }
    if (p.tags !== undefined) rec.tags = escapeFormula_(String(p.tags));
    if (p.parent_doc_id !== undefined) rec.parent_doc_id = String(p.parent_doc_id || '').trim();
    if (p.status !== undefined) {
      var st = String(p.status).trim().toUpperCase();
      if (ENUMS.DOC_STATUS.indexOf(st) === -1) {
        return createResponse_('error', null, 'Status dokumen tidak valid.', 'VALIDATION_ERROR');
      }
      if (rec.status !== st) {
        docChanges.push({ field: 'status', label: 'Status Dokumen', oldVal: rec.status, newVal: st });
        rec.status = st;
      }
    }

    ensureSheetColumn_(ctx, 'gdocs_url');
    rec.last_editor_email = escapeFormula_(req.session.email);
    rec.updated_at = formatIsoOffset_(new Date());
    ctx.sheet.getRange(found.rowNumber, 1, 1, ctx.headers.length).setValues([buildRowFromObject_(ctx.headers, rec)]);

    if (docChanges.length === 0) {
      docChanges.push({ field: 'content_markdown', label: 'Dokumen', oldVal: '', newVal: 'Diperbarui' });
    }
    for (var di = 0; di < docChanges.length; di++) {
      appendActivityEvent_({
        entity_type: 'DOCUMENTS',
        entity_id: rec.id,
        project_id: rec.project_id,
        entry_type: 'SYSTEM_EVENT',
        body: req.session.name + ' mengubah ' + docChanges[di].label + ' pada dokumen "' + rec.title + '".',
        field_changed: docChanges[di].field,
        old_value: docChanges[di].oldVal,
        new_value: docChanges[di].newVal,
        actor_email: req.session.email,
        actor_name: req.session.name
      });
    }

    return createResponse_('success', { item: rec }, 'Dokumen berhasil diperbarui.', 'OK');
  });
}

function handleDocsDelete_(req) {
  var stepCheck = verifyAndConsumeStepUp_(req, 'docs.delete');
  if (!stepCheck.ok) return createResponse_('error', null, stepCheck.message, 'FORBIDDEN');

  var id = String(req.payload.id || '').trim();
  var expectedUpdatedAt = String(req.payload.expected_updated_at || '').trim();
  if (!id || !expectedUpdatedAt) {
    return createResponse_('error', null, 'id dan expected_updated_at wajib disertakan.', 'VALIDATION_ERROR');
  }

  return withScriptLock_(req.action, req.idem, function() {
    var ctx = getSheetContext_('DOCUMENTS');
    var found = findRowById_(ctx, id);
    if (!found) return createResponse_('error', null, 'Dokumen tidak ditemukan.', 'NOT_FOUND');
    var rec = found.record;
    if (String(rec.updated_at) !== expectedUpdatedAt) {
      return createResponse_('error', { latestRecord: rec }, 'Konflik versi saat mengarsipkan dokumen.', 'CONFLICT');
    }
    rec.is_archived = true;
    rec.status = 'ARCHIVED';
    rec.last_editor_email = escapeFormula_(req.session.email);
    rec.updated_at = formatIsoOffset_(new Date());
    ctx.sheet.getRange(found.rowNumber, 1, 1, ctx.headers.length).setValues([buildRowFromObject_(ctx.headers, rec)]);
    appendActivityEvent_({
      entity_type: 'DOCUMENTS',
      entity_id: rec.id,
      project_id: rec.project_id,
      entry_type: 'SYSTEM_EVENT',
      body: 'Dokumen "' + rec.title + '" diarsipkan.',
      field_changed: 'is_archived',
      old_value: 'false',
      new_value: 'true',
      actor_email: req.session.email,
      actor_name: req.session.name
    });
    return createResponse_('success', { item: rec }, 'Dokumen berhasil diarsipkan.', 'OK');
  });
}

/* ============================================================================
 * 7. HANDLER KOMENTAR & RIWAYAT AKTIVITAS (DELTA_LOCK_ONLY — Gate G-11)
 * ============================================================================ */

function handleActivityList_(req) {
  var items = readSheetObjects_('ACTIVITY_COMMENTS');
  var p = req.payload;
  var projectId = String(p.project_id || '').trim();
  var entityType = String(p.entity_type || '').trim().toUpperCase();
  var entityId = String(p.entity_id || '').trim();
  var entryType = String(p.entry_type || '').trim().toUpperCase();
  var limit = Math.min(200, Math.max(1, Number(p.limit || 100)));

  var filtered = items.filter(function(a) {
    if (projectId && String(a.project_id) !== projectId) return false;
    if (entityType && String(a.entity_type).toUpperCase() !== entityType) return false;
    if (entityId && String(a.entity_id) !== entityId) return false;
    if (entryType && String(a.entry_type).toUpperCase() !== entryType) return false;
    return true;
  });

  filtered.sort(function(a, b) {
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });

  var sliced = filtered.slice(0, limit);
  return createResponse_('success', { items: sliced, total: filtered.length }, 'Riwayat aktivitas dimuat.', 'OK');
}

function handleCommentsCreate_(req) {
  var rl = checkRateLimitWindow_('rl:comment:' + req.session.email, 20, 60);
  if (!rl.allowed) {
    return createResponse_('error', null, 'Batas pengiriman komentar tercapai. Tunggu sebentar.', 'FORBIDDEN', {
      retryAfterSeconds: rl.retryAfterSeconds
    });
  }

  var p = req.payload;
  var entityType = String(p.entity_type || '').trim().toUpperCase();
  var entityId = String(p.entity_id || '').trim();
  var projectId = String(p.project_id || '').trim();
  var body = String(p.body || '').trim();

  if (ENUMS.ACTIVITY_ENTITY_TYPE.indexOf(entityType) === -1 || !entityId || !body) {
    return createResponse_('error', null, 'entity_type valid, entity_id, dan isi komentar wajib diisi.', 'VALIDATION_ERROR');
  }
  if (body.length > 4000) {
    return createResponse_('error', null, 'Panjang komentar maksimal 4.000 karakter.', 'VALIDATION_ERROR');
  }

  // DELTA_LOCK_ONLY (Gate G-11): append-only di dalam LockService tanpa cek expected_updated_at
  return withScriptLock_(req.action, req.idem, function() {
    var targetCtx = getSheetContext_(entityType);
    var targetFound = findRowById_(targetCtx, entityId);
    if (!targetFound) {
      return createResponse_('error', null, 'Entitas target komentar tidak ditemukan.', 'NOT_FOUND');
    }

    var resolvedProjectId = projectId || (entityType === 'PROJECTS' ? entityId : String(targetFound.record.project_id || ''));
    var rec = appendActivityEvent_({
      entity_type: entityType,
      entity_id: entityId,
      project_id: resolvedProjectId,
      entry_type: 'COMMENT',
      body: body,
      field_changed: '',
      old_value: '',
      new_value: '',
      actor_email: req.session.email,
      actor_name: req.session.name
    });

    // Delta increment comment_count pada TASKS tanpa mengganggu updated_at versi edit
    if (entityType === 'TASKS') {
      var colIdx = targetCtx.headers.indexOf('comment_count') + 1;
      if (colIdx > 0) {
        var currentCount = Number(targetFound.record.comment_count || 0);
        targetCtx.sheet.getRange(targetFound.rowNumber, colIdx).setValue(currentCount + 1);
      }
    }

    return createResponse_('success', { item: rec }, 'Komentar berhasil ditambahkan.', 'OK');
  });
}

/* ============================================================================
 * 8. HANDLER UNGGAHAN GOOGLE DRIVE PRIVATE (Gate U-10 & Magic Bytes)
 * ============================================================================ */

function sanitizeFileName_(name, mimeType) {
  var base = String(name || 'lampiran').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  var extMap = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'application/pdf': '.pdf'
  };
  var ext = extMap[mimeType] || '';
  if (ext && base.toLowerCase().slice(-ext.length) !== ext) {
    base += ext;
  }
  return base;
}

function verifyMagicBytes_(bytes, mimeType) {
  if (!bytes || bytes.length < 12) return false;
  function u8(idx) {
    return bytes[idx] & 0xFF;
  }
  if (mimeType === 'image/jpeg') {
    return u8(0) === 0xFF && u8(1) === 0xD8 && u8(2) === 0xFF;
  }
  if (mimeType === 'image/png') {
    return u8(0) === 0x89 && u8(1) === 0x50 && u8(2) === 0x4E && u8(3) === 0x47 &&
           u8(4) === 0x0D && u8(5) === 0x0A && u8(6) === 0x1A && u8(7) === 0x0A;
  }
  if (mimeType === 'image/webp') {
    return u8(0) === 0x52 && u8(1) === 0x49 && u8(2) === 0x46 && u8(3) === 0x46 &&
           u8(8) === 0x57 && u8(9) === 0x45 && u8(10) === 0x42 && u8(11) === 0x50;
  }
  if (mimeType === 'application/pdf') {
    return u8(0) === 0x25 && u8(1) === 0x50 && u8(2) === 0x44 && u8(3) === 0x46;
  }
  return false;
}

function getOrCreateSubfolder_(parentFolder, childName) {
  var iter = parentFolder.getFoldersByName(childName);
  if (iter.hasNext()) {
    return iter.next();
  }
  var sub = parentFolder.createFolder(childName);
  sub.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  return sub;
}

function resolveEntityDriveFolder_(projectCode, folderSegment, entityId) {
  var root = ensureRootDriveFolder_();
  var projFolder = getOrCreateSubfolder_(root, String(projectCode || 'GENERAL').toUpperCase());
  var typeFolder = getOrCreateSubfolder_(projFolder, folderSegment);
  return getOrCreateSubfolder_(typeFolder, entityId);
}

function handleFileTicket_(req) {
  var rl = checkRateLimitWindow_('rl:ticket:' + req.session.email, 15, 60);
  if (!rl.allowed) {
    return createResponse_('error', null, 'Batas permintaan tiket unggahan tercapai. Tunggu 1 menit.', 'FORBIDDEN', {
      retryAfterSeconds: rl.retryAfterSeconds
    });
  }

  var entity = String(req.payload.entity || '').trim().toLowerCase();
  var entityId = String(req.payload.entityId || '').trim();
  var cfg = ENTITY_UPLOAD_CONFIG_[entity];
  if (!cfg || !entityId) {
    return createResponse_('error', null, 'entity (tasks/documents) dan entityId wajib valid.', 'VALIDATION_ERROR');
  }

  var ctx = getSheetContext_(cfg.sheetName);
  var found = findRowById_(ctx, entityId);
  if (!found || isTruthyBool_(found.record.is_archived)) {
    return createResponse_('error', null, 'Data target unggahan tidak ditemukan atau sudah diarsipkan.', 'NOT_FOUND');
  }

  var ticket = generateRandomSecret_(32);
  CacheService.getScriptCache().put(
    'uploadticket:' + ticket,
    JSON.stringify({
      entity: entity,
      entityId: entityId,
      email: req.session.email
    }),
    300
  );

  return createResponse_('success', {
    ticket: ticket,
    expiresInSeconds: 300,
    maxSizeMb: 5,
    visibility: 'private',
    allowedMime: cfg.allowedMime
  }, 'Tiket unggahan Drive Private diterbitkan.', 'OK');
}

function executePrivateDriveUpload_(req, isReplace) {
  var rl = checkRateLimitWindow_('rl:upload:' + req.session.email, 15, 60);
  if (!rl.allowed) {
    return createResponse_('error', null, 'Batas unggahan file tercapai. Tunggu sebentar.', 'FORBIDDEN', {
      retryAfterSeconds: rl.retryAfterSeconds
    });
  }

  var p = req.payload;
  var ticket = String(p.ticket || '').trim();
  var entity = String(p.entity || '').trim().toLowerCase();
  var entityId = String(p.entityId || '').trim();
  var mimeType = String(p.mimeType || '').trim().toLowerCase();
  var base64Data = String(p.base64Data || '').replace(/^data:[^;]+;base64,/, '');
  var cfg = ENTITY_UPLOAD_CONFIG_[entity];

  if (!ticket || !cfg || !entityId || !mimeType || !base64Data) {
    return createResponse_('error', null, 'ticket, entity, entityId, mimeType, dan base64Data wajib diisi.', 'VALIDATION_ERROR');
  }
  if (cfg.allowedMime.indexOf(mimeType) === -1) {
    return createResponse_('error', null, 'Tipe file tidak diizinkan. Gunakan JPEG, PNG, WebP, atau PDF.', 'VALIDATION_ERROR');
  }

  var bytes;
  try {
    bytes = Utilities.base64Decode(base64Data);
  } catch (decodeErr) {
    return createResponse_('error', null, 'Data Base64 lampiran rusak.', 'VALIDATION_ERROR');
  }
  if (bytes.length > cfg.maxBytes) {
    return createResponse_('error', null, 'Ukuran berkas melebihi batas maksimal 5 MB.', 'VALIDATION_ERROR');
  }
  if (!verifyMagicBytes_(bytes, mimeType)) {
    return createResponse_('error', null, 'Isi biner file tidak cocok dengan tipe MIME yang dinyatakan.', 'VALIDATION_ERROR');
  }

  return withScriptLock_(req.action, req.idem, function() {
    var cache = CacheService.getScriptCache();
    var tKey = 'uploadticket:' + ticket;
    var rawTicket = cache.get(tKey);
    if (!rawTicket) {
      return createResponse_('error', null, 'Tiket unggahan tidak valid atau sudah kedaluwarsa.', 'NOT_FOUND');
    }
    var tInfo = JSON.parse(rawTicket);
    if (tInfo.entity !== entity || tInfo.entityId !== entityId || tInfo.email !== req.session.email) {
      return createResponse_('error', null, 'Tiket unggahan tidak sesuai dengan entitas atau pengguna.', 'FORBIDDEN');
    }

    var ctx = getSheetContext_(cfg.sheetName);
    var found = findRowById_(ctx, entityId);
    if (!found || isTruthyBool_(found.record.is_archived)) {
      return createResponse_('error', null, 'Entitas target tidak ditemukan.', 'NOT_FOUND');
    }

    var rec = found.record;
    if (isReplace && p.expected_updated_at && String(rec.updated_at) !== String(p.expected_updated_at)) {
      return createResponse_('error', { latestRecord: rec }, 'Data telah diubah oleh anggota lain sebelum penggantian lampiran.', 'CONFLICT');
    }

    cache.remove(tKey);

    var projectCode = 'GENERAL';
    if (rec.project_id) {
      var pCtx = getSheetContext_('PROJECTS');
      var pFound = findRowById_(pCtx, rec.project_id);
      if (pFound && pFound.record.project_code) {
        projectCode = pFound.record.project_code;
      }
    }

    var safeName = sanitizeFileName_(p.fileName, mimeType);
    var targetFolder = resolveEntityDriveFolder_(projectCode, cfg.folderSegment, entityId);
    var blob = Utilities.newBlob(bytes, mimeType, safeName);
    var createdFile = targetFolder.createFile(blob);
    // Gate U-10: Wajib PRIVATE mutlak untuk entitas CONFIDENTIAL
    createdFile.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);

    var oldFileId = String(rec.file_id || '');
    try {
      rec.file_id = createdFile.getId();
      rec.file_url = 'https://drive.google.com/file/d/' + createdFile.getId() + '/view';
      rec.file_name = escapeFormula_(safeName);
      rec.updated_at = formatIsoOffset_(new Date());
      if (cfg.sheetName === 'DOCUMENTS') {
        rec.last_editor_email = escapeFormula_(req.session.email);
      }
      ctx.sheet.getRange(found.rowNumber, 1, 1, ctx.headers.length).setValues([buildRowFromObject_(ctx.headers, rec)]);
    } catch (sheetErr) {
      createdFile.setTrashed(true);
      throw sheetErr;
    }

    if (isReplace && oldFileId && oldFileId !== createdFile.getId()) {
      try {
        DriveApp.getFileById(oldFileId).setTrashed(true);
      } catch (trashErr) {
        // Abaikan jika file lama sudah dihapus manual
      }
    }

    appendActivityEvent_({
      entity_type: cfg.sheetName,
      entity_id: entityId,
      project_id: rec.project_id || '',
      entry_type: 'SYSTEM_EVENT',
      body: (isReplace ? 'Mengganti' : 'Mengunggah') + ' lampiran Private: ' + safeName,
      field_changed: 'file_name',
      old_value: isReplace ? oldFileId : '',
      new_value: safeName,
      actor_email: req.session.email,
      actor_name: req.session.name
    });

    return createResponse_('success', {
      file_id: rec.file_id,
      file_url: rec.file_url,
      file_name: rec.file_name,
      visibility: 'private',
      item: rec
    }, 'Lampiran berhasil disimpan secara Private di Google Drive.', 'OK');
  });
}

function handleFileUpload_(req) {
  return executePrivateDriveUpload_(req, false);
}

function handleFileReplace_(req) {
  return executePrivateDriveUpload_(req, true);
}

function handleFileDelete_(req) {
  var stepCheck = verifyAndConsumeStepUp_(req, 'file.delete');
  if (!stepCheck.ok) return createResponse_('error', null, stepCheck.message, 'FORBIDDEN');

  var p = req.payload;
  var entity = String(p.entity || '').trim().toLowerCase();
  var entityId = String(p.entityId || '').trim();
  var expectedUpdatedAt = String(p.expected_updated_at || '').trim();
  var cfg = ENTITY_UPLOAD_CONFIG_[entity];
  if (!cfg || !entityId || !expectedUpdatedAt) {
    return createResponse_('error', null, 'entity, entityId, dan expected_updated_at wajib diisi.', 'VALIDATION_ERROR');
  }

  return withScriptLock_(req.action, req.idem, function() {
    var ctx = getSheetContext_(cfg.sheetName);
    var found = findRowById_(ctx, entityId);
    if (!found) return createResponse_('error', null, 'Entitas tidak ditemukan.', 'NOT_FOUND');

    var rec = found.record;
    if (String(rec.updated_at) !== expectedUpdatedAt) {
      return createResponse_('error', { latestRecord: rec }, 'Konflik versi saat menghapus lampiran.', 'CONFLICT');
    }

    var oldFileId = String(rec.file_id || '');
    var oldFileName = String(rec.file_name || '');
    if (oldFileId) {
      try {
        DriveApp.getFileById(oldFileId).setTrashed(true);
      } catch (err) {
        // File sudah tidak ada di Drive
      }
    }

    rec.file_id = '';
    rec.file_url = '';
    rec.file_name = '';
    rec.updated_at = formatIsoOffset_(new Date());
    ctx.sheet.getRange(found.rowNumber, 1, 1, ctx.headers.length).setValues([buildRowFromObject_(ctx.headers, rec)]);

    appendActivityEvent_({
      entity_type: cfg.sheetName,
      entity_id: entityId,
      project_id: rec.project_id || '',
      entry_type: 'SYSTEM_EVENT',
      body: 'Menghapus lampiran: ' + (oldFileName || oldFileId),
      field_changed: 'file_name',
      old_value: oldFileName,
      new_value: '',
      actor_email: req.session.email,
      actor_name: req.session.name
    });

    return createResponse_('success', { item: rec }, 'Lampiran berhasil dihapus.', 'OK');
  });
}

/* ============================================================================
 * 9. HANDLER TIM (ALLOWLIST) & ADMINISTRASI SISTEM
 * ============================================================================ */

function handleTeamList_(req) {
  var items = readSheetObjects_('ALLOWLIST');
  var statusFilter = String(req.payload.status || '').trim().toUpperCase();
  var filtered = items.filter(function(u) {
    if (statusFilter && String(u.status).toUpperCase() !== statusFilter) return false;
    return true;
  });
  return createResponse_('success', { items: filtered, total: filtered.length }, 'Daftar anggota tim dimuat.', 'OK');
}

function handleTeamUpsert_(req) {
  var p = req.payload;
  var email = String(p.email || '').trim().toLowerCase();
  var fullName = String(p.full_name || '').trim();
  var role = String(p.role || 'MEMBER').trim().toUpperCase();
  var department = String(p.department || '').trim();
  var status = String(p.status || 'ACTIVE').trim().toUpperCase();

  if (!email || email.indexOf('@') === -1 || !fullName) {
    return createResponse_('error', null, 'Email valid dan full_name wajib diisi.', 'VALIDATION_ERROR');
  }
  if (ENUMS.ROLES.indexOf(role) === -1 || ENUMS.ALLOWLIST_STATUS.indexOf(status) === -1) {
    return createResponse_('error', null, 'Role atau status anggota tidak valid.', 'VALIDATION_ERROR');
  }

  return withScriptLock_(req.action, req.idem, function() {
    var ctx = getSheetContext_('ALLOWLIST');
    var nowIso = formatIsoOffset_(new Date());

    if (p.id) {
      var found = findRowById_(ctx, p.id);
      if (!found) return createResponse_('error', null, 'Anggota tidak ditemukan.', 'NOT_FOUND');
      var rec = found.record;
      if (p.expected_updated_at && String(rec.updated_at) !== String(p.expected_updated_at)) {
        return createResponse_('error', { latestRecord: rec }, 'Data anggota telah diubah oleh Admin lain.', 'CONFLICT');
      }
      rec.email = escapeFormula_(email);
      rec.full_name = escapeFormula_(fullName);
      rec.role = role;
      rec.department = escapeFormula_(department);
      rec.status = status;
      rec.updated_at = nowIso;
      ctx.sheet.getRange(found.rowNumber, 1, 1, ctx.headers.length).setValues([buildRowFromObject_(ctx.headers, rec)]);
      return createResponse_('success', { item: rec }, 'Data anggota tim diperbarui.', 'OK');
    }

    var all = readSheetObjects_('ALLOWLIST');
    for (var i = 0; i < all.length; i++) {
      if (String(all[i].email).toLowerCase() === email) {
        return createResponse_('error', null, 'Email ' + email + ' sudah terdaftar pada ALLOWLIST.', 'CONFLICT');
      }
    }

    var newRec = {
      id: generateNextId_(ctx, 'USR'),
      email: escapeFormula_(email),
      full_name: escapeFormula_(fullName),
      role: role,
      department: escapeFormula_(department),
      status: status,
      created_at: nowIso,
      updated_at: nowIso,
      is_seed: false
    };
    ctx.sheet.appendRow(buildRowFromObject_(ctx.headers, newRec));
    return createResponse_('success', { item: newRec }, 'Anggota tim baru berhasil ditambahkan.', 'OK');
  });
}

function handleProfileUpdate_(req) {
  var p = req.payload || {};
  var sessionEmail = String((req.session && req.session.email) || '').trim().toLowerCase();
  if (!sessionEmail) {
    return createResponse_('error', null, 'Sesi pengguna tidak ditemukan.', 'UNAUTHORIZED');
  }

  var rawAvatarUrl = p.avatar_url === undefined || p.avatar_url === null ? '' : String(p.avatar_url).trim();
  if (rawAvatarUrl) {
    var isDataImg = /^data:image\/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/.test(rawAvatarUrl);
    var isHttpsUrl = /^https:\/\//i.test(rawAvatarUrl) && rawAvatarUrl.length <= 1024;
    if (!isDataImg && !isHttpsUrl) {
      return createResponse_('error', null, 'Format foto profil tidak didukung (gunakan JPG/PNG/WebP atau URL HTTPS).', 'VALIDATION_ERROR');
    }
    if (rawAvatarUrl.length > 45000) {
      return createResponse_('error', null, 'Ukuran foto profil terlalu besar untuk disimpan. Silakan pilih gambar yang lebih kecil.', 'VALIDATION_ERROR');
    }
  }

  var allowedStyles = ['auto', 'glasses', 'headphones', 'beret', 'sprout', 'star', 'hoodie'];
  var avatarStyle = String(p.avatar_style || 'auto').trim().toLowerCase();
  if (allowedStyles.indexOf(avatarStyle) === -1) {
    avatarStyle = 'auto';
  }

  var tagline = String(p.tagline || '').trim();
  if (tagline.length > 60) {
    tagline = tagline.slice(0, 60);
  }

  return withScriptLock_(req.action, req.idem, function() {
    var ctx = getSheetContext_('ALLOWLIST');
    ensureSheetColumn_(ctx, 'avatar_url');
    ensureSheetColumn_(ctx, 'avatar_style');
    ensureSheetColumn_(ctx, 'tagline');

    var rows = readSheetObjects_('ALLOWLIST');
    var targetRowNumber = -1;
    var rec = null;
    for (var i = 0; i < rows.length; i++) {
      var rowEmail = String(rows[i].email || '').trim().toLowerCase();
      var altEmail = String(rows[i].alt_email || '').trim().toLowerCase();
      if (rowEmail === sessionEmail || (altEmail && altEmail === sessionEmail)) {
        targetRowNumber = i + 2;
        rec = rows[i];
        break;
      }
    }

    if (!rec || targetRowNumber < 2) {
      return createResponse_('error', null, 'Profil anggota tidak ditemukan pada ALLOWLIST.', 'NOT_FOUND');
    }

    var nowIso = formatIsoOffset_(new Date());
    rec.avatar_url = rawAvatarUrl;
    rec.avatar_style = avatarStyle;
    rec.tagline = escapeFormula_(tagline);
    rec.updated_at = nowIso;

    ctx.sheet.getRange(targetRowNumber, 1, 1, ctx.headers.length).setValues([buildRowFromObject_(ctx.headers, rec)]);
    if (typeof invalidateSheetCache_ === 'function') {
      invalidateSheetCache_('ALLOWLIST');
    }
    return createResponse_('success', { item: rec }, 'Profil & avatar berhasil disimpan ke Google Sheets.', 'OK');
  });
}

function buildDiagnosticsReport_() {
  var props = PropertiesService.getScriptProperties();
  var ss = getAppSpreadsheet_(false);
  var sheetNames = Object.keys(DB_SCHEMAS);
  var sheetChecks = {};
  var allHealthy = true;
  var totalSeedRows = 0;

  for (var i = 0; i < sheetNames.length; i++) {
    var name = sheetNames[i];
    var sh = ss.getSheetByName(name);
    if (!sh) {
      sheetChecks[name] = { exists: false, rows: 0, seedRows: 0 };
      allHealthy = false;
      continue;
    }
    var objs = readSheetObjects_(name);
    var seedCount = objs.filter(function(r) { return isTruthyBool_(r.is_seed); }).length;
    totalSeedRows += seedCount;
    sheetChecks[name] = {
      exists: true,
      rows: objs.length,
      seedRows: seedCount,
      classification: DB_CLASSIFICATIONS[name],
      concurrencyMode: DB_CONCURRENCY_MODES[name]
    };
  }

  var driveFolderId = props.getProperty('DRIVE_ROOT_FOLDER_ID') || '';
  var driveOk = false;
  if (driveFolderId) {
    try {
      driveOk = !DriveApp.getFolderById(driveFolderId).isTrashed();
    } catch (err) {
      driveOk = false;
    }
  }

  return {
    ok: allHealthy && driveOk,
    appName: APP_NAME,
    kbVersion: KB_VERSION,
    schemaVersion: SCHEMA_VERSION,
    accessProfile: ACCESS_PROFILE,
    timeZone: ss.getSpreadsheetTimeZone(),
    spreadsheetId: ss.getId(),
    driveRootReady: driveOk,
    googleClientIdSet: Boolean(props.getProperty('GOOGLE_CLIENT_ID')),
    adminPassphraseReady: Boolean(props.getProperty('ADMIN_PASSPHRASE_HASH')),
    adminPinReady: Boolean(props.getProperty('ADMIN_PIN_HASH')),
    supabaseMirrorConfigured: isSupabaseMirrorConfigured_(),
    totalSeedRows: totalSeedRows,
    sheets: sheetChecks
  };
}

function handleAdminDiagnostics_(req) {
  var report = buildDiagnosticsReport_();
  return createResponse_('success', report, 'Diagnostik sistem Hikmahku Hub berhasil dimuat.', 'OK');
}

function handleAdminPurgeSeed_(req) {
  var stepCheck = verifyAndConsumeStepUp_(req, 'admin.purgeSeed');
  if (!stepCheck.ok) return createResponse_('error', null, stepCheck.message, 'FORBIDDEN');

  return withScriptLock_(req.action, req.idem, function() {
    var sheetNames = ['ACTIVITY_COMMENTS', 'DOCUMENTS', 'TASKS', 'PROJECTS', 'ALLOWLIST'];
    var removed = {};
    for (var i = 0; i < sheetNames.length; i++) {
      var name = sheetNames[i];
      var ctx = getSheetContext_(name);
      var seedIdx = ctx.headers.indexOf('is_seed');
      var emailIdx = ctx.headers.indexOf('email');
      var kept = [];
      var delCount = 0;
      for (var r = 0; r < ctx.values.length; r++) {
        var row = ctx.values[r];
        var isSeed = seedIdx >= 0 && isTruthyBool_(row[seedIdx]);
        // Jangan hapus akun admin yang sedang login meski berstatus seed
        var isCurrentAdmin = name === 'ALLOWLIST' && emailIdx >= 0 && String(row[emailIdx]).toLowerCase() === req.session.email;
        if (isSeed && !isCurrentAdmin) {
          delCount += 1;
        } else {
          kept.push(row);
        }
      }
      if (delCount > 0) {
        if (ctx.sheet.getLastRow() > 1) {
          ctx.sheet.getRange(2, 1, ctx.sheet.getLastRow() - 1, ctx.headers.length).clearContent();
        }
        if (kept.length > 0) {
          ctx.sheet.getRange(2, 1, kept.length, ctx.headers.length).setValues(kept);
        }
      }
      removed[name] = delCount;
    }
    return createResponse_('success', { removed: removed }, 'Data sampel (seed) berhasil dibersihkan.', 'OK');
  });
}

/* ============================================================================
 * 10. SUPABASE READ-MIRROR SYNC ENGINE (Google Sheets = 100% Source of Truth)
 * ============================================================================
 * ScriptProperties yang dibutuhkan (diatur di Project Settings -> Script Properties):
 * - SUPABASE_URL              : https://<project-ref>.supabase.co
 * - SUPABASE_SERVICE_ROLE_KEY : service_role key (HANYA di Apps Script & Edge Function)
 * - SUPABASE_MIRROR_ENABLED   : 'true' (opsional; otomatis aktif jika 2 properti di atas terisi)
 * ============================================================================ */

var SUPABASE_MIRROR_SHEETS_ = ['ALLOWLIST', 'PROJECTS', 'TASKS', 'DOCUMENTS', 'ACTIVITY_COMMENTS'];

function getSupabaseMirrorConfig_() {
  var props = PropertiesService.getScriptProperties();
  var url = String(props.getProperty('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
  var serviceKey = String(props.getProperty('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
  var enabledFlag = String(props.getProperty('SUPABASE_MIRROR_ENABLED') || 'true').trim().toLowerCase();
  var enabled = enabledFlag !== 'false' && enabledFlag !== '0' && Boolean(url) && Boolean(serviceKey);
  return {
    enabled: enabled,
    url: url,
    serviceKey: serviceKey
  };
}

function isSupabaseMirrorConfigured_() {
  return getSupabaseMirrorConfig_().enabled;
}

function toSafeInt_(val, fallback) {
  var n = Number(val);
  return isNaN(n) || !isFinite(n) ? (fallback || 0) : Math.round(n);
}

function normalizeRowForSupabase_(sheetName, raw) {
  var obj = {};
  var keys = Object.keys(raw || {});
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    var v = raw[k];
    if (v instanceof Date) {
      obj[k] = formatIsoOffset_(v);
    } else if (v === null || v === undefined) {
      obj[k] = '';
    } else {
      obj[k] = v;
    }
  }

  // Normalisasi tipe boolean & integer agar RPC Postgres tidak gagal casting
  if (sheetName === 'ALLOWLIST') {
    obj.is_seed = isTruthyBool_(obj.is_seed);
    obj.alt_emails = String(obj.alt_emails || obj.alt_email || '');
  } else if (sheetName === 'PROJECTS') {
    obj.task_count = toSafeInt_(obj.task_count, 0);
    obj.completed_task_count = toSafeInt_(obj.completed_task_count, 0);
    obj.is_archived = isTruthyBool_(obj.is_archived);
    obj.is_seed = isTruthyBool_(obj.is_seed);
  } else if (sheetName === 'TASKS') {
    obj.sla_days = toSafeInt_(obj.sla_days, 5);
    obj.board_order = toSafeInt_(obj.board_order, 0);
    obj.comment_count = toSafeInt_(obj.comment_count, 0);
    obj.is_archived = isTruthyBool_(obj.is_archived);
    obj.is_seed = isTruthyBool_(obj.is_seed);
    obj.modul = isTruthyBool_(obj.modul);
    obj.durasi_pengerjaan = toSafeInt_(obj.durasi_pengerjaan, 0);
    obj.durasi_revisi = toSafeInt_(obj.durasi_revisi, 0);
    obj.hold_hari_kerja = toSafeInt_(obj.hold_hari_kerja, 0);
    obj.progress_pct = toSafeInt_(obj.progress_pct, 0);
  } else if (sheetName === 'DOCUMENTS') {
    obj.is_archived = isTruthyBool_(obj.is_archived);
    obj.is_seed = isTruthyBool_(obj.is_seed);
  } else if (sheetName === 'ACTIVITY_COMMENTS') {
    obj.is_seed = isTruthyBool_(obj.is_seed);
  }

  return obj;
}

function mapActionToAffectedSheets_(action) {
  var a = String(action || '').trim();
  if (a.indexOf('projects.') === 0) {
    return a === 'projects.delete'
      ? ['PROJECTS', 'TASKS', 'ACTIVITY_COMMENTS']
      : ['PROJECTS', 'ACTIVITY_COMMENTS'];
  }
  if (a.indexOf('tasks.') === 0) {
    return ['TASKS', 'PROJECTS', 'DOCUMENTS', 'ACTIVITY_COMMENTS'];
  }
  if (a.indexOf('docs.') === 0) {
    return ['DOCUMENTS', 'ACTIVITY_COMMENTS'];
  }
  if (a === 'comments.create') {
    return ['ACTIVITY_COMMENTS', 'TASKS', 'PROJECTS', 'DOCUMENTS'];
  }
  if (a.indexOf('file.') === 0) {
    return ['TASKS', 'DOCUMENTS', 'ACTIVITY_COMMENTS'];
  }
  if (a === 'team.upsert' || a === 'profile.update') {
    return ['ALLOWLIST'];
  }
  if (a === 'admin.purgeSeed') {
    return SUPABASE_MIRROR_SHEETS_.slice();
  }
  return [];
}

function syncSheetToSupabase_(sheetName, source, action) {
  var cfg = getSupabaseMirrorConfig_();
  if (!cfg.enabled) {
    return { ok: false, skipped: true, reason: 'Supabase mirror belum dikonfigurasi.' };
  }
  try {
    var rows = readSheetObjects_(sheetName);
    var normalized = [];
    for (var i = 0; i < rows.length; i++) {
      if (!rows[i] || !rows[i].id) continue;
      normalized.push(normalizeRowForSupabase_(sheetName, rows[i]));
    }

    var endpoint = cfg.url + '/rest/v1/rpc/hikmahku_replace_sheet_mirror';
    var res = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      headers: {
        apikey: cfg.serviceKey,
        Authorization: 'Bearer ' + cfg.serviceKey
      },
      payload: JSON.stringify({
        p_sheet_name: sheetName,
        p_rows: normalized,
        p_source: source || 'gas-write-through',
        p_action: action || ''
      }),
      muteHttpExceptions: true
    });

    var code = res.getResponseCode();
    var text = res.getContentText();
    if (code >= 200 && code < 300) {
      return { ok: true, sheet: sheetName, rowCount: normalized.length, response: text };
    }
    console.warn('Supabase sync failed [' + sheetName + '] HTTP ' + code + ': ' + text);
    return { ok: false, sheet: sheetName, httpStatus: code, error: text };
  } catch (err) {
    console.warn('Supabase sync exception [' + sheetName + ']: ' + (err && err.message ? err.message : err));
    return { ok: false, sheet: sheetName, error: String(err && err.message ? err.message : err) };
  }
}

function syncAffectedSheetsToSupabase_(action) {
  if (!isSupabaseMirrorConfigured_()) return;
  var sheets = mapActionToAffectedSheets_(action);
  for (var i = 0; i < sheets.length; i++) {
    syncSheetToSupabase_(sheets[i], 'gas-write-through', action);
  }
}

/**
 * Sinkronisasi penuh seluruh 5 sheet dari Google Sheets -> Supabase.
 * Dapat dijalankan manual dari editor Apps Script atau lewat time-driven trigger.
 * Google Sheets selalu menjadi sumber kebenaran utama (Sheets wins).
 */
function syncAllToSupabase() {
  var cfg = getSupabaseMirrorConfig_();
  if (!cfg.enabled) {
    return {
      ok: false,
      message: 'SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY belum diisi di Script Properties.'
    };
  }
  var results = {};
  var allOk = true;
  for (var i = 0; i < SUPABASE_MIRROR_SHEETS_.length; i++) {
    var sheetName = SUPABASE_MIRROR_SHEETS_[i];
    var r = syncSheetToSupabase_(sheetName, 'gas-reconcile', 'syncAllToSupabase');
    results[sheetName] = { ok: r.ok, rowCount: r.rowCount || 0, error: r.error || '' };
    if (!r.ok) allOk = false;
  }
  return {
    ok: allOk,
    syncedAt: formatIsoOffset_(new Date()),
    results: results
  };
}

/**
 * Memasang trigger rekonsiliasi otomatis setiap 5 menit (idempoten).
 * Jalankan sekali dari editor Apps Script agar edit manual di Spreadsheet tetap sinkron.
 */
function installSupabaseSyncTrigger() {
  removeSupabaseSyncTrigger();
  ScriptApp.newTrigger('syncAllToSupabase')
    .timeBased()
    .everyMinutes(5)
    .create();
  return 'Trigger rekonsiliasi Supabase (setiap 5 menit) berhasil dipasang.';
}

/**
 * Menghapus trigger rekonsiliasi Supabase.
 */
function removeSupabaseSyncTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'syncAllToSupabase') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  return 'Trigger rekonsiliasi Supabase dihapus.';
}

function handleAdminSyncSupabase_(req) {
  if (!isSupabaseMirrorConfigured_()) {
    return createResponse_(
      'error',
      null,
      'SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di Script Properties Apps Script.',
      'VALIDATION_ERROR'
    );
  }
  var report = syncAllToSupabase();
  if (!report.ok) {
    return createResponse_('error', report, 'Sebagian sheet gagal disinkronkan ke Supabase. Periksa log Apps Script.', 'INTERNAL_ERROR');
  }
  return createResponse_('success', report, 'Seluruh data Google Sheets berhasil disinkronkan ke Supabase Read-Mirror.', 'OK');
}

