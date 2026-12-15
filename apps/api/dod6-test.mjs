/**
 * Phase 6 DoD — Meal Planner + Grocery List (ROADMAP Phase 6 + FEATURES Group E/F).
 * Run from apps/api:  node dod6-test.mjs
 * Requires: API on :3000, seeded DB. Creates two disposable users + two recipes.
 *
 * DoD: plan 3 days of meals → generate list → quantities correct (hand-verified)
 *      → checks persist → regenerate keeps manual items.
 */
const API = 'http://localhost:3000/api/v1';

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

async function req(method, path, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${API}${path}`, { method, headers, body: payload });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { status: res.status, body: parsed };
}

async function register(username) {
  const res = await req('POST', '/auth/register', {
    body: {
      name: `DoD6 ${username}`,
      username,
      email: `${username}@example.com`,
      password: 'passw0rd123',
    },
  });
  if (res.status !== 201 && res.status !== 200) {
    throw new Error(`register ${username} → ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body;
}

function fmt(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

function find(items, name) {
  return items.find((item) => item.name === name);
}

async function main() {
  const stamp = Date.now().toString(36);
  const userA = `dod6_a_${stamp}`;
  const userB = `dod6_b_${stamp}`;

  // Current week (Monday-normalized) + the next 4 days.
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const day = (offset) => fmt(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offset));
  const weekStart = day(0);
  const mon = day(0);
  const tue = day(1);
  const wed = day(2);
  const thu = day(3);
  const nextMon = day(7);

  console.log('— Phase 6 DoD —');
  await req('GET', '/health');

  // ---- setup: two cooks + two recipes --------------------------------------
  console.log('\n[setup] register A & B, A publishes Pancakes + Soup');
  const a = await register(userA);
  const b = await register(userB);
  check('cook A registers', !!a.accessToken);
  check('cook B registers', !!b.accessToken);

  const catalog = await req('GET', '/catalog');
  const categoryId = catalog.body.categories[0].id;
  const cuisineId = catalog.body.cuisines[0].id;

  const baseRecipe = {
    description: 'A disposable recipe for the Phase 6 DoD smoke run.',
    prepTimeMin: 10,
    cookTimeMin: 20,
    categoryId,
    cuisineId,
    visibility: 'PUBLIC',
    isVeg: true,
    instructions: [{ text: 'Mix everything together.' }, { text: 'Cook until done.' }],
  };

  const pancakes = await req('POST', '/recipes', {
    token: a.accessToken,
    body: {
      ...baseRecipe,
      title: `DoD6 Pancakes ${stamp}`,
      servings: 4,
      ingredients: [
        { name: 'Flour', quantity: 500, unit: 'g' },
        { name: 'Sugar', quantity: 2, unit: 'tbsp' },
      ],
    },
  });
  check('A creates Pancakes (500 g Flour, 2 tbsp Sugar @4)', pancakes.status === 201, `→ ${pancakes.status}`);
  const pancakeId = pancakes.body?.id;

  const soup = await req('POST', '/recipes', {
    token: a.accessToken,
    body: {
      ...baseRecipe,
      title: `DoD6 Soup ${stamp}`,
      servings: 2,
      ingredients: [{ name: 'Flour', quantity: 200, unit: 'g' }],
    },
  });
  check('A creates Soup (200 g Flour @2)', soup.status === 201, `→ ${soup.status}`);
  const soupId = soup.body?.id;
  if (!pancakeId || !soupId) throw new Error('recipes not created — aborting');

  // ---- E1: get-or-create, Monday normalize ---------------------------------
  console.log('\n[E1] weekly plan auto-creates and normalizes to Monday');
  const midWeek = day(2); // any day of the week works
  const planRes = await req('GET', `/meal-plans?weekStart=${midWeek}`, { token: a.accessToken });
  check('GET ?weekStart mid-week → 200', planRes.status === 200, `→ ${planRes.status}`);
  check('weekStart normalized to Monday', planRes.body?.weekStart === weekStart, `got ${planRes.body?.weekStart}`);
  check('auto-created with empty entries', Array.isArray(planRes.body?.entries) && planRes.body.entries.length === 0);
  const planId = planRes.body?.id;
  const again = await req('GET', `/meal-plans?weekStart=${weekStart}`, { token: a.accessToken });
  check('second GET → same plan id (no duplicate)', again.body?.id === planId);

  // ---- E2: plan 3 days of meals + guards -----------------------------------
  console.log('\n[E2] upsert 3 days of meals + validation guards');
  const put = (date, slot, recipeId, servings, token = a.accessToken) =>
    req('PUT', `/meal-plans/${planId}/entries`, {
      token,
      body: { date, slot, recipeId, servings },
    });

  let r = await put(mon, 'LUNCH', pancakeId, 2);
  check('Mon LUNCH = Pancakes ×2 → 200', r.status === 200, `→ ${r.status}`);
  await put(tue, 'LUNCH', pancakeId, 2);
  await put(wed, 'DINNER', soupId, 2);
  let week = (await req('GET', `/meal-plans?weekStart=${weekStart}`, { token: a.accessToken })).body;
  check('3 entries planned across 3 days', week.entries.length === 3, `got ${week.entries.length}`);

  r = await put(mon, 'LUNCH', pancakeId, 3);
  check('PUT same cell replaces in place (still 3 entries)', r.status === 200);
  week = (await req('GET', `/meal-plans?weekStart=${weekStart}`, { token: a.accessToken })).body;
  check('replace kept entry count at 3', week.entries.length === 3, `got ${week.entries.length}`);
  await put(mon, 'LUNCH', pancakeId, 2); // restore for grocery math

  r = await put(nextMon, 'LUNCH', pancakeId, 2);
  check('date outside the plan week → 400', r.status === 400, `→ ${r.status}`);
  r = await put(tue, 'LUNCH', '00000000-0000-4000-8000-000000000000', 2);
  check('unknown recipe → 404', r.status === 404, `→ ${r.status}`);
  r = await put(mon, 'BREAKFAST', pancakeId, 21);
  check('servings > 20 → 422', r.status === 422, `→ ${r.status}`);

  // ---- FR-5.7: B cannot touch A's plan -------------------------------------
  console.log('\n[FR-5.7] ownership guard');
  r = await put(tue, 'DINNER', pancakeId, 2, b.accessToken);
  check('B upserting on A\'s plan → 403', r.status === 403, `→ ${r.status}`);

  // ---- E3: complete + delete ------------------------------------------------
  console.log('\n[E3] completed flag persists; delete is idempotent');
  let c = await req('PATCH', `/meal-plans/${planId}/entries/complete`, {
    token: a.accessToken,
    body: { date: mon, slot: 'LUNCH', completed: true },
  });
  check('complete Mon LUNCH → 200', c.status === 200, `→ ${c.status}`);
  week = (await req('GET', `/meal-plans?weekStart=${weekStart}`, { token: a.accessToken })).body;
  check('completed=true persists on fresh GET', week.entries.find((e) => e.slot === 'LUNCH')?.completed === true);

  let d = await req('DELETE', `/meal-plans/${planId}/entries?date=${wed}&slot=DINNER`, {
    token: a.accessToken,
  });
  check('DELETE Wed DINNER → 204', d.status === 204, `→ ${d.status}`);
  d = await req('DELETE', `/meal-plans/${planId}/entries?date=${wed}&slot=DINNER`, {
    token: a.accessToken,
  });
  check('DELETE again → still 204 (idempotent)', d.status === 204, `→ ${d.status}`);
  await put(wed, 'DINNER', soupId, 2); // restore 3-day plan

  // ---- E4: history ----------------------------------------------------------
  console.log('\n[E4] plan history');
  const history = (await req('GET', '/meal-plans', { token: a.accessToken })).body;
  const ours = (history.items ?? []).find((w) => w.weekStart === weekStart);
  check('history lists this week with counts', !!ours, JSON.stringify(history.items?.slice(0, 3)));
  check('history counts: 3 entries, 1 completed', ours?.entryCount === 3 && ours?.completedCount === 1,
    `got ${ours?.entryCount}/${ours?.completedCount}`);

  // ---- F1/F2: generate + hand-verified quantities --------------------------
  console.log('\n[F1/F2] grocery generation — hand-verified math');
  // Mon Pancakes ×2 → 250 g Flour + 1 tbsp Sugar
  // Tue Pancakes ×2 → 250 g Flour + 1 tbsp Sugar
  // Wed Soup ×2     → 200 g Flour
  // total          → 700 g Flour, 2 tbsp Sugar
  let gen = await req('POST', '/grocery-lists/from-plan', {
    token: a.accessToken,
    body: { mealPlanId: planId },
  });
  check('POST from-plan → 201', gen.status === 201, `→ ${gen.status}`);
  const listId = gen.body?.id;
  const flour = find(gen.body?.items ?? [], 'Flour');
  const sugar = find(gen.body?.items ?? [], 'Sugar');
  check('Flour = 700 g (250+250+200, hand-verified)', flour?.quantity === 700 && flour?.unit === 'g',
    `got ${flour?.quantity} ${flour?.unit}`);
  check('Flour origins = both recipes', (flour?.origins ?? []).length === 2,
    JSON.stringify(flour?.origins));
  check('Sugar = 2 tbsp (1+1, hand-verified)', sugar?.quantity === 2 && sugar?.unit === 'tbsp',
    `got ${sugar?.quantity} ${sugar?.unit}`);

  gen = await req('POST', '/grocery-lists/from-plan', {
    token: a.accessToken,
    body: { mealPlanId: planId },
  });
  const flourCount = (gen.body?.items ?? []).filter((i) => i.name === 'Flour').length;
  check('regenerating before changes keeps a single Flour row', flourCount === 1, `got ${flourCount}`);
  // Regeneration replaced the GENERATED rows — re-read the fresh Flour id.
  const flourId = find(gen.body?.items ?? [], 'Flour')?.id;

  // ---- F3: checks persist ---------------------------------------------------
  console.log('\n[F3] check-off persists across requests');
  let p = await req('PATCH', `/grocery-items/${flourId}`, {
    token: a.accessToken,
    body: { checked: true },
  });
  check('PATCH checked=true → 200', p.status === 200 && p.body?.checked === true, `→ ${p.status}`);
  let list = (await req('GET', `/grocery-lists?weekStart=${weekStart}`, { token: a.accessToken })).body;
  check('fresh GET still shows Flour checked', list.items.find((i) => i.id === flourId)?.checked === true);
  const missing = await req('GET', '/grocery-lists?weekStart=2026-01-05', { token: a.accessToken });
  check('week without a list → 404 (no auto-create)', missing.status === 404, `→ ${missing.status}`);

  // ---- F3: manual item survives regeneration --------------------------------
  console.log('\n[F3] manual item + regeneration (FR-6.6)');
  const manual = await req('POST', `/grocery-lists/${listId}/items`, {
    token: a.accessToken,
    body: { name: 'Olive Oil', quantity: 1, unit: 'bottle' },
  });
  check('manual add → 201 source=MANUAL', manual.status === 201 && manual.body?.item?.source === 'MANUAL',
    `→ ${manual.status}`);

  await put(thu, 'LUNCH', pancakeId, 2); // +250 g Flour + 1 tbsp Sugar
  gen = await req('POST', '/grocery-lists/from-plan', {
    token: a.accessToken,
    body: { mealPlanId: planId },
  });
  const items = gen.body?.items ?? [];
  const flour2 = find(items, 'Flour');
  const sugar2 = find(items, 'Sugar');
  const oil = find(items, 'Olive Oil');
  check('regen: Flour grows to 950 g', flour2?.quantity === 950 && flour2?.unit === 'g',
    `got ${flour2?.quantity} ${flour2?.unit}`);
  check('regen: Flour row replaced (checked resets)', flour2?.checked === false && items.filter((i) => i.name === 'Flour').length === 1);
  check('regen: Sugar grows to 3 tbsp', sugar2?.quantity === 3, `got ${sugar2?.quantity}`);
  check('regen: MANUAL Olive Oil survives', oil?.source === 'MANUAL' && oil?.quantity === 1,
    JSON.stringify(oil));

  // ---- FR-6.7: B cannot touch A's list --------------------------------------
  console.log('\n[FR-6.7] list ownership guards');
  p = await req('PATCH', `/grocery-items/${flour2.id}`, {
    token: b.accessToken,
    body: { checked: false },
  });
  check('B checking A\'s item → 403', p.status === 403, `→ ${p.status}`);
  const addB = await req('POST', `/grocery-lists/${listId}/items`, {
    token: b.accessToken,
    body: { name: 'Intruder Salt' },
  });
  check('B adding to A\'s list → 403', addB.status === 403, `→ ${addB.status}`);

  // ---- cleanup: entries first (recipe FK is Restrict), then recipes ---------
  console.log('\n[cleanup] delete plan entries + disposable recipes');
  const finalWeek = (await req('GET', `/meal-plans?weekStart=${weekStart}`, { token: a.accessToken })).body;
  let entriesOk = true;
  for (const entry of finalWeek?.entries ?? []) {
    const del = await req(
      'DELETE',
      `/meal-plans/${planId}/entries?date=${entry.date}&slot=${entry.slot}`,
      { token: a.accessToken },
    );
    if (del.status !== 204) entriesOk = false;
  }
  check('cleanup: every plan entry deleted (204 each)', entriesOk && (finalWeek?.entries ?? []).length > 0);
  const delPancakes = await req('DELETE', `/recipes/${pancakeId}`, { token: a.accessToken });
  const delSoup = await req('DELETE', `/recipes/${soupId}`, { token: a.accessToken });
  check(
    'cleanup: both recipes deleted → 204',
    delPancakes.status === 204 && delSoup.status === 204,
    `→ ${delPancakes.status}/${delSoup.status}`,
  );

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
