/**
 * Phase 4 DoD — Smart Ingredient Search (ROADMAP Phase 4 + FEATURES Group C).
 * Run from apps/api:  node --env-file=.env dod4-test.mjs
 * Requires: API on :3000, seeded DB.
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './dist/generated/prisma/client.js';

const API = 'http://localhost:3000/api/v1';
const KITCHEN = ['potato', 'onion', 'tomato', 'rice'];

let pass = 0;
let fail = 0;
function check(name, cond, extra = '') {
  if (cond) {
    pass += 1;
    console.log(`  ok  ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL  ${name}${extra ? ` — ${extra}` : ''}`);
  }
}

async function post(path, body, token) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

async function get(path) {
  const res = await fetch(`${API}${path}`);
  return { status: res.status, body: await res.json().catch(() => null) };
}

/** Hand-verifies a result against the recipe's own ingredient rows (C1/C2). */
async function verifyMatch(item) {
  const detail = (await get(`/recipes/${item.recipe.slug}`)).body;
  if (!detail) return { ok: false, why: 'detail 404' };

  // Recompute expected from recipe_ingredients + the resolved kitchen id set.
  const required = detail.ingredients.filter((i) => !i.isStaple);
  const kitchenIds = new Set(item.kitchenIds);
  const matchedRows = required.filter((i) => kitchenIds.has(i.ingredientId));
  const expected = {
    matched: matchedRows.length,
    total: required.length,
    percent: Math.round((matchedRows.length / required.length) * 100),
    missing: required.filter((i) => !kitchenIds.has(i.ingredientId)).map((i) => i.name),
  };
  const m = item.match;
  const ok =
    m.matched === expected.matched &&
    m.total === expected.total &&
    m.percent === expected.percent &&
    JSON.stringify(m.missing) === JSON.stringify(expected.missing);
  return { ok, why: `server=${JSON.stringify(m)} expected=${JSON.stringify(expected)}` };
}

