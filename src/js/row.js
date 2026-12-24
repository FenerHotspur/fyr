// One list row. The generator and the browser use the same function, so both give the same HTML.
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export function row(e, t, root, lang) {
  const url = `${root}${lang}app/${e.i}/`;
  return `<li class="row"><a class="row-main" href="${url}"><img class="icon" src="${root}${e.ic}" alt="" width="64" height="64" loading="lazy"><span class="row-text"><strong>${esc(e.n)}</strong><span>${esc(e.g)}</span><small>${e.s === "stable" ? "" : `<em class="stage stage-${e.s}">${esc(t["s." + e.s])}</em> `}${e.p.map(p => esc(t["p." + p])).join(", ")}</small></span></a>${e.pl ? `<a class="btn btn-small" href="${root}${lang}play/${e.i}/" aria-label="${esc(t.play)}: ${esc(e.n)}">${esc(t.play)}</a>` : ""}</li>`;
}
