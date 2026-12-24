// Search used by the browser and by the tests. No dependencies.
const EXTRA = { ı: "i", ø: "o", æ: "ae", å: "a", ß: "ss", đ: "d", ł: "l" };
export const fold = s => String(s).toLowerCase().replace(/i̇/g, "i").replace(/[ıøæåßđł]/g, c => EXTRA[c]).normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const near = (a, b) => { // true when one insertion, deletion, swap or replacement apart
  if (Math.abs(a.length - b.length) > 1 || a === b) return a === b;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
};

export function prepare(index) {
  return index.map(e => {
    const name = fold(e.n), words = name.split(/[^a-z0-9]+/).filter(Boolean);
    return { e, name, words, tags: fold(e.k).split(/[^a-z0-9]+/).filter(Boolean), text: fold(e.g) };
  });
}

function score(d, q) {
  if (d.name.startsWith(q)) return 100 - Math.min(20, d.name.length - q.length);
  if (d.words.some(w => w.startsWith(q))) return 60;
  if (d.tags.some(w => w.startsWith(q))) return 30;
  if (q.length > 2 && d.name.includes(q)) return 25;
  if (q.length > 2 && d.text.includes(q)) return 12;
  if (q.length > 3 && (d.words.some(w => near(w, q) || near(w.slice(0, q.length), q)))) return 8;
  if (q.length > 4 && d.tags.some(w => near(w, q))) return 4;
  return 0;
}

export function search(docs, query) {
  const parts = fold(query).split(/[^a-z0-9]+/).filter(Boolean);
  if (!parts.length) return docs.map(d => d.e);
  const out = [];
  for (const d of docs) {
    let sum = 0;
    for (const p of parts) { const s = score(d, p); if (!s) { sum = 0; break } sum += s }
    if (sum) out.push([sum, d]);
  }
  return out.sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name)).map(x => x[1].e);
}

const late = (a, b) => (a.s === "preparing") - (b.s === "preparing"); // titles without a release come last
export const SORT = {
  updated: (a, b) => late(a, b) || b.u.localeCompare(a.u) || a.n.localeCompare(b.n),
  released: (a, b) => late(a, b) || (b.r || "").localeCompare(a.r || "") || a.n.localeCompare(b.n),
  name: (a, b) => a.n.localeCompare(b.n)
};

export function filter(list, f) {
  return list.filter(e => (!f.type || e.t === f.type) && (!f.category || e.c.includes(f.category)) && (!f.platform || e.p.includes(f.platform)) && (!f.status || e.s === f.status) && (!f.price || e.f === f.price));
}
