// Runs before the page is drawn, so the chosen theme never flashes.
try { const t = localStorage.getItem("fyr.theme"); if (t === "light" || t === "dark") document.documentElement.dataset.theme = t } catch { }
document.documentElement.classList.add("js");
