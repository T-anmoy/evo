'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot } = require('./helpers');
const { LANGUAGES, localePath, parseLocalizedPath, localizedRoutes } = require('../lib/i18n');

const { client, close } = boot('languages');
test.after(() => close());
const menusIn = body => body.match(/<details class="lang-menu"[^]*?<\/details>/g) || [];

test('the registry is complete and has one unprefixed default', () => {
  assert.deepEqual(LANGUAGES.map(l => l.code), ['en', 'ar']);
  assert.equal(LANGUAGES.filter(l => l.prefix === '').length, 1);
  for (const l of LANGUAGES) {
    for (const field of ['code', 'name', 'dir', 'ogLocale', 'dateLocale', 'fonts']) assert.ok(l[field], `${l.code}.${field}`);
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'locales', l.code + '.json')));
  }
});

test('paths convert between languages both ways', () => {
  assert.equal(localePath('en', '/'), '/'); assert.equal(localePath('ar', '/'), '/ar'); assert.equal(localePath('ar', '/about'), '/ar/about');
  assert.deepEqual(localizedRoutes('/about'), ['/about', '/ar/about']);
  assert.equal(parseLocalizedPath('/ar/about').path, '/about'); assert.equal(parseLocalizedPath('/ar').path, '/');
  assert.equal(parseLocalizedPath('/arrivals').language.code, 'en');
});

test('public pages link to the same page in every language and keep the query string', async () => {
  const get = client();
  for (const [route, count] of [['/parents?school=the-english-school', 2], ['/ar/parents?school=the-english-school', 2], ['/login?x=1', 1], ['/ar/register?x=1', 1]]) {
    const { body } = await get(route);
    const menus = menusIn(body), { path: plain, language } = parseLocalizedPath(route.split('?')[0]), query = '?' + route.split('?')[1];
    assert.equal(menus.length, count, route);
    for (const menu of menus) for (const l of LANGUAGES) {
      assert.ok(menu.includes(`<a href="${localePath(l.code, plain)}${query}" lang="${l.code}" hreflang="${l.code}"${l === language ? ' aria-current="true"' : ''}>`), `${route} ${l.code}`);
      assert.ok(menu.includes(l.name));
      assert.match(body, new RegExp(`<link rel="alternate" hreflang="${l.code}" href="http://[^/]+${localePath(l.code, plain)}">`));
    }
    assert.match(body, new RegExp(`hreflang="x-default" href="http://[^/]+${plain}"`));
  }
});

test('pages with no translation offer no language menu or alternates', async () => {
  const { body } = await client()('/privacy');
  assert.equal(menusIn(body).length, 0);
  assert.doesNotMatch(body, /rel="alternate"/);
});

test('signed-in pages switch through the session and return to the same page', async () => {
  const parent = client();
  await parent.login('111111111111', 'demo1234');
  const { body } = await parent('/menu?school=the-english-school');
  assert.ok(menusIn(body)[0].includes('/locale/ar?returnTo=%2Fmenu%3Fschool%3Dthe-english-school'));
  assert.equal((await parent('/locale/ar?returnTo=%2Fmenu%3Fschool%3Dthe-english-school')).location, '/menu?school=the-english-school');
  assert.match((await parent('/menu')).body, /<html lang="ar" dir="rtl">/);
});

test('the sitemap lists every language of every translated page', async () => {
  const { body } = await client()('/sitemap.xml');
  for (const l of LANGUAGES) assert.match(body, new RegExp(`<loc>http://[^/]+${localePath(l.code, '/about')}</loc>`));
});

test('no old blue is left in styles, views or the invoice', () => {
  const root = path.join(__dirname, '..');
  const files = ['public/css/style.css', 'lib/invoice.js', ...fs.readdirSync(path.join(root, 'views'), { recursive: true }).filter(f => f.endsWith('.ejs')).map(f => 'views/' + f)];
  for (const file of files) assert.doesNotMatch(fs.readFileSync(path.join(root, file), 'utf8'), /#(?:123B70|0C2444|1764C0|24558F|FFD23F)|--brand-(?:blue|yellow)|rgba\(18, ?59, ?112/i, file);
});
