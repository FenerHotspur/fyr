// One work as a framed card. The generator and the browser use the same function.
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const state = (e, t) => `<span class="state"><i class="dot ${esc(e.s)}"></i>${[t["s." + e.s], ...e.p.map(p => t["p." + p])].map(esc).join(", ")}</span>`;
export const card = (e, t, root, lang, cls = "", eager = false) => `<li class="card ${cls}"><a href="${root}${lang}app/${e.i}/"><span class="art"><img src="${root}media/${e.i}/art.svg" alt="" width="1536" height="1536"${eager ? "" : ' loading="lazy"'}></span><strong>${esc(e.n)}</strong><span class="line">${esc(e.g)}</span>${state(e, t)}</a></li>`;
