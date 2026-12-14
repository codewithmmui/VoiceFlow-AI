// executeScript serializes this function, so keep its DOM dependencies inside it.
export function focusedField(command, key, text) {
  const field = document.activeElement;
  const slots = globalThis.__voiceflowExtensionInsertion ??= new Map();
  if (!field || !field.isConnected || field.closest("[inert],[hidden],[aria-hidden=true]")) return "unsupported";
  const marker = ["type", "autocomplete", "name", "id", "aria-label", "placeholder", "inputmode"]
    .map(attribute => field.getAttribute(attribute) || "").join(" ");
  const parents = field.labels ? Array.from(field.labels, label => label.textContent) : [];
  const sensitive = /password|passcode|one[-_ ]time|otp|credit[-_ ]?card|card[-_ ]?number|cc[-_]|security[-_ ]code|cvc|cvv|pin[-_ ]?code|secret|private[-_ ]?key|routing[-_ ]?number|social[-_ ]?security/i;
  if (sensitive.test([marker, ...parents].join(" "))) return "sensitive";
  const plain = field instanceof HTMLTextAreaElement ||
    (field instanceof HTMLInputElement && ["text", "search"].includes(field.type));
  const selection = window.getSelection();
  const editable = field instanceof HTMLElement && field.isContentEditable &&
    selection?.rangeCount === 1 && field.contains(selection.getRangeAt(0).commonAncestorContainer);
  if ((plain && (field.readOnly || field.disabled || typeof field.selectionStart !== "number")) ||
      (!plain && !editable)) return "unsupported";

  if (command === "remember") {
    slots.clear();
    slots.set(key, new WeakRef(field));
    return "ready";
  }

  const original = slots.get(key)?.deref();
  slots.delete(key);
  if (field !== original) return "changed";
  if (typeof text !== "string" || !text.trim() || text.length > 30000) return "invalid";
  const safe = field instanceof HTMLInputElement ? text.replace(/[\r\n]+/g, " ") : text;
  const input = { bubbles: true, cancelable: true, data: safe, inputType: "insertText" };
  if (!field.dispatchEvent(new InputEvent("beforeinput", input))) return "editor";
  if (document.activeElement !== field || !field.isConnected) return "changed";
  if (plain) {
    if (field.maxLength >= 0 &&
        field.value.length - (field.selectionEnd - field.selectionStart) + safe.length > field.maxLength) {
      return "too-long";
    }
    field.setRangeText(safe, field.selectionStart, field.selectionEnd, "end");
  } else {
    if (selection.rangeCount !== 1 || !field.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      return "changed";
    }
    const range = selection.getRangeAt(0);
    range.deleteContents();
    const node = document.createTextNode(safe);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
  }
  field.dispatchEvent(new InputEvent("input", { ...input, cancelable: false }));
  return "inserted";
}
