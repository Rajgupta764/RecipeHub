/**
 * Phase 5 DoD — Social Features (ROADMAP Phase 5 + FEATURES Group D).
 * Run from apps/api:  node dod5-test.mjs
 * Requires: API on :3000, seeded DB. Creates two disposable users + one recipe.
 *
 * DoD: user B likes + comments + rates A's recipe; counters update;
 *      A sees activity on login; attempts photo shows in detail gallery.
 */
const API = 'http://localhost:3000/api/v1';
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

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

async function req(method, path, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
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
      name: `DoD5 ${username}`,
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

async function main() {
  const stamp = Date.now().toString(36);
  const userA = `dod5_a_${stamp}`;
  const userB = `dod5_b_${stamp}`;

  console.log('— Phase 5 DoD —');
  await req('GET', '/health');

  // ---- setup: two cooks + one public recipe --------------------------------
  console.log('\n[setup] register A & B, A publishes a recipe');
  const a = await register(userA);
  const b = await register(userB);
  check('cook A registers', !!a.accessToken);
  check('cook B registers', !!b.accessToken);

  const catalog = await req('GET', '/catalog');
  const categoryId = catalog.body.categories[0].id;
  const cuisineId = catalog.body.cuisines[0].id;

  const created = await req('POST', '/recipes', {
    token: a.accessToken,
    body: {
      title: `DoD5 Social Stew ${stamp}`,
      description: 'A disposable recipe for the Phase 5 DoD smoke run.',
      prepTimeMin: 10,
      cookTimeMin: 25,
      servings: 2,
      categoryId,
      cuisineId,
      visibility: 'PUBLIC',
      isVeg: true,
      ingredients: [
        { name: 'potato', quantity: 2, unit: 'piece' },
        { name: 'onion', quantity: 1, unit: 'piece' },
      ],
      instructions: [
        { text: 'Dice the aromatics.' },
        { text: 'Simmer until tender, then serve.' },
      ],
    },
  });
  check('A creates a public recipe', created.status === 201, `→ ${created.status}`);
  const recipeId = created.body?.id;
  const slug = created.body?.slug;
  if (!recipeId) throw new Error('no recipe created — aborting');

  // ---- D1: like (idempotent) + detail viewer flags --------------------------
  console.log('\n[D1] like + unlike + viewer flags');
  let detail = (await req('GET', `/recipes/${slug}`, { token: b.accessToken })).body;
  check('B sees viewerHasLiked=false, likeCount=0', detail.viewerHasLiked === false && detail.likeCount === 0);

  let like = await req('POST', `/recipes/${recipeId}/like`, { token: b.accessToken });
  check('B likes → liked=true, likeCount=1', like.body?.liked === true && like.body?.likeCount === 1, JSON.stringify(like.body));
  like = await req('POST', `/recipes/${recipeId}/like`, { token: b.accessToken });
  check('duplicate like is idempotent → still likeCount=1', like.body?.liked === true && like.body?.likeCount === 1);

  detail = (await req('GET', `/recipes/${slug}`, { token: b.accessToken })).body;
  check('detail now viewerHasLiked=true, likeCount=1', detail.viewerHasLiked === true && detail.likeCount === 1);

  // ---- D3: rating upsert ----------------------------------------------------
  console.log('\n[D3] rating upsert');
  const rate = await req('POST', `/recipes/${recipeId}/ratings`, {
    token: b.accessToken,
    body: { stars: 5, review: 'DoD smoke: five stars, would stew again.' },
  });
  check(
    'B rates 5★ → viewerRating=5, ratingAvg=5, ratingCount=1',
    rate.body?.viewerRating === 5 && rate.body?.ratingAvg === 5 && rate.body?.ratingCount === 1,
    JSON.stringify(rate.body),
  );
  const rerate = await req('POST', `/recipes/${recipeId}/ratings`, {
    token: b.accessToken,
    body: { stars: 4 },
  });
  check('re-rating updates in place → ratingCount stays 1, avg=4', rerate.body?.ratingCount === 1 && rerate.body?.ratingAvg === 4);
  await req('POST', `/recipes/${recipeId}/ratings`, { token: b.accessToken, body: { stars: 5 } });

  // ---- D2: comment thread ---------------------------------------------------
  console.log('\n[D2] comments + one-level reply');
  const comment = await req('POST', `/recipes/${recipeId}/comments`, {
    token: b.accessToken,
    body: { body: 'DoD smoke comment — turned out great!' },
  });
  check('B comments → 201 with author', comment.status === 201 && comment.body?.author?.username === userB);
  const commentId = comment.body?.id;

  const reply = await req('POST', `/recipes/${recipeId}/comments`, {
    token: b.accessToken,
    body: { body: 'DoD smoke reply.', parentId: commentId },
  });
  check('reply to top-level → 201 with parentId', reply.status === 201 && reply.body?.parentId === commentId);

  const nest = await req('POST', `/recipes/${recipeId}/comments`, {
    token: b.accessToken,
    body: { body: 'Too deep.', parentId: reply.body?.id },
  });
  check('reply-to-reply rejected → 400', nest.status === 400, `→ ${nest.status}`);

  const thread = (await req('GET', `/recipes/${recipeId}/comments`, { token: b.accessToken })).body;
  const top = thread.items?.find((c) => c.id === commentId);
  check('thread: top-level carries 1 reply, newest-first', top?.replyCount === 1 && thread.items?.[0]?.id === commentId);

  // ---- counters from A's point of view -------------------------------------
  console.log('\n[DoD] counters from A\'s view');
  detail = (await req('GET', `/recipes/${slug}`, { token: a.accessToken })).body;
  check('A sees likeCount=1', detail.likeCount === 1, `got ${detail.likeCount}`);
  check('A sees commentCount=2 (comment + reply)', detail.commentCount === 2, `got ${detail.commentCount}`);
  check('A sees ratingAvg=5, ratingCount=1', detail.ratingAvg === 5 && detail.ratingCount === 1);
  check('A\'s own viewerRating is null (A never rated)', detail.viewerRating == null);

  // ---- notifications: A sees B's activity ----------------------------------
  console.log('\n[DoD] A\'s activity feed');
  const notif = (await req('GET', '/notifications', { token: a.accessToken })).body;
  const types = new Set((notif.items ?? []).map((n) => n.type));
  check('A sees a LIKE notification', types.has('LIKE'), JSON.stringify(types));
  check('A sees a COMMENT notification', types.has('COMMENT'));
  check('A sees a RATING notification', types.has('RATING'));
  check('no self-authored notifications', (notif.items ?? []).every((n) => n.actor.username !== userA));

  // ---- D4: favorites --------------------------------------------------------
  console.log('\n[D4] favorites');
  let fav = await req('POST', `/recipes/${recipeId}/favorite`, { token: b.accessToken });
  check('B saves → favorited=true, favoriteCount=1', fav.body?.favorited === true && fav.body?.favoriteCount === 1);
  fav = await req('POST', `/recipes/${recipeId}/favorite`, { token: b.accessToken });
  check('duplicate save is idempotent', fav.body?.favorited === true && fav.body?.favoriteCount === 1);
  detail = (await req('GET', `/recipes/${slug}`, { token: b.accessToken })).body;
  check('detail viewerHasFavorite=true', detail.viewerHasFavorite === true);
  const favorites = (await req('GET', '/users/me/favorites', { token: b.accessToken })).body;
  check('favorites list contains the recipe', (favorites.items ?? []).some((r) => r.id === recipeId));

  // ---- D6: attempts gallery -------------------------------------------------
  console.log('\n[D6] cooked-attempt gallery');
  const attemptForm = new FormData();
  attemptForm.append('file', new Blob([PNG_1PX], { type: 'image/png' }), 'attempt.png');
  attemptForm.append('note', 'DoD smoke attempt.');
  const attempt = await req('POST', `/recipes/${recipeId}/attempts`, {
    token: b.accessToken,
    form: attemptForm,
  });
  check('B uploads attempt photo → 201', attempt.status === 201 && !!attempt.body?.imageUrl, `→ ${attempt.status}`);
  const attempts = (await req('GET', `/recipes/${recipeId}/attempts`, { token: b.accessToken })).body;
  check('attempt appears in the detail gallery', (attempts.items ?? []).some((t) => t.id === attempt.body?.id));

  // ---- D8: reports ----------------------------------------------------------
  console.log('\n[D8] reports');
  const report = await req('POST', '/reports', {
    token: b.accessToken,
    body: { targetType: 'RECIPE', targetId: recipeId, reason: 'DoD smoke report.' },
  });
  check('report accepted → 201', report.status === 201, `→ ${report.status}`);
  const dupReport = await req('POST', '/reports', {
    token: b.accessToken,
    body: { targetType: 'RECIPE', targetId: recipeId, reason: 'Again.' },
  });
  check('duplicate report → 409', dupReport.status === 409, `→ ${dupReport.status}`);

  // ---- profile recipes endpoint --------------------------------------------
  console.log('\n[5.11] profile recipes tab');
  const profileRecipes = (await req('GET', `/users/${userA}/recipes`)).body;
  check('public recipe listed on A\'s profile', (profileRecipes.items ?? []).some((r) => r.id === recipeId));

  // ---- cleanup: A deletes the disposable recipe -----------------------------
  const del = await req('DELETE', `/recipes/${recipeId}`, { token: a.accessToken });
  check('cleanup: A deletes the recipe', del.status === 204, `→ ${del.status}`);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
