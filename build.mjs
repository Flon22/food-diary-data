#!/usr/bin/env node
/*
 * Splits the full Open Food Facts list into one small SQLite file per country, for the Food Diary app to download.
 * Reads the export (tab-separated, already unzipped) from standard input. Needs Node 22.13+, no packages.
 *
 *   gunzip -c full.csv.gz | node build.mjs --out dist --date 2026-12-28T10:06:11Z --base https://github.com/OWNER/REPO/releases/download/TAG
 *
 * Writes dist/<country>.db for every country with enough products, dist/foods.json, and dist/index.json listing them.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { brandKey, brandNames, isEnglish, tidyName, wordsOf } from './names.mjs';
import { repair } from './repair.mjs';

/** Goes up only if older copies of the app couldn't read the files any more. */
export const FORMAT = 1;

/** Order of the values in `n`: the same as NUTRIENTS in the app. [export column, multiplier]; the export is in grams. */
export const COLUMNS = [
  ['energy-kcal_100g', 1], ['proteins_100g', 1], ['carbohydrates_100g', 1], ['sugars_100g', 1], ['fat_100g', 1], ['saturated-fat_100g', 1], ['fiber_100g', 1], ['salt_100g', 1],
  ['vitamin-a_100g', 1e6], ['vitamin-b1_100g', 1e3], ['vitamin-b2_100g', 1e3], ['vitamin-b6_100g', 1e3], ['vitamin-b9_100g', 1e6], ['vitamin-b12_100g', 1e6], ['vitamin-c_100g', 1e3], ['vitamin-d_100g', 1e6],
  ['calcium_100g', 1e3], ['iron_100g', 1e3], ['magnesium_100g', 1e3], ['potassium_100g', 1e3], ['zinc_100g', 1e3], ['phosphorus_100g', 1e3], ['selenium_100g', 1e6], ['iodine_100g', 1e6],
];
/** Kept only while the list is being tidied. */
const HINTS = { raw: 'product_name', generic: 'generic_name', category: 'main_category_en', brands: 'brands' };
const NEEDED = ['code', 'generic_name', 'main_category_en', 'product_name', 'brands', 'quantity', 'serving_quantity', 'countries_tags', 'energy_100g', ...COLUMNS.map(c => c[0])];
/** The most of each vitamin and mineral that 100 g could hold without being a supplement or a typing mistake. */
const MOST = [930, 100, 100, 100, 100, 100, 100, 100, 50000, 50, 50, 50, 5000, 500, 2000, 500, 5000, 200, 2000, 20000, 200, 5000, 5000, 5000];

/** EAN-13, EAN-8 or UPC-A with a correct check digit, or null. UPC-A becomes EAN-13, which is how the app looks it up. */
export function barcode(raw) {
  let c = raw.trim();
  if (!/^\d{8,14}$/.test(c)) return null;
  c = c.replace(/^0+/, '');
  c = c.length <= 8 ? c.padStart(8, '0') : c.padStart(13, '0');
  if (c.length > 13) return null;
  const sum = [...c].reverse().reduce((t, d, i) => t + d * (i % 2 ? 3 : 1), 0);
  return sum % 10 === 0 && Number(c) > 0 ? c : null;
}

const tidy = s => (s ?? '').replace(/\s+/g, ' ').trim();
const round = n => (n == null ? null : Number(n.toPrecision(3)));

