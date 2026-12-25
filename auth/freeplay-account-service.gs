/**
 * Freeplay Vault - account and publishing service (Google Apps Script web app)
 *
 * Deployed under alifhd1590@gmail.com. Executes as the owner, reachable by
 * anyone, because visitors are anonymous until they sign in.
 *
 *   action=signin    verify a Google ID token with Google, record the account,
 *                    answer with a signed session token
 *   action=session   verify a session token, slide its expiry, return the profile
 *   action=profile   profile plus the account's own listings
 *   action=games     the account's own listings
 *   action=quota     how many listings the account has, and whether the next is free
 *   action=publish   accept a listing; first one per account free, the rest gated
 *   action=item      one published listing, for its own page (public)
 *
 * The browser never holds a secret. The ID token is checked against Google, so a
 * forged credential cannot create a session. The free/paid rule is decided here,
 * on the server, from the account's own rows - never from anything the page sends.
 */

var CLIENT_ID = '508599773191-4s9lbiq0pfnq3r5jndfahcfjcqkome6u.apps.googleusercontent.com';
var PROP = PropertiesService.getScriptProperties();
var SESSION_HOURS = 12;

/* --- pricing and publishing policy --------------------------------------- */

/* The price of every listing after the first one for an account. */
var PRICE = { amount: '1.99', currency: 'USD' };

/* Submissions go live only when this is true. While it is false a listing is
   recorded as 'submitted' and the desk publishes it, which keeps unvetted
   third-party downloads off the site. One constant, one decision. */
var AUTO_PUBLISH = false;

var CATEGORIES = ['Android game', 'Windows game', 'Android app', 'Windows program'];

var SHEET_ACCOUNTS = 'accounts';
var SHEET_GAMES = 'games';

/* ---------------------------------------------------------------- helpers */

function book_() {
  var id = PROP.getProperty('BOOK_ID');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) { /* recreate below */ }
  }
  var ss = SpreadsheetApp.create('Freeplay accounts');
  PROP.setProperty('BOOK_ID', ss.getId());
  return ss;
}

function sheet_(name, header) {
  var ss = book_();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(header);
    sh.setFrozenRows(1);
  }
  return sh;
}

function accounts_() {
  return sheet_(SHEET_ACCOUNTS, ['email', 'name', 'picture', 'first_seen', 'last_seen', 'sign_ins', 'sub']);
}

/* id, email, title, category, slug, description, download_url, icon_url,
   screenshots, status, submitted_at, updated_at, price_paid, paid_ref */
function games_() {
  return sheet_(SHEET_GAMES, ['id', 'email', 'title', 'category', 'slug', 'description',
    'download_url', 'icon_url', 'screenshots', 'status', 'submitted_at', 'updated_at',
    'price_paid', 'paid_ref']);
}

var G_COLS = 14;

function secret_() {
  var s = PROP.getProperty('SESSION_SECRET');
  if (!s) {
    s = Utilities.getUuid() + Utilities.getUuid();
    PROP.setProperty('SESSION_SECRET', s);
  }
  return s;
}

function b64_(bytes) { return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, ''); }

function sign_(payloadB64) {
  return payloadB64 + '.' + b64_(Utilities.computeHmacSha256Signature(payloadB64, secret_()));
}

function mint_(account) {
  var now = Math.floor(Date.now() / 1000);
  var payload = {
    e: account.email, n: account.name || '', p: account.picture || '',
    s: account.sub || '', i: now, x: now + SESSION_HOURS * 3600
  };
  return sign_(b64_(Utilities.newBlob(JSON.stringify(payload)).getBytes()));
}

function verify_(token) {
  if (!token || token.indexOf('.') < 0) return null;
  var parts = token.split('.');
  if (sign_(parts[0]).split('.')[1] !== parts[1]) return null;
  var payload;
  try {
    payload = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString());
  } catch (e) { return null; }
  if (!payload || !payload.e) return null;
  if (!payload.x || payload.x * 1000 < Date.now()) return null;
  return payload;
}

function googleUser_(idToken) {
  if (!idToken || idToken.split('.').length !== 3) return null;
  var res = UrlFetchApp.fetch(
    'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken),
    { muteHttpExceptions: true }
  );
  if (res.getResponseCode() !== 200) return null;
  var d;
  try { d = JSON.parse(res.getContentText()); } catch (e) { return null; }
  if (!d || !d.email) return null;
  if (d.aud !== CLIENT_ID) return null;
  if (String(d.email_verified) !== 'true') return null;
  if (d.iss !== 'accounts.google.com' && d.iss !== 'https://accounts.google.com') return null;
  if (Number(d.exp) * 1000 < Date.now()) return null;
  return d;
}

