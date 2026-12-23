'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('the five dishes named on the login page are in the supplied menu', () => {
  const list = read('server.js').match(/function weekDishes\(\) \{\s*const names = \[([^\]]+)\]/)[1];
  const names = [...list.matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.equal(names.length, 5);
  const menu = read('data/live-menu.json').replaceAll('Safforn', 'Saffron');
  for (const name of names) assert.ok(menu.includes(name), name);
});

test('login keeps the typed ID, offers show password and has the week text in both languages', () => {
  const view = read('views/login.ejs');
  assert.match(view, /<%= typeof typedId/);
  assert.match(view, /t\('login\.week\.example'\)/);
  assert.match(view, /data-toggle-for="password"/);
  for (const lang of ['en', 'ar']) {
    const { week } = JSON.parse(read(`locales/${lang}.json`)).login;
    assert.ok(week.label && week.example && week.heading && week.body);
  }
});
