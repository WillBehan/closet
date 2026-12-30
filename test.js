// Run with: node test.js   (made-up data; never touches the real database)
process.env.TZ = 'America/New_York';
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const code = fs.readFileSync(__dirname + '/index.html', 'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1];

/* A small stand-in for Supabase: one account, unique ids and names, and a private photo folder. */
function fakeSupabase(uid){
  const db = { categories:[], locations:[], items:[], outfits:[], fits:[], settings:[] }, photos = new Map(), log = [];
  const f = { db, photos, log, broken:null, loseReply:false };        // broken: (what, name) => true to fail that call
  const copy = v => JSON.parse(JSON.stringify(v)), down = { data:null, error:{ message:'down' }, status:0 };
  f.from = t => {
    let act = 'read', rows, opts, one = false, maybe = false, range, order; const tests = [];
    const key = t === 'settings' ? 'user_id' : 'id';
    const go = async () => {
      log.push(`${act} ${t}`);
      if (f.broken && f.broken(act, t)) return down;
      let out = db[t].filter(r => tests.every(x => x(r)));
      if (act === 'delete') db[t] = db[t].filter(r => !out.includes(r));
      if (act === 'update') out.forEach(r => Object.assign(r, copy(rows)));
      if (act === 'insert' || act === 'upsert'){
        out = [];
        for (const r of [rows].flat()){
          if (t === 'items' && 'description' in r && r.description == null) return { data:null, error:{ message:'description is missing', code:'23502' }, status:400 };
          const same = db[t].find(x => x[key] === r[key]);
          if ((same && act === 'insert') || (['categories', 'locations'].includes(t) && db[t].some(x => x !== same && x.name === r.name)))
            return { data:null, error:{ message:'taken', code:'23505' }, status:409 };
          if (same) Object.assign(same, copy(r)); else db[t].push(copy(r));
          out.push(same || db[t].at(-1));
        }
      }
      if (f.loseReply && act !== 'read') { f.loseReply = false; return down; }
      if (order) out = [...out].sort((a, b) => a[order] < b[order] ? -1 : 1);
      if (range) out = out.slice(range[0], range[1] + 1);
      if (one && !out.length) return maybe ? { data:null, status:200 } : { data:null, error:{ message:'no row' }, status:406 };
      return { data:copy(one ? out[0] : out), status:200 };
    };
    const q = { select:() => q, order:c => { order = c; return q; }, range:(a, b) => { range = [a, b]; return q; }, limit:n => { range = [0, n-1]; return q; },
      eq:(k, v) => { tests.push(r => r[k] === v); return q; }, in:(k, v) => { tests.push(r => v.includes(r[k])); return q; },
      contains:(k, v) => { tests.push(r => v.every(x => r[k].includes(x))); return q; },
      single:() => { one = true; return q; }, maybeSingle:() => { one = maybe = true; return q; },
      insert:r => { act = 'insert'; rows = r; return q; }, upsert:r => { act = 'upsert'; rows = r; return q; },
      update:r => { act = 'update'; rows = r; return q; }, delete:() => { act = 'delete'; return q; },
      then:(a, b) => go().then(a, b) };
    return q;
  };
  const file = async (what, work) => f.broken && f.broken(what, 'photos') ? { data:null, error:{ message:'down' } } : { data:await work(), error:null };
  f.storage = { from:() => ({
    upload:(p, b) => file('upload', () => { photos.set(p, b); return {}; }),
    download:p => file('download', () => photos.get(p)),
    remove:ps => file('remove', () => ps.forEach(p => photos.delete(p)) || []),
    list:(dir, { limit, offset }) => file('list', () => [...photos.keys()].filter(p => p.startsWith(dir + '/')).sort().slice(offset, offset + limit).map(p => ({ name:p.slice(dir.length + 1) }))),
    createSignedUrls:ps => file('sign', () => ps.map(p => ({ path:p, signedUrl:photos.has(p) ? URL.createObjectURL(photos.get(p)) : null })))
  }) };
  f.auth = { getSession:async () => ({ data:{ session:{ user:{ id:uid } } } }), signInWithPassword:async () => ({ data:{ user:{ id:uid } } }), signOut:async () => ({}) };
  return f;
}
/* end of fake */

// Just enough of a browser to load the page's code.
const el = () => ({ innerHTML:'', value:'', hidden:false, dataset:{}, style:{}, classList:{ add(){}, remove(){}, toggle(){}, contains:() => false }, querySelector:() => null, querySelectorAll:() => [],
  addEventListener(){}, getAnimations:() => [], getBoundingClientRect:() => ({}), focus(){}, scrollIntoView(){}, scrollTo(){} });
const found = {}, listen = { addEventListener(){} };
const errors = [];       // what the page wrote to the browser's error log
const page = vm.createContext({ console:{ ...console, error:e => errors.push(e) }, URL, Blob, AbortSignal, FormData, crypto, setTimeout, scrollTo(){}, navigator:{ onLine:true }, innerWidth:390, innerHeight:844,
  matchMedia:() => ({ matches:true }), requestAnimationFrame(){}, Image:function(){},          // reduced motion, so nothing waits for an animation
  document:{ ...listen, querySelector:s => found[s] = found[s] || el(), querySelectorAll:() => [], createElement:el, body:el() } });
page.window = Object.assign(page, listen);
vm.runInContext(code, page);
const run = src => vm.runInContext(src, page);
const { wornThisRound, workOut, movedTo, changed, groups, bySort, rackSizes, racks, colorRack, ageRack, shortName, pixelColor } = run('({ wornThisRound, workOut, movedTo, changed, groups, bySort, rackSizes, racks, colorRack, ageRack, shortName, pixelColor })');

const at = (day, time = '12:00') => new Date(`2030-01-${String(day).padStart(2, '0')}T${time}:00`).toISOString();
const day = n => `2030-01-${String(n).padStart(2, '0')}`;
const item = (id, added = 1, more = {}) => ({ id, category_id:'tee', group_id:id, places:[{ location_id:'home', at:at(added) }], washed_at:null, gone_at:null, created_at:at(added), ...more });
const wore = (n, ids, logged = at(n, '08:00')) => ({ id:`o${n}${ids}${logged}`, worn_on:day(n), item_ids:ids, logged_at:logged });
const round = (items, outfits, loc = 'home') => [...wornThisRound(items, outfits, 'tee', loc)].sort().join();
const closet = (items, outfits) => workOut({ items, outfits, categories:[{ id:'tee', uses_hamper:true }, { id:'shoe', uses_hamper:false }], locations:[{ id:'home' }, { id:'dorm' }] });
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('a wear counts once per date, and an edit or delete corrects everything', () => {
  const items = [item('a'), item('b'), item('s', 1, { category_id:'shoe' })];
  let w = closet(items, [wore(3, ['a', 's']), wore(3, ['a'], at(3, '20:00')), wore(5, ['a'])]);
  assert.equal(w.dates.get('a').join(), [day(5), day(3)].join());
  assert(w.hamper.has('a') && !w.hamper.has('b') && w.worn.has('a'));
  assert(!w.hamper.has('s'), 'shoes never enter the hamper');
  w = closet(items, [wore(3, ['b'])]);
  assert(!w.dates.get('a').length && !w.hamper.has('a') && !w.worn.has('a') && w.hamper.has('b'));
});
test('hamper: what came first, the wear or the wash', () => {
  const dirty = (o, washed) => closet([item('a', 1, { washed_at:washed })], [o]).hamper.has('a');
  assert(!dirty(wore(3, ['a'], at(10)), at(9)), 'an old day logged after a wash stays clean');
  assert(dirty(wore(9, ['a'], at(9, '18:00')), at(9, '10:00')), 'wash then wear on the same day is dirty');
  assert(!dirty(wore(9, ['a'], at(9, '08:00')), at(9, '10:00')), 'editing a morning outfit keeps its time, so it stays clean');
  assert(!dirty(wore(7, ['a'], at(8, '08:00')), at(7, '21:00')), 'worn and washed Monday, logged Tuesday, is clean');
  assert(dirty(wore(10, ['a']), at(9)), 'worn on a later day is dirty');
});
test('rotation: a round ends when the last piece is worn', () => {
  const items = [item('a'), item('b')];
  assert.equal(round(items, [wore(3, ['a'])]), 'a');
  assert.equal(round(items, [wore(3, ['a']), wore(4, ['b'])]), '');
  assert.equal(round(items, [wore(3, ['a']), wore(4, ['b']), wore(5, ['b'])]), 'b');
  assert.equal(round(items, [wore(5, ['b']), wore(4, ['b']), wore(3, ['a'])]), 'b', 'order of logging does not matter');
});
test('rotation: new, moved, gone and faraway pieces do not break a round', () => {
  const log = [wore(3, ['a']), wore(4, ['b']), wore(25, ['a'])], two = [item('a'), item('b')];
  assert.equal(round([...two, item('new', 24)], log), 'a', 'a new piece does not reopen the finished round');
  const moved = item('m', 1, { places:[{ location_id:'dorm', at:at(1) }, { location_id:'home', at:at(24) }] });
  assert.equal(round([...two, moved], [...log, wore(20, ['m'])]), 'a', 'wears before the move do not count here');
  assert.equal(round([...two, moved], [...log, wore(26, ['m'])]), 'a,m');
  assert.equal(round([...two, item('g', 1, { gone_at:at(9) })], log), 'a');
  assert.equal(round([...two, item('far', 1, { places:[{ location_id:'dorm', at:at(1) }] })], log), 'a');
  assert.equal(round([item('late', 28)], [wore(2, ['late']), wore(28, ['late'])]), '', 'one piece is a whole round');
});
test('rotation: clothes added over several days, then last week logged', () => {
  const items = [item('a', 10), item('b', 11), item('c', 11), item('d', 12)];
  const log = [wore(3, ['b'], at(12)), wore(4, ['a'], at(12)), wore(5, ['c'], at(12))];
  assert.equal(round(items, log), 'a,b,c');
  assert.equal(round([...items, item('first', 9, { gone_at:at(20) })], log), 'a,b,c', 'giving away the first piece changes nothing');
});
test('rotation: adds and moves on the same day follow the logged time', () => {
  const two = [item('a'), item('b')], done = [wore(20, ['a']), wore(21, ['b'], at(21, '09:00'))];
  const evening = item('new', 21, { places:[{ location_id:'home', at:at(21, '19:00') }] });
  assert.equal(round([...two, evening], done), '', 'added after the round ended');
  assert.equal(round([...two, evening], [done[0], wore(21, ['b'], at(21, '20:00'))]), 'a,b', 'already there when it was logged');
  const moved = item('m', 1, { places:[{ location_id:'dorm', at:at(1) }, { location_id:'home', at:at(21, '19:00') }] });
  assert.equal(round([...two, moved], [wore(21, ['m'], at(21, '08:00'))]), '');
  assert.equal(round([...two, moved], [wore(21, ['m'], at(21, '20:00'))]), 'm');
  assert.equal(round([...two, moved], [wore(21, ['m'], at(22, '08:00'))]), '', 'logged the day after counts as before the move');
});
test('sorting, groups, moves and saves', () => {
  const items = [item('a'), item('b', 2, { group_id:'a' }), item('c', 3)], w = closet(items, [wore(5, ['a']), wore(4, ['c'])]);
  const sorted = [...items].sort(bySort(w.dates));
  assert.equal(sorted.map(i => i.id).join(), 'b,c,a');
  assert.equal(groups(sorted).map(g => g.map(i => i.id).join('+')).join(), 'b+a,c');
  assert.equal(movedTo(items[0].places, 'home', at(9)), null, 'a repeated move adds nothing');
  assert.equal(movedTo(items[0].places, 'dorm', at(9)).length, 2);
  assert.equal(JSON.stringify(changed({ color:'red', brand:'', fit:null }, { color:'blue', brand:'', fit:null })), '{"color":"blue"}');
});

test('racks: never more than 15, and the last two are even', () => {
  assert.equal([20, 69, 64, 15, 16, 1].map(n => rackSizes(n).join('+')).join(), '10+10,15+15+15+12+12,15+15+15+10+9,15,8+8,1');
  assert.equal(rackSizes(0).length, 0);
  for (let n = 1; n <= 500; n++){
    const s = rackSizes(n), [a, b] = s.slice(-2);
    assert(s.reduce((x, y) => x + y) === n && Math.max(...s) <= 15 && Math.min(...s) > 0 && (s.length < 2 || a - b === 0 || a - b === 1) && s.slice(0, -2).every(x => x === 15), String(n));
  }
});
test('racks: color words', () => {
  const words = { 'Red':'red burgundy maroon', 'Orange':'orange rust coral', 'Yellow':'yellow gold mustard', 'Green':'green olive sage mint forest', 'Blue':'blue navy teal denim',
    'Pink and purple':'pink purple lilac plum', 'Brown':'brown khaki tan beige camel', 'White':'white cream ivory', 'Black and gray':'black gray grey charcoal silver' };
  for (const [rack, list] of Object.entries(words)) for (const w of list.split(' ')) assert.equal(colorRack(w), rack, w);
  for (const [text, rack] of [['Blue and white', 'Blue'], ['NAVY/Red', 'Blue'], ['Dark green', 'Green'], ['Multicolored', 'Other'], ['', 'Other']]) assert.equal(colorRack(text), rack, text);
  for (let r = 0; r < 256; r += 15) for (let g = 0; g < 256; g += 15) for (let b = 0; b < 256; b += 15) assert.notEqual(colorRack(pixelColor(r, g, b)), 'Other', pixelColor(r, g, b));
});
test('racks: last worn, across a clock change', () => {
  const back = n => new Date(Date.UTC(2030, 2, 20 - n)).toISOString().slice(0, 10);
  assert.equal([0, 13, 14, 28, 29].map(n => ageRack(back(n), '2030-03-20')).join(), 'Last 2 weeks,Last 2 weeks,2 to 4 weeks ago,2 to 4 weeks ago,More than 4 weeks ago');
  assert.equal(ageRack(undefined, '2030-03-20'), 'Never worn');
});
test('names on cards', () => {
  const name = (type, description, color) => shortName({ description, color }, type);
  assert.equal([name('Hoodies', 'Bear', 'Navy'), name('Hoodies', '', 'Navy'), name('T-Shirts', '', ''), name('Pants', '501 Jeans', 'Blue'), name('Pants', '', 'Blue'), name('Accessories', 'Belt', 'Brown'),
    name('Accessories', '', 'Brown'), name('Shoes', '', 'White'), name('Sweatpants', '', 'Gray'), name('Golf Shorts', '', 'Tan'), name('Ties', '', 'Red'), name('Q-Zips', '', 'Green')].join(),
    'Bear Hoodie,Navy Hoodie,T-Shirt,501 Jeans,Blue Pants,Belt,Brown Accessory,White Shoes,Gray Sweatpants,Tan Golf Shorts,Red Tie,Green Q-Zip');
  assert.equal([name('Work Shirts & Suits', '', 'Navy'), name('Work Shirts & Suits', 'Navy Suit', 'Navy'), name('Ties & Accessories', '', 'Red'), name('Pants', 'Gray Sweatpants', 'Gray')].join(),
    'Navy Work Shirt or Suit,Navy Suit,Red Tie or Accessory,Gray Sweatpants');
});
test('racks: every way of grouping holds every piece once, and copies stay with their own group', () => {
  const at2 = id => [{ location_id:id, at:at(1) }];
  const items = [item('a', 1, { color:'Navy', fit:'loose' }), item('b', 2, { color:'Red', group_id:'a', places:at2('home') }), item('c', 3, { color:'Red', group_id:'a', places:at2('dorm') }),
    item('d', 4, { color:'', category_id:'shoe', places:at2('dorm') }), item('e', 5, { color:'Navy', group_id:'a' })];
  const d = { items, outfits:[wore(5, ['a']), wore(6, ['c'])], categories:[{ id:'tee', name:'T-Shirts', uses_hamper:true, subtypes:[] }, { id:'shoe', name:'Shoes', uses_hamper:false, subtypes:[] }],
    locations:[{ id:'dorm', name:'Dorm' }, { id:'home', name:'Home' }], settings:{ current_location_id:'home' } };
  const w = workOut(d), order = [...items].sort(bySort(w.dates));
  const show = by => racks(by, order, d, w, day(20)).map(r => `${r.title}=${r.cards.map(c => c.map(i => i.id).join('+')).join(' ')}`).join(' | ');
  assert.equal(show('home'), 'Home=b+e+a | Dorm=d c');
  assert.equal(show('color'), 'Red=b+c | Blue=e+a | Other=d');
  assert.equal(show('type'), 'T-Shirts=b+e+a+c | Shoes=d');
  assert.equal(show('last'), 'Never worn=b+e d | 2 to 4 weeks ago=a+c');
  assert.equal(show('rotation'), 'Home: not worn yet this rotation=b+e | Home: worn this rotation=a | Dorm: not worn yet this rotation=d c');
  assert.equal(show('fit'), 'Loose=a | Not set=b+e+c d');
  assert.equal(show('none'), 'Everything=b+e+a+c d');
  const many = racks('none', Array.from({ length:64 }, (_, n) => item('m' + n)), d, w, day(20));
  assert.equal(many.map(r => `${r.from}-${r.to}/${r.of}`).join(), '1-15/64,16-30/64,31-45/64,46-55/64,56-64/64');
});
test('ids still work without randomUUID, as on a phone over home Wi-Fi', () => {
  const real = page.crypto; page.crypto = { getRandomValues:a => real.getRandomValues(a) };
  const ids = Array.from({ length:200 }, () => run('newId()')); page.crypto = real;
  assert(ids.every(i => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(i))); assert.equal(new Set(ids).size, 200);
});

/* From here on, the page's own saving code runs against the stand-in. */
const UID = '00000000-0000-4000-8000-000000000001';
let fake;
const boot = async (other = UID) => {
  fake = page.fake = fakeSupabase(other); page.UID = other;
  run(`sb = fake; uid = UID; D = null; busy = false; loading = false; draft = freshDraft(); form = null; formTouched = false; view = { name:'closet' }; links = new Map();
    shrink = async () => new Blob(['small']); confirm = t => { asked = t; return answer; }; var asked = '', answer = true;`);
};
const settle = () => new Promise(r => setTimeout(r, 15));
const ready = async () => { await boot(); await run(`setUp(['Home', 'Dorm'], 0)`); await run('load()'); };
const addItem = (photo) => run(`put('items', newItem({ category_id:D.categories[0].id, color:'Blue', photo_id:${photo ? `'${photo}'` : 'null'}, created_at:now(), places:[{ location_id:D.settings.current_location_id, at:now() }] }))`);

test('setup makes 12 tabs in order, and can be run again after a failure', async () => {
  await boot();
  fake.broken = (act, t) => act === 'insert' && t === 'settings';
  await assert.rejects(run(`setUp(['Home'], 0)`));
  fake.broken = null;
  await run(`setUp(['Home'], 0)`);
  assert.equal(fake.db.categories.length, 12); assert.equal(fake.db.locations.length, 1);
  await run('load()');
  assert.equal(run('D.categories.map(c => c.name).join()'), run('CATEGORIES.join()'));
  assert.equal(fake.db.categories.filter(c => !c.uses_hamper).map(c => c.name).join(), 'Pants,Shoes,Ties & Accessories');
});
test('nothing is cleared if the closet exists or cannot be read', async () => {
  await ready(); fake.log.length = 0;
  await assert.rejects(run(`setUp(['X'], 0)`), /already set up/);
  fake.broken = (act, t) => t === 'settings';
  await assert.rejects(run(`setUp(['X'], 0)`));
  assert(!fake.log.some(l => /delete|insert/.test(l)), fake.log.join());
  await run('D = null, load()');
  assert(!found['#gate'].innerHTML.includes('Set up a new closet'), 'a failed read is not a new closet');
});
test('backup and restore into another account, even after an interruption', async () => {
  await ready();
  const p1 = '00000000-0000-4000-8000-0000000000a1', p2 = '00000000-0000-4000-8000-0000000000a2';
  for (const p of [p1, p2]) { fake.photos.set(`${UID}/${p}.jpg`, new Blob(['photo ' + p])); await addItem(p); }
  await run(`put('outfits', { id:newId(), worn_on:today(), item_ids:[D.items[0].id], logged_at:now() })`);
  await run(`put('fits', { id:newId(), name:'Usual', item_ids:[D.items[0].id] })`);
  const before = fake, file = page.file = await run('makeBackup(() => {})');
  const other = '00000000-0000-4000-8000-000000000002';
  await boot(other);
  fake.broken = (act, t) => act === 'insert' && t === 'outfits';
  await assert.rejects(run('restore(file, () => {})'));
  assert.equal(fake.db.settings.length, 0, 'an interrupted restore does not count as set up');
  fake.broken = null;
  await run('restore(file, () => {})');
  for (const t of ['categories', 'locations', 'items', 'outfits', 'fits', 'settings']){
    assert.equal(fake.db[t].length, before.db[t].length, t);
    assert(fake.db[t].every(r => r.user_id === other), t);
  }
  assert.equal(fake.photos.size, 4);
  assert.equal(await fake.photos.get(`${other}/${p2}.jpg`).text(), 'photo ' + p2);
  await assert.rejects(run('restore(file, () => {})'), /already set up/);
  for (const bad of [new Blob(['{"hello":1}']), file.slice(0, file.size - 3)]){
    await boot(); page.bad = bad;
    await assert.rejects(run('restore(bad, () => {})'), /Nothing was changed/);
    assert.equal(fake.log.length, 0);
  }
});
test('a backup from before the new design restores with an empty description and a blank style', async () => {
  await ready(); await addItem();
  await run(`patch('items', D.items[0].id, { description:'Bear' })`);
  await run(`put('outfits', { id:newId(), worn_on:today(), item_ids:[D.items[0].id], logged_at:now(), style:'elevated' })`);
  const text = await (await run('makeBackup(() => {})')).text(), h = JSON.parse(text.slice(text.indexOf('\n') + 1));
  assert.equal(h.tables.items[0].description, 'Bear'); assert.equal(h.tables.outfits[0].style, 'elevated');
  const pack = () => { const s = JSON.stringify(h); return new Blob([`closet-backup 1 ${Buffer.byteLength(s)}\n`, s]); };
  page.file = pack(); await boot(); await run('restore(file, () => {})');
  assert.equal(fake.db.items[0].description, 'Bear'); assert.equal(fake.db.outfits[0].style, 'elevated');
  delete h.tables.items[0].description; delete h.tables.outfits[0].style;
  page.file = pack(); await boot(); await run('restore(file, () => {})');
  assert.equal(fake.db.items[0].description, ''); assert.equal(fake.db.outfits[0].style ?? null, null);
});
test('backup: missing photos ask first, all missing or a lost connection makes no file', async () => {
  await ready();
  const p1 = '00000000-0000-4000-8000-0000000000a1', p2 = '00000000-0000-4000-8000-0000000000a2';
  await addItem(p1); await addItem(p2);
  await assert.rejects(run('makeBackup(() => {})'), /Every photo/);
  fake.photos.set(`${UID}/${p1}.jpg`, new Blob(['one']));
  run('answer = false'); assert.equal(await run('makeBackup(() => {})'), null);
  assert(/1 of 2 photos is missing[\s\S]*Blue/.test(run('asked')));
  run('answer = true'); page.file = await run('makeBackup(() => {})');
  fake.broken = act => act === 'download';
  await assert.rejects(run('makeBackup(() => {})'), /down/);
  await boot(); await run('restore(file, () => {})');
  assert.equal(fake.db.items.filter(i => i.photo_id).length, 1);
});
test('an outfit whose reply was lost is saved once, and picks stay until then', async () => {
  await ready(); await addItem();
  run('draft.picks = [D.items[0].id]'); fake.loseReply = true;
  run('saveOutfit()'); await settle();
  assert.equal(run('draft.picks.length'), 1); assert.equal(run('D.outfits.length'), 0);
  run('DO.noteAction()'); await settle();
  assert.equal(fake.db.outfits.length, 1); assert.equal(run('draft.picks.length'), 0);
  run('DO.noteAction()'); await settle();
  assert.equal(fake.db.outfits.length, 0, 'Undo removes it');
});
test('Cancel after a lost reply takes the save back, or keeps the picks if it cannot', async () => {
  await ready(); page.a = await addItem(); page.b = await addItem(); run('$("#app").hidden = false; render()');
  const trySave = async () => { fake.loseReply = true; run('saveOutfit()'); await settle(); };
  run('draft.picks = [a.id]'); await trySave(); assert.equal(fake.db.outfits.length, 1, 'the database did save it');
  fake.broken = act => act === 'delete';
  run('DO.dropDraft()'); await settle();
  assert.equal(run('draft.picks.length'), 1); assert(/Not canceled/.test(found['#note'].innerHTML));
  fake.broken = null; run('DO.noteAction()'); await settle();
  assert.equal(fake.db.outfits.length, 0); assert.equal(run('draft.picks.length'), 0);
  run('draft.picks = [a.id]'); await trySave();
  await run(`put('outfits', { id:newId(), worn_on:'2020-01-02', item_ids:[a.id], logged_at:'${at(2)}' })`);
  run('DO.editOutfit(D.outfits[0].id)'); await settle();
  assert.equal(fake.db.outfits.length, 1, 'opening an old outfit drops the unsaved one too'); assert.equal(run('draft.editing.worn_on'), '2020-01-02');
  run('DO.dropDraft(); draft.picks = [a.id]'); await trySave(); assert.equal(fake.db.outfits.length, 2);
  run('takeOff(a.id)'); await settle();
  assert.equal(fake.db.outfits.length, 1, 'so does taking off every pick');
  run('DO.editOutfit(D.outfits[0].id)');
  run('draft.picks = [b.id]'); await trySave(); assert.equal(fake.db.outfits[0].item_ids[0], page.b.id);
  run('DO.dropDraft()'); await settle();
  assert.equal(fake.db.outfits[0].item_ids[0], page.a.id, 'a canceled edit goes back'); assert.equal(run('view.name'), 'history');
  run('DO.editOutfit(D.outfits[0].id); draft.picks = [b.id]'); await trySave(); fake.db.outfits = [];
  run('DO.dropDraft()'); await settle(); assert.equal(run('draft.editing'), null, 'an outfit deleted on another device can still be canceled');
});
test('editing an outfit keeps its logged time, and Undo brings back the date and pieces', async () => {
  await ready(); page.a = await addItem(); page.b = await addItem(); run('$("#app").hidden = false; render()');
  await run(`put('outfits', { id:newId(), worn_on:'2020-01-02', item_ids:[a.id], logged_at:'${at(2)}' })`);
  run(`DO.editOutfit(D.outfits[0].id); draft.picks = [b.id]; draft.date = '2020-01-03'; saveOutfit()`); await settle();
  const now = () => { const o = fake.db.outfits[0]; return [o.worn_on, o.item_ids.join(), o.logged_at].join(); };
  assert.equal(now(), ['2020-01-03', page.b.id, at(2)].join());
  run('DO.noteAction()'); await settle();
  assert.equal(now(), ['2020-01-02', page.a.id, at(2)].join()); assert.equal(fake.db.outfits.length, 1);
});
test('logging a fit asks about pieces I no longer own and leaves them out', async () => {
  await ready(); page.a = await addItem(); page.b = await addItem(); run('$("#app").hidden = false; render()');
  await run(`patch('items', b.id, { gone_at:now() })`);
  await run(`put('fits', { id:newId(), name:'Usual', item_ids:[a.id, b.id] })`); run('render()');
  run('answer = false; logFit(D.fits[0])'); await settle();
  assert(/no longer owned/.test(run('asked'))); assert.equal(fake.db.outfits.length, 0);
  run('answer = true; logFit(D.fits[0])'); await settle();
  assert.equal(fake.db.outfits[0].item_ids.join(), page.a.id); assert.equal(fake.db.outfits[0].worn_on, run('today()'));
  run('DO.noteAction()'); await settle(); assert.equal(fake.db.outfits.length, 0, 'Undo removes it');
});
test('a deleted piece leaves the picks', async () => {
  await ready(); page.a = await addItem(); page.b = await addItem();
  run('draft.picks = [a.id, b.id]'); await run('deleteItem(a)');
  assert.equal(run('draft.picks.join()'), page.b.id);
});
test('the real cause of an error is written to the browser log', async () => {
  await ready(); errors.length = 0;
  run(`problem(new TypeError('a slip in the page'))`);
  assert.equal(errors.length, 1); assert.equal(errors[0].message, 'a slip in the page');
});
test('a retried move is recorded once, and another device\'s move survives an edit', async () => {
  await ready(); const { id } = await addItem(); page.id = id;
  page.dorm = fake.db.locations.find(l => l.name === 'Dorm').id;
  fake.loseReply = true;
  await assert.rejects(run('moveItem(id, dorm, now())')); await run('moveItem(id, dorm, now())');
  assert.equal(fake.db.items[0].places.length, 2); assert.equal(run('D.items[0].places.length'), 2);
  fake.db.items[0].washed_at = at(1);
  await run(`patch('items', id, changed(D.items[0], { color:'Red' }))`);
  assert.equal(fake.db.items[0].washed_at, at(1)); assert.equal(fake.db.items[0].color, 'Red');
});
test('wash and Undo', async () => {
  await ready(); await addItem(); await addItem();
  fake.db.items[0].washed_at = at(1); await run('load()');
  run('wash(D.items)'); await settle();
  assert(fake.db.items.every(i => i.washed_at && i.washed_at !== at(1)));
  run('DO.noteAction()'); await settle();
  assert.equal(fake.db.items.map(i => i.washed_at).sort().join(), [at(1), null].sort().join());
});
test('deleting checks other devices first, and shared photos stay', async () => {
  await ready(); const p = '00000000-0000-4000-8000-0000000000a1';
  for (const n of ['', '-small']) fake.photos.set(`${UID}/${p}${n}.jpg`, new Blob(['x']));
  const a = await addItem(p), b = await addItem(p); page.a = a; page.b = b;
  fake.db.outfits.push({ id:'x', user_id:UID, worn_on:day(1), item_ids:[a.id], logged_at:at(1) });
  await assert.rejects(run('deleteItem(a)'), /another device/); assert.equal(fake.db.items.length, 2);
  await run('deleteItem(b)'); assert.equal(fake.photos.size, 2);
  fake.db.outfits = []; await run('deleteItem(a)'); assert.equal(fake.photos.size, 0);
});
test('saving an item: a retry keeps one copy and its photo, and a shared photo survives a replacement', async () => {
  await ready();
  page.FormData = function(form){ return Object.entries(form); };
  const home = run('D.settings.current_location_id'), tee = run('D.categories[0].id'), p1 = '00000000-0000-4000-8000-0000000000a1', p2 = '00000000-0000-4000-8000-0000000000a2';
  page.typed = { category_id:tee, location:home, color:' Blue ', brand:'', description:' Bear ', fit:'', gift_from:'' };
  const photo = id => `{ id:'${id}', large:new Blob(['big']), little:new Blob(['little']) }`;
  run(`form = { item:newItem(), at:now(), uploaded:null, photo:${photo(p1)} }`);
  fake.broken = (act, t) => t === 'items';
  await assert.rejects(run('saveItem(typed)'));
  fake.broken = null; await run('saveItem(typed)');
  assert.equal(fake.db.items.length, 1); assert.equal(fake.db.items[0].color, 'Blue'); assert.equal(fake.db.items[0].description, 'Bear');
  run('view = { name:"item", id:D.items[0].id }; DO.duplicate()'); assert.equal(run('form.item.description'), 'Bear', 'a copy keeps it'); run('view = { name:"closet" }');
  assert(fake.photos.has(`${UID}/${p1}.jpg`) && fake.photos.has(`${UID}/${p1}-small.jpg`));
  await addItem(p1);
  for (const n of [0, 1]){
    run(`form = { item:{ ...D.items[${n}] }, before:{ ...D.items[${n}] }, uploaded:null, photo:${photo(p2)} }`);
    await run('saveItem(typed)');
    assert.equal(fake.photos.has(`${UID}/${p1}.jpg`), n === 0, 'kept while the duplicate still uses it');
  }
});
test('a home another device just used is not deleted', async () => {
  await ready(); page.dorm = fake.db.locations.find(l => l.name === 'Dorm').id;
  await addItem(); fake.db.items[0].places.push({ location_id:page.dorm, at:at(2) });
  await assert.rejects(run('deleteHome(dorm)'), /another device/); assert.equal(fake.db.locations.length, 2);
  fake.db.items[0].places.pop(); await run('deleteHome(dorm)'); assert.equal(fake.db.locations.length, 1);
});
test('a save during a backup says so, and the page is blocked while saving', async () => {
  await ready(); page.a = await addItem(); run('$("#app").hidden = false; render()');
  run('draft.picks = [a.id]; busy = true; saveOutfit()'); await settle();
  assert(/Still working/.test(found['#note'].innerHTML)); assert.equal(run('draft.picks.length'), 1);
  run('busy = false; saveOutfit()'); assert.equal(found['#app'].inert, true); await settle();
  assert.equal(found['#app'].inert, false); assert.equal(fake.db.outfits.length, 1);
});
/* Two pairs of shoes, two of pants, one golf pants and one shirt. */
const wardrobe = async () => {
  await ready(); await run(`put('categories', { id:newId(), name:'Golf Pants', position:50, uses_hamper:true, subtypes:[] })`); run('$("#app").hidden = false; render()');
  for (const [name, type] of [['shoe1', 'Shoes'], ['shoe2', 'Shoes'], ['pants1', 'Pants'], ['pants2', 'Pants'], ['golf', 'Golf Pants'], ['tee', 'T-Shirts']]){
    page.type = type; page.name = name;
    page[name] = (await run(`put('items', newItem({ category_id:D.categories.find(c => c.name === type).id, color:name, created_at:now(), places:[{ location_id:D.settings.current_location_id, at:now() }] }))`)).id;
  }
};
const past = (worn_on, ids, style, logged) => { page.o = { worn_on, item_ids:ids, logged_at:logged, style }; return run(`put('outfits', { id:newId(), ...o })`); };
const bar = () => run('[draft.picks, draft.filled].map(l => l.map(id => find("items", id).color).join("+")).join(" | ")');

test('filled-in pieces come from the outfit worn last in that style', async () => {
  await wardrobe(); const p = page;
  run('render()'); assert.equal(bar(), ' | ', 'nothing to go on yet');
  await past('2020-01-05', [p.tee, p.pants1, p.shoe1], 'everyday', at(1));
  await past('2020-01-02', [p.pants2, p.shoe2], 'everyday', at(9));
  await past('2020-01-08', [p.pants2, p.shoe2], null, at(9));
  await past('2020-01-04', [p.golf, p.shoe2], 'elevated', at(1));
  run('render()'); assert.equal(bar(), ' | pants1+shoe1', 'the day worn counts, not when it was logged, and blank styles are skipped');
  await past('2020-01-05', [p.pants2, p.shoe1], 'everyday', at(2)); run('render()'); assert.equal(bar(), ' | pants2+shoe1', 'the same day: logged last wins');
  run('setStyle("elevated")'); assert.equal(bar(), ' | shoe2', 'golf pants never fill in');
  run('draft = freshDraft()'); await run(`patch('items', pants2, { gone_at:now() })`);
  await run(`patch('items', shoe1, { places:[{ location_id:D.locations.find(l => l.id !== D.settings.current_location_id).id, at:now() }] })`);
  run('render()'); assert.equal(bar(), ' | ', 'not owned, or at another home');
});
test('picking other shoes or bottoms replaces the filled-in ones', async () => {
  await wardrobe(); const p = page; await past('2020-01-05', [p.pants1, p.shoe1], 'everyday', at(1)); run('render()');
  assert.equal(found['#save'].disabled, true, 'only a suggestion, so nothing to save'); assert.equal(run('unsaved()'), false);
  run('saveOutfit()'); await settle(); assert.equal(fake.db.outfits.length, 1);
  run('pick(tee)'); assert.equal(bar(), 'tee | pants1+shoe1'); assert.equal(found['#save'].disabled, false); assert.equal(run('unsaved()'), true);
  run('pick(shoe2)'); assert.equal(bar(), 'tee+shoe2 | pants1');
  run('pick(golf)'); assert.equal(bar(), 'tee+shoe2+golf | ');
  await past('2020-01-04', [p.pants2, p.shoe1], 'elevated', at(1));
  run('setStyle("elevated")'); assert.equal(bar(), 'tee+shoe2+golf | ', 'a style change never doubles up or removes a pick');
  run('saveOutfit()'); await settle();
  const o = fake.db.outfits.at(-1); assert.equal(o.style, 'elevated'); assert.equal(o.item_ids.join(), [p.tee, p.shoe2, p.golf].join());
});
test('a suit replaces the filled-in pants, even in a type shared with work shirts', async () => {
  await wardrobe(); const p = page; await past('2020-01-05', [p.pants1, p.shoe1], 'everyday', at(1)); run('render()');
  await run(`patch('items', tee, { category_id:D.categories.find(c => c.name === 'Work Shirts & Suits').id, description:'Navy Suit' })`);
  run('pick(tee)'); assert.equal(bar(), 'tee | shoe1');
});
test('the bar follows today until it is touched, and a piece taken off stays off', async () => {
  await wardrobe(); const p = page; await past('2020-01-05', [p.pants1, p.shoe1], 'everyday', at(1)); await past('2020-01-04', [p.pants1, p.shoe2], 'elevated', at(1));
  run('draft.date = "2020-01-01"'); await run('refresh()'); assert.equal(run('draft.date === today()'), true, 'moves to today overnight');
  run('takeOff(pants1)'); assert.equal(bar(), ' | shoe1'); await run('refresh()'); assert.equal(bar(), ' | shoe1');
  run('setStyle("elevated")'); assert.equal(bar(), ' | shoe2');
  run('CHANGE.date({ value:"2020-01-03" })'); await run('refresh()'); assert.equal(run('draft.date'), '2020-01-03', 'a chosen day stays'); assert.equal(bar(), ' | shoe2');
  run('CHANGE.date({ value:"" })'); assert.equal(run('draft.date'), '2020-01-03');
  run('pick(tee)'); await run('refresh()'); assert.equal(bar(), 'tee | shoe2', 'picks survive a reload');
});
test('editing an old outfit fills nothing in, and Undo brings back its style', async () => {
  await wardrobe(); const p = page; await past('2020-01-05', [p.pants1, p.shoe1], 'everyday', at(1)); const { id } = await past('2020-01-02', [p.tee], null, at(1)); page.old = id;
  run('render(); DO.editOutfit(old)'); assert.equal(bar(), 'tee | '); assert.equal(run('draft.style'), null);
  run('pick(golf); saveOutfit()'); await settle(); const now = () => fake.db.outfits.find(o => o.id === id);
  assert.equal(now().style ?? null, null, 'blank stays blank'); assert.equal(now().item_ids.length, 2);
  run('DO.editOutfit(old); setStyle("elevated"); saveOutfit()'); await settle(); assert.equal(now().style, 'elevated');
  run('DO.noteAction()'); await settle(); assert.equal(now().style, null); assert.equal(now().item_ids.length, 2);
  run('DO.editOutfit(old); DO.deleteOutfit(old)'); await settle(); assert.equal(run('draft.editing'), null, 'deleting it ends the edit');
});
test('the star: add, take back, keep on Undo, and never delete an older favorite', async () => {
  await wardrobe(); const save = async () => { run('pick(tee); pick(shoe1); saveOutfit()'); await settle(); }, note = () => found['#note'].innerHTML, press = async n => { run(`DO.noteAction(${n})`); await settle(); };
  await save(); assert(/Outfit saved/.test(note()) && /aria-pressed="false"/.test(note()));
  await press(1); assert.equal(fake.db.fits.length, 1); assert(/aria-pressed="true"/.test(note()) && /Undo/.test(note())); assert(/^[A-Z][a-z]{2} \d+$/.test(fake.db.fits[0].name));
  await press(1); assert.equal(fake.db.fits.length, 0); assert.equal(fake.db.outfits.length, 1, 'the outfit stays');
  fake.broken = (act, t) => t === 'fits'; await press(1); fake.broken = null; assert(/star didn/.test(note()) && /Undo/.test(note()), 'Undo survives a star that failed');
  await press(1); await press(0); assert.equal(fake.db.outfits.length, 0); assert.equal(fake.db.fits.length, 1, 'Undo keeps the favorite');
  await save(); assert(/aria-pressed="true" disabled/.test(note()), 'already a favorite'); await press(1); assert.equal(fake.db.fits.length, 1);
  page.prompt = () => 'Rainy day'; run('DO.renameFit(D.fits[0].id)'); await settle(); assert.equal(fake.db.fits[0].name, 'Rainy day'); assert.equal(fake.db.fits[0].item_ids.length, 2);
  run('pick(tee); DO.saveFit()'); await settle(); assert.equal(fake.db.fits.length, 2, 'a fit can be saved without wearing it'); assert.equal(fake.db.outfits.length, 1);
});
test('basic color names', () => {
  const name = run('pixelColor');
  for (const [rgb, want] of [[[20,20,22],'Black'], [[245,243,238],'White'], [[128,128,130],'Gray'], [[70,70,72],'Dark gray'], [[185,185,188],'Light gray'],
    [[200,30,35],'Red'], [[110,25,40],'Dark red'], [[240,170,180],'Pink'], [[235,120,30],'Orange'], [[240,210,50],'Yellow'], [[40,150,70],'Green'], [[25,70,45],'Dark green'],
    [[85,90,50],'Dark green'], [[40,80,200],'Blue'], [[30,40,75],'Dark blue'], [[160,200,235],'Light blue'], [[110,50,160],'Purple'], [[130,85,50],'Brown'], [[215,195,160],'Light brown']])
    assert.equal(name(...rgb), want, rgb.join());
});
test('photo color: a plain background is left out unless the clothes match it', () => {
  const photo = (back, shirt) => { const px = []; for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) px.push(...(x > 14 && x < 45 && y > 14 && y < 45 ? shirt : back), 255); return run('mainColor')(px, 60, 60); };
  assert.equal(photo([250,250,250], [30,40,75]), 'Dark blue');
  assert.equal(photo([130,85,50], [245,245,245]), 'White');
  assert.equal(photo([250,250,250], [244,244,244]), 'White', 'white on white');
  const logo = []; for (let i = 0; i < 3600; i++) logo.push(...(i % 60 > 27 && i % 60 < 32 ? [200,30,35] : [20,20,22]), 255);
  assert.equal(run('mainColor')(logo, 60, 60), 'Black', 'a small logo on a shirt that fills the photo does not win');
});
test('a photo fills in the color, but never over what was typed', async () => {
  await ready(); const box = found['#fColor'] = el();
  run('form = { item:newItem() }; var guess = guessColor');
  const pick = color => { page.color = color; page.input = { files:[{}] }; return run('guessColor = async () => color; CHANGE.photo(input)'); };
  await pick('Red'); assert.equal(box.value, 'Red');
  await pick('Blue'); assert.equal(box.value, 'Blue', 'a second photo replaces the first suggestion');
  box.value = 'Teal'; await pick('Green'); assert.equal(box.value, 'Teal');
  run('guessColor = guess'); assert.equal(await run('guessColor(new Blob([]))'), '', 'a failure is only an empty suggestion');
});
test('the closet shows every piece once, copies as one card, and a type with nothing in it', async () => {
  await ready(); const a = await addItem(); await addItem();
  await run(`put('items', { ...D.items[0], id:newId(), created_at:now() })`); run('W = workOut(D); ui.by = "home"');
  const html = run('panelHTML(ALL)');
  assert.equal(html.match(/class="card/g).length, 2); assert(/2 pieces/.test(html)); assert(html.includes(a.id));
  assert.equal(run('ui.by = "type"; rowsBy(D.categories[0].id)'), 'color', 'rows by type only make sense for Everything');
  assert(/No Hoodies here yet/.test(run(`panelHTML(D.categories.find(c => c.name === 'Hoodies').id)`)));
  run('ui.by = "home"; ui.tab = ALL'); assert.equal(run('newItem().category_id'), '', 'adding from Everything asks for a type');
  run('form = { item:newItem() }'); assert(/Choose a type/.test(run('SCREENS.edit()')));
});
test('a redraw waits while a card is open', async () => {
  await ready(); const a = await addItem(); page.a = a; run('$("#app").hidden = false; render(); show(a.id)');
  fake.db.items[0].color = 'Red'; await run('refresh()'); assert.equal(run('stale'), true);
  run('wore()'); assert.equal(run('draft.picks.join()'), a.id); assert.equal(run('shown'), null); assert.equal(run('stale'), false);
  run('show(a.id)'); fake.db.items = []; await run('refresh()'); run('shut()'); assert.equal(run('shown'), null, 'closing a card whose piece is gone is fine');
});
const typeId = name => { page.name = name; return run('D.categories.find(c => c.name === name).id'); };
test('combining types keeps every piece, its name and its history, and can carry on after a failure', async () => {
  await wardrobe(); const p = page; await past('2020-01-05', [p.golf, p.shoe1], 'everyday', at(1));
  p.from = typeId('Golf Pants'); p.into = typeId('Pants'); const n = fake.db.items.length;
  fake.broken = (act, t) => act === 'delete' && t === 'categories';
  await assert.rejects(run(`mergeType(find('categories', from), find('categories', into))`));
  assert.equal(fake.db.categories.length, 13, 'the old type is only removed once it is empty');
  fake.broken = null; await run(`mergeType(find('categories', from), find('categories', into))`);
  const golf = fake.db.items.find(i => i.id === p.golf);
  assert.equal(golf.category_id, p.into); assert.equal(golf.subtype, 'Golf Pants'); assert.equal(run('find("categories", into).subtypes.join()'), 'Jeans,Sweatpants,Golf Pants', 'a kind is never listed twice'); assert.equal(run('title(find("items", golf))'), 'golf Golf Pants');
  assert.equal(fake.db.items.length, n); assert.equal(fake.db.outfits[0].item_ids.join(), [p.golf, p.shoe1].join()); assert.equal(fake.db.categories.length, 12);
});
test('a type with pieces cannot be removed, even if they were added elsewhere', async () => {
  await wardrobe(); page.gone = typeId('Shoes');
  await assert.rejects(run('removeType(gone)'), /just added/); assert(fake.db.categories.some(c => c.id === page.gone));
});
test('turning the hamper on, or combining into a type that uses it, starts clean', async () => {
  await wardrobe(); const p = page; await past('2020-01-05', [p.pants1, p.shoe1], 'everyday', at(1));
  p.shoes = typeId('Shoes'); run('DO.hamperType(shoes)'); await settle(); run('W = workOut(D)');
  assert.equal(fake.db.categories.find(c => c.id === p.shoes).uses_hamper, true); assert.equal(run('W.hamper.has(shoe1)'), false);
  p.from = typeId('Pants'); p.into = typeId('Golf Pants'); await run(`mergeType(find('categories', from), find('categories', into))`); run('W = workOut(D)');
  assert.equal(run('W.hamper.has(pants1)'), false);
});
test('a combined name for a type keeps the names of its pieces', async () => {
  await wardrobe(); page.id = typeId('T-Shirts'); await run(`patch('items', tee, { description:'Bear' })`);
  await run('renameType(id, "T-Shirts & Tanks")'); assert.equal(run('title(find("items", tee))'), 'Bear T-Shirt');
});
test('kinds: chosen in a tab, picked up from descriptions, renamed and removed without losing a name', async () => {
  await wardrobe(); const p = page, name = id => { p.x = id; return run('title(find("items", x))'); }; p.id = typeId('Pants');
  await run(`patch('items', pants1, { description:'Stone Chinos' })`); await run('addKind(id, "Chinos")');
  const kind = id => fake.db.items.find(i => i.id === id).subtype;
  assert.equal(kind(p.pants1), 'Chinos'); assert.equal(kind(p.pants2), ''); assert.equal(name(p.pants1), 'Stone Chinos', 'never "Stone Chinos Chinos"');
  run('ui.tab = id; ui.kind = { [id]:"Chinos" }'); assert.equal(run('ofType(id).map(i => i.id).join()'), p.pants1); assert.equal(run('newItem().subtype'), 'Chinos');
  assert.equal(run('racks("kind", owned().filter(i => i.category_id === id), D, W, today()).map(r => r.title).join()'), 'Chinos,Pants');
  await run(`patch('items', pants1, { description:'' })`); await run('renameKind(id, "Chinos", "Khakis")');
  assert.equal(kind(p.pants1), 'Khakis'); assert.equal(run('kindsIn(id).join()'), 'Jeans,Sweatpants,Golf Pants,Khakis'); assert.equal(run('ofType(id).length'), 2, 'a kind that is gone no longer hides anything');
  assert.equal(name(p.pants1), 'pants1 Khakis'); await run('removeKind(id, "Khakis")'); assert.equal(kind(p.pants1), ''); assert.equal(name(p.pants1), 'pants1 Khakis');
});
test('golf pants and sweatpants never fill in, but other kinds of pants do', async () => {
  await wardrobe(); const p = page; await past('2020-01-05', [p.pants1, p.pants2], 'everyday', at(1));
  await run(`patch('items', pants1, { subtype:'Golf Pants' })`); await run(`patch('items', pants2, { subtype:'Khakis' })`);
  assert.equal(run('fillIn(D, "everyday").join()'), p.pants2); assert.equal(run('spotOf(pants2)'), 'pants');
});
test('a backup made before kinds existed still restores', async () => {
  await ready(); await addItem(); const items = fake.db.items, cats = fake.db.categories; items.forEach(i => { delete i.subtype; }); cats.forEach(c => { delete c.subtypes; });
  page.file = await run('makeBackup(() => {})'); await boot(); await run('restore(file, () => {})');
  assert.equal(fake.db.items[0].subtype, ''); assert(fake.db.categories.every(c => Array.isArray(c.subtypes)));
});
test('types move up and down and keep their order', async () => {
  await ready(); const first = run('D.categories.map(c => c.name)');
  page.id = typeId('Pants'); await run('moveType(id, -1)'); const names = [...first], k = names.indexOf('Pants'); names.splice(k - 1, 2, names[k], names[k - 1]);
  assert.equal(run('D.categories.map(c => c.name).join()'), names.join()); await run('load()'); assert.equal(run('D.categories.map(c => c.name).join()'), names.join());
});
test('typed text is never treated as HTML', async () => {
  await ready();
  await run(`put('items', newItem({ category_id:D.categories[0].id, color:'<img src=x onerror=alert(1)>', created_at:now(), places:[{ location_id:D.settings.current_location_id, at:now() }] }))`);
  await run(`put('fits', { id:newId(), name:'<b>x</b>', item_ids:[D.items[0].id] })`);
  run('$("#app").hidden = false; pick(D.items[0].id); render(); savedNote(today(), draft.picks, () => {}); view.id = D.items[0].id; form = { item:D.items[0] }');
  const bad = /<img src=x|<b>x/;
  for (const s of run('Object.keys(SCREENS)')) assert(!bad.test(run(`SCREENS['${s}']()`)), s);
  for (const s of ['#picks', '#menu', '#note']) assert(!bad.test(found[s].innerHTML), s);
  await run(`patch('items', D.items[0].id, { brand:'<b>x', description:'<b>x' })`); await run(`put('locations', { id:D.settings.current_location_id, name:'<b>x</b>' })`);
  await run(`patch('categories', D.categories[0].id, { name:'<b>x' })`); run('ui.type = D.categories[0].id'); assert(!bad.test(run('SCREENS.settings()')), 'type names');
  await run(`put('outfits', { id:newId(), worn_on:today(), item_ids:[D.items[0].id], logged_at:now() })`); run('W = workOut(D)');
  for (const by of run('Object.keys(BY)')) assert(!bad.test(run(`ui.by = '${by}'; panelHTML(ALL) + panelHTML(D.categories[0].id)`)), by);
  assert(!bad.test(run('ui.by = "home"; backHTML(D.items[0])')));
});
test('more than 1,000 outfits all load', async () => {
  await ready();
  for (let i = 0; i < 2300; i++) fake.db.outfits.push({ id:'o' + i, user_id:UID, worn_on:day(1), item_ids:[], logged_at:at(1) });
  await run('load()'); assert.equal(run('D.outfits.length'), 2300);
});

(async () => {
  await settle(); let bad = 0;
  for (const [name, fn] of tests) try { await fn(); console.log('ok   ' + name); } catch(e){ bad++; console.log('FAIL ' + name + '\n' + e.stack); }
  console.log(bad ? `${bad} failed` : `All ${tests.length} passed`); process.exit(bad ? 1 : 0);
})();
