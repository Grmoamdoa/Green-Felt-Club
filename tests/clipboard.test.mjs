import assert from "node:assert/strict";
import test from "node:test";
import { copyText } from "../app/clipboard.ts";

test("copyText falls back synchronously when the async Clipboard API is unavailable", async () => {
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const calls = [];
  const textarea = {
    value: "",
    style: {},
    setAttribute(name, value) { calls.push(["attribute", name, value]); },
    select() { calls.push(["select"]); },
    setSelectionRange(start, end) { calls.push(["range", start, end]); },
    remove() { calls.push(["remove"]); },
  };

  try {
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: {} });
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: {
        body: { appendChild(element) { calls.push(["append", element]); } },
        createElement(tag) { calls.push(["create", tag]); return textarea; },
        execCommand(command) { calls.push(["command", command]); return true; },
      },
    });

    assert.equal(await copyText("LAN join link"), true);
    assert.equal(textarea.value, "LAN join link");
    assert.deepEqual(calls.map((call) => call[0]), ["create", "attribute", "append", "select", "range", "command", "remove"]);
    assert.deepEqual(calls.find((call) => call[0] === "command"), ["command", "copy"]);
  } finally {
    if (originalNavigator) Object.defineProperty(globalThis, "navigator", originalNavigator);
    else delete globalThis.navigator;
    if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument);
    else delete globalThis.document;
  }
});