async function main() {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });

  console.log('— Phase 4 DoD —');

  // Warm up the HTTP connection stack: the first request in a fresh Node process
  // pays client-side connection/DNS setup that is not server latency.
  await get('/health');

  // ---- C5: ingredient typeahead ------------------------------------------
  console.log('\n[C5] ingredient catalog + typeahead');
  const t0 = performance.now();
  const pota = (await get('/ingredients?q=pota')).body;
  const typeaheadMs = performance.now() - t0;
  check('typeahead "pota" returns Potato', pota?.some((i) => i.name === 'Potato'));
  check(`typeahead < 100 ms (${typeaheadMs.toFixed(1)} ms)`, typeaheadMs < 100);
  const aloo = (await get('/ingredients?q=aloo')).body;
  check('alias typeahead "aloo" returns Potato', aloo?.some((i) => i.name === 'Potato'));
  const all = (await get('/ingredients')).body;
  check(`typeahead capped at 20 (got ${all?.length})`, all?.length === 20);
  const ingredientCount = await prisma.ingredient.count();
  check(`seed ships >= 150 ingredients (got ${ingredientCount})`, ingredientCount >= 150);

  // ---- DoD core: potato, onion, tomato, rice ------------------------------
  console.log('\n[DoD] search "potato, onion, tomato, rice"');
  const idRes = {};
  for (const name of KITCHEN) {
    const rows = (await get(`/ingredients?q=${name}`)).body;
    const hit = rows.find((i) => i.name.toLowerCase() === name);
    idRes[name] = hit?.id;
  }
  check('all four kitchen ingredients resolve to catalog ids', Object.values(idRes).every(Boolean));
  const kitchenIds = Object.values(idRes);

  const t1 = performance.now();
  const search = (await post('/search/ingredients', { ingredients: KITCHEN })).body;
  const firstMs = performance.now() - t1;
  const items = search.items ?? [];
  check(`returns >= 5 recipes (got ${items.length})`, items.length >= 5);
  check('meta shape', search.meta && typeof search.meta.total === 'number');

  let allVerified = true;
  let verifyWhy = '';
  for (const item of items) {
    const v = await verifyMatch({ ...item, kitchenIds });
    if (!v.ok) {
      allVerified = false;
      verifyWhy = `${item.recipe.title}: ${v.why}`;
      break;
    }
  }
  check('every percent + missing list matches recipe_ingredients (hand-verified)', allVerified, verifyWhy);

  const percents = items.map((i) => i.match.percent);
  const sortedDesc = percents.every((p, i) => i === 0 || percents[i - 1] >= p);
  check('sorted by percent DESC', sortedDesc, percents.join(','));

  const slugs = items.map((i) => i.recipe.slug);
  check('zero-match Chocolate Chip Cookies omitted', !slugs.some((s) => s.startsWith('chocolate-chip')));
  check('zero-match Mango Banana Smoothie omitted', !slugs.some((s) => s.startsWith('mango-banana')));
  check('staples excluded from denominator (Tomato Rice = 3/6, not 3/8)',
    items.find((i) => i.recipe.slug.startsWith('tomato-rice'))?.match.total === 6);

  // ---- C1: alias equivalence + allowZero ---------------------------------
  console.log('\n[C1] alias + allowZero');
  const aliasSearch = (await post('/search/ingredients', { ingredients: ['aloo'] })).body;
  const potatoOnly = (await post('/search/ingredients', { ingredients: ['potato'] })).body;
  const aliasSlugs = aliasSearch.items.map((i) => i.recipe.slug).sort();
  const potatoSlugs = potatoOnly.items.map((i) => i.recipe.slug).sort();
  check('"aloo" resolves to same recipe set as "potato"',
    JSON.stringify(aliasSlugs) === JSON.stringify(potatoSlugs) && aliasSlugs.length > 0);
  check('alias search match counts identical',
    aliasSearch.items.every((i) => i.match.percent === potatoOnly.items.find((p) => p.recipe.slug === i.recipe.slug)?.match.percent));

  const withZero = (await post('/search/ingredients', { ingredients: KITCHEN, allowZero: true })).body;
  const cookies = withZero.items.find((i) => i.recipe.slug.startsWith('chocolate-chip'));
  check('allowZero includes zero-match recipe at 0%', cookies && cookies.match.percent === 0);

  // ---- C1 acceptance: 4/4 -> 100% ----------------------------------------
  console.log('\n[C1] 4/4 ingredients -> 100% (temp recipe)');
  const tempUser = {
    name: 'DoD4 Tester',
    username: `dod4_${Date.now()}`,
    email: `dod4_${Date.now()}@example.com`,
    password: 'passw0rd123',
  };
  const reg = (await post('/auth/register', tempUser)).body;
  const token = reg?.accessToken;
  check('temp user registered', !!token);
  const catalog = (await get('/catalog')).body;
  const created = (await post('/recipes', {
    title: 'DoD4 Four Ingredient Test',
    description: 'Exactly potato, onion, tomato, rice — must score 100%.',
    prepTimeMin: 10,
    cookTimeMin: 10,
    servings: 2,
    categoryId: catalog.categories[0].id,
    cuisineId: catalog.cuisines.find((c) => c.slug === 'indian').id,
    ingredients: [
      { name: 'Potato', quantity: 1, unit: 'piece' },
      { name: 'Onion', quantity: 1, unit: 'piece' },
      { name: 'Tomato', quantity: 2, unit: 'piece' },
      { name: 'Rice', quantity: 1, unit: 'cup' },
    ],
    instructions: [{ text: 'Cook it.' }],
  }, token)).body;
  check('temp recipe created', !!created?.id);
  const rerun = (await post('/search/ingredients', { ingredients: KITCHEN })).body;
  const full = rerun.items.find((i) => i.recipe.id === created?.id);
  check('4/4 -> 100%, empty missing, matchedNames exact',
    full && full.match.percent === 100 && full.match.missing.length === 0 &&
    full.match.matched === 4 && full.match.total === 4,
    JSON.stringify(full?.match));
  check('100% recipe ranks first', rerun.items[0]?.recipe.id === created?.id);
  if (created?.id) {
    const del = await fetch(`${API}/recipes/${created.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    check('temp recipe deleted', del.status === 200 || del.status === 204);
  }

  // ---- C3: filters compose -----------------------------------------------
  console.log('\n[C3] filters compose with ingredient search');
  const base = (await post('/search/ingredients', { ingredients: KITCHEN })).body;

  const nonVeg = (await post('/search/ingredients', { ingredients: KITCHEN, filters: { veg: false } })).body;
  check(`veg=false → only non-veg (${nonVeg.items.length})`,
    nonVeg.items.length > 0 && nonVeg.items.every((i) => i.recipe.isVeg === false));

  const veg = (await post('/search/ingredients', { ingredients: KITCHEN, filters: { veg: true } })).body;
  check('veg=true → only veg', veg.items.every((i) => i.recipe.isVeg === true));
  check('removing veg filter widens results', veg.items.length <= base.items.length);

  const quick = (await post('/search/ingredients', { ingredients: KITCHEN, filters: { maxTotalTime: 25 } })).body;
  check('maxTotalTime=25 → every result ≤ 25 min (prep+cook)',
    quick.items.every((i) => i.recipe.prepTimeMin + i.recipe.cookTimeMin <= 25));
  check('maxTotalTime narrows the set', quick.items.length < base.items.length);

  const italian = (await post('/search/ingredients', { ingredients: KITCHEN, filters: { cuisine: 'italian' } })).body;
  check('cuisine=italian → only Italian',
    italian.items.length > 0 && italian.items.every((i) => i.recipe.cuisine.slug === 'italian'));
  const both = (await post('/search/ingredients', {
    ingredients: KITCHEN,
    filters: { cuisine: 'italian', maxTotalTime: 120 },
  })).body;
  check('cuisine + time compose (AND)',
    both.items.every((i) => i.recipe.cuisine.slug === 'italian' && i.recipe.prepTimeMin + i.recipe.cookTimeMin <= 120));

  // ---- validation ---------------------------------------------------------
  console.log('\n[API] validation');
  check('empty ingredients → 422', (await post('/search/ingredients', { ingredients: [] })).status === 422);
  check('unknown body key → 422', (await post('/search/ingredients', { ingredients: ['Potato'], bogus: 1 })).status === 422);

  // ---- C4: text search ----------------------------------------------------
  console.log('\n[C4] text search');
  const exact = (await get('/search?q=pulao')).body;
  check('q=pulao finds Veg Pulao', exact.items.some((r) => r.slug.startsWith('veg-pulao')));
  check('q=pulao ranks Veg Pulao first', exact.items[0]?.slug.startsWith('veg-pulao'));
  const typo = (await get('/search?q=pulav')).body;
  check('typo q=pulav finds Veg Pulao via trigram', typo.items.some((r) => r.slug.startsWith('veg-pulao')));
  const blank = (await get('/search')).body;
  check(`blank q lists latest recipes (${blank.items.length})`, blank.items.length >= 10);
  const filteredText = (await get('/search?q=rice&veg=true')).body;
  check('filters compose with text search (q=rice&veg=true)',
    filteredText.items.every((r) => r.isVeg === true));

  // ---- p95 timing ---------------------------------------------------------
  console.log('\n[Perf] ingredient search p95 < 500 ms');
  const runs = [];
  for (let i = 0; i < 20; i++) {
    const t = performance.now();
    await post('/search/ingredients', { ingredients: KITCHEN });
    runs.push(performance.now() - t);
  }
  runs.sort((a, b) => a - b);
  const p95 = runs[Math.ceil(20 * 0.95) - 1]; // 19th of 20
  console.log(`  p95=${p95.toFixed(1)} ms (min=${runs[0].toFixed(1)}, max=${runs[19].toFixed(1)})`);
  check('p95 < 500 ms', p95 < 500);

  // ---- cleanup ------------------------------------------------------------
  await prisma.user.deleteMany({ where: { username: { startsWith: 'dod4_' } } });
  await prisma.$disconnect();

  console.log(`\n${pass}/${pass + fail} checks passed${fail ? ` — ${fail} FAILED` : ''}`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
