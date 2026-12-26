/** Só arrastos do próprio Foundry interessam; arquivos do computador e texto comum seguem o caminho normal. */
function draggedDocument(event) {
  try {
    const data = JSON.parse(event.dataTransfer.getData("text/plain"));
    return typeof data?.type === "string" ? data : null;
  } catch { return null; }
}

/**
 * Aceita documentos de um tipo soltos sobre os elementos do seletor, vindos da barra lateral ou de um compêndio.
 * @param {(document: Document, target: HTMLElement, dropped: Element) => void} onDrop
 */
export function acceptDocuments(root, selector, type, wrongType, onDrop) {
  // Só mexe nos próprios alvos: há um ouvinte no editor e outro na página inteira.
  const mark = target => root.querySelectorAll(".fh-drop").forEach(e => e !== target && e.matches(selector) && e.classList.remove("fh-drop"));
  root.addEventListener("dragover", event => {
    const target = event.target.closest?.(selector) ?? null;
    mark(target);
    if (!target || !event.dataTransfer.types.includes("text/plain")) return;
    event.preventDefault();
    target.classList.add("fh-drop");
  });
  root.addEventListener("dragleave", event => { if (!root.contains(event.relatedTarget)) mark(null); });
  root.addEventListener("drop", async event => {
    const target = event.target.closest?.(selector);
    mark(null);
    const data = target && draggedDocument(event);
    if (!data) return;
    event.preventDefault();
    event.stopPropagation();
    if (data.type !== type) return void ui.notifications.warn(wrongType);
    const document = await fromUuid(data.uuid).catch(() => null);
    if (document) onDrop(document, target, event.target);
    else ui.notifications.warn("Não consegui ler o que foi solto.");
  });
}

export const acceptTables = (root, selector, onDrop) =>
  acceptDocuments(root, selector, "RollTable", "Solte aqui uma tabela (Rollable Table).", onDrop);
