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

test("the root notification component handles shared notices and generated files", () => {
  assert.match(toast, /addEventListener\("myteck:notify"/);
  assert.match(toast, /addEventListener\("myteck:file-ready"/);
  assert.match(toast, /removeEventListener\("myteck:notify"/);
  assert.match(toast, /removeEventListener\("myteck:file-ready"/);
  assert.match(toast, /role=\{item\.kind === "error" \? "alert" : "status"\}/);
});

test("only file notifications expose a download action and download errors reuse the shared toast", () => {
  assert.match(toast, /item\.kind === "file" && <button/);
  assert.match(toast, /notifyUser\(/);
  assert.doesNotMatch(toast, /window\.alert\(/);
});

test("management dispatches each message directly, including identical consecutive messages", () => {
  assert.match(gestion, /notifyUser\(message/);
  assert.doesNotMatch(gestion, /\[message,setMessage\]=useState/);
  assert.doesNotMatch(gestion, /className="studio-message"/);
});

test("date inputs are shrinkable and constrained to the responsive form width", () => {
  assert.match(css, /\.cv-fields\{[^}]*repeat\(2,minmax\(0,1fr\)\)[^}]*min-width:0/);
  assert.match(css, /\.cv-fields input\[type="date"\]\{[^}]*min-width:0[^}]*max-width:100%/);
  assert.match(css, /@media\(max-width:640px\)\{\.cv-fields\{grid-template-columns:minmax\(0,1fr\)\}/);
});

test("all interactive application modules use the same notification dispatcher", () => {
  for (const source of [gestion, studio, ventes, downloads, product, documentEditor, templates, resetPassword]) {
    assert.match(source, /notifyUser/);
  }
  for (const source of [studio, ventes, downloads, templates]) {
    assert.doesNotMatch(source, /className="studio-message"/);
  }
  assert.doesNotMatch(product, /className="studio-notice"/);
  assert.doesNotMatch(documentEditor, /className="editor-message"|className="saved-label"/);
  assert.doesNotMatch(studio, /window\.alert\(/);
  assert.doesNotMatch(documentEditor, /window\.alert\(/);
});

test("the notification dispatcher emits one typed event and distinguishes errors", () => {
  assert.match(notifications, /new CustomEvent\("myteck:notify"/);
  assert.match(notifications, /inferNotificationKind/);
  assert.match(notifications, /"error"/);
  assert.match(notifications, /"success"/);
  assert.match(notifications, /ne correspondent pas/);
  assert.match(notifications, /doit contenir/);
});

test("password recovery no longer renders a competing inline notification", () => {
  assert.doesNotMatch(resetPassword, /\{message&&/);
});


test("Gestion mobile header stays inside its own responsive row", () => {
  assert.match(gestion, /className="studio-header gestion-header"/);
  assert.match(gestion, /className="gestion-header-start"/);
  assert.match(gestion, /className="gestion-menu-trigger"/);
  assert.match(css, /\.gestion-header\{[^}]*gap:/);
  assert.match(css, /@media\(max-width:700px\)\{[\s\S]*?\.gestion-header\{height:auto/);
  assert.match(css, /\.gestion-header-start\{display:flex/);
});

test("Gestion tabs preserve the original horizontal scrolling behavior on mobile", () => {
  assert.match(css, /body:has\(\.gestion-header\) \.studio-tabs\{[\s\S]*?display:flex;[\s\S]*?flex-wrap:nowrap;[\s\S]*?overflow-x:auto/);
  assert.match(css, /body:has\(\.gestion-header\) \.studio-tabs button\{[\s\S]*?flex:0 0 auto;[\s\S]*?white-space:nowrap/);
});

test("the PWA install action no longer overlays Gestion form fields on mobile", () => {
  assert.match(css, /body:has\(\.gestion-header\) \.pwa-install\{position:static/);
  assert.match(css, /body:has\(\.gestion-header\) \.pwa-state/);
});


test("Gestion navigation keeps shared sales and downloads inside an exclusive left drawer", () => {
  assert.match(gestion, /gestion-menu-trigger/);
  assert.match(gestion, /gestionMenuOpen&&<div className="gestion-drawer-layer"/);
  assert.match(gestion, /id="gestion-side-menu"/);
  assert.match(gestion, /href="\/ventes" onClick=\{\(\)=>setGestionMenuOpen\(false\)\}/);
  assert.match(gestion, /href="\/telechargements" onClick=\{\(\)=>setGestionMenuOpen\(false\)\}/);
  assert.doesNotMatch(gestion, /gestion-header-nav/);
  assert.match(css, /\.gestion-drawer\{[^}]*inset:0 auto 0 0/);
  assert.match(css, /@keyframes gestionDrawerIn\{from\{transform:translateX\(-100%\)\}/);
  assert.match(css, /\.gestion-drawer-layer\{position:fixed/);
  assert.match(gestion, /document\.body\.style\.overflow="hidden"/);
  assert.match(gestion, /event\.key!=="Tab"/);
  assert.match(gestion, /previousFocus\?\.focus\(\)/);
  assert.doesNotMatch(ventes, /gestion-drawer/);
  assert.doesNotMatch(downloads, /gestion-drawer/);
});


test("Studio intelligent tools stay in a horizontal scrolling row with content underneath", () => {
  assert.match(studio, /<nav className="studio-tabs studio-tools-nav" aria-label="Outils intelligents">/);
  assert.ok(studio.indexOf('<nav className="studio-tabs studio-tools-nav"') < studio.indexOf('{tab==="ai"'));
  assert.doesNotMatch(studio, /studio-tools-sidebar|studio-layout|studio-workspace/);
  for (const label of ["Assistant IA", "Traduction", "OCR", "Créateur de CV", "Retouche d’image"]) {
    assert.ok(studio.includes(label), "missing horizontal tool: " + label);
  }
  assert.match(css, /\.studio-page \.studio-tabs\{[\s\S]*?display:flex;[\s\S]*?flex-wrap:nowrap;[\s\S]*?overflow-x:auto/);
  assert.match(css, /\.studio-page \.studio-tabs button\{[\s\S]*?flex:0 0 auto;[\s\S]*?white-space:nowrap/);
});

test("global notification sounds cover database inserts outside the dashboard and unlock on touch", () => {
  assert.match(toast, /table: "notifications"/);
  assert.match(toast, /event: "INSERT"/);
  assert.match(toast, /playNotificationSound\(\)/);
  assert.match(toast, /addEventListener\("touchstart", unlockAudio/);
  assert.match(toast, /removeNotificationChannel\?\.\(\)/);
});
