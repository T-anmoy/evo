'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const SQL = require('better-sqlite3');
const { boot } = require('./helpers');
const { client, close, file, db } = boot('copy');
const sql = new SQL(file);
after(() => { sql.close(); close(); });

const PUBLIC = ['/', '/parents', '/schools', '/schools?success=1', '/corporate-meals', '/corporate-meals/register', '/corporate-meals/register?success=1', '/how-it-works', '/about', '/contact', '/contact?success=1', '/login', '/register', '/forgot-password'];
const BANNED = /\b(demo|demonstrations?|samples?|illustrative|illustration|simulated|simulation|placeholder|example records?)\b|تجريبي|توضيحي|محاكاة|محاكى|نموذجية/i;
// What a person can see or hear: text, titles, meta, and readable attributes.
function visible(html) {
  const attributes = [...html.matchAll(/\s(?:content|alt|title|aria-label|placeholder|value)="([^"]*)"/g)].map(m => m[1]).filter(v => !v.startsWith('http'));
  const text = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
  return [text, ...attributes].join('\n');
}
const check = (page, body) => { const hit = visible(body).match(BANNED); assert.equal(hit, null, `${page}: "${hit?.[0]}"`); };
const local = (prefix, page) => prefix + (prefix && page === '/' ? '' : page);

test('no public page uses demo wording, in either language', async () => {
  const visitor = client();
  for (const prefix of ['', '/ar']) for (const page of PUBLIC) {
    const r = await visitor(local(prefix, page));
    assert.equal(r.status, 200, page); check(prefix + page, r.body);
  }
  for (const page of ['/terms', '/privacy', '/no-such-page']) check(page, (await visitor(page)).body);
});

test('no signed-in page or booking step uses demo, paid or charged wording', async () => {
  sql.prepare("INSERT INTO notifications(parent_id,type,message) VALUES(1,'booking_confirmed','Ahmed — Booked: KWD 2.000 charged via KNET (demo — no real payment processed).')").run();
  for (const [i, lang] of ['en', 'ar'].entries()) {
    const parent = client(), admin = client();
    await parent.login('111111111111', 'demo1234'); await admin.login('admin@kes.evomeals.demo', 'admin1234');
    await parent('/locale/' + lang); await admin('/locale/' + lang);
    for (const page of ['/dashboard', '/students', '/students/1/edit', '/booking', '/booking/new?student=1', '/menu', '/history', '/profile', '/staff', '/staff?success=1']) check(page, (await parent(page)).body);
    check('/school-admin/dashboard', (await admin('/school-admin/dashboard')).body);

    const student = sql.prepare("INSERT INTO students(parent_id,name,civil_id,school,class,section) VALUES(1,'Flow',?,'The English School','Grade 1','A')").run('40000000000' + i).lastInsertRowid;
    await parent('/booking/new?student=' + student);
    let r = await parent('/booking/review', { student: String(student), months: '1' });
    const token = body => body.match(/name="token" value="([^"]+)"/)[1];
    check('review', (await parent('/booking/review')).body);
    r = await parent('/booking/meals'); check('meals', r.body);
    await parent('/booking/accept-terms', { token: token(r.body) });
    const inactive = lang === 'en' ? 'Online payment is not active yet. No money has been taken.' : 'الدفع عبر الإنترنت غير مفعّل بعد. لم يتم خصم أي مبلغ.';
    r = await parent('/booking/payment'); check('payment', r.body); assert.ok(r.body.includes(inactive)); assert.doesNotMatch(r.body, /value="KNET"/);
    r = await parent('/booking/knet'); check('confirm', r.body); assert.ok(r.body.includes(inactive));
    r = await parent('/booking/pay', { token: token(r.body) });
    r = await parent(r.location); check('confirmation', r.body); assert.ok(r.body.includes(inactive));
    if (lang === 'en') for (const page of ['/history', '/dashboard']) assert.doesNotMatch(visible((await parent(page)).body).replace(/KWD 2\.000 charged via KNET/g, ''), /\b(paid|charged)\b/i);
  }
});