function upsert_(d) {
  var sh = accounts_(), last = sh.getLastRow(), stamp = new Date();
  if (last > 1) {
    var emails = sh.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < emails.length; i++) {
      if (String(emails[i][0]).toLowerCase() === String(d.email).toLowerCase()) {
        var row = i + 2;
        sh.getRange(row, 2).setValue(d.name || '');
        sh.getRange(row, 3).setValue(d.picture || '');
        sh.getRange(row, 5).setValue(stamp);
        sh.getRange(row, 6).setValue(Number(sh.getRange(row, 6).getValue() || 0) + 1);
        sh.getRange(row, 7).setValue(d.sub || '');
        return { email: d.email, name: d.name || '', picture: d.picture || '', sub: d.sub || '',
                 first_seen: sh.getRange(row, 4).getValue() };
      }
    }
  }
  sh.appendRow([d.email, d.name || '', d.picture || '', stamp, stamp, 1, d.sub || '']);
  return { email: d.email, name: d.name || '', picture: d.picture || '', sub: d.sub || '', first_seen: stamp };
}

function account_(email) {
  var sh = accounts_(), last = sh.getLastRow();
  if (last < 2) return null;
  var rows = sh.getRange(2, 1, last - 1, 7).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).toLowerCase() === String(email).toLowerCase()) {
      return { email: rows[i][0], name: rows[i][1], picture: rows[i][2],
               first_seen: rows[i][3], last_seen: rows[i][4], sign_ins: rows[i][5] };
    }
  }
  return null;
}

function rows_() {
  var sh = games_(), last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, G_COLS).getValues();
}

function rowToItem_(r) {
  return {
    id: r[0], title: r[2], category: r[3], slug: r[4], description: r[5],
    download_url: r[6], icon_url: r[7], screenshots: String(r[8] || '').split('\n').filter(String),
    status: r[9], submitted_at: r[10], updated_at: r[11],
    price_paid: r[12], free: String(r[12]) === '0'
  };
}

/* A listing counts against the account unless it was rejected. */
function countFor_(email) {
  var rows = rows_(), n = 0;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][1]).toLowerCase() === String(email).toLowerCase()
        && String(rows[i][9]) !== 'rejected') n++;
  }
  return n;
}

function listingsFor_(email) {
  var rows = rows_(), out = [];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][1]).toLowerCase() === String(email).toLowerCase()
        && String(rows[i][9]) !== 'rejected') out.push(rowToItem_(rows[i]));
  }
  out.sort(function (a, b) { return new Date(b.submitted_at) - new Date(a.submitted_at); });
  return out;
}

