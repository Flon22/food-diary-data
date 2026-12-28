import assert from 'node:assert/strict';
import { test } from 'node:test';
import { brandNames, splitBrands, tidyName, tidySize } from '../names.mjs';

test('names', () => {
  for (const [from, size, name, newSize] of [
    ['WARBURTONS TOASTIE LOAF 800G', null, 'Warburtons Toastie Loaf', '800 g'],
    ['Hovis Malted Brown Granary Flour 1Kg', null, 'Hovis Malted Brown Granary Flour', '1 kg'],
    ['Tesco Breakfast Biscuits Milk And Cereal 6Pk 300G', null, 'Tesco Breakfast Biscuits Milk And Cereal', '6Pk 300 g'],
    ['Fromage Frais Pouches 4 x (320g)', '4 x 80 g', 'Fromage Frais Pouches', '4 x 80 g'],
    ['semi skimmed milk', '2L', 'Semi Skimmed Milk', '2 l'], ['Dry cured pork sausage with paprika', null, 'Dry Cured Pork Sausage with Paprika', null],
    ['doritos chilli heat wave 70g', null, 'Doritos Chilli Heat Wave', '70 g'], ['Coated BBQ Peanuts', '200.0 g', 'Coated BBQ Peanuts', '200 g'], ['BBQ PULLED PORK', null, 'BBQ Pulled Pork', null],
    ['Clásica x 1200 gr', null, 'Clásica', '1200 g'], ['M&S fish pie', null, 'M&S Fish Pie', null], ['McVitie’s Hobnobs', null, 'McVitie\'s Hobnobs', null], ['Marmite', null, 'Marmite', null],
    // describes the food, so it stays
    ['High Protein 20g', null, 'High Protein 20g', null], ['4 large soft brown rolls', null, '4 Large Soft Brown Rolls', null], ['0% fat yogurt', null, '0% Fat Yogurt', null], ['10oz Ribeye Steak', null, '10oz Ribeye Steak', null], ['400g', null, '400g', null], ['7UP', null, '7UP', null],
  ]) assert.deepEqual(tidyName(from, size, true), { name, size: newSize }, from);
  assert.equal(tidyName('PÂTE À TARTINER', null, false).name, 'Pâte à tartiner'); assert.equal(tidyName('Pain de mie complet', null, false).name, 'Pain de mie complet');
});
test('sizes', () => assert.deepEqual(['800G', '1.5Ltr', '340g jar', '6x330ml', '500 g e', 'one'].map(tidySize), ['800 g', '1.5 l', '340 g jar', '6 x 330 ml', '500 g', 'one']));
test('brands', () => {
  const b = brandNames([['Sainsbury\'s', 90], ['By sainsbury’s', 8], ['SAINSBURYS', 5], ['Sainsburys Taste The Difference', 9], ['Marks And Spencer', 7], ['M&S Food', 9], ['M&S Collection', 3], ['Coop Irresistible', 2], ['co-op', 4], ['HEINZ', 50], ['Heinz', 40], ['THE FISHMONGER', 4], ['LU', 3], ['COCA-COLA', 3], ['Nestle', 2], ['Nestlé', 9]], 'united-kingdom');
  assert.deepEqual(Object.fromEntries(b), { 'Sainsbury\'s': 'Sainsbury\'s', 'By sainsbury’s': 'Sainsbury\'s', SAINSBURYS: 'Sainsbury\'s', 'Sainsburys Taste The Difference': 'Sainsbury\'s Taste the Difference', 'Marks And Spencer': 'M&S', 'M&S Food': 'M&S', 'M&S Collection': 'M&S Collection', 'Coop Irresistible': 'Co-op Irresistible', 'co-op': 'Co-op', HEINZ: 'Heinz', Heinz: 'Heinz', 'THE FISHMONGER': 'The Fishmonger', LU: 'LU', 'COCA-COLA': 'Coca-Cola', Nestle: 'Nestlé', 'Nestlé': 'Nestlé' });
  assert.equal(brandNames([['Coop', 5]], 'switzerland').get('Coop'), 'Coop');
});

test('brand and food are told apart', () => {
  const list = [], add = (name, brand, times = 1) => { for (let i = 0; i < times; i++) list.push({ name, brand, size: null }); return list.at(-1); };
  add('White Bread', 'Warburtons', 60); add('Warburtons Toastie', 'Warburtons', 9); add('Bagels', 'Tesco', 60); add('Tesco Bagels', 'Tesco', 9); add('Lime Curd', 'Tesco Finest', 30); add('Cherry Cola', 'Tango', 40); add('Tango Can', 'Tango', 9); add('Cherry Jam', null, 60);
  add('Snack Bar', 'Kind', 40); add('Kind Bar', 'Kind', 9); add('Whey', 'Pure', 30); add('Pure Orange Juice', 'Tesco', 20); add('Cola', 'Coca-Cola', 40); add('Coca-Cola Can', 'Coca-Cola', 9); add('Ham', 'Parma', 3);
  const cases = [
    ['Warburtons Toastie Loaf', 'Warburtons', 'Toastie Loaf', 'Warburtons'], ['Warburton\'s Wholemeal', 'Warburtons', 'Wholemeal', 'Warburtons'], ['Tiger Bloomer', 'Warburtons Gluten Free', 'Gluten Free Tiger Bloomer', 'Warburtons'],
    ['Gluten Free Bread', 'Warburtons Gluten Free', 'Gluten Free Bread', 'Warburtons'], ['Morning Rolls', 'Warburtons family bakers', 'Morning Rolls', 'Warburtons'], ['Warburtons Crumpets', null, 'Crumpets', 'Warburtons'],
    ['Brioche Roll (Warburtons)', 'Warburtons', 'Brioche Roll', 'Warburtons'], ['Rolls - Tesco - Tesco', 'Tesco', 'Rolls', 'Tesco'], ['Tesco Finest Orzo', 'Tesco', 'Orzo', 'Tesco Finest'], ['Tango', 'Cherry', 'Cherry', 'Tango'], ['Tango', 'Nichols', 'Tango', 'Nichols'],
    ['Coca-Cola Zero', 'Coca-Cola', 'Coca-Cola Zero', 'Coca-Cola'], ['Warburtons', 'Warburtons', 'Warburtons', 'Warburtons'], ['Kind & Noble Crisps', null, 'Kind & Noble Crisps', null], ['Pure Apple Juice', null, 'Pure Apple Juice', null], ['Prosciutto Di Parma', 'Parma', 'Prosciutto Di Parma', 'Parma'], ['Milk Bread', null, 'Milk Bread', null],
  ].map(([name, brand, n, b]) => [add(name, brand), name, n, b]);
  splitBrands(list);
  for (const [p, was, name, brand] of cases) assert.deepEqual([p.name, p.brand], [name, brand], was);
});
test('spellings of one brand', () => {
  const b = brandNames([['Prep Kitchen', 9], ['Prepkitchen', 4], ['Cadbury', 50], ['Cadburys', 5], ['Tesco Plant Chef', 9], ['Plant Chef Tesco', 2], ['Kinder', 40], ['Kinder\'s', 9], ['Waitrose & Partners', 9], ['Waitrose', 40]], 'united-kingdom');
  assert.deepEqual(['Prepkitchen', 'Cadburys', 'Plant Chef Tesco', 'Kinder\'s', 'Waitrose & Partners'].map(x => b.get(x)), ['Prep Kitchen', 'Cadbury', 'Tesco Plant Chef', 'Kinder\'s', 'Waitrose']);
});
