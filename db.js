// db.js — SQLite-backed data layer (via better-sqlite3).
//
// This replaced the original JSON-file datastore. Every function here keeps
// legacy read helpers for historical data. Parent purchases use the additive
// subscription store; the legacy bookings table has no application write path.

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const { migrate } = require('./db/migrate');
const { todayInKuwait } = require('./lib/subscription');

const { FEATURES } = require('./lib/features');

const DB_FILE = process.env.DATABASE_FILE || path.join(__dirname, 'evo360.db');
const SEED_FILE = path.join(__dirname, 'seed.json');

const db = new Database(DB_FILE);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ---------- School calendar (illustrative placeholder) ----------
// Real, school-confirmed calendars aren't available yet — Evo Meals is
// currently calibrating this system with The English School specifically,
// as the reference school. Until that real calendar lands, every school
// gets the same generated placeholder: the standard Kuwait school week
// (Sunday–Thursday, Friday/Saturday weekend) plus a couple of illustrative
// example holidays. Generated relative to the seeding date (like the
// __TODAY__ tokens below) rather than hardcoded, so the demo always has
// real day-level data to price against, regardless of when it's reseeded.
// The one real daily/per-meal rate, multiplied by configured school days
// for subscriptions and retained for the separate Staff booking path.
const DAILY_RATE_KWD = 2.000;


const CALENDAR_WINDOW_DAYS_BACK = 45;

const CALENDAR_HOLIDAY_OFFSETS = [9, 10, 38]; // illustrative example holidays, relative to seeding day

function generateCalendarDays(today) {
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - CALENDAR_WINDOW_DAYS_BACK);
  const end = new Date(today);
  end.setUTCMonth(end.getUTCMonth() + 9, 0);

  const holidayISODates = new Set(CALENDAR_HOLIDAY_OFFSETS.map(offset => {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() + offset);
    return d.toISOString().split('T')[0];
  }));

  const days = [];
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().split('T')[0];
    const dayOfWeek = d.getUTCDay(); // 0 = Sun ... 6 = Sat
    const isWeekend = dayOfWeek === 5 || dayOfWeek === 6; // Kuwait weekend: Fri/Sat
    const isSchoolDay = !isWeekend && !holidayISODates.has(iso);
    days.push({ date: iso, isSchoolDay });
  }
  return days;
}

// Fill missing placeholder calendar rows at startup; never overwrite school-supplied rows.
function ensureCalendarCoverage() {
  const days = generateCalendarDays(new Date(todayInKuwait() + 'T00:00:00Z'));
  const insert = db.prepare('INSERT OR IGNORE INTO school_calendar_days(school,date,is_school_day) VALUES(?,?,?)');
  db.transaction(() => { schools.getSchools().map(s => s.name).forEach(school => days.forEach(d => insert.run(school, d.date, d.isSchoolDay ? 1 : 0))); })();
}

migrate(db);
const schools = require('./db/schools')(db);
seedIfEmpty();
require('./db/import-menu')(db);
require('./db/nutrition-estimates').seedEstimates(db);
ensureCalendarCoverage();
const subscriptions = require('./db/subscriptions')(db);
const evoAdmins = require('./db/evo-admins')(db);
const nutrition = require('./db/nutrition');
subscriptions.seedDemoSubscriptions(JSON.parse(fs.readFileSync(SEED_FILE, 'utf8')));

// ---------- row <-> object mapping ----------
function mapParent(r) {
  if (!r) return undefined;
  return {
    id: r.id, civilId: r.civil_id, name: r.name, email: r.email, phone: r.phone,
    passwordHash: r.password_hash, createdAt: r.created_at
  };
}
function mapStudent(r) {
  if (!r) return undefined;
  return {
    id: r.id, parentId: r.parent_id, name: r.name, civilId: r.civil_id,
    school: r.school, class: r.class, section: r.section, gender: r.gender,
    mealType: r.meal_type, allergies: r.allergies
  };
}
function mapMenuItem(r) {
  if (!r) return undefined;
  return {
    id: r.id, name: r.name, category: r.category, tag: r.tag, calories: r.calories, protein: r.protein,
    source_key: r.source_key, source_url: r.source_url, source_image: r.source_image, audiences: r.audiences, nutrition_known: r.nutrition_known,
    carbs: r.carbs, fat: r.fat, ingredients: r.ingredients,
    allergenFree: JSON.parse(r.allergen_free || '[]')
  };
}
function mapBooking(r) {
  if (!r) return undefined;
  return {
    id: r.id, studentId: r.student_id, menuItemId: r.menu_item_id, planType: r.plan_type,
    startDate: r.start_date, days: r.days, totalKWD: r.total_kwd,
    status: r.status, collectedAt: r.collected_at
  };
}
function mapStaffBooking(r) {
  if (!r) return undefined;
  return {
    id: r.id, staffId: r.staff_id, menuItemId: r.menu_item_id,
    startDate: r.start_date, totalKWD: r.total_kwd, status: r.status
  };
}

