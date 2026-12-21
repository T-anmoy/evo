'use strict';
const bcrypt = require('bcryptjs');
const { isValidEmail, isStrongPassword } = require('../lib/validate');

module.exports = function evoAdminStore(sql) {
  // The environment is the only place this account is defined. Returns what
  // happened so the server can log one clear line; never the password.
  function ensureEvoAdmin({ EVO_ADMIN_EMAIL, EVO_ADMIN_PASSWORD } = process.env) {
    const email = (EVO_ADMIN_EMAIL || '').trim().toLowerCase(), password = EVO_ADMIN_PASSWORD || '';
    if (!email || !password) return 'missing';
    if (!isValidEmail(email)) return 'invalid-email';
    if (!isStrongPassword(password)) return 'weak-password';
    const existing = findEvoAdminByEmail(email);
    if (existing && bcrypt.compareSync(password, existing.password_hash)) return 'unchanged';
    sql.transaction(() => {
      // Changing the email replaces the account, so an old address stops working.
      sql.prepare('DELETE FROM evo_admins WHERE email<>?').run(email);
      sql.prepare('INSERT INTO evo_admins(email,password_hash) VALUES(?,?) ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash')
        .run(email, bcrypt.hashSync(password, 12));
    })();
    return existing ? 'updated' : 'created';
  }
  const findEvoAdminByEmail = email => sql.prepare('SELECT * FROM evo_admins WHERE email=?').get(email);
  const findEvoAdminById = id => sql.prepare('SELECT * FROM evo_admins WHERE id=?').get(id);
  function getInquiries({ type, limit, offset }) {
    const where = type ? 'WHERE type=?' : '';
    const args = type ? [type] : [];
    return {
      total: sql.prepare(`SELECT COUNT(*) FROM inquiries ${where}`).pluck().get(...args),
      rows: sql.prepare(`SELECT * FROM inquiries ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...args, limit, offset)
    };
  }
  return { ensureEvoAdmin, findEvoAdminByEmail, findEvoAdminById, getInquiries };
};
