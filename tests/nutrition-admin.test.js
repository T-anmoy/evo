'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { boot } = require('./helpers');

const EMAIL = 'kitchen@evo.test', PASSWORD = 'Kitchen-Test-4821';
const site = boot('nutrition-admin', { EVO_ADMIN_EMAIL: EMAIL, EVO_ADMIN_PASSWORD: PASSWORD });
const { db } = site;
test.after(() => site.close());

const visitor = site.client(), parent = site.client(), schoolAdmin = site.client(), admin = site.client();
const dish = db.getMenuItems().find(m => m.category === 'main' && JSON.parse(m.audiences).length === 2);
const original = db.findMenuItem(dish.id).nutrition;
const form = (junior = {}, senior = {}) => Object.fromEntries([['Junior', junior, 0], ['Senior', senior, 1]].flatMap(([audience, change, i]) => {
  const { serving_g, calories, protein, carbs, fat } = original[i];
  return Object.entries({ serving_g, calories, protein, carbs, fat, ...change }).map(([k, v]) => [`portions[${audience}][${k}]`, String(v)]);
}));

test('signing in through /login opens the Evo admin and the password is stored hashed', async () => {
  const res = await admin.login(EMAIL.toUpperCase(), PASSWORD);
  assert.equal(res.status, 302);
  assert.equal(res.location, '/admin/menu');
  const stored = db.findEvoAdminByEmail(EMAIL).password_hash;
  assert.match(stored, /^\$2[aby]\$12\$/);
  assert.notEqual((await site.client().login(EMAIL, 'Wrong-Password-1')).status, 302);
});

test('visitors, parents and school admins are refused on every admin route', async () => {
  await parent.login('111111111111', 'demo1234');
  const parentHome = await parent('/dashboard');
  await schoolAdmin.login('admin@kes.evomeals.demo', 'admin1234');
  const schoolHome = await schoolAdmin('/school-admin/dashboard');
  const routes = ['/admin', '/admin/menu', `/admin/menu/${dish.id}`, '/admin/menu/export', '/admin/messages'];
  for (const route of routes) {
    const out = await visitor(route);
    assert.equal(out.status, 302, route); assert.equal(out.location, '/login');
    assert.equal((await parent(route)).status, 403, route);
    assert.equal((await schoolAdmin(route)).status, 403, route);
  }
  assert.equal(parentHome.status, 200, 'the parent really was signed in');
  assert.equal(schoolHome.status, 200, 'the school admin really was signed in');
  for (const who of [parent, schoolAdmin]) assert.equal((await who(`/admin/menu/${dish.id}`, form({ calories: 1 }))).status, 403);
  assert.deepEqual(db.findMenuItem(dish.id).nutrition, original);
});

test('the list shows every active dish and filters by name, category and status', async () => {
  const all = await admin('/admin/menu');
  assert.equal(all.status, 200);
  const count = page => (page.body.match(/class="admin-dish-name"/g) || []).length;
  assert.equal(count(all), db.getMenuItems().length);
  assert.equal(count(await admin('/admin/menu?category=drink')), db.getMenuItems().filter(m => m.category === 'drink').length);
  assert.ok((await admin('/admin/menu?q=' + encodeURIComponent(dish.name.toLowerCase()))).body.includes(`/admin/menu/${dish.id}"`));
  assert.equal(count(await admin('/admin/menu?status=confirmed')), 0);
});

test('invalid values are refused beside the field and typed values stay', async () => {
  const page = await admin(`/admin/menu/${dish.id}`);
  assert.equal(page.status, 200);
  for (const [change, id, message] of [
    [{ calories: 'lots' }, 'Junior-calories', 'Enter a number'], [{ protein: '-3' }, 'Junior-protein', 'Enter a number'],
    [{ serving_g: '0' }, 'Junior-serving_g', 'more than 0 g'], [{ calories: '9999' }, 'Junior-calories', 'The limit is 2500'],
    [{ serving_g: '10', protein: '9', carbs: '9', fat: '9' }, 'Junior-serving_g', 'weigh more']
  ]) {
    const res = await admin(`/admin/menu/${dish.id}`, form(change));
    assert.equal(res.status, 422);
    const error = res.body.match(new RegExp(`id="${id}-error"[^]*?</div>`));
    assert.ok(error && error[0].includes(message), `${id}: ${message}`);
    for (const value of Object.values(change)) assert.ok(res.body.includes(`value="${value}"`), value);
  }
  assert.equal((await admin(`/admin/menu/${dish.id}`, { ...form(), 'portions[Adult][calories]': '5' })).status, 422);
  assert.equal((await admin(`/admin/menu/${dish.id}`, form(), { csrf: 'wrong' })).status, 403);
  assert.deepEqual(db.findMenuItem(dish.id).nutrition, original);
});

