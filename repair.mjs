/**
 * Corrects what's plainly wrong in a country's list, going by the rest of the list, and picks out what can't be corrected.
 * Each step is cautious: a rare name is left alone unless there's good evidence that it's a mistake.
 */
import { brandKey, capital, letters, loose, plainKey, splitBrands, tidyName, wordsOf } from './names.mjs';

/** How many letters differ, counting two swapped as one. Anything past 2 is 9. */
export function differ(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let before = null, last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > 2) return 9;
    before = last; last = row;
  }
  return last[b.length] > 2 ? 9 : last[b.length];
}
const tally = list => { const m = new Map(); for (const x of list) if (x) m.set(x, (m.get(x) ?? 0) + 1); return m; };
const joined = b => brandKey(b).replace(/ /g, '');
const wordCounts = products => { const m = new Map(); for (const p of products) for (const k of new Set(wordsOf(p.name).map(w => w.key))) m.set(k, (m.get(k) ?? 0) + 1); return m; };

/** Finds words within one letter of a set, two swapped letters included, without comparing every pair. */
function nearby(words) {
  const without = w => Array.from({ length: w.length }, (_, i) => w.slice(0, i) + w.slice(i + 1)), index = new Map();
  for (const w of words) for (const k of new Set([w, ...without(w)])) { const a = index.get(k); if (a) a.push(w); else index.set(k, [w]); }
  return w => [...new Set([w, ...without(w)].flatMap(k => index.get(k) ?? []))].filter(x => x !== w && differ(w, x) === 1);
}

/** Companies and shops that make or sell all sorts, so their name alone says nothing, and in front of another brand it's only the owner. */
const OWNERS = new Set(`nestle|mars wrigley|mondelez|mondelez international|unilever|pepsico|the coca cola company|coca cola company|danone|ferrero|kraft|kraft heinz|general mills|mccormick|britvic|premier foods|upfield|pladis|cereal partners|campbells|conagra
|tesco|tesco finest|asda|asda extra special|sainsburys|morrisons|morrisons the best|aldi|lidl|waitrose|iceland|co op|coop|m and s|marks and spencer|ocado|spar|booths|farmfoods|dunnes stores|supervalu|centra|costco|one stop|budgens|harrods|fortnum and mason|everyday essentials|specially selected
|carrefour|auchan|leclerc|e leclerc|monoprix|intermarche|systeme u|rewe|edeka|kaufland|netto|albert heijn|delhaize|colruyt|migros|mercadona|hacendado|eroski|alcampo|conad|esselunga|walmart|great value|good and gather|kroger|trader joes|costco|kirkland|kirkland signature|whole foods|whole foods market|publix|safeway|wegmans|h e b|meijer|woolworths|coles|countdown|loblaws|no name|presidents choice|biedronka`.replace(/\n/g, '').split('|'));
/** These make many different things too, so their name alone isn't enough, but they belong in front of their own food. */
const VAGUE = new Set('heinz|walkers|maggi|knorr|ellas kitchen|cadbury|kelloggs|mcvities|birds eye|quorn|jacobs|batchelors|pret|pret a manger|costa|costa coffee|starbucks|greggs|mcdonalds|myprotein|the foodie market|cook|itsu|wasabi|muscle food|napolina|tropical sun|biona organic|biona|arla|muller|yeo valley|old el paso|sharwoods|pataks|lindt|hotel chocolat|optimum nutrition|holland and barrett|grape tree|crosta and mollica|gosh|the gym kitchen|bisto|kallo|moma|eridanous|alesto|vitasia|princes|whitworths|youngs|dr oetker|barilla|haribo'.split('|'));
const LITTLE = new Set('honey nut nuts no added sugar carton pack coated mixed mix assorted variety selection oats original'.split(' '));
const isOwner = b => !!b && OWNERS.has(brandKey(b));

