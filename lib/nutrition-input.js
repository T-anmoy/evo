'use strict';
// Server rules for nutrition values typed or imported by Evo Meals.
const FIELDS = ['serving_g', 'calories', 'protein', 'carbs', 'fat'];
// Generous ceilings for one school meal: they catch a slipped digit, not a large portion.
const LIMITS = { serving_g: 1500, calories: 2500, protein: 300, carbs: 400, fat: 250 };
const NUMBER = /^\d{1,6}(?:\.\d{1,2})?$/;

function parseNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  // Arabic keyboards type ٠-٩ and ٫.
  const text = value.trim().replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace('٫', '.');
  return NUMBER.test(text) ? Number(text) : null;
}

// Returns { values, errors }; errors maps a field to { key, limit }.
function validatePortion(raw) {
  const values = {}, errors = {};
  for (const field of FIELDS) {
    const number = parseNumber(raw[field]);
    if (number === null || number < 0) errors[field] = { key: 'number' };
    else if (field === 'serving_g' && number === 0) errors[field] = { key: 'portion' };
    else if (number > LIMITS[field]) errors[field] = { key: 'limit', limit: LIMITS[field] };
    else values[field] = number;
  }
  if (!Object.keys(errors).length && values.protein + values.carbs + values.fat > values.serving_g) errors.serving_g = { key: 'macros' };
  return { values, errors };
}
module.exports = { FIELDS, LIMITS, validatePortion };