test('a dish with one portion only accepts that portion', async () => {
  const single = db.getMenuItems().find(m => JSON.parse(m.audiences).length === 1 && m.nutrition.some(p => p.serving_g > 0));
  if (!single) return;
  const [only] = JSON.parse(single.audiences), other = only === 'Junior' ? 'Senior' : 'Junior';
  const values = { serving_g: 100, calories: 50, protein: 1, carbs: 2, fat: 3 };
  const fields = Object.fromEntries([only, other].flatMap(a => Object.entries(values).map(([k, v]) => [`portions[${a}][${k}]`, String(v)])));
  assert.equal((await admin(`/admin/menu/${single.id}`, fields)).status, 422);
});

test('an edit appears on every menu at once, records history, survives a restart and can be reset', async () => {
  const res = await admin(`/admin/menu/${dish.id}`, { ...form({ calories: 1234 }), 'portions[Junior][confirmed]': '1' });
  assert.equal(res.status, 302);
  const [junior, senior] = db.findMenuItem(dish.id).nutrition;
  assert.equal(junior.calories, 1234); assert.equal(junior.source, 'edit'); assert.equal(junior.estimated, undefined);
  assert.equal(senior.source, 'estimate', 'the untouched portion is not turned into an edit');
  for (const route of ['/parents?school=the-english-school', '/ar/parents?school=the-english-school', '/corporate-meals', '/ar/corporate-meals']) {
    assert.match((await visitor(route)).body, /1234/, route);
  }
  assert.match((await parent('/menu')).body, /1234/);

  const page = await admin(`/admin/menu/${dish.id}?done=saved`);
  assert.ok(page.body.includes(EMAIL)); assert.match(page.body, /Change history/);
  const [entry] = db.getNutritionHistory(dish.id);
  assert.equal(entry.old_value.calories, original[0].calories); assert.equal(entry.new_value.calories, 1234); assert.equal(entry.changed_by, EMAIL);

  // A separate process opening the same file is what a restart sees.
  const reread = execFileSync(process.execPath, ['-e', `console.log(require('./db').findMenuItem(${dish.id}).nutrition[0].calories)`],
    { cwd: require('node:path').join(__dirname, '..'), env: { ...process.env, DATABASE_FILE: site.file }, encoding: 'utf8' });
  assert.equal(reread.trim().split('\n').pop(), '1234');

  assert.equal((await admin(`/admin/menu/${dish.id}/reset`, { audience: 'Junior' })).status, 302);
  assert.deepEqual(db.findMenuItem(dish.id).nutrition, original);
  assert.equal(db.getNutritionHistory(dish.id)[0].action, 'reset');
});

test('booking shows the edited value', async () => {
  const student = db.createStudent({ parentId: 1, name: 'Test Child', civilId: '123456789012', school: 'The English School', class: 'Grade 3', section: 'A', gender: 'Male', allergies: '', mealType: 'Regular Meal' });
  await parent('/booking');
  assert.equal((await parent('/booking/review', { student: String(student.id), months: '1' })).status, 302);
  await parent('/booking/review');
  assert.doesNotMatch((await parent('/booking/meals')).body, /1357/);
  await admin(`/admin/menu/${dish.id}`, form({}, { calories: 1357 }));
  assert.match((await parent('/booking/meals')).body, /1357/);
  assert.equal(db.findMenuItem(dish.id).nutrition[1].estimated, true, 'unconfirmed edits stay estimated');
  db.resetNutrition(dish.id, 'Senior', EMAIL);
});

