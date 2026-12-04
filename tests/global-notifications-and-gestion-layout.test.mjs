import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [toast, gestion, css, notifications, studio, ventes, downloads, product, documentEditor, templates, resetPassword] = await Promise.all([
  readFile(new URL("../app/generated-file-toast.tsx", import.meta.url), "utf8"),
  readFile(new URL("../app/gestion/page.tsx", import.meta.url), "utf8"),
  readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  readFile(new URL("../lib/notifications.ts", import.meta.url), "utf8"),
  readFile(new URL("../app/studio/page.tsx", import.meta.url), "utf8"),
  readFile(new URL("../app/ventes/page.tsx", import.meta.url), "utf8"),
  readFile(new URL("../app/telechargements/page.tsx", import.meta.url), "utf8"),
  readFile(new URL("../app/gestion/produits/[id]/page.tsx", import.meta.url), "utf8"),
  readFile(new URL("../app/documents/[id]/page.tsx", import.meta.url), "utf8"),
  readFile(new URL("../app/modeles/page.tsx", import.meta.url), "utf8"),
  readFile(new URL("../app/auth/reset-password/page.tsx", import.meta.url), "utf8")
]);

test("the root notification component handles the shared event and file-ready event", () => {
  assert.match(toast, /addEventListener\("myteck:notify"/);
  assert.match(toast, /addEventListener\("myteck:file-ready"/);
  assert.match(toast, /removeEventListener\("myteck:notify"/);
  assert.match(toast, /removeEventListener\("myteck:file-ready"/);
});

test("file downloads are only offered for file notifications", () => {
  assert.match(toast, /item\.kind === "file" && <button/);
  assert.match(toast, /window\.dispatchEvent\(new CustomEvent\("myteck:notify"/);
  assert.doesNotMatch(toast, /window\.alert\(/);
});

test("management feedback is dispatched directly for every action, including repeated messages", () => {
  assert.match(gestion, /const setMessage = \(message: string\) =>/);
  assert.match(gestion, /new CustomEvent\("myteck:notify"/);
  assert.doesNotMatch(gestion, /\[message,setMessage\]=useState/);
  assert.doesNotMatch(gestion, /className="studio-message"/);
});

test("date fields use shrinkable grid tracks and never exceed their form width", () => {
  assert.match(css, /\.cv-fields\{[^}]*repeat\(2,minmax\(0,1fr\)\)[^}]*min-width:0/);
  assert.match(css, /\.cv-fields input\[type="date"\]\{[^}]*min-width:0[^}]*max-width:100%/);
  assert.match(css, /@media\(max-width:640px\)\{\.cv-fields\{grid-template-columns:minmax\(0,1fr\)\}/);
});

test("all application modules use the shared notification dispatcher without duplicate local banners", () => {
  for (const source of [gestion, studio, ventes, downloads, product, documentEditor, templates, resetPassword]) {
    assert.match(source, /notifyUser/);
  }
  assert.doesNotMatch(studio, /className="studio-message"/);
  assert.doesNotMatch(ventes, /className="studio-message"/);
  assert.doesNotMatch(downloads, /className="studio-message"/);
  assert.doesNotMatch(product, /className="studio-notice"/);
  assert.doesNotMatch(studio, /window\.alert\(/);
});

test("the shared dispatcher classifies errors and emits a single typed event", () => {
  assert.match(notifications, /new CustomEvent\("myteck:notify"/);
  assert.match(notifications, /inferNotificationKind/);
  assert.match(notifications, /"error"/);
  assert.match(notifications, /"success"/);
});

test("document, template and password-reset pages do not render duplicate local notification banners", () => {
  assert.doesNotMatch(documentEditor, /className="editor-message"/);
  assert.doesNotMatch(documentEditor, /className="saved-label"/);
  assert.doesNotMatch(templates, /className="studio-message"/);
  assert.doesNotMatch(resetPassword, /role="status"/);
});
