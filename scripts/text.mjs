/** Converte HTML em texto simples. Para jogadores, remove blocos secretos. */
export function plainText(html, isGM) {
  const doc = new DOMParser().parseFromString(html ?? "", "text/html");
  doc.querySelectorAll("script, style").forEach(e => e.remove());
  if (!isGM) doc.querySelectorAll("section.secret").forEach(e => e.remove());
  doc.querySelectorAll("p, li, h1, h2, h3, h4, h5, h6, br, tr, strong.name, a.content-link").forEach(e => e.after(" "));
  return doc.body.textContent.replace(/@\w+\[[^\]]*\]\{([^}]*)\}/g, "$1")
    .replace(/@\w+\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
}