test('an edit wins over a verified import, which wins over the estimate', () => {
  const item = db.getMenuItems().find(m => m.category === 'side');
  const audience = JSON.parse(item.audiences)[0];
  const value = () => db.findMenuItem(item.id).nutrition.find(p => p.audience === audience);
  assert.equal(value().source, 'estimate');
  const row = { serving_g: 90, calories: 71, protein: 1, carbs: 2, fat: 3 };
  const sql = require('better-sqlite3')(site.file);
  require('../db/nutrition').importNutrition(sql, [{ source_key: item.source_key, audience, ...row, source_reference: 'Test sheet', verified_by: 'Test', verified_at: '2026-01-01' }]);
  sql.close();
  assert.equal(value().source, 'verified'); assert.equal(value().estimated, undefined);
  db.saveNutrition(item.id, [{ audience, ...row, calories: 72, confirmed: true }], EMAIL);
  assert.equal(value().calories, 72);
  db.resetNutrition(item.id, audience, EMAIL);
  assert.equal(value().calories, 71);
});

test('import is all or nothing and an export round-trips', async () => {
  await admin(`/admin/menu/${dish.id}`, form({ calories: 640 }));
  const file = await admin('/admin/menu/export');
  assert.match(file.headers.get('content-disposition'), /attachment.*\.json/);
  const backup = JSON.parse(file.body);
  assert.equal(backup.items.length, 1);
  db.resetNutrition(dish.id, 'Junior', EMAIL);

  await admin('/admin/menu');
  const bad = structuredClone(backup);
  bad.items.push({ ...bad.items[0], audience: 'Senior', protein: -1 });
  for (const data of [JSON.stringify(bad), JSON.stringify({ ...backup, items: [...backup.items, backup.items[0]] }), '{oops', '[]']) {
    const res = await admin('/admin/menu/import', { data });
    assert.equal(res.status, 422); assert.match(res.body, /Nothing was imported/);
  }
  assert.deepEqual(db.findMenuItem(dish.id).nutrition, original);

  const ok = await admin('/admin/menu/import', { data: JSON.stringify(backup) });
  assert.equal(ok.location, '/admin/menu?imported=1');
  assert.equal(db.findMenuItem(dish.id).nutrition[0].calories, 640);
  db.resetNutrition(dish.id, 'Junior', EMAIL);
});

test('messages lists saved inquiries, escaped', async () => {
  db.createInquiry({ type: 'contact', contactName: 'Test Sender', organizationName: '', contactRole: '', email: 'sender@example.com', phone: '', scaleInfo: '', currentArrangement: '', message: '<b>hello</b>' });
  const page = await admin('/admin/messages');
  assert.equal(page.status, 200);
  assert.match(page.body, /Test Sender/); assert.match(page.body, /&lt;b&gt;hello/);
  assert.doesNotMatch((await admin('/admin/messages?type=school')).body, /Test Sender/);
});

test('admin pages render in Arabic', async () => {
  await admin('/locale/ar?returnTo=/admin/menu');
  for (const route of ['/admin/menu', `/admin/menu/${dish.id}`, '/admin/messages']) {
    const page = await admin(route);
    assert.equal(page.status, 200); assert.match(page.body, /<html lang="ar" dir="rtl">/);
    assert.doesNotMatch(page.body, />\s*(admin|schoolMenu)\.[a-z]/i);
  }
  await admin('/locale/en?returnTo=/admin/menu');
});

test('no account is created without both variables, and weak passwords are refused', () => {
  assert.equal(db.ensureEvoAdmin({}), 'missing');
  assert.equal(db.ensureEvoAdmin({ EVO_ADMIN_EMAIL: 'other@evo.test' }), 'missing');
  assert.equal(db.ensureEvoAdmin({ EVO_ADMIN_EMAIL: 'other@evo.test', EVO_ADMIN_PASSWORD: 'short' }), 'weak-password');
  assert.equal(db.findEvoAdminByEmail('other@evo.test'), undefined);
  assert.equal(db.ensureEvoAdmin({ EVO_ADMIN_EMAIL: EMAIL, EVO_ADMIN_PASSWORD: PASSWORD }), 'unchanged');
});
