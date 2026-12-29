import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { barcode, COLUMNS, countryName, readProduct } from '../build.mjs';

const product = o => readProduct(c => ({ code: '5000157024671', product_name: 'Baked beans', ...o })[c]);
const label = { 'energy-kcal_100g': '81', proteins_100g: '4.8', carbohydrates_100g: '15.5', sugars_100g: '10.3', fat_100g: '0.4', 'saturated-fat_100g': '0.2', fiber_100g: '3.9', salt_100g: '0.6' };

test('barcodes', () => {
  assert.equal(barcode('5000157024671'), '5000157024671');
  assert.equal(barcode('5000157024672'), null); // wrong check digit
  assert.equal(barcode('036000291452'), '0036000291452'); // UPC-A
  assert.equal(barcode('0000050184453'), '50184453'); // EAN-8 padded out
  for (const bad of ['', 'abc', '123', '00000000', '12345678901234']) assert.equal(barcode(bad), null);
});
test('values and units', () => {
  const p = product({ ...label, brands: 'Heinz,Kraft', quantity: ' 415  g', serving_quantity: '207.5', calcium_100g: '0.05', 'vitamin-d_100g': '0.000002' });
  assert.deepEqual([p.brand, p.size, p.serving], ['Heinz', '415 g', 208]);
  const n = p.n.split(',');
  assert.deepEqual(n.slice(0, 8), ['81', '4.8', '15.5', '10.3', '0.4', '0.2', '3.9', '0.6']);
  assert.equal(n[15], '2'); assert.equal(n[16], '50'); assert.equal(n.length, 17); assert.equal(COLUMNS.length, 24);
});
test('mistakes in the list', () => {
  assert.equal(product({ ...label, 'energy-kcal_100g': '339' }).n.split(',')[0], '81'); // kilojoules in the calories box
  assert.equal(product({ energy_100g: '418.4' }).n, '100');
  assert.equal(product({ ...label, sugars_100g: '40' }).n.split(',')[3], ''); // more sugar than carbs
  assert.equal(product({}), 'energy'); assert.equal(product({ ...label, product_name: ' ' }), 'name');
  assert.equal(product({ ...label, salt_100g: '-1' }), 'impossible'); assert.equal(product({ ...label, 'energy-kcal_100g': '2000' }), 'impossible');
  assert.equal(product({ ...label, fat_100g: '99', 'energy-kcal_100g': '81' }), 'impossible');
  assert.equal(product({ 'energy-kcal_100g': '230', proteins_100g: '0', carbohydrates_100g: '0', fat_100g: '0' }).n, '230,0,0,,0'); // vodka
});
test('country names', () => assert.deepEqual(['united-kingdom', 'trinidad-and-tobago'].map(countryName), ['United Kingdom', 'Trinidad and Tobago']));

test('the whole thing', () => {
  const out = mkdtempSync(tmpdir() + '/fdd-'), cols = ['code', 'generic_name', 'main_category_en', 'product_name', 'brands', 'quantity', 'serving_quantity', 'countries_tags', 'energy_100g', ...COLUMNS.map(c => c[0])];
  const row = o => cols.map(c => o[c] ?? '').join('\t');
  const input = [cols.join('\t'), row({ code: '5000157024671', product_name: 'Beans', countries_tags: 'en:united-kingdom,en:ireland', ...label }), row({ code: '50184453', product_name: 'Marmite', countries_tags: 'en:united-kingdom,en:world', ...label }), row({ code: '50184453', product_name: 'No country', ...label })].join('\n');
  execFileSync(process.execPath, ['build.mjs', '--out', out, '--least', '1', '--base', 'https://x/y'], { input });
  const index = JSON.parse(readFileSync(out + '/index.json', 'utf8'));
  assert.deepEqual(index.regions.map(r => [r.id, r.products, r.url]), [['ireland', 1, 'https://x/y/ireland.db'], ['united-kingdom', 2, 'https://x/y/united-kingdom.db']]);
  assert.equal(index.foods.count, 2871);
  const db = new DatabaseSync(out + '/united-kingdom.db');
  assert.equal(db.prepare('SELECT name FROM products WHERE code = ?').get(50184453).name, 'Marmite');
  assert.deepEqual(db.prepare('SELECT * FROM pragma_table_info(?)').all('products').map(c => c.name), ['code', 'name', 'brand', 'size', 'serving', 'n', 'maker']);
  db.close(); rmSync(out, { recursive: true });
});
