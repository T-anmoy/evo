'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const SQL = require('better-sqlite3');
const { boot } = require('./helpers');
const { client, close, db, file } = boot('single-school');
const sql = new SQL(file);
after(() => { sql.close(); close(); });
const REMOVED = /Kuwait English School|American Creativity Academy|مدرسة الكويت الإنجليزية|الأكاديمية الأمريكية للإبداع/;

test('no rendered page names a removed school in either language', async () => {
  const visitor = client();
  for (const page of ['', '/parents', '/schools', '/corporate-meals', '/corporate-meals/register', '/how-it-works', '/about', '/contact', '/login', '/register', '/forgot-password']) {
    for (const prefix of ['', '/ar']) {
      const r = await visitor((prefix + page) || '/');
      assert.equal(r.status, 200, prefix + page);
      assert.doesNotMatch(r.body, REMOVED, prefix + page);
    }
  }
  const parent = client(), admin = client();
  await parent.login('111111111111', 'demo1234');
  await admin.login('admin@kes.evomeals.demo', 'admin1234');
  for (const lang of ['en', 'ar']) {
    await parent('/locale/' + lang); await admin('/locale/' + lang);
    for (const page of ['/dashboard', '/students', '/students/1/edit', '/booking', '/booking/new?student=1', '/menu', '/history', '/profile', '/staff']) assert.doesNotMatch((await parent(page)).body, REMOVED, page);
    const dashboard = await admin('/school-admin/dashboard');
    assert.match(dashboard.body, /The English School/);
    assert.doesNotMatch(dashboard.body, REMOVED);
  }
});

test('a child is added to the only active school without choosing one', async () => {
  const parent = client();
  await parent.login('111111111111', 'demo1234');
  const page = await parent('/students');
  assert.doesNotMatch(page.body, /name="school"/);
  const added = await parent('/students', { name: 'Noor', civilId: '312010112345', class: 'Grade 2', section: 'A', gender: 'Female', allergies: '' });
  assert.equal(added.status, 302);
  assert.equal(db.getStudentsByParent(1).at(-1).school, 'The English School');
  assert.equal((await parent('/students', { name: 'Noor', civilId: '312010112346', class: 'Grade 2', section: 'A', school: 'Kuwait English School' })).status, 200);
  assert.ok(!db.getStudentsByParent(1).some(s => s.civilId === '312010112346'), 'an inactive school cannot be posted');
});

test('a child at a withdrawn school keeps history and must choose a school before booking', async () => {
  sql.prepare("UPDATE students SET school='Kuwait English School' WHERE id=1").run();
  const parent = client();
  await parent.login('111111111111', 'demo1234');
  assert.equal((await parent('/booking/new?student=1')).location, '/students/1/edit');
  await parent('/dashboard');
  assert.equal((await parent('/booking/review', { student: '1', months: '1' })).location, '/students/1/edit');
  const edit = await parent('/students/1/edit');
  assert.match(edit.body, /name="school"/);
  const sub = db.getSubscriptions(1).find(s => s.student_id === 1);
  assert.equal((await parent('/history')).status, 200);
  assert.equal((await parent(`/subscriptions/${sub.id}/meals`)).status, 200);
  const invoice = await parent(`/history/${sub.id}/invoice.pdf`);
  assert.equal(invoice.status, 200);
  assert.match(invoice.headers.get('content-type'), /pdf/);
  await parent('/students/1/edit');
  const base = { id: '1', name: 'Ahmed', class: 'Grade 3', section: 'B', gender: 'Male', allergies: '' };
  assert.equal((await parent('/students', base)).status, 200, 'no silent choice');
  assert.equal((await parent('/students', { ...base, school: 'The English School' })).status, 302);
  assert.equal((await parent('/booking/new?student=1')).status, 200);
});

test('the migration moves only the seeded records and deletes nothing', () => {
  const old = new SQL(':memory:');
  const dir = path.join(__dirname, '../migrations');
  const files = fs.readdirSync(dir).sort();
  files.filter(f => f < '012').forEach(f => old.exec(fs.readFileSync(path.join(dir, f), 'utf8')));
  old.exec(`INSERT INTO parents(id,civil_id,name,password_hash) VALUES(1,'111111111111','Layla','x'),(2,'222222222222','Other','x');
    INSERT INTO students(parent_id,name,civil_id,school) VALUES(1,'Ahmed','289011234567','Kuwait English School'),(1,'Sara','295042198765','American Creativity Academy'),(2,'Other','333333333333','Kuwait English School');
    INSERT INTO school_admins(school,name,email,password_hash) VALUES('Kuwait English School','F','admin@kes.evomeals.demo','x'),('Kuwait English School','G','real@school.test','x')`);
  old.exec(fs.readFileSync(path.join(dir, files.find(f => f.startsWith('012'))), 'utf8'));
  assert.deepEqual(old.prepare('SELECT school FROM students ORDER BY id').pluck().all(), ['The English School', 'The English School', 'Kuwait English School']);
  assert.deepEqual(old.prepare('SELECT school FROM school_admins ORDER BY id').pluck().all(), ['The English School', 'Kuwait English School']);
  assert.deepEqual(old.prepare('SELECT active FROM schools ORDER BY id').pluck().all(), [0, 0, 1]);
  old.close();
});