// ---------- seeding (first run only) ----------
function seedIfEmpty() {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM parents').get();
  if (count > 0) return;

  const seed = JSON.parse(fs.readFileSync(SEED_FILE, 'utf-8'));
  const calendarDays = generateCalendarDays(new Date(todayInKuwait() + 'T00:00:00Z'));

  const insertAll = db.transaction(() => {
    const insertParent = db.prepare(`
      INSERT INTO parents (id, civil_id, name, email, phone, password_hash, created_at)
      VALUES (@id, @civilId, @name, @email, @phone, @passwordHash, @createdAt)
    `);
    seed.parents.forEach(p => insertParent.run(p));

    const insertStudent = db.prepare(`
      INSERT INTO students (id, parent_id, name, civil_id, school, class, section, gender, meal_type, allergies)
      VALUES (@id, @parentId, @name, @civilId, @school, @class, @section, @gender, @mealType, @allergies)
    `);
    seed.students.forEach(s => insertStudent.run(s));

    const insertMenuItem = db.prepare(`
      INSERT INTO menu_items (id, name, tag, calories, protein, carbs, fat, ingredients, allergen_free, category)
      VALUES (@id, @name, @tag, @calories, @protein, @carbs, @fat, @ingredients, @allergenFree, @category)
    `);
    seed.menuItems.forEach(m => insertMenuItem.run({ ...m, allergenFree: JSON.stringify(m.allergenFree || []) }));

    const assign = db.prepare('INSERT OR IGNORE INTO school_menu_items(school_id,menu_item_id) VALUES(?,?)');
    seed.schools.forEach(s => s.menuItemIds.forEach(id => assign.run(s.id, id)));

    // Placeholder school calendar — see generateCalendarDays() above.
    const insertCalendarDay = db.prepare(`
      INSERT INTO school_calendar_days (school, date, is_school_day) VALUES (?, ?, ?)
    `);
    schools.getSchools().map(s => s.name).forEach(school => {
      calendarDays.forEach(d => insertCalendarDay.run(school, d.date, d.isSchoolDay ? 1 : 0));
    });

    const insertStaffBooking = db.prepare(`
      INSERT INTO staff_bookings (id, staff_id, menu_item_id, start_date, total_kwd, status)
      VALUES (@id, @staffId, @menuItemId, @startDate, @totalKWD, @status)
    `);
    (seed.staffBookings || []).forEach(b => insertStaffBooking.run(b));

    // Plan pricing lives in the database, not hardcoded in route logic.
    // `single.rate_kwd` is the one real daily rate — it also prices the
    // `monthly` (subscription) plan now, multiplied by the actual school
    // days in range (see lib/pricing.js). The `monthly` row's own
    // rate_kwd/monthly_days are unused by the calculation and kept only so
    // the row has somewhere to hold its label; a flat monthly figure no
    // longer means anything under calendar-accurate billing.
    db.prepare('INSERT OR REPLACE INTO plans (code, label, rate_kwd, monthly_days) VALUES (?, ?, ?, ?)')
      .run('single', 'Single Day', DAILY_RATE_KWD, 1);
    db.prepare('INSERT OR REPLACE INTO plans (code, label, rate_kwd, monthly_days) VALUES (?, ?, ?, ?)')
      .run('monthly', 'Monthly Plan', 0, 0);

    const insertSchoolAdmin = db.prepare(`
      INSERT INTO school_admins (id, school, name, email, password_hash, created_at)
      VALUES (@id, @school, @name, @email, @passwordHash, @createdAt)
    `);
    (seed.schoolAdmins || []).forEach(a => insertSchoolAdmin.run(a));

    const insertNotification = db.prepare(`
      INSERT INTO notifications (id, parent_id, type, message, related_id, read, created_at)
      VALUES (@id, @parentId, @type, @message, @relatedId, @read, @createdAt)
    `);
    (seed.notifications || []).forEach(n => insertNotification.run(n));
  });
  insertAll();
}

function resetToSeed() {
  const wipe = db.transaction(() => {
    db.exec(`
      DELETE FROM bookings;
      DELETE FROM staff_bookings;
      DELETE FROM students;
      DELETE FROM parents;
      DELETE FROM menu_items;
      DELETE FROM plans;
      DELETE FROM school_admins;
      DELETE FROM notifications;
      DELETE FROM inquiries;
      DELETE FROM school_calendar_days;
    `);
  });
  wipe();
  seedIfEmpty();
}