/** "Neatle" as "Nestlé". `world` is how often each brand is used in every country, so a small brand from elsewhere isn't taken for a mistake. */
export function fixBrandSpelling(products, world) {
  const count = tally(products.map(p => p.brand)), words = wordCounts(products), to = new Map();
  const known = new Map(), long = new Map();
  for (const [brand, n] of count) if (n >= 40) { const key = joined(brand); if ((known.get(key)?.n ?? 0) < n) known.set(key, { brand, n, key }); }
  for (const k of known.values()) if (k.key.length >= 11) long.set(k.key[0], [...(long.get(k.key[0]) ?? []), k]);
  const near = nearby([...known.keys()].filter(k => k.length >= 5));
  for (const [brand, n] of count) {
    const key = joined(brand), all = world.brands.get(brandKey(brand)) ?? n;
    if (key.length < 5 || n >= 40 || known.has(key) || (words.get(key) ?? 0) >= 5) continue;
    const small = n <= 3 && all <= 12;
    const one = near(key).map(k => known.get(k)).filter(k => { const short = Math.min(key.length, k.key.length); return k.n >= n * 40 && ((small && (short >= 7 || (all <= 4 && k.n >= 100))) || (short >= 7 && k.n >= 1000)); });
    const two = one.length || !small || all > 3 || key.length < 11 ? [] : (long.get(key[0]) ?? []).filter(k => k.n >= n * 40 && differ(key, k.key) === 2);
    const best = [...one, ...two].sort((a, b) => b.n - a.n)[0];
    if (best) to.set(brand, best.brand);
  }
  for (const p of products) if (to.has(p.brand)) p.brand = to.get(p.brand);
  return to;
}

