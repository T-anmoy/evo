'use strict';
const { FIELDS, validatePortion } = require('./nutrition-input');
const { NutritionImportError } = require('../db/nutrition');
const { localePath } = require('./i18n');
const PAGE_SIZE = 50;
const INQUIRY_TYPES = ['contact', 'corporate', 'school'];
const text = value => (typeof value === 'string' ? value.trim() : '');

module.exports = function evoAdminRoutes(app, db) {
  // Evo Meals staff only. A signed-in parent or school admin is refused
  // outright; a signed-out visitor is sent to log in.
  function requireEvoAdmin(req, res, next) {
    const admin = req.session.evoAdminId && db.findEvoAdminById(req.session.evoAdminId);
    if (admin) { req.evoAdmin = admin; res.locals.evoAdmin = admin; return next(); }
    if (req.session.parentId || req.session.schoolAdminId) return res.status(403).render('404', { parentId: req.session.parentId });
    res.redirect(localePath(req.session.locale, '/login'));
  }
  app.use('/admin', requireEvoAdmin);

  const audiencesOf = item => JSON.parse(item.audiences || '[]');
  // A dish with no food in it ("No Drink") has nothing to edit.
  const editable = item => item.nutrition.some(p => p.serving_g > 0);
  const isConfirmed = item => item.nutrition.length > 0 && item.nutrition.every(p => !p.estimated);
  function dish(req) {
    if (!/^[1-9]\d*$/.test(req.params.id)) return null;
    const item = db.getMenuItems().find(m => m.id === Number(req.params.id));
    return item && editable(item) ? item : null;
  }

  app.get('/admin', (req, res) => res.redirect('/admin/menu'));

  function listPage(req, res, extra = {}, status = 200) {
    const all = db.getMenuItems();
    const q = text(req.query.q), category = text(req.query.category), state = text(req.query.status);
    const items = all.filter(m => (!q || m.name.toLocaleLowerCase().includes(q.toLocaleLowerCase())) && (!category || m.category === category) &&
      (!['estimated', 'confirmed'].includes(state) || (editable(m) && isConfirmed(m) === (state === 'confirmed'))));
    res.status(status).render('admin-menu', { items, total: all.length, q, category, state, editable, isConfirmed, saved: null, importError: null, importText: '',
      categories: ['main', 'side', 'drink', 'snack'].filter(c => all.some(m => m.category === c)), editCount: db.exportNutritionEdits().length, ...extra });
  }
  app.get('/admin/menu', (req, res) => listPage(req, res, { imported: /^\d+$/.test(req.query.imported || '') ? Number(req.query.imported) : null }));

  app.get('/admin/menu/export', (req, res) => {
    const day = new Date().toISOString().slice(0, 10);
    res.attachment(`evo-nutrition-${day}.json`).type('application/json')
      .send(JSON.stringify({ format: 'evo-nutrition', version: 1, exportedAt: new Date().toISOString(), items: db.exportNutritionEdits() }, null, 2));
  });
  // Changing language on a refused import comes back here as a plain visit.
  app.get('/admin/menu/import', (req, res) => res.redirect('/admin/menu'));
  app.post('/admin/menu/import', (req, res, next) => {
    try {
      let data;
      try { data = JSON.parse(text(req.body.data)); } catch { throw new NutritionImportError('format'); }
      const count = db.importNutritionEdits(data, req.evoAdmin.email);
      res.redirect('/admin/menu?imported=' + count);
    } catch (err) {
      if (!(err instanceof NutritionImportError)) return next(err);
      const reason = res.locals.t('admin.importErrors.' + err.code);
      listPage(req, res, { imported: null, importText: text(req.body.data), importError: err.row ? res.locals.t('admin.importRow', { row: err.row, reason }) : reason }, 422);
    }
  });

  function dishPage(req, res, item, extra = {}, status = 200) {
    const portions = audiencesOf(item).map(audience => ({ audience, current: item.nutrition.find(p => p.audience === audience) }));
    res.status(status).render('admin-dish', { item, portions, fields: FIELDS, typed: null, errors: {}, saved: null, history: db.getNutritionHistory(item.id), ...extra });
  }
  app.get('/admin/menu/:id', (req, res) => {
    const item = dish(req);
    if (!item) return res.status(404).render('404', { parentId: null });
    dishPage(req, res, item, { saved: ['saved', 'reset', 'same'].includes(req.query.done) ? req.query.done : null });
  });
  app.post('/admin/menu/:id', (req, res) => {
    const item = dish(req);
    if (!item) return res.status(404).render('404', { parentId: null });
    // Only portions this dish really has are read; anything else in the body is refused.
    const submitted = req.body.portions && typeof req.body.portions === 'object' ? req.body.portions : {};
    const known = audiencesOf(item);
    if (Object.keys(submitted).some(a => !known.includes(a)) || known.some(a => !submitted[a] || typeof submitted[a] !== 'object')) {
      return dishPage(req, res, item, { errors: { form: true } }, 422);
    }
    const errors = {}, portions = [];
    for (const audience of known) {
      const result = validatePortion(submitted[audience]);
      if (Object.keys(result.errors).length) errors[audience] = result.errors;
      portions.push({ audience, ...result.values, confirmed: submitted[audience].confirmed === '1' });
    }
    if (Object.keys(errors).length) return dishPage(req, res, item, { typed: submitted, errors }, 422);
    const changed = db.saveNutrition(item.id, portions, req.evoAdmin.email);
    res.redirect(`/admin/menu/${item.id}?done=${changed ? 'saved' : 'same'}`);
  });
  app.post('/admin/menu/:id/reset', (req, res) => {
    const item = dish(req);
    if (!item || !audiencesOf(item).includes(req.body.audience)) return res.status(404).render('404', { parentId: null });
    db.resetNutrition(item.id, req.body.audience, req.evoAdmin.email);
    res.redirect(`/admin/menu/${item.id}?done=reset`);
  });

  app.get('/admin/messages', (req, res) => {
    const type = INQUIRY_TYPES.includes(req.query.type) ? req.query.type : '';
    const page = /^[1-9]\d{0,5}$/.test(req.query.page || '') ? Number(req.query.page) : 1;
    const { rows, total } = db.getInquiries({ type, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
    res.render('admin-messages', { rows, total, type, types: INQUIRY_TYPES, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) });
  });
};
