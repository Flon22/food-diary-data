import assert from 'node:assert/strict';
import { test } from 'node:test';
import { World } from '../build.mjs';
import { differ, dropNoise, isJumble, repair } from '../repair.mjs';

/** Enough of a list for the rules to learn from, then the products being tested. */
function run(extra) {
  const products = [], world = new World();
  const add = (name, brand, kcal = 500, more = {}) => products.push({ name, brand, kcal, raw: name, ...more });
  const many = (n, brand, names, kcal) => { for (let i = 0; i < n; i++) add(names[i % names.length], brand, typeof kcal === 'function' ? kcal(i) : kcal); };
  many(400, 'Nestlé', ['Breakfast Cereal', 'Vanilla Ice Cream', 'Chocolate Bar', 'Mozzarella Sticks'], i => i % 400 + 100);
  many(150, 'KitKat', ['Chocolate Bar', 'Mozzarella Bites', 'Chunky Hazelnut'], 510);
  many(60, 'Smarties', ['Chocolate Tube', 'Chocolate Egg'], 470);
  many(60, 'Aero', ['Peppermint Chocolate Bar', 'Chocolate Bubbles'], 530);
  many(60, 'Carnation', ['Condensed Milk', 'Evaporated Milk'], 200);
  many(60, 'Marmite', ['Yeast Extract', 'Peanut Butter'], 260);
  many(200, 'Farmfoods', ['Skinless Sausages', 'Chicken Fillets'], i => i % 300 + 50);
  many(300, 'Iceland', ['Skinless Sausages', 'Garlic Bread'], i => i % 300 + 50);
  products.forEach(p => { for (let i = 0; i < 3; i++) world.add(p.name, p.brand); });
  for (let i = 0; i < 40; i++) world.add('Stinky Cheese', "Wally's");
  const from = products.length; extra.forEach(x => { add(...x); world.add(x[0], x[1]); });
  const { out } = repair(products, world, true);
  return products.slice(from).map(p => (out.includes(p) ? null : [p.name, p.brand, p.maker ?? null]));
}
test('letters that differ', () => assert.deepEqual([differ('nestle', 'neatle'), differ('aero', 'areo'), differ('tesco', 'tesco'), differ('cat', 'horses')], [1, 1, 0, 9]));
test('misspelt brands', () => assert.deepEqual(run([['Chocolate Bar', 'Neatle'], ['Garlic Bread', 'Icelnad'], ['Chocolate Bar', "Wally's"]]), [['Chocolate Bar', 'Nestlé', null], ['Garlic Bread', 'Iceland', null], ['Chocolate Bar', "Wally's", null]]));
test('misspelt words, but not rare ones', () => assert.deepEqual(run([['Mizzarella Sticks', 'Farmfoods'], ['Stinky Mozzarella', 'Farmfoods']]).map(x => x[0]), ['Mozzarella Sticks', 'Stinky Mozzarella']));
test('the owner in front of a brand', () => assert.deepEqual(run([['Nestle Carnation Evaporated Milk', 'Carnation'], ['Aero Nestlé Peppermint Bubbles', 'Aero'], ['Nestle Garnation', 'Carnation', 200]]), [['Evaporated Milk', 'Carnation', 'Nestlé'], ['Peppermint Bubbles', 'Aero', 'Nestlé'], ['Carnation', 'Nestlé', null]]));
test('nothing but a brand', () => assert.deepEqual(run([['Nestle', 'Nestlé', 316], ['Nestle', 'Smarties', 470], ['Nestle', 'KitKat', 75], ['Marmite', 'Marmite', 260], ['Nestle', 'Nestlé', 380, { category: 'Breakfast cereals' }]]), [null, ['Smarties', 'Nestlé', null], null, ['Marmite', 'Marmite', null], ['Breakfast Cereals', 'Nestlé', null]]));
test('the food in the brand box', () => assert.deepEqual(run([['Farmfoods', 'Skinless Sausages'], ['Raspberries', 'Petits Fruits']]), [['Skinless Sausages', 'Farmfoods', null], ['Raspberries', 'Petits Fruits', null]]));
test('text from around the packet', () => {
  assert.equal(dropNoise('Dairy Milk £1 Giant Buttons'), 'Dairy Milk Giant Buttons'); assert.equal(dropNoise('Buzz Sour Worms £1'), 'Buzz Sour Worms');
  assert.equal(dropNoise('Energy Orange PMP £1.09 or 2 for £2'), 'Energy Orange'); assert.equal(dropNoise('Chicken Tikka Sandwich Filler Use By: 3'), 'Chicken Tikka Sandwich Filler');
  assert.equal(dropNoise('5 a Day Vegetables'), '5 a Day Vegetables'); assert.equal(dropNoise('Omega 3 for Life'), 'Omega 3 for Life');
  const w = new World(); for (let i = 0; i < 5; i++) w.add('Milkybar crack the ink daikon pickled radish fibre protein shake vanilla');
  assert.ok(isJumble('Nestle Milkybar CRACK INK The Cocss', 'Nestle Milkybar Crack INK The Cocss', w)); assert.ok(isJumble('80 Medium Noodles now 2050 1783 per kg', '80 Medium Noodles', w));
  for (const fine of ['PROTEIN Shake Vanilla', 'Pickled Daikon Radish', 'High Fibre Shake 20g Protein']) assert.ok(!isJumble(fine, fine, w), fine);
});
