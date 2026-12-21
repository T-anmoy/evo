'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { boot, openElementsAt } = require('./helpers');
const { client, close } = boot('login');
after(close);

for (const prefix of ['', '/ar']) {
  test(`login controls are linked to a form outside the card and no div wraps them (${prefix || '/en'})`, async () => {
    const { body } = await client()(prefix + '/login');
    for (const marker of ['id="civilId"', 'id="password"', 'type="submit" class="btn btn-primary"']) {
      const tag = body.slice(body.lastIndexOf('<', body.indexOf(marker)), body.indexOf('>', body.indexOf(marker)));
      assert.match(tag, /form="loginForm"/, marker);
      const open = openElementsAt(body, tag);
      assert.ok(open.includes('main') && open.includes('section'), marker);
      assert.ok(!open.includes('div') && !open.includes('form'), `${marker} is wrapped by ${open}`);
    }
    assert.match(body, new RegExp(`<form id="loginForm" method="POST" action="${prefix}/login" novalidate>\\s*<input type="hidden" name="_csrf"`));
    assert.ok(body.indexOf('id="loginForm"') > body.indexOf('</main>'));
  });
}

test('stray closing divs before the password label leave the fields inside the card', async () => {
  const { body } = await client()('/login');
  const broken = body.replace('<label for="password">', '</div></div></div><label for="password">');
  assert.notEqual(broken, body);
  for (const marker of ['<label for="password">', '<input form="loginForm" type="password"', '<button form="loginForm"']) {
    assert.deepEqual(openElementsAt(broken, marker), openElementsAt(body, marker));
  }
});

test('login still authenticates through the linked form', async () => {
  const request = client();
  const result = await request.login('111111111111', 'demo1234');
  assert.equal(result.location, '/dashboard');
});
