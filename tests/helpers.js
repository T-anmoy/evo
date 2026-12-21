'use strict';
// Boots the real app on a throwaway database and gives each test its own cookie jar.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function boot(name, env = {}) {
  const file = path.join(os.tmpdir(), `evo-${name}-${process.pid}.db`);
  Object.assign(process.env, { DATABASE_FILE: file, SESSION_SECRET: 'test-only', LOG_LEVEL: 'silent', ...env });
  const app = require('../server');
  const server = app.listen(0);
  const base = () => `http://127.0.0.1:${server.address().port}`;
  function client() {
    let cookie = '', csrf = '';
    async function request(route, fields, options = {}) {
      const res = await fetch(base() + route, {
        method: fields ? 'POST' : 'GET', redirect: 'manual', headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
        body: fields ? new URLSearchParams({ _csrf: options.csrf ?? csrf, ...fields }) : undefined
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      const body = await res.text();
      const token = body.match(/name="_csrf" value="([^"]+)"/);
      if (token) csrf = token[1];
      return { status: res.status, body, location: res.headers.get('location'), headers: res.headers };
    }
    request.login = async (id, password, prefix = '') => { await request(prefix + '/login'); return request(prefix + '/login', { civilId: id, password }); };
    return request;
  }
  function close() {
    server.close();
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(file + suffix, { force: true });
  }
  return { app, file, client, close, db: require('../db') };
}

const VOID = new Set(['meta', 'link', 'input', 'img', 'br', 'hr', 'source', 'path', 'circle', 'rect']);
// Open elements at the first match of `marker`, using the browser rule that
// matters here: an end tag with no matching open element is ignored.
function openElementsAt(html, marker) {
  const end = html.indexOf(marker);
  if (end === -1) throw new Error('marker not found: ' + marker);
  const stack = [];
  const source = html.slice(html.indexOf('<body'), end).replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
  for (const [, closing, name, , selfClosing] of source.matchAll(/<(\/?)([a-z][a-z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/gi)) {
    const tag = name.toLowerCase();
    if (closing) { const at = stack.lastIndexOf(tag); if (at !== -1) stack.length = at; } else if (!VOID.has(tag) && !selfClosing) stack.push(tag);
  }
  return stack;
}

module.exports = { boot, openElementsAt };
