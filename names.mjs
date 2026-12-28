/** Tidies names, brands and pack sizes, which volunteers type in every way imaginable. Nothing here changes a nutrient. */

const ENGLISH = new Set(['united-kingdom', 'ireland', 'united-states', 'canada', 'australia', 'new-zealand', 'south-africa', 'india', 'singapore', 'malta', 'jamaica', 'trinidad-and-tobago', 'kenya', 'nigeria', 'ghana', 'hong-kong', 'jersey', 'guernsey', 'isle-of-man', 'gibraltar']);
const SMALL = new Set('a an and as at by de del des di du en et for from in la le les of on or per the to und von with'.split(' '));
const INITIALS = new Set('BBQ BLT UK USA US IPA XL XXL GF DIY TV XO KTC UHT NYC LA PB MSC AOP PDO DOP IGP BIO ABC'.split(' '));
const UNIT = '(?:kg|kgs|g|gr|gm|gms|grams?|ml|cl|l|ltr|litres?|liters?|oz|lbs?)';
const WEIGHT = `\\d+(?:[.,]\\d+)?\\s?${UNIT}`;
const AT_END = new RegExp(`[\\s,(\\-–]+((?:\\d+\\s?(?:x|×|pk|pack)\\s*\\(?)?${WEIGHT}(?:\\s?[ex℮])?)\\)?\\.?$`, 'i');
const SPELL = { kgs: 'kg', gr: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g', ltr: 'l', litre: 'l', litres: 'l', liter: 'l', liters: 'l', lbs: 'lb' };

const letters = s => s.replace(/[^\p{L}]/gu, '');
const isUpper = s => letters(s).length > 0 && s === s.toUpperCase() && s !== s.toLowerCase();
const isLower = s => letters(s).length > 0 && s === s.toLowerCase() && s !== s.toUpperCase();
const capital = w => w.replace(/\p{L}/u, c => c.toUpperCase());

/** "800G" and "1.5Ltr" as "800 g" and "1.5 l". Wording such as "jar" or "6 x" is kept. */
export function tidySize(size) {
  if (!size) return null;
  const s = size.replace(new RegExp(`(\\d)\\s?(${UNIT})(?![\\p{L}])`, 'giu'), (_, d, u) => { const l = u.toLowerCase(); return `${d} ${SPELL[l] ?? l}`; })
    .replace(/(\d)\.0+(?=\s|$)/g, '$1').replace(/\s?[℮]|(?<=\d (?:g|kg|ml|cl|l)) ?e$/g, '').replace(/\s*[x×]\s*(?=\d)/gi, ' x ').replace(/\s+/g, ' ').trim();
  return s || null;
}

/** "WARBURTONS TOASTIE LOAF 800G" as { name: "Warburtons Toastie Loaf", size: "800 g" }. In English-speaking countries every name gets capitals. */
export function tidyName(name, size, english) {
  let n = name.replace(/[®™©]/g, '').replace(/[‘’`´]/g, '\'').replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').trim();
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

const plainKey = b => b.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['‘’`´.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** The same for every spelling of a brand: "By Sainsbury's", "SAINSBURYS". */
export const brandKey = b => { const k = plainKey(b); return k.replace(/^(by|the) (?=\S)/, '').replace(/( (ltd|limited|plc|inc|llc|gmbh|uk))+$/, '') || k; };
const UK_SHOPS = [
  [/^(m and s|mands|marks and spencers?|marks spencers?|marks)( foods?| foodhall)?$/, 'M&S'], [/^(m and s|marks and spencers?) (.+)$/, 'M&S $2'],
  [/^(co ?op|co ?operative|coop)( foods?)?$/, 'Co-op'], [/^(?:co ?op|co ?operative) (.+)$/, 'Co-op $1'], [/^sainsburys?$/, 'Sainsbury\'s'], [/^sainsburys? (.+)$/, 'Sainsbury\'s $1'],
];
/** One spelling for each brand in a country: the most common one that isn't all capitals or all small letters. */
export function brandNames(counts, region) {
  const groups = new Map();
  for (const [brand, count] of counts) { const k = brandKey(brand); if (k) (groups.get(k) ?? groups.set(k, []).get(k)).push([brand, count]); }
  const out = new Map();
  for (const [k, list] of groups) {
    list.sort((a, b) => b[1] - a[1]);
    const total = list.reduce((t, x) => t + x[1], 0), mixed = list.find(([b, c]) => !isLower(b) && (!isUpper(b) || letters(b).length <= 3) && c >= total * 0.05);
    let best = mixed ? mixed[0] : isUpper(list[0][0]) && letters(list[0][0]).length <= 4 ? list[0][0] : list[0][0].toLowerCase().replace(/(^|[\s\-/(])(\p{L})/gu, (_, gap, c) => gap + c.toUpperCase());
    best = best.replace(/[‘’`´]/g, '\'').replace(/\s+(ltd|limited|plc)\.?$/i, '').replace(/^by (?=\S)/i, '').trim();
    if (region === 'united-kingdom' || region === 'ireland') for (const [from, to] of UK_SHOPS) if (from.test(k)) { best = k.replace(from, to).replace(/(?<=\s)\p{L}+/gu, w => (SMALL.has(w) ? w : capital(w))); break; }
    for (const [b] of list) out.set(b, best);
  }
  return out;
}
export const isEnglish = region => ENGLISH.has(region);
