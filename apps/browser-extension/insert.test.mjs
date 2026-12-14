import assert from "node:assert/strict";
import test from "node:test";
import { focusedField } from "./insert.js";

class Input {
  constructor(type = "text") {
    this.type = type;
    this.isConnected = true;
    this.value = "Hello";
    this.selectionStart = 5;
    this.selectionEnd = 5;
    this.maxLength = -1;
    this.events = [];
  }
  closest() { return null; }
  getAttribute(name) { return name === "type" ? this.type : null; }
  dispatchEvent(event) { this.events.push(event.type); return true; }
  setRangeText(text, start, end) {
    this.value = this.value.slice(0, start) + text + this.value.slice(end);
  }
}

globalThis.HTMLInputElement = Input;
globalThis.HTMLTextAreaElement = class {};
globalThis.HTMLElement = class {};
globalThis.document = {};
globalThis.window = { getSelection: () => null };
globalThis.InputEvent = class { constructor(type) { this.type = type; } };

test("an explicit action inserts text without keyboard or submit events", () => {
  document.activeElement = new Input();
  assert.equal(focusedField("remember", "entry"), "ready");
  assert.equal(focusedField("insert", "entry", "\n world"), "inserted");
  assert.equal(document.activeElement.value, "Hello  world");
  assert.deepEqual(document.activeElement.events, ["beforeinput", "input"]);
});

test("secure and changed fields do not receive text", () => {
  document.activeElement = new Input("password");
  assert.equal(focusedField("remember", "entry"), "sensitive");
  document.activeElement = new Input();
  assert.equal(focusedField("remember", "entry"), "ready");
  document.activeElement = new Input();
  assert.equal(focusedField("insert", "entry", "private"), "changed");
  assert.equal(document.activeElement.value, "Hello");
});