/** One line of the export as { code, name, brand, size, serving, n }, or the reason it was left out. */
export function readProduct(get) {
  const code = barcode(get('code'));
  if (!code) return 'code';
  const name = tidy(get('product_name')).slice(0, 120);
  if (!/\p{L}/u.test(name)) return 'name';
  const num = c => { const s = get(c); if (s == null || s === '') return null; const v = Number(s); return Number.isFinite(v) ? v : null; };
  const n = COLUMNS.map(([c, by]) => { const v = num(c); return v == null ? null : v * by; });
  if (n[0] == null) { const kj = num('energy_100g'); if (kj != null) n[0] = kj / 4.184; }
  if (n[0] == null) return 'energy';
  if (n.some(v => v != null && v < 0) || n.slice(1, 8).some(v => v > 100)) return 'impossible';
  const [, protein, carbs, sugars, fat, sat, fibre] = n;
  if ((protein ?? 0) + (carbs ?? 0) + (fat ?? 0) > 105) return 'impossible';
  if (protein != null && carbs != null && fat != null) {
    const worked = protein * 4 + carbs * 4 + fat * 9 + (fibre ?? 0) * 2;
    if (worked > 15 && Math.abs(n[0] / worked - 4.184) < 0.6) n[0] /= 4.184; // kilojoules typed in the calories box
    // Far less energy than its own fat, carbs and protein hold: one of them is wrong. (Far more can be alcohol.)
    if (worked > 60 && n[0] < worked * 0.45) return 'impossible';
  }
  if (n[0] > 930) return 'impossible';
  if (sugars != null && carbs != null && sugars > carbs + 1) n[3] = null;
  if (sat != null && fat != null && sat > fat + 1) n[5] = null;
  for (let i = 8; i < n.length; i++) if (n[i] > MOST[i]) n[i] = null;
  const serving = num('serving_quantity');
  return {
    code, name, brand: tidy((get('brands') ?? '').split(',')[0]).slice(0, 60) || null, size: tidy(get('quantity')).slice(0, 30) || null,
    serving: serving > 0 && serving < 2000 ? round(serving) : null,
    n: n.map((v, i) => (v == null ? '' : i ? round(v) : Math.round(v))).join(',').replace(/,+$/, ''),
  };
}

