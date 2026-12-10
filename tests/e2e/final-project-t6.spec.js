// Final Project Task 6 conflict note: learner paths through the real page (Correction round 2).
// Renamed example rows, the reported note, reload, backup restore, an answer saved before the
// noteRule tag (stays complete until edited), and a new learner using the earlier weak wording.
const { test, expect } = require("@playwright/test");
const { FP_STEPS } = require("./final-project-solution");
const NOTE = "Note to the owner: which two tasks compete, why, and which should come first?";
const CH = "prioritize if both replies arrive at the same time: Schedule customer walk-through or Prepare price comparison for supplier call? The note asks the owner to decide.";
const panel = (p) => p.locator(".step-panel.active");
async function look(page, label) {
  await page.waitForTimeout(900);
  const lines = (await panel(page).locator(".ga-structure li").allInnerTexts()).map((t) => t.replace(/\s+/g, " "));
  const st = await page.evaluate(() => { const s = PVAGAActivities.getStore(); const r = s.getRecord("fp-t6"); return { passed: s.requirementStatus("fp-t6").passed, tag: r && r.answer ? r.answer.noteRule : "no record", ex: r && r.answer ? r.answer.rows.filter((x) => x.example).map((x) => x.task) : [] }; });
  const next = await page.locator("#nextBtn").isEnabled();
  return { ...st, next, lines };
}
async function toTask6(page) {
  await page.goto("/final-project/"); await page.evaluate(() => localStorage.clear()); await page.goto("/final-project/");
  for (let i = 0; i < 9; i++) { const st = Number(/^Step (\d+)/.exec(await page.locator("#stepLabel").innerText())[1]); if (st >= 7) break; if (FP_STEPS[st]) await FP_STEPS[st](page); await page.locator("#nextBtn").click(); }
}
test("Task 6: Charmagne path, edit, reload, backup", async ({ page }) => {
  await toTask6(page);
  const p = panel(page);
  await p.locator(".ga-row[data-example=true]").nth(0).getByLabel(/^Task/).fill("Schedule customer walk-through");
  await p.locator(".ga-row[data-example=true]").nth(0).getByLabel(/^Due/).fill("Today 2 PM");
  await p.locator(".ga-row[data-example=true]").nth(1).getByLabel(/^Task/).fill("Prepare price comparison for supplier call");
  await p.locator(".ga-row[data-example=true]").nth(1).getByLabel(/^Due/).fill("Tomorrow 9 AM");
  await FP_STEPS[7](page).catch(() => {});
  await p.getByLabel(NOTE).fill(CH);
  let r = await look(page, "Charmagne exact note, her renamed example rows");
  expect(r.next).toBe(false); expect(r.tag).toBe(2);
  expect(r.lines.filter((l) => /Missing/.test(l))).toEqual([expect.stringMatching(/explains why they compete/)]);
  await p.getByLabel(NOTE).fill("If both replies arrive at the same time, I can only work on one at a time: Schedule customer walk-through or Prepare price comparison for supplier call? Which should come first?");
  r = await look(page, "Same note + one real reason (\"I can only work on one at a time\")");
  expect(r.next).toBe(true);
  await page.reload(); r = await look(page, "After reload");
  expect(r.next).toBe(true); expect(r.ex.length).toBe(2);
  const backup = await page.evaluate(() => PVAGAActivities.getStore().exportBackup());
  await page.evaluate(() => localStorage.clear()); await page.reload();
  const res = await page.evaluate((b) => PVAGAActivities.getStore().restoreBackup(b, { confirmed: true }), backup);
  expect(res.ok).toBe(true);
  const st = await page.evaluate(() => { const s = PVAGAActivities.getStore(); return { passed: s.requirementStatus("fp-t6").passed, tag: s.getRecord("fp-t6").answer.noteRule }; });
  expect(st.passed).toBe(true); expect(st.tag).toBe(2);
});
test("Task 6: existing completion (untagged, earlier wording) stays complete until edited", async ({ page }) => {
  await toTask6(page);
  await FP_STEPS[7](page);
  // Make the stored record look like one saved by production: no noteRule, weak earlier wording, passed.
  const WEAK = "The installation and the insurance renewal: I asked the owner to decide which goes first.";
  await page.waitForTimeout(1200);
  await page.evaluate((weak) => {
    const s = PVAGAActivities.getStore(); s.saveDraft("fp-t6:conflictnote", weak);
    const key = Object.keys(localStorage).find((k) => { try { return JSON.parse(localStorage.getItem(k)).records; } catch (e) { return false; } });
    const raw = JSON.parse(localStorage.getItem(key));
    delete raw.records["fp-t6"].answer.noteRule; raw.records["fp-t6"].answer.conflictNote = weak; raw.records["fp-t6"].status = "passed";
    raw.drafts && Object.keys(raw.drafts).forEach((k) => { if (/conflictnote/.test(k)) raw.drafts[k] = weak; });
    localStorage.setItem(key, JSON.stringify(raw));
  }, WEAK);
  await page.reload();
  let r = await look(page, "Existing completion, reloaded (production-style saved answer)");
  expect(r.passed).toBe(true); expect(r.lines.every((l) => /Present/.test(l))).toBe(true);
  const cert = await page.evaluate(() => PVAGAActivities.getStore().requirementStatus("fp-t6"));
  expect(cert.passed).toBe(true); // the certificate page uses this live re-check
  await panel(page).getByLabel(NOTE).fill(WEAK + " ");
  r = await look(page, "Same learner edits the old note (adds a space)");
  expect(r.passed).toBe(false); expect(r.tag).toBe(2);
  await panel(page).getByLabel(NOTE).fill("The installation and the insurance renewal both need the owner on Thursday 8-10 AM. Which should come first?");
  r = await look(page, "Rewrites it under the current rule");
  expect(r.passed).toBe(true);
});
test("Task 6: new learner using the earlier weak wording fails with a clear line", async ({ page }) => {
  await toTask6(page);
  await FP_STEPS[7](page);
  await panel(page).getByLabel(NOTE).fill("The installation and the insurance renewal: I asked the owner to decide which goes first.");
  const r = await look(page, "New learner, earlier weak wording");
  expect(r.passed).toBe(false); expect(r.next).toBe(false);
  expect(r.lines.find((l) => /explains why they compete/.test(l))).toMatch(/Missing/);
});