// ---------- Parents ----------
function findParentByCivilId(civilId) {
  return mapParent(db.prepare('SELECT * FROM parents WHERE civil_id = ?').get(civilId));
}
function findParentById(id) {
  return mapParent(db.prepare('SELECT * FROM parents WHERE id = ?').get(id));
}
function createParent(parent) {
  const createdAt = new Date().toISOString();
  const info = db.prepare(`
    INSERT INTO parents (civil_id, name, email, phone, password_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(parent.civilId, parent.name, parent.email, parent.phone, parent.passwordHash, createdAt);
  return findParentById(info.lastInsertRowid);
}
function updateParent(id, fields) {
  const existing = findParentById(id);
  if (!existing) return null;
  const merged = { ...existing, ...fields };
  db.prepare(`
    UPDATE parents SET civil_id = ?, name = ?, email = ?, phone = ?, password_hash = ? WHERE id = ?
  `).run(merged.civilId, merged.name, merged.email, merged.phone, merged.passwordHash, id);
  return findParentById(id);
}

// ---------- Students ----------
function getStudentsByParent(parentId) {
  return db.prepare('SELECT * FROM students WHERE parent_id = ?').all(parentId).map(mapStudent);
}
function findStudentById(id) {
  return mapStudent(db.prepare('SELECT * FROM students WHERE id = ?').get(id));
}
function createStudent(student) {
  const info = db.prepare(`
    INSERT INTO students (parent_id, name, civil_id, school, class, section, gender, meal_type, allergies)
    VALUES (@parentId, @name, @civilId, @school, @class, @section, @gender, @mealType, @allergies)
  `).run(student);
  return findStudentById(info.lastInsertRowid);
}
function updateStudent(id, fields) {
  const existing = findStudentById(id);
  if (!existing) return null;
  const merged = { ...existing, ...fields };
  db.prepare(`
    UPDATE students SET name = @name, civil_id = @civilId, school = @school, class = @class,
      section = @section, gender = @gender, meal_type = @mealType, allergies = @allergies
    WHERE id = @id
  `).run(merged);
  return findStudentById(id);
}

// ---------- Menu ----------
function getMenuItems() {
  return nutrition.attachNutrition(db, db.prepare('SELECT * FROM menu_items WHERE active=1 ORDER BY (source_key IS NULL),id').all().map(mapMenuItem));
}
function findMenuItem(id) {
  const item = mapMenuItem(db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id));
  return item && nutrition.attachNutrition(db, [item])[0];
}

// ---------- Pricing ----------
// Returns { single: { rateKWD, monthlyDays }, monthly: { rateKWD, monthlyDays } }
function getPlans() {
  const rows = db.prepare('SELECT * FROM plans').all();
  const plans = {};
  rows.forEach(r => {
    plans[r.code] = { code: r.code, label: r.label, rateKWD: r.rate_kwd, monthlyDays: r.monthly_days };
  });
  return plans;
}

// ---------- School calendar ----------
// Real school-day dates for one school in a date range, used to price a
// monthly subscription (see lib/pricing.js) and to show a parent exactly
// which days they're paying for before they confirm.
function getSchoolDaysInRange(school, startISO, endISO) {
  return db.prepare(`
    SELECT date FROM school_calendar_days
    WHERE school = ? AND date >= ? AND date <= ? AND is_school_day = 1
    ORDER BY date
  `).all(school, startISO, endISO).map(r => r.date);
}

// ---------- Bookings ----------
function getBookingsForParent(parentId) {
  return db.prepare(`
    SELECT b.* FROM bookings b
    JOIN students s ON s.id = b.student_id
    WHERE s.parent_id = ?
    ORDER BY b.start_date DESC
  `).all(parentId).map(mapBooking);
}
function findBookingById(id) {
  return mapBooking(db.prepare('SELECT * FROM bookings WHERE id = ?').get(id));
}

function insertNotification({ parentId, type, message, params, relatedId }) {
  db.prepare(`
    INSERT INTO notifications (parent_id, type, message, params, related_id, read, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `).run(parentId, type, message, params ? JSON.stringify(params) : null, relatedId || null, new Date().toISOString());
}

// ---------- Notifications ----------
function getNotificationsForParent(parentId, limit) {
  const rows = db.prepare("SELECT * FROM notifications WHERE parent_id = ? AND (? OR type != 'collected') ORDER BY created_at DESC, id DESC LIMIT ?")
    .all(parentId, FEATURES.showCollection ? 1 : 0, limit || 20);
  return rows.map(r => ({
    id: r.id, parentId: r.parent_id, type: r.type, message: r.message,
    params: r.params ? JSON.parse(r.params) : null,
    relatedId: r.related_id, read: !!r.read, createdAt: r.created_at
  }));
}
function getUnreadNotificationCount(parentId) {
  return db.prepare("SELECT COUNT(*) AS c FROM notifications WHERE parent_id = ? AND read = 0 AND (? OR type != 'collected')").get(parentId, FEATURES.showCollection ? 1 : 0).c;
}
function markNotificationRead(id, parentId) {
  db.prepare('UPDATE notifications SET read = 1 WHERE id = ? AND parent_id = ?').run(id, parentId);
}
function markAllNotificationsRead(parentId) {
  db.prepare('UPDATE notifications SET read = 1 WHERE parent_id = ?').run(parentId);
}
// Ensures exactly one unread renewal reminder exists per booking — called
// on dashboard load so re-visiting the page doesn't spam duplicate reminders.
function ensureRenewalNotification({ parentId, bookingId, studentName, daysLeft }) {
  const existing = db.prepare('SELECT id FROM notifications WHERE related_id = ? AND type = ?').get(bookingId, 'renewal_due');
  if (existing) return;
  const message = `${studentName} — Subscription ending in ${daysLeft} day${daysLeft === 1 ? '' : 's'}: renew to keep meals booked without a gap.`;
  insertNotification({ parentId, type: 'renewal_due', relatedId: bookingId, message, params: { studentName, daysLeft } });
}

// ---------- Staff bookings (separate section, mirrors real app's Staff area) ----------
function getStaffBookingsByParent(staffId) {
  return db.prepare('SELECT * FROM staff_bookings WHERE staff_id = ?').all(staffId).map(mapStaffBooking);
}
function createStaffBooking(booking) {
  const info = db.prepare(`
    INSERT INTO staff_bookings (staff_id, menu_item_id, start_date, total_kwd, status)
    VALUES (@staffId, @menuItemId, @startDate, @totalKWD, 'upcoming')
  `).run(booking);
  return mapStaffBooking(db.prepare('SELECT * FROM staff_bookings WHERE id = ?').get(info.lastInsertRowid));
}

// ---------- School admins ----------
function findSchoolAdminByEmail(email) {
  const r = db.prepare('SELECT * FROM school_admins WHERE email = ?').get(email);
  if (!r) return undefined;
  return { id: r.id, school: r.school, name: r.name, email: r.email, passwordHash: r.password_hash, createdAt: r.created_at };
}
function findSchoolAdminById(id) {
  const r = db.prepare('SELECT * FROM school_admins WHERE id = ?').get(id);
  if (!r) return undefined;
  return { id: r.id, school: r.school, name: r.name, email: r.email, passwordHash: r.password_hash, createdAt: r.created_at };
}

// ---------- School dashboard (real data, scoped to one school) ----------
function getStudentsBySchool(school) {
  return db.prepare('SELECT * FROM students WHERE school = ?').all(school).map(mapStudent);
}
function getBookingsForSchool(school) {
  return db.prepare(`
    SELECT b.* FROM bookings b
    JOIN students s ON s.id = b.student_id
    WHERE s.school = ?
    ORDER BY b.start_date DESC, b.id DESC
  `).all(school).map(mapBooking);
}

// ---------- Inquiries (Schools / Caterers lead capture) ----------
function createInquiry(inquiry) {
  const info = db.prepare(`
    INSERT INTO inquiries (type, organization_name, contact_name, contact_role, email, phone, scale_info, current_arrangement, message)
    VALUES (@type, @organizationName, @contactName, @contactRole, @email, @phone, @scaleInfo, @currentArrangement, @message)
  `).run(inquiry);
  return info.lastInsertRowid;
}

module.exports = {
  ...subscriptions, ...schools, ...evoAdmins, ...nutrition.nutritionEditor(db), ensureCalendarCoverage,
  resetToSeed,
  findParentByCivilId, findParentById, createParent, updateParent,
  getStudentsByParent, findStudentById, createStudent, updateStudent,
  getMenuItems, findMenuItem,
  getPlans,
  getSchoolDaysInRange,
  getBookingsForParent, findBookingById,
  getStaffBookingsByParent, createStaffBooking,
  getNotificationsForParent, getUnreadNotificationCount, markNotificationRead, markAllNotificationsRead, ensureRenewalNotification,
  findSchoolAdminByEmail, findSchoolAdminById, getStudentsBySchool, getBookingsForSchool,
  createInquiry
};
