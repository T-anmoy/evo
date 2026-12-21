'use strict';
const { FIELDS, validatePortion } = require('../lib/nutrition-input');

// One display order for every page: Evo Meals edit, then verified import, then estimate.
function attachNutrition(sql, items) {
 const read=table=>{
  const rows=new Map();
  for(const row of sql.prepare(`SELECT * FROM ${table}`).all()) rows.set(`${row.menu_item_id}:${row.audience}`,row);
  return rows;
 };
 const edits=read('menu_nutrition_edits'),verified=read('menu_portion_nutrition'),estimates=read('menu_nutrition_estimates');
 return items.map(item=>{
  const nutrition=['Junior','Senior'].flatMap(audience=>{
   const key=`${item.id}:${audience}`;
   if(edits.has(key)) { const row=edits.get(key);return [{...row,source:'edit',...(row.confirmed?{}:{estimated:true})}]; }
   if(verified.has(key)) return [{...verified.get(key),source:'verified'}];
   return estimates.has(key)?[{...estimates.get(key),source:'estimate',estimated:true}]:[];
  });
  return {...item,nutrition};
 });
}
function importNutrition(sql, rows) {
 if(!Array.isArray(rows)||!rows.length) throw Error('Supply at least one verified nutrition record');
 const seen=new Set();
 const checked=rows.map(row=>{
  const item=sql.prepare('SELECT id,audiences FROM menu_items WHERE source_key=? AND active=1').get(row.source_key);
  if(!item||!JSON.parse(item.audiences).includes(row.audience)) throw Error('Unknown dish or audience');
  const key=`${item.id}:${row.audience}`;
  if(seen.has(key)) throw Error('Duplicate dish portion');seen.add(key);
  for(const field of FIELDS) {
   if(typeof row[field]!=='number'||!Number.isFinite(row[field])||row[field]<0||(field==='serving_g'&&row[field]===0)) throw Error(`Missing or invalid ${field}: ${row.source_key} ${row.audience}`);
  }
  if(row.protein+row.carbs+row.fat>row.serving_g) throw Error('Macronutrient grams exceed portion weight');
  for(const field of ['source_reference','verified_by','verified_at']) if(typeof row[field]!=='string'||!row[field].trim()) throw Error(`Missing ${field}`);
  if(!Number.isFinite(Date.parse(row.verified_at))) throw Error('Invalid verification date');
  return {...row,menu_item_id:item.id};
 });
 sql.transaction(()=>{
  const write=sql.prepare(`INSERT INTO menu_portion_nutrition VALUES(@menu_item_id,@audience,@serving_g,@calories,@protein,@carbs,@fat,@source_reference,@verified_by,@verified_at)
   ON CONFLICT(menu_item_id,audience) DO UPDATE SET serving_g=excluded.serving_g,calories=excluded.calories,protein=excluded.protein,carbs=excluded.carbs,fat=excluded.fat,source_reference=excluded.source_reference,verified_by=excluded.verified_by,verified_at=excluded.verified_at`);
  checked.forEach(row=>write.run(row));
 })();
 return checked.length;
}

