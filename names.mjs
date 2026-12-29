/** Tidies names, brands and pack sizes, which volunteers type in every way imaginable. Nothing here changes a nutrient. */

const ENGLISH = new Set(['united-kingdom', 'ireland', 'united-states', 'canada', 'australia', 'new-zealand', 'south-africa', 'india', 'singapore', 'malta', 'jamaica', 'trinidad-and-tobago', 'kenya', 'nigeria', 'ghana', 'hong-kong', 'jersey', 'guernsey', 'isle-of-man', 'gibraltar']);
const SMALL = new Set('a an and as at by de del des di du en et for from in la le les of on or per the to und von with'.split(' '));
const INITIALS = new Set('BBQ BLT UK USA US IPA XL XXL GF DIY TV XO KTC UHT NYC LA PB MSC AOP PDO DOP IGP BIO ABC'.split(' '));
const UNIT = '(?:kg|kgs|g|gr|gm|gms|grams?|ml|cl|l|ltr|litres?|liters?|oz|lbs?)';
const WEIGHT = `\\d+(?:[.,]\\d+)?\\s?${UNIT}`;
const AT_END = new RegExp(`[\\s,(\\-–]+((?:\\d+\\s?(?:x|×|pk|pack)\\s*\\(?)?${WEIGHT}(?:\\s?[ex℮])?)\\)?\\.?$`, 'i');
const SPELL = { kgs: 'kg', gr: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g', ltr: 'l', litre: 'l', litres: 'l', liter: 'l', liters: 'l', lbs: 'lb' };

export const letters = s => s.replace(/[^\p{L}]/gu, '');
const isUpper = s => letters(s).length > 0 && s === s.toUpperCase() && s !== s.toLowerCase();
const isLower = s => letters(s).length > 0 && s === s.toLowerCase() && s !== s.toUpperCase();
export const capital = w => w.replace(/\p{L}/u, c => c.toUpperCase());

/** "800G" and "1.5Ltr" as "800 g" and "1.5 l". Wording such as "jar" or "6 x" is kept. */
export function tidySize(size) {
  if (!size) return null;
  const s = size.replace(new RegExp(`(\\d)\\s?(${UNIT})(?![\\p{L}])`, 'giu'), (_, d, u) => { const l = u.toLowerCase(); return `${d} ${SPELL[l] ?? l}`; })
    .replace(/(\d)\.0+(?=\s|$)/g, '$1').replace(/\s?[℮]|(?<=\d (?:g|kg|ml|cl|l)) ?e$/g, '').replace(/\s*[x×]\s*(?=\d)/gi, ' x ').replace(/\s+/g, ' ').trim();
  return s || null;
}

/** "WARBURTONS TOASTIE LOAF 800G" as { name: "Warburtons Toastie Loaf", size: "800 g" }. In English-speaking countries every name gets capitals. */
export function tidyName(name, size, english) {
  let n = name.replace(/[®™©]/g, '').replace(/^[^\p{L}\p{N}(]+(?=[\p{L}\p{N}(])/u, '').replace(/[‘’`´]/g, '\'').replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').trim();
  n = n.replace(/\bgluten[- ]?free\b/gi, english ? 'Gluten Free' : '$&');
  const m = AT_END.exec(n);
  // "Protein 20g" and "per 100g" describe the food, not the packet.
  if (m && letters(n.slice(0, m.index)).length >= 3 && !/\b(per|protein|fibre|fiber|carbs?|sugar|fat|caffeine|under|only)$/i.test(n.slice(0, m.index).trim())) {
    n = n.slice(0, m.index).replace(/[\s,(\-–]+$/, '').replace(/ [x×]$/i, ''); size = size || m[1];
  }
  const shouting = isUpper(n) && letters(n).length > 4;
  n = n.split(' ').map((w, i) => {
    const bare = w.replace(/[^\p{L}&]/gu, '');
    if (!bare) return w;
    if (isUpper(w)) { if (INITIALS.has(bare) || /&/.test(bare) && bare.length <= 4 || !shouting && bare.length <= 4 || /\d/.test(w)) return w; w = w.toLowerCase(); }
    else if (!isLower(w)) return w; // "McVitie's", "KitKat"
    if (i > 0 && (!english || SMALL.has(bare.toLowerCase()))) return w;
    return /^\d/.test(w) ? w : capital(w);
  }).join(' ');
  return { name: n || name, size: tidySize(size) };
}

export const plainKey = b => b.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['‘’`´.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** The same for every spelling of a brand: "By Sainsbury's", "SAINSBURYS". */
export const brandKey = b => { const k = plainKey(b); return k.replace(/^(by|the) (?=\S)/, '').replace(/( (ltd|limited|plc|inc|llc|gmbh|uk))+$/, '') || k; };
const UK_SHOPS = [
  [/^(m and s|mands|marks and spencers?|marks spencers?|marks)( foods?| foodhall)?$/, 'M&S'], [/^(m and s|marks and spencers?) (.+)$/, 'M&S $2'],
  [/^(co ?op|co ?operative|coop)( foods?)?$/, 'Co-op'], [/^(?:co ?op|co ?operative) (.+)$/, 'Co-op $1'], [/^(lidi|lild|lidle|lidls|loidl|lidk|ludl)$/, 'Lidl'], [/^(aldis|alsi|qldi)$/, 'Aldi'], [/^sainsburys?$/, 'Sainsbury\'s'], [/^waitrose( and partners)?$/, 'Waitrose'], [/^(sainsburys? )?(taste the difference|ttd)( sainsburys?)?$/, 'Sainsbury\'s Taste the Difference'], [/^sainsburys? (.+)$/, 'Sainsbury\'s $1'],
];
const shopName = (k, region) => {
  if (region === 'united-kingdom' || region === 'ireland') for (const [from, to] of UK_SHOPS) if (from.test(k)) return k.replace(from, to).replace(/(?<=\s)\p{L}+/gu, w => (SMALL.has(w) ? w : capital(w)));
  return null;
};
/** Keys that mean the same brand: spacing ("prep kitchen", "prepkitchen"), a final s ("cadbury", "cadburys"), word order ("plant chef tesco"). */
function sameAs(k) {
  const words = k.split(' ').filter(w => !/^(by|at|the)$/.test(w)), joined = words.join('');
  return [joined, ...(joined.length > 5 && !/^kinders$/.test(joined) ? [joined.replace(/s$/, '')] : []), ...(words.length > 1 ? ['~' + words.map(w => (w.length > 4 ? w.replace(/s$/, '') : w)).sort().join(' ')] : [])];
}
/** One spelling for each brand in a country: the most common one that isn't all capitals or all small letters. */
export function brandNames(counts, region) {
  const groupOf = new Map(), groups = new Set();
  for (const [brand, count] of [...counts].sort((a, b) => b[1] - a[1])) {
    const k = brandKey(brand);
    if (!k) continue;
    const shop = shopName(k, region), keys = sameAs(shop ? brandKey(shop) : k);
    let group = keys.map(x => groupOf.get(x)).find(Boolean);
    if (!group) groups.add(group = { list: [], shop: null });
    group.list.push([brand, count]); group.shop ??= shop;
    for (const x of keys) if (!groupOf.has(x)) groupOf.set(x, group);
  }
  const out = new Map();
  for (const { list, shop } of groups) {
    const total = list.reduce((t, x) => t + x[1], 0), mixed = list.find(([b, c]) => !isLower(b) && (!isUpper(b) || letters(b).length <= 3) && c >= total * 0.05);
    let best = shop ?? (mixed ? mixed[0] : isUpper(list[0][0]) && letters(list[0][0]).length <= 4 ? list[0][0] : list[0][0].toLowerCase().replace(/(^|[\s\-/(])(\p{L})/gu, (_, gap, c) => gap + c.toUpperCase()));
    best = best.replace(/[‘’`´]/g, '\'').replace(/\s+(ltd|limited|plc)\.?$/i, '').replace(/^by (?=\S)/i, '').trim();
    for (const [b] of list) out.set(b, best);
  }
  return out;
}

export const wordsOf = s => [...s.matchAll(/[\p{L}\p{N}&'’.\-]+/gu)].map(m => ({ key: plainKey(m[0]).replace(/ /g, ''), end: m.index + m[0].length, start: m.index })).filter(w => w.key);
export const loose = k => (k.length > 4 ? k.replace(/s$/, '') : k);
const LEAST = 25;
/** Words after a brand that say nothing about the food. */
const COMPANY = /^(family|bakers?|bakery|bakeries|foods?|brands?|group|company|co|products?|crisps|international|europe|trading|uk|gb|ireland|france|deutschland|sa|ag|nv|bv|spa|srl|sas|kg|of|and|the|by|at|&|\d+)$/;
/** On their own these don't name a food, so "Coca-Cola Zero" keeps its brand in front. */
const NOT_ENOUGH = /^(original|originals|classic|zero|light|lite|diet|regular|max|extra|ultra|mini|minis|plain|natural|free|gold|red|blue|green|black|white|dark|milk|one|plus|pro|new|large|small|medium|bar|bars|pack|sugar|cherry|lemon|lime|orange|vanilla|chocolate|strawberry|mint|salted|the|and|with|no|a|of|in|s|\d+\w*)$/;

/**
 * Sorts out which words are the brand and which are the food, so everything reads as "Toastie Loaf" by "Warburtons".
 * What counts as a brand is worked out from the list itself. Products are changed in place.
 */
export function splitBrands(products) {
  const count = new Map();
  for (const p of products) if (p.brand) count.set(p.brand, (count.get(p.brand) ?? 0) + 1);
  // Brands with enough products to be sure of, found by their words.
  const known = new Map();
  for (const [brand, n] of count) { const k = wordsOf(brand).map(w => loose(w.key)); if (n >= LEAST && k.join('').length >= 2) known.set(k.join(' '), { brand, n, size: k.length, own: 0, other: 0 }); }
  /** The longest known brand at the start of some words. */
  const startOf = (w, only = () => true) => { for (let n = Math.min(5, w.length); n > 0; n--) { if (w[n]?.key === 'and') continue; // "Kind & Noble" isn't Kind
    const b = known.get(w.slice(0, n).map(x => loose(x.key)).join(' ')); if (b && only(b)) return b; } return null; };
  // "Pure", "Deluxe" and "Cook" are brands, but also begin the names of other brands' food.
  for (const p of products) { const b = startOf(wordsOf(p.name)); if (b && p.brand) { if (p.brand === b.brand || p.brand.startsWith(b.brand + ' ') || b.brand.startsWith(p.brand + ' ')) b.own++; else b.other++; } }
  const sure = b => b.other <= Math.max(b.own * 0.25, b.n >= 100 && b.size === 1 && b.brand.length < 5 ? 0 : b.n * 0.02);

  const inNames = new Map();
  for (const p of products) for (const k of new Set(wordsOf(p.name).map(x => x.key))) inNames.set(k, (inNames.get(k) ?? 0) + 1);

  for (const p of products) {
    let extra = '';
    // "Warburtons Gluten Free": a rarely used brand made of a known one plus a description.
    if (p.brand && count.get(p.brand) < LEAST) {
      const w = wordsOf(p.brand), b = w.length > 1 && startOf(w, sure);
      if (b && b.size < w.length && count.get(p.brand) <= b.n * 0.1) {
        const rest = w.slice(b.size).filter(x => !COMPANY.test(x.key)), inName = new Set(wordsOf(p.name).map(x => loose(x.key)));
        if (rest.length && !/[+/(]| x /i.test(p.brand) && !rest.every(x => inName.has(loose(x.key)))) extra = p.brand.slice(rest[0].start).replace(/[)\]]$/, '').trim();
        p.brand = b.brand;
      }
    }
    // The boxes were filled in the wrong way round.
    if (p.brand && (count.get(p.brand) ?? 0) < 3) { const w = wordsOf(p.name), b = startOf(w, sure); if (b && b.size === w.length && b.brand !== p.brand && wordsOf(p.brand).some(x => (inNames.get(x.key) ?? 0) >= 50) && !wordsOf(p.brand).some(x => loose(x.key) === loose(w[0].key))) { p.name = p.brand; p.brand = b.brand; } }
    let w = wordsOf(p.name);
    const at = startOf(w, sure);
    // No brand given, or a plainer one than the name has: "Tesco Finest Lime Curd" by Tesco.
    if (at && (!p.brand || (at.brand.startsWith(p.brand + ' ') && at.brand !== p.brand))) p.brand = at.brand;
    if (p.brand) {
      const b = wordsOf(p.brand).map(x => loose(x.key)), is = from => b.length && b.every((k, i) => w[from + i] && loose(w[from + i].key) === k);
      const cut = (rest, words) => { if (!words.every(x => NOT_ENOUGH.test(x.key)) && letters(rest).length >= 4) { p.name = capital(rest); w = wordsOf(p.name); return true; } };
      while (is(0) && w.length > b.length && w[b.length].key !== 'and' && cut(p.name.slice(w[b.length].start), w.slice(b.length)));
      // At the end it needs a sign that it's the brand, as Parma is part of "Prosciutto di Parma".
      const own = known.get(b.join(' ')), trusted = own && sure(own) && own.own >= 5;
      for (let last = w.length - b.length; last > 0 && is(last); last = w.length - b.length) {
        const before = p.name.slice(0, w[last].start);
        if (!(trusted || /(\sby|\sfrom|[,(|–-])\s*$/i.test(before)) || !cut(before.replace(/(\s(by|from|x))?[\s,(|–-]+$/i, ''), w.slice(0, last))) break;
      }
    }
    if (extra) p.name = wordsOf(p.name).every(x => wordsOf(p.brand).some(y => loose(y.key) === loose(x.key))) ? capital(extra) : `${capital(extra)} ${p.name}`;
  }
}
export const isEnglish = region => ENGLISH.has(region);