function slugify_(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

function uniqueSlug_(base) {
  var rows = rows_(), taken = {}, slug = base || 'listing';
  for (var i = 0; i < rows.length; i++) taken[String(rows[i][4])] = true;
  if (!taken[slug]) return slug;
  var n = 2;
  while (taken[slug + '-' + n]) n++;
  return slug + '-' + n;
}

function httpUrl_(u) {
  u = String(u || '').trim();
  if (!u) return '';
  if (!/^https:\/\/[^\s]+$/i.test(u)) return null;
  return u;
}

/* ------------------------------------------------------------ payment gate */

/**
 * PAYMENT GATE.
 *
 * Every listing after the first costs PRICE. This is the only place that decides
 * whether money has been settled, and it runs on the server, so a page cannot
 * skip it. It returns a reference string when the listing is paid for, or null
 * when it is not.
 *
 * It returns null today on purpose: the owner has not said how the $1.99 is
 * taken, and nothing is being collected. When he decides, the collection goes
 * here (a hosted checkout whose success webhook writes the reference into the
 * listing row, or a manual credit the desk records), and this function returns
 * that reference. Nothing else in the flow has to change.
 */
function settlePayment_(email, draft, count) {
  if (count === 0) return { free: true, ref: '' };   /* first listing, always free */
  return null;                                       /* second and later: not settled */
}

/* ---------------------------------------------------------------- listings */

function publish_(p, body) {
  var title = String(body.title || '').trim();
  var category = String(body.category || '').trim();
  var description = String(body.description || '').trim();
  var download = httpUrl_(body.download_url);
  var icon = body.icon_url ? httpUrl_(body.icon_url) : '';
  var shots = String(body.screenshots || '').split('\n').map(function (s) { return httpUrl_(s); });

  if (title.length < 3 || title.length > 90) return reply({ ok: false, error: 'bad_title' });
  if (CATEGORIES.indexOf(category) < 0) return reply({ ok: false, error: 'bad_category' });
  if (description.length < 120 || description.length > 4000) return reply({ ok: false, error: 'bad_description' });
  if (download === null) return reply({ ok: false, error: 'bad_download' });
  if (icon === null) return reply({ ok: false, error: 'bad_icon' });
  if (shots.some(function (s) { return s === null; })) return reply({ ok: false, error: 'bad_screenshot' });

  var count = countFor_(p.e);
  var settled = settlePayment_(p.e, body, count);

  if (!settled) {
    /* Stop here. Nothing is written, so a second listing cannot exist unpaid. */
    return reply({
      ok: false, error: 'payment_required',
      price: PRICE, published: count, first_free_used: true
    });
  }

  var slug = uniqueSlug_(slugify_(body.slug || title));
  var id = 'fv-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36);
  var stamp = new Date();
  var status = AUTO_PUBLISH ? 'published' : 'submitted';

  games_().appendRow([
    id, p.e, title, category, slug, description, download,
    icon || '', shots.filter(String).join('\n'), status, stamp, stamp,
    settled.free ? '0' : PRICE.amount, settled.ref || ''
  ]);

  return reply({
    ok: true,
    free: !!settled.free,
    item: {
      id: id, title: title, category: category, slug: slug, description: description,
      download_url: download, icon_url: icon || '', screenshots: shots.filter(String),
      status: status, submitted_at: stamp, price_paid: settled.free ? '0' : PRICE.amount
    }
  });
}

function item_(body) {
  var slug = String(body.slug || '').trim();
  var rows = rows_();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][4]) === slug && String(rows[i][9]) === 'published') {
      var it = rowToItem_(rows[i]);
      it.email = undefined;              /* never expose the address */
      it.owner = String(rows[i][1]).replace(/^(.).*@/, '$1***@');
      return reply({ ok: true, item: it });
    }
  }
  return reply({ ok: false, error: 'not_found' });
}

/* ------------------------------------------------------------------- wire */

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function handle_(body) {
  var action = String(body.action || '');

  if (action === 'signin') {
    var d = googleUser_(body.id_token);
    if (!d) return reply({ ok: false, error: 'bad_token' });
    var acct = upsert_(d);
    return reply({ ok: true, token: mint_(acct), email: acct.email, name: acct.name,
                   picture: acct.picture, expires_in: SESSION_HOURS * 3600 });
  }

  if (action === 'session') {
    var p = verify_(body.token);
    if (!p) return reply({ ok: false, error: 'expired' });
    var a = account_(p.e);
    return reply({ ok: true, token: mint_(p), email: p.e, name: (a && a.name) || p.n || '',
                   picture: (a && a.picture) || p.p || '', expires_in: SESSION_HOURS * 3600,
                   listings: countFor_(p.e) });
  }

  if (action === 'profile') {
    var p3 = verify_(body.token);
    if (!p3) return reply({ ok: false, error: 'expired' });
    var a3 = account_(p3.e);
    return reply({ ok: true, email: p3.e, name: (a3 && a3.name) || '',
                   picture: (a3 && a3.picture) || '', member_since: (a3 && a3.first_seen) || '',
                   sign_ins: (a3 && a3.sign_ins) || 0, games: listingsFor_(p3.e) });
  }

  if (action === 'games') {
    var p2 = verify_(body.token);
    if (!p2) return reply({ ok: false, error: 'expired' });
    return reply({ ok: true, email: p2.e, games: listingsFor_(p2.e) });
  }

  if (action === 'quota') {
    var p4 = verify_(body.token);
    if (!p4) return reply({ ok: false, error: 'expired' });
    var n4 = countFor_(p4.e);
    return reply({ ok: true, published: n4, next_is_free: n4 === 0, price: PRICE,
                   auto_publish: AUTO_PUBLISH });
  }

  if (action === 'publish') {
    var p5 = verify_(body.token);
    if (!p5) return reply({ ok: false, error: 'expired' });
    return publish_(p5, body);
  }

  if (action === 'item') return item_(body);

  return reply({ ok: false, error: 'unknown_action' });
}

function doPost(e) {
  var body = {};
  try {
    if (e && e.postData && e.postData.contents) body = JSON.parse(e.postData.contents);
  } catch (err) { body = {}; }
  if (!body.action && e && e.parameter) body = e.parameter;
  return handle_(body);
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (!p.action) {
    return ContentService.createTextOutput('Freeplay account service.')
      .setMimeType(ContentService.MimeType.TEXT);
  }
  return handle_(p);
}