/** Text from elsewhere on the packet or the shelf, read in by a camera. Prices are taken out, and everything from the others onwards goes. */
const PRICES = /[\s,(–-]*(\bany )?((\b\d+ for |\bor |\bonly |\bnow |\bwas )*[£€]\s?\d+([.,]\d+)?\*?|\bPMP\b|\b\d+ for \d+(\.\d+)?\b)(\s?(each|rrp))?/gi;
const NOISE = [/[\s,(–-]+serving suggestions?\b.*$/i, /(\s\d+)*\s\d{3}(\s\d{2,3})+\b.*$/, /[\s,(–-]+(best before|use by|nutritional? information|nutrition facts|typical values|ingredients:|reference intake|www\.|https?:).*$/i];
export function dropNoise(name) {
  let n = name.replace(PRICES, ' ').replace(/\s+/g, ' ').trim();
  for (const r of NOISE) n = n.replace(r, '');
  return n.replace(/[\s,(£€–-]+$/, '').trim();
}

/**
 * Names read off a photo of the packet by a computer: "80 Medium Noodles Now 2050 1783 per Kg930". They mix SHOUTING with small
 * letters, and hold loose numbers or words that no other product in the world has.
 */
export function isJumble(raw, name, world, english = true) {
  const w = [...raw.matchAll(/[^\s]+/g)].map(m => m[0]), left = wordsOf(name);
  if (/\d\s?(kcal|kj)\b|reference intake|adult's|\bRRP\b|^(ingredients:|serving suggestion)/i.test(raw)) return true;
  if (w.length < 4) return false;
  const shout = w.slice(1).filter(x => letters(x).length >= 3 && x === x.toUpperCase()).length, quiet = w.filter(x => /\p{Ll}{2}/u.test(x)).length;
  const loners = left.filter(x => /^[a-z]{4,}$/.test(x.key) && (world.words.get(x.key) ?? 0) <= 1).length, numbers = w.filter(x => /^\W*\d{2,}([.,:/]\d+)*\W*$/.test(x) && !/%/.test(x)).length;
  return (shout >= 2 && quiet >= 2 && loners >= (english ? 1 : 2)) || numbers >= 3 || (shout >= 1 && quiet >= 2 && numbers >= 2) || loners + numbers >= 3 && loners * 2 >= left.length && numbers >= 1;
}

const startsWith = (w, from, brand) => { // "milky bar" is "Milkybar"
  const want = joined(brand).replace(/s$/, ''); let k = '';
  for (let i = from; i < w.length && k.length < want.length; i++) { k += w[i].key; if (k.replace(/s$/, '') === want) return i + 1; }
  return 0;
};
/**
 * Sorts out a brand and the company that owns or sells it: "Nestlé Aero Caramel" is Aero, and "Schwartz Allspice" by McCormick is Schwartz.
 * The other one is kept in `maker`, so it can still be searched for.
 */
const firm = k => (k.length > 5 ? k.replace(/s$/, '') : k); // "Jack Daniel's" isn't Jack's
export function moveMakers(products) {
  const count = tally(products.map(p => p.brand)), known = new Map(), moved = [];
  for (const [brand, n] of count) if (n >= 40 || (isOwner(brand) && n >= 10)) known.set(wordsOf(brand).map(w => firm(w.key)).join(' '), brand);
  const byKey = new Map([...count].filter(([, n]) => n >= 25).sort((a, b) => a[1] - b[1]).map(([b]) => [joined(b), b]));
  const start = w => { for (let n = Math.min(4, w.length - 1); n > 0; n--) { const b = known.get(w.slice(0, n).map(x => firm(x.key)).join(' ')); if (b) return { brand: b, size: n }; } return null; };
  for (const p of products) {
    if (!p.brand) continue;
    const bw = wordsOf(p.brand).filter((w, i) => i || w.key !== 'the'), seller = bw.length > 1 && isOwner(bw[0].key) && known.get(firm(bw[0].key)); // "Aldi The Foodie Market" is The Foodie Market, from Aldi
    if (seller && count.get(p.brand) < 25) { const own = byKey.get(joined(p.brand.slice(bw[1].start))); if (own && own !== seller && plainKey(own).replace(/^the /, '') === plainKey(p.brand.slice(bw[1].start)) && /\bthe\b/i.test(p.brand) === /^the\b/i.test(own)) { const was = `${p.name} | ${p.brand}`; p.brand = own; p.maker = seller; moved.push([was, p]); } }
    const end = /[\s,–-]+nestl[eé]$/i.exec(p.name); if (end && brandKey(p.brand) !== 'nestle' && letters(p.name.slice(0, end.index)).length >= 4) { p.name = p.name.slice(0, end.index); p.maker ??= 'Nestlé'; }
    const w = wordsOf(p.name), at = start(w), a = at && brandKey(at.brand), b = brandKey(p.brand);
    if (!at || a === b || b.startsWith(a) || a.startsWith(b) || w[at.size].key === 'and') continue;
    const was = `${p.name} | ${p.brand}`, both = startsWith(w, at.size, p.brand), pair = both && known.get([...w.slice(0, at.size), ...wordsOf(p.brand)].map(x => firm(x.key)).join(' '));
    if (pair) p.brand = pair; // "Tesco Finest"
    else if ((isOwner(at.brand) && !isOwner(p.brand)) || both) { p.maker = at.brand; p.name = capital(p.name.slice(w[at.size].start)); }
    else if (!isOwner(at.brand) && (p.brands ?? '').split(',').some(x => brandKey(x) === a)) { p.maker = p.brand; p.brand = at.brand; }
    else continue;
    moved.push([was, p]);
  }
  return moved;
}

/** Brands that are really the food: "Skinless Sausages" sold by Farmfoods, with the boxes filled in the wrong way round, or "Peanut Butter Oat Bar". */
export function foodAsBrand(products, world) {
  const count = tally(products.map(p => p.brand)), words = wordCounts(products), last = tally(products.map(p => wordsOf(p.name).at(-1)?.key)), known = new Map(), out = [];
  for (const [b, n] of count) if (n >= 40) known.set(joined(b), b);
  for (const p of products) {
    if (!p.brand || joined(p.name) === joined(p.brand) || count.get(p.brand) > 2 || (world.brands.get(brandKey(p.brand)) ?? 0) > 3) continue;
    const b = wordsOf(p.brand).map(w => w.key), real = b.filter(k => k.length > 2 && !/^(and|the|with|for|of)$/.test(k)), was = `${p.name} | ${p.brand}`;
    if (real.length < 2 || !real.every(k => (words.get(k) ?? 0) >= 50) || (last.get(b.at(-1)) ?? 0) < 60) continue;
    if (/\b(co|company|foods?|kitchen|farms?|bakery|brothers|bros|sons?|butchers?|market|cafe|deli|house|club|brand|shop|store|world|street|dairy|garden|chef|mill|valley|hill|life|nutrition|supplements?|by|my|mr|mrs|dr|uncle|aunt|selection|original|style|gourmet)\b/.test(plainKey(p.brand)) || /['’]s\b/.test(p.brand)) continue;
    const seller = known.get(joined(p.name));
    if (seller) { p.name = p.brand; p.brand = seller; }
    else {
      if (b.some((_, i) => [1, 2, 3].some(n => i + n <= b.length && (brand => isOwner(brand) || known.has(brand.replace(/ /g, '')))(b.slice(i, i + n).join(' '))))) continue;
      const n = wordsOf(p.name).map(w => loose(w.key)), shared = real.filter(k => n.includes(loose(k))).length;
      if (n.every(k => b.some(x => loose(x) === k))) p.name = capital(p.brand);
      else if (shared * 2 < real.length) { // "Strawberry Matcha Latte" in the brand box and "Kenco" in the name's
        if (n.length > 2 || wordsOf(p.name).some(w => (words.get(w.key) ?? 0) >= 25) || !/\p{L}{3}/u.test(p.name)) continue;
        const other = p.name; p.name = capital(p.brand); p.brand = capital(other); out.push([was, p]); continue;
      }
      p.brand = null;
    }
    out.push([was, p]);
  }
  return out;
}

/**
 * Products whose name is only a brand. Fine for "Marmite", but "Nestlé" could be anything. Named after what the volunteer said it was,
 * or its category, if either is there. Returns the ones that are still a mystery.
 */
export function nameless(products, english) {
  const count = tally(products.map(p => p.brand)), kcals = new Map(), known = new Map(), out = [], named = [];
  for (const [b, n] of count) if (n >= 20) known.set(joined(b), b);
  const only = p => { const k = joined(p.name); return !k ? null : p.brand && k === joined(p.brand) ? p.brand : known.get(k) ?? null; };
  for (const p of products) if (p.brand && !only(p)) { if (!kcals.has(p.brand)) kcals.set(p.brand, []); kcals.get(p.brand).push(p.kcal); }
  for (const a of kcals.values()) a.sort((x, y) => x - y);
  const range = b => { const a = kcals.get(b); return a?.length >= 15 ? [a[Math.floor(a.length * 0.05)], a[Math.floor(a.length * 0.95)]] : null; };
  for (const p of products) {
    let name = only(p);
    if (!name || (p.brand && joined(name) !== joined(p.brand) && !isOwner(name))) continue; // "Twix" by Mars says what it is
    if (p.brand && isOwner(name) && !isOwner(p.brand) && joined(name) !== joined(p.brand)) { const b = p.brand; named.push([`${p.name} | ${b}`, p]); p.maker = name; p.name = b; p.brand = name; name = b; } // "Nestlé" by KitKat is a KitKat
    const r = range(name), wide = isOwner(name) || VAGUE.has(brandKey(name));
    // One kind of thing, unless its calories say it can't be.
    if (!wide && !(r && (p.kcal < r[0] * 0.5 - 40 || p.kcal > r[1] * 1.6 + 40))) continue;
    const said = [p.generic, wide && english && !/:/.test(p.category ?? '') ? p.category : ''].map(t => tidyName((t ?? '').trim(), null, english).name).find(t => letters(t).length >= 4 && t.length <= 60 && !known.has(joined(t)) && joined(t) !== joined(p.brand ?? name));
    if (said) { named.push([`${p.name} | ${p.brand}`, p]); p.name = capital(said); p.brand ??= name; } else out.push(p);
  }
  return { out, named };
}

/** "Mizzarella" as "Mozzarella": words that hardly any product in the world has, one letter away from a very common one. */
export function fixWords(products, world) {
  const words = wordCounts(products), brands = new Set(products.flatMap(p => (p.brand ? wordsOf(p.brand).map(w => w.key) : []))), spelt = new Map(), fixed = new Map(), common = new Set([...words].filter(([w, n]) => n >= 150 && w.length >= 6).map(x => x[0]));
  for (const p of products) for (const m of p.name.matchAll(/[\p{L}]+/gu)) { const k = plainKey(m[0]); if (common.has(k)) { const s = spelt.get(k) ?? new Map(); s.set(m[0], (s.get(m[0]) ?? 0) + 1); spelt.set(k, s); } }
  const best = k => [...(spelt.get(k) ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0], near = nearby(common);
  for (const p of products) p.name = p.name.replace(/(?<![\p{L}\p{N}'’&-])[\p{L}]{6,}(?![\p{L}\p{N}'’&-])/gu, word => {
    const k = plainKey(word);
    if (p.brand && !p.brand.includes(' ') && differ(k, plainKey(p.brand)) === 1 && k.length >= 7 && (world.words.get(k) ?? 0) <= 4) return p.brand; // "Garnation" by Carnation
    if (word !== word.normalize('NFD') || /[^a-z]/.test(k) || (words.get(k) ?? 0) > 3 || (world.words.get(k) ?? 0) > 5 || brands.has(k)) return word;
    const c = near(k).filter(w => w[0] === k[0] && loose(w) !== loose(k)), to = c.length === 1 && best(c[0]);
    if (!to) return word;
    fixed.set(word, to); return to;
  });
  return fixed;
}

/**
 * Everything, in order. `world` holds how often each brand and each word is used across every country.
 * Products are changed in place. `out` in the result lists the ones to leave out.
 */
export function repair(products, world, english) {
  const log = { brands: fixBrandSpelling(products, world), noise: [], jumble: [] }, jumble = new Set();
  for (const p of products) {
    const n = dropNoise(p.name);
    if (isJumble(p.raw ?? p.name, n, world, english)) { log.jumble.push(p); jumble.add(p); continue; }
    // What's left after a price or a date is only worth keeping if it still reads like a food.
    const cut = n !== p.name && /[\p{L}\p{N}]/u.test(p.name.replace(n, '')), left = wordsOf(n).map(w => w.key), own = p.brand ? wordsOf(p.brand).map(w => w.key) : [];
    if (cut && (/\d/.test(n) || left.filter(k => !own.includes(k)).length < 2 || left.some(k => (world.words.get(k) ?? 0) <= 2))) { log.jumble.push(p); jumble.add(p); continue; }
    if (n !== p.name) { log.noise.push([p.name, p]); p.name = letters(n).length >= 3 ? n : p.brand ?? n; }
  }
  const good = products.filter(p => !jumble.has(p));
  log.food = foodAsBrand(good, world);
  log.makers = moveMakers(good);
  splitBrands(good);
  log.makers.push(...moveMakers(good)); // "Aero Nestlé Peppermint Bubbles" only now starts with Nestlé
  if (log.makers.length) splitBrands(good);
  log.words = english ? fixWords(good, world) : new Map();
  const { out, named } = nameless(good, english);
  for (const p of good) { if (p.maker && p.brand && joined(p.name) === joined(p.brand)) p.brand = p.maker; if (p.maker === p.brand) p.maker = null; } // "Crunch" by Nestlé, not by Crunch
  // "Honey" by Cheerios says too little.
  for (const p of good) if (p.brand && !isOwner(p.brand) && wordsOf(p.name).every(w => LITTLE.has(w.key)) && plainKey(p.raw ?? '').replace(/ /g, '').includes(joined(p.brand))) p.name = `${p.brand} ${p.name}`;
  return { ...log, named, out: [...log.jumble, ...out], bare: out };
}
