// Run: npm run check:worker-entry. Offline unit checks for Phase 1 worker-first entry translations & language helpers.
import assert from "node:assert/strict";
import { ENTRY_COPY, ENTRY_LANGS, resolveEntryLang, type EntryActionId, type OccupationId } from "../src/features/worker-entry/translations";
import { isPublicPath } from "../src/lib/cloud";

const ACTIONS: EntryActionId[] = ["skill", "work", "job", "vox"];
const TRADES: OccupationId[] = ["mechanic", "electrician", "plumber", "carpenter", "welder", "painter", "driver", "tailor"];

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ok  ${name}`);
}

test("ENTRY_LANGS covers English, Telugu, and Hindi", () => {
  assert.deepEqual(ENTRY_LANGS.map((l) => l.code), ["en", "te", "hi"]);
});

test("resolveEntryLang defaults safely to en", () => {
  assert.equal(resolveEntryLang(undefined), "en");
  assert.equal(resolveEntryLang("fr"), "en");
  assert.equal(resolveEntryLang("te"), "te");
  assert.equal(resolveEntryLang("hi"), "hi");
});

test("all 3 languages define all 4 entry actions and 8 trades", () => {
  for (const lang of ["en", "te", "hi"] as const) {
    const copy = ENTRY_COPY[lang];
    assert.ok(copy.principle.trim().length > 0, `${lang} principle`);
    assert.ok(copy.voxHelpBtn.trim().length > 0, `${lang} voxHelpBtn`);
    for (const a of ACTIONS) {
      assert.ok(copy.actions[a].title.trim().length > 0, `${lang}.${a}.title`);
      assert.ok(copy.actions[a].hint.trim().length > 0, `${lang}.${a}.hint`);
    }
    for (const tr of TRADES) {
      assert.ok(copy.trades[tr].trim().length > 0, `${lang}.trades.${tr}`);
    }
  }
});

test("public paths remain intact for worker-first entry and auth", () => {
  assert.equal(isPublicPath("/"), true);
  assert.equal(isPublicPath("/login"), true);
  assert.equal(isPublicPath("/register"), true);
  assert.equal(isPublicPath("/worker"), false);
  assert.equal(isPublicPath("/dashboard"), false);
});

console.log(`check-worker-entry: ${passed} passed`);
