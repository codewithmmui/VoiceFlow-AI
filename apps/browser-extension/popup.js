import { focusedField } from "./insert.js";

const status = document.querySelector("#status");
const insert = document.querySelector("#insert");
const content = document.querySelector("#text");
const workspace = document.querySelector("#origin");
const key = crypto.randomUUID();
let activeTab;

function validateOrigin(value) {
  const url = new URL(value);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
      url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("Enter an HTTPS workspace origin or a localhost URL.");
  }
  return url.origin;
}

async function invoke(command, text = "") {
  if (!activeTab?.id) return "unsupported";
  const result = await chrome.scripting.executeScript({
    target: { tabId: activeTab.id }, func: focusedField, args: [command, key, text],
  });
  return result[0]?.result || "unsupported";
}

async function prepare() {
  try {
    const { origin = "http://localhost:3000" } = await chrome.storage.local.get("origin");
    workspace.value = origin;
    [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const result = await invoke("remember");
    insert.disabled = result !== "ready";
    status.textContent = result === "ready" ? "Ready to insert into the focused field."
      : result === "sensitive" ? "Insertion is disabled in sensitive fields."
      : "Focus a supported text field, then reopen this extension.";
  } catch {
    status.textContent = "This browser page does not allow text insertion.";
  }
}

document.querySelector("#studio").addEventListener("click", async () => {
  try { await chrome.tabs.create({ url: `${validateOrigin(workspace.value)}/studio` }); }
  catch (error) { status.textContent = error.message; }
});

document.querySelector("#settings-form").addEventListener("submit", async event => {
  event.preventDefault();
  try {
    const origin = validateOrigin(workspace.value);
    await chrome.storage.local.set({ origin });
    status.textContent = "Workspace URL saved.";
  } catch (error) { status.textContent = error.message; }
});

document.querySelector("#insert-form").addEventListener("submit", async event => {
  event.preventDefault();
  insert.disabled = true;
  try {
    const result = await invoke("insert", content.value);
    if (result === "inserted") {
      content.value = "";
      status.textContent = "Transcript inserted.";
    } else {
      status.textContent = result === "too-long" ? "This field cannot hold the full transcript."
        : result === "editor" ? "This editor rejected the edit. Paste the text manually."
        : "The target changed or became unsupported. Focus it and reopen the extension.";
    }
  } catch { status.textContent = "The field cannot be reached. Reopen the extension on the original page."; }
});

void prepare();
