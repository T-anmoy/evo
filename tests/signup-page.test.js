'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('sign up shows the four password rules and the three steps in both languages', () => {
  const view = read('views/register.ejs');
  assert.match(view, /id="passwordHint" data-for="password"/);
  assert.match(view, /role="status" id="passwordStatus"/);
  for (const lang of ['en', 'ar']) {
    const { checks, panel } = JSON.parse(read(`locales/${lang}.json`)).register;
    for (const rule of ['length', 'letter', 'number', 'symbol', 'met', 'missing', 'remaining', 'allMet']) assert.ok(checks[rule], `${lang} ${rule}`);
    for (const key of ['heading', 'step1', 'step2', 'step3']) assert.ok(panel[key], `${lang} ${key}`);
  }
});

test('the Arabic phone example keeps the number in left-to-right order', () => {
  const { placeholderPhone, errPhone } = JSON.parse(read('locales/ar.json')).register;
  for (const text of [placeholderPhone, errPhone]) assert.ok(text.replaceAll('\u00a0', ' ').includes('\u2066+965 1234 5678\u2069'), text);
});