test('every public page has its own title and description', async () => {
  const visitor = client();
  for (const prefix of ['', '/ar']) {
    const titles = new Set(), descriptions = new Set();
    const pages = PUBLIC.filter(p => !p.includes('?'));
    for (const page of pages) {
      const { body } = await visitor(local(prefix, page));
      titles.add(body.match(/<title>([^<]+)/)[1]);
      descriptions.add(body.match(/<meta name="description" content="([^"]+)"/)[1]);
    }
    assert.equal(titles.size, pages.length); assert.equal(descriptions.size, pages.length);
  }
});

test('the invoice states that no money was taken, until payments are live', () => {
  const { FEATURES, moneyTaken } = require('../lib/features');
  assert.equal(FEATURES.paymentsLive, false);
  try {
    assert.equal(moneyTaken({ payment_status: 'paid' }), false);
    FEATURES.paymentsLive = true;
    assert.equal(moneyTaken({ payment_status: 'paid' }), true);
    assert.equal(moneyTaken({ payment_status: 'paid_simulated' }), false, 'older bookings stay honest');
  } finally { FEATURES.paymentsLive = false; }
});

test('the contact form saves the message to inquiries', async () => {
  const visitor = client();
  await visitor('/contact');
  const bad = await visitor('/contact', { name: 'Dana', email: 'nope', role: 'Parent', message: 'Please call me about lunch.' });
  assert.equal(bad.status, 200); assert.match(bad.body, /Please call me about lunch\./);
  assert.equal(sql.prepare("SELECT COUNT(*) FROM inquiries WHERE type='contact'").pluck().get(), 0);
  const ok = await visitor('/contact', { name: 'Dana', email: 'dana@school.test', role: 'Parent', message: 'Please call me about lunch.' });
  assert.equal(ok.location, '/contact?success=1');
  assert.match((await visitor(ok.location)).body, /Thank you\. Your message has been received\./);
  const row = sql.prepare("SELECT * FROM inquiries WHERE type='contact'").get();
  assert.deepEqual([row.contact_name, row.email, row.contact_role, row.message], ['Dana', 'dana@school.test', 'Parent', 'Please call me about lunch.']);
});

test('the homepage marquee lists every dish once, except No Drink, with thumbnails and category links', async () => {
  const dishes = db.getMenuItems().filter(m => m.name !== 'No Drink');
  for (const prefix of ['', '/ar']) {
    const { body } = await client()(prefix || '/');
    const tiles = body.match(/<a class="dish-tile"[^]*?<\/a>/g);
    assert.equal(tiles.length, dishes.length);
    assert.doesNotMatch(tiles.join(''), /No Drink/);
    for (const tile of tiles) {
      assert.match(tile, new RegExp(`href="${prefix}/parents#school-\\d+-panel-(main|side|drink|snack)"`));
      assert.match(tile, /src="\/images\/menu\/thumbs\/[^"]+\.webp" alt="" width="400" height="400" loading="lazy"/);
    }
  }
});
test('the company preparing the food is called the catering partner on every page',async()=>{
 const visitor=client();
 for(const route of ['/','/about','/schools','/terms','/privacy']){const page=(await visitor(route)).body;assert.match(page,/catering partner/i,route);assert.doesNotMatch(page,/meal provider/i,route);}
 for(const route of ['/ar','/ar/about','/ar/schools']){const page=(await visitor(route)).body;assert.match(page,/شريك تموين|شركاء التموين/,route);assert.doesNotMatch(page,/لتوفير الوجبات —|شركات توفير الوجبات|مزوّد الوجبات/,route);}
});
test('the corporate page shows its three points as cards with icons',async()=>{
 const visitor=client();
 for(const route of ['/corporate-meals','/ar/corporate-meals']){const list=(await visitor(route)).body.match(/<ul class="corporate-points">[\s\S]*?<\/ul>/)[0];
  assert.equal((list.match(/<li class="benefit-card">/g)||[]).length,3);assert.equal((list.match(/<svg/g)||[]).length,3);}
});
