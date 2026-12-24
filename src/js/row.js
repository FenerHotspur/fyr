// One list row. The generator and the browser use the same function, so both give the same HTML.
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export function row(e, t, root, lang) {
  const url = `${root}${lang}app/${e.i}/`;
  return `<li class="row"><a class="row-main" href="${url}"><img class="icon" src="${root}${e.ic}" alt="" width="72" height="72" loading="lazy"><span class="row-text"><strong>${esc(e.n)}</strong><span>${esc(e.g)}</span>${e.s === "stable" ? "" : `<small class="stage">${esc(t["s." + e.s])}</small>`}</span></a></li>`;
}