// ---------- values entered by Evo Meals ----------
class NutritionImportError extends Error {
 constructor(code,row) { super(code);this.code=code;this.row=row; }
}
function nutritionEditor(sql) {
 const pick=row=>row?{...Object.fromEntries(FIELDS.map(f=>[f,row[f]])),confirmed:row.confirmed===undefined?!row.estimated:Boolean(row.confirmed)}:null;
 const current=(id,audience)=>attachNutrition(sql,[{id}])[0].nutrition.find(p=>p.audience===audience);
 function record(id,audience,action,before,after,by,at) {
  sql.prepare('INSERT INTO menu_nutrition_history(menu_item_id,audience,action,old_value,new_value,changed_by,changed_at) VALUES(?,?,?,?,?,?,?)')
   .run(id,audience,action,before&&JSON.stringify(before),after&&JSON.stringify(after),by,at);
 }
 // Writes only what changed, so saving one portion never turns the other into an edit.
 function write(id,audience,values,action,by) {
  const before=pick(current(id,audience)),after={...pick({...values,confirmed:values.confirmed?1:0})};
  if(JSON.stringify(before)===JSON.stringify(after)) return false;
  const at=new Date().toISOString();
  sql.prepare(`INSERT INTO menu_nutrition_edits VALUES(@id,@audience,@serving_g,@calories,@protein,@carbs,@fat,@confirmed,@by,@at)
   ON CONFLICT(menu_item_id,audience) DO UPDATE SET serving_g=excluded.serving_g,calories=excluded.calories,protein=excluded.protein,carbs=excluded.carbs,fat=excluded.fat,confirmed=excluded.confirmed,updated_by=excluded.updated_by,updated_at=excluded.updated_at`)
   .run({id,audience,...after,confirmed:after.confirmed?1:0,by,at});
  record(id,audience,action,before,after,by,at);
  return true;
 }
 function saveNutrition(id,portions,by) {
  return sql.transaction(()=>portions.filter(p=>write(id,p.audience,p,'save',by)).length).immediate();
 }
 function resetNutrition(id,audience,by) {
  return sql.transaction(()=>{
   const row=sql.prepare('SELECT * FROM menu_nutrition_edits WHERE menu_item_id=? AND audience=?').get(id,audience);
   if(!row) return false;
   sql.prepare('DELETE FROM menu_nutrition_edits WHERE menu_item_id=? AND audience=?').run(id,audience);
   record(id,audience,'reset',pick(row),pick(current(id,audience)),by,new Date().toISOString());
   return true;
  }).immediate();
 }
 function getNutritionHistory(id,limit=20) {
  return sql.prepare('SELECT * FROM menu_nutrition_history WHERE menu_item_id=? ORDER BY id DESC LIMIT ?').all(id,limit)
   .map(r=>({...r,old_value:JSON.parse(r.old_value||'null'),new_value:JSON.parse(r.new_value||'null')}));
 }
 // Dishes are named by source_key, which is the same on every server.
 function exportNutritionEdits() {
  return sql.prepare(`SELECT m.source_key,m.name,e.* FROM menu_nutrition_edits e JOIN menu_items m ON m.id=e.menu_item_id WHERE m.active=1 ORDER BY m.source_key,e.audience`).all()
   .map(r=>({source_key:r.source_key,name:r.name,audience:r.audience,...Object.fromEntries(FIELDS.map(f=>[f,r[f]])),confirmed:Boolean(r.confirmed)}));
 }
 function importNutritionEdits(data,by) {
  const rows=data&&typeof data==='object'&&!Array.isArray(data)&&data.format==='evo-nutrition'&&data.version===1?data.items:null;
  if(!Array.isArray(rows)||!rows.length||rows.length>1000) throw new NutritionImportError('format');
  return sql.transaction(()=>{
   const seen=new Set();
   return rows.filter((row,i)=>{
    const fail=code=>{throw new NutritionImportError(code,i+1);};
    if(!row||typeof row!=='object') fail('format');
    const item=typeof row.source_key==='string'&&sql.prepare('SELECT id,audiences FROM menu_items WHERE source_key=? AND active=1').get(row.source_key);
    if(!item||!JSON.parse(item.audiences).includes(row.audience)) fail('dish');
    const key=`${item.id}:${row.audience}`;
    if(seen.has(key)) fail('duplicate');seen.add(key);
    const {values,errors}=validatePortion(row);
    if(Object.keys(errors).length||FIELDS.some(f=>typeof row[f]!=='number')||typeof row.confirmed!=='boolean') fail('values');
    return write(item.id,row.audience,{...values,confirmed:row.confirmed},'import',by);
   }).length;
  }).immediate();
 }
 return {saveNutrition,resetNutrition,getNutritionHistory,exportNutritionEdits,importNutritionEdits};
}
module.exports={attachNutrition,importNutrition,nutritionEditor,NutritionImportError};