const LITTLE = new Set(['of', 'and', 'the']);
export const countryName = id => id.split('-').map((w, i) => (i && LITTLE.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');

/** How often each brand and each word of a name is used, over every country. Helps tell a spelling mistake from a word that's only rare here. */
export class World {
  brands = new Map(); words = new Map();
  add(name, brand) {
    const up = (m, k) => { if (k) m.set(k, (m.get(k) ?? 0) + 1); };
    if (brand) up(this.brands, brandKey(brand));
    for (const k of new Set(wordsOf(name).map(w => w.key))) if (k.length > 2 && k.length < 30 && !/\d/.test(k)) up(this.words, k);
  }
}

/** Gives a country's products tidy names and brands, corrects or drops the ones that are plainly wrong, and removes the hints. Returns how many were dropped. */
export function tidyFile(db, region, world) {
  const brands = brandNames(db.prepare('SELECT brand, count(*) c FROM products WHERE brand IS NOT NULL GROUP BY brand').all().map(r => [r.brand, r.c]), region), english = isEnglish(region);
  const set = db.prepare('UPDATE products SET name = ?, brand = ?, size = ?, maker = ? WHERE code = ?'), drop = db.prepare('DELETE FROM products WHERE code = ?');
  const products = db.prepare('SELECT code, name, brand, size, n, raw, generic, category, brands FROM products').all()
    .map(p => ({ ...p, kcal: Number(p.n.split(',')[0]), was: p, ...tidyName(p.name, p.size, english), brand: p.brand && (brands.get(p.brand) ?? p.brand) }));
  const out = new Set(repair(products, world, english).out);
  for (const p of products) {
    if (out.has(p)) drop.run(p.code);
    else if (p.name !== p.was.name || p.size !== p.was.size || p.brand !== p.was.brand || p.maker) set.run(p.name.slice(0, 120), p.brand, p.size, p.maker ?? null, p.code);
  }
  for (const c of Object.keys(HINTS)) db.exec(`ALTER TABLE products DROP COLUMN ${c}`);
  return out.size;
}

async function main() {
  const { values: opt } = parseArgs({ options: { out: { type: 'string', default: 'dist' }, date: { type: 'string' }, base: { type: 'string', default: '.' }, least: { type: 'string', default: '300' } } });
  const here = fileURLToPath(new URL('.', import.meta.url)), exported = new Date(opt.date ?? Date.now()).toISOString(), date = new Date().toISOString(); // the app downloads a list again when `updated` changes
  rmSync(opt.out, { recursive: true, force: true }); mkdirSync(opt.out + '/part', { recursive: true });
  const files = new Map(), why = {}, world = new World();
  let read = 0, kept = 0, at = null;
  const fileFor = id => {
    let f = files.get(id);
    if (!f) {
      const db = new DatabaseSync(`${opt.out}/part/${id}.db`);
      db.exec('PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; PRAGMA cache_size=-1000; CREATE TABLE products(code INTEGER PRIMARY KEY, name TEXT NOT NULL, brand TEXT, size TEXT, serving REAL, n TEXT NOT NULL, maker TEXT, raw TEXT, generic TEXT, category TEXT, brands TEXT); BEGIN');
      files.set(id, f = { db, add: db.prepare('INSERT OR REPLACE INTO products VALUES(?,?,?,?,?,?,NULL,?,?,?,?)') });
    }
    return f;
  };
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    const f = line.split('\t');
    if (!at) {
      at = Object.fromEntries(f.map((h, i) => [h, i]));
      const missing = NEEDED.filter(h => !(h in at));
      if (missing.length) throw new Error('The export has changed. Missing columns: ' + missing.join(', '));
      continue;
    }
    if (++read % 500000 === 0) console.log(`${read} read, ${kept} kept`);
    world.add(f[at.product_name] ?? '', (f[at.brands] ?? '').split(',')[0].trim());
    const countries = new Set((f[at.countries_tags] ?? '').split(',').map(c => /^en:([a-z][a-z-]*)$/.exec(c)?.[1]).filter(c => c && c !== 'world'));
    if (!countries.size) { why.country = (why.country ?? 0) + 1; continue; }
    const p = readProduct(c => f[at[c]]);
    if (typeof p === 'string') { why[p] = (why[p] ?? 0) + 1; continue; }
    kept++;
    const hints = Object.values(HINTS).map(c => tidy(f[at[c]]).slice(0, 200) || null);
    for (const id of countries) fileFor(id).add.run(Number(p.code), p.name, p.brand, p.size, p.serving, p.n, ...hints);
  }
  console.log(`${read} read, ${kept} kept. Left out:`, why);
  if (read < 1000000 && Number(opt.least) >= 100) throw new Error(`Only ${read} products were read, so the download is probably incomplete.`);

  const about = path => ({ bytes: statSync(path).size, md5: createHash('md5').update(readFileSync(path)).digest('hex') });
  const regions = [];
  for (const [id, { db }] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
    db.exec('COMMIT');
    const total = () => db.prepare('SELECT count(*) c FROM products').get().c;
    let products = total();
    if (products >= Number(opt.least)) {
      db.exec('BEGIN'); const dropped = tidyFile(db, id, world); db.exec('COMMIT');
      products = total(); if (dropped >= 100) console.log(`${id}: ${products} products, ${dropped} dropped`);
      db.exec(`CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT)`);
      const meta = db.prepare('INSERT INTO meta VALUES(?,?)');
      for (const [k, v] of Object.entries({ format: FORMAT, region: id, updated: date, exported, products, licence: 'Open Food Facts contributors, Open Database License 1.0' })) meta.run(k, String(v));
      db.exec('VACUUM');
    }
    db.close();
    if (products < Number(opt.least)) continue;
    renameSync(`${opt.out}/part/${id}.db`, `${opt.out}/${id}.db`);
    regions.push({ id, name: countryName(id), products, updated: date, url: `${opt.base}/${id}.db`, ...about(`${opt.out}/${id}.db`) });
  }
  rmSync(opt.out + '/part', { recursive: true });
  copyFileSync(here + 'foods/foods.json', opt.out + '/foods.json');
  const foods = JSON.parse(readFileSync(here + 'foods/foods.json', 'utf8'));
  const index = { format: FORMAT, generated: date, exported, foods: { version: foods.version, count: foods.foods.length, url: `${opt.base}/foods.json`, ...about(opt.out + '/foods.json') }, regions };
  writeFileSync(opt.out + '/index.json', JSON.stringify(index, null, 1) + '\n');
  console.log(`${regions.length} countries`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
