// Final Project Task 6: learner paths through the real page.
// - The two original example rows are read-only; learner rows stay editable.
// - Example rows a learner changed before the lock are kept as saved (not reset), stay editable and
//   offer "Restore the original example".
// - The conflict note (the reported note, reload, backup restore).
// - Every new or edited answer is saved with noteRule 3; unedited noteRule 2 answers keep their result,
//   certificate and dates.
// - Answers saved before the noteRule tag stay complete until edited, including via backup restore;
//   a new learner using the earlier weak wording fails.
const { test, expect } = require("@playwright/test");
const { FP_STEPS } = require("./final-project-solution");
const { KEY, build } = require("./progress-fixtures");
const NOTE = "Note to the owner: which two tasks compete, why, and which should come first?";
const CH = "prioritize if both replies arrive at the same time: Schedule customer walk-through or Prepare price comparison for supplier call? The note asks the owner to decide.";
const WEAK = "The installation and the insurance renewal: I asked the owner to decide which goes first.";
const GOOD_NOTE = "The installation and the insurance renewal both need the owner on Thursday 8-10 AM. Which should come first?";
const ORIGINAL = ["Owner attends the start of the approved kitchen installation", "Owner reviews and signs the $1,200 insurance renewal"];
const panel = (p) => p.locator(".step-panel.active");
const exRow = (page, i) => panel(page).locator('.ga-row[data-example="true"]').nth(i);

async function look(page) {
  await page.waitForTimeout(900);
  const lines = (await panel(page).locator(".ga-structure li").allInnerTexts()).map((t) => t.replace(/\s+/g, " "));
  const st = await page.evaluate(() => {
    const s = PVAGAActivities.getStore(); const r = s.getRecord("fp-t6");
    return { passed: s.requirementStatus("fp-t6").passed, tag: r && r.answer ? r.answer.noteRule : "no record",
      ex: r && r.answer ? r.answer.rows.filter((x) => x.example).map((x) => x.task) : [] };
  });
  return { ...st, next: await page.locator("#nextBtn").isEnabled(), lines };
}
async function toTask6(page) {
  await page.goto("/final-project/"); await page.evaluate(() => localStorage.clear()); await page.goto("/final-project/");
  for (let i = 0; i < 9; i++) {
    const st = Number(/^Step (\d+)/.exec(await page.locator("#stepLabel").innerText())[1]);
    if (st >= 7) break;
    if (FP_STEPS[st]) await FP_STEPS[st](page);
    await page.locator("#nextBtn").click();
  }
}
// Rows saved before the examples were locked, with the two example rows changed (as Charmagne did).
async function seedRenamedExamples(page) {
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const s = PVAGAActivities.getStore();
    const rows = JSON.parse(s.getDraft("fp-t6:rows", "[]"));
    const ex = rows.filter((r) => r.example);
    Object.assign(ex[0], { task: "Schedule customer walk-through", due: "Today 2 PM" });
    Object.assign(ex[1], { task: "Prepare price comparison for supplier call", due: "Tomorrow 9 AM" });
    s.saveDraft("fp-t6:rows", JSON.stringify(rows));
  });
  await page.reload();
}

test("Task 6: the two example rows are read-only for a new learner; learner rows stay editable", async ({ page }) => {
  await toTask6(page);
  for (const i of [0, 1]) {
    const row = exRow(page, i);
    await expect(row).toHaveAttribute("data-locked", "true");
    await expect(row.locator(".ga-example-badge")).toHaveText(/read-only/);
    for (const el of await row.locator("input, textarea").all()) await expect(el).toHaveAttribute("readonly", "");
    for (const el of await row.locator("select").all()) await expect(el).toBeDisabled();
    await expect(row.locator(".ga-restore-example")).toHaveCount(0);
    // Typing into a locked cell changes nothing
    const task = row.getByLabel(/^Task/);
    await task.click(); await page.keyboard.type("XYZ");
    await expect(task).toHaveValue(ORIGINAL[i]);
  }
  await panel(page).getByLabel(NOTE).fill(WEAK); // failing note: no restore hint for unchanged examples
  await page.waitForTimeout(900);
  await expect(panel(page).locator(".ga-restore-hint")).toBeHidden();
  await FP_STEPS[7](page); // fills three learner rows and a valid note
  const own = panel(page).locator('.ga-row:not([data-example="true"])').first();
  await expect(own.getByLabel(/^Task/)).toBeEditable();
  await own.getByLabel(/^Task/).fill("Order replacement parts today");
  let r = await look(page);
  expect(r.passed).toBe(true); expect(r.ex).toEqual(ORIGINAL); expect(r.tag).toBe(3);
  // Reload: still locked, still the originals, learner edit kept
  await page.reload();
  await expect(exRow(page, 0)).toHaveAttribute("data-locked", "true");
  await expect(panel(page).locator('.ga-row:not([data-example="true"])').first().getByLabel(/^Task/)).toHaveValue("Order replacement parts today");
  r = await look(page);
  expect(r.passed).toBe(true); expect(r.ex).toEqual(ORIGINAL);
});

test("Task 6: example rows changed before the lock are kept as saved, and can be restored", async ({ page }) => {
  await toTask6(page);
  await FP_STEPS[7](page);
  await seedRenamedExamples(page);
  // Not silently reset: the saved content is shown, the rows stay editable, a note explains
  await expect(exRow(page, 0).getByLabel(/^Task/)).toHaveValue("Schedule customer walk-through");
  await expect(exRow(page, 1).getByLabel(/^Due/)).toHaveValue("Tomorrow 9 AM");
  for (const i of [0, 1]) {
    await expect(exRow(page, i)).not.toHaveAttribute("data-locked", "true");
    await expect(exRow(page, i).getByLabel(/^Task/)).toBeEditable();
    await expect(exRow(page, i).locator(".ga-example-changed")).toContainText("Your changes are kept");
  }
  // The reported note, with her changed rows: only the explanation line is missing
  await panel(page).getByLabel(NOTE).fill(CH);
  let r = await look(page);
  expect(r.next).toBe(false); expect(r.tag).toBe(3);
  expect(r.ex).toEqual(["Schedule customer walk-through", "Prepare price comparison for supplier call"]);
  expect(r.lines.filter((l) => /Missing/.test(l))).toEqual([expect.stringMatching(/explains why they compete/)]);
  // The rejection feedback tells the learner to use the restore option
  const hint = panel(page).locator(".ga-structure .ga-restore-hint");
  await expect(hint).toBeVisible();
  await expect(hint).toContainText("Restore the original example");
  // One real reason makes it pass; the changed rows are still recognised as the examples
  await panel(page).getByLabel(NOTE).fill("If both replies arrive at the same time, I can only work on one at a time: Schedule customer walk-through or Prepare price comparison for supplier call? Which should come first?");
  r = await look(page);
  expect(r.passed).toBe(true);
  await expect(hint).toBeHidden(); // complete: no hint
  // Restoring the first example: original values, locked, saved, and the note must now match it
  const ownBefore = await panel(page).locator('.ga-row:not([data-example="true"])').evaluateAll((rows) => rows.map((x) => [...x.querySelectorAll("input,select,textarea")].map((i) => i.value)));
  const noteBefore = await panel(page).getByLabel(NOTE).inputValue();
  await exRow(page, 0).locator(".ga-restore-example").click();
  await expect(exRow(page, 0)).toHaveAttribute("data-locked", "true");
  await expect(exRow(page, 0).getByLabel(/^Task/)).toHaveValue(ORIGINAL[0]);
  await expect(exRow(page, 0).locator(".ga-example-changed")).toHaveCount(0);
  await expect(exRow(page, 1).locator(".ga-restore-example")).toHaveCount(1); // the other row is untouched
  r = await look(page);
  expect(r.ex).toEqual([ORIGINAL[0], "Prepare price comparison for supplier call"]);
  // Only the example row changed: learner rows and the note (and its saved draft) are untouched
  expect(await panel(page).locator('.ga-row:not([data-example="true"])').evaluateAll((rows) => rows.map((x) => [...x.querySelectorAll("input,select,textarea")].map((i) => i.value)))).toEqual(ownBefore);
  await expect(panel(page).getByLabel(NOTE)).toHaveValue(noteBefore);
  expect(await page.evaluate(() => PVAGAActivities.getStore().getDraft("fp-t6:conflictnote", ""))).toBe(noteBefore);
  expect(r.tag).toBe(3);
  await expect(hint).toBeVisible(); // still incomplete, one example still changed
  await exRow(page, 1).locator(".ga-restore-example").click();
  r = await look(page);
  expect(r.ex).toEqual(ORIGINAL); expect(r.passed).toBe(false); // the note is about the changed tasks
  expect(r.lines.filter((l) => /Missing/.test(l))).toEqual([expect.stringMatching(/names both example tasks/)]);
  await expect(hint).toBeHidden(); // both restored: the remaining feedback is the note itself
  await panel(page).getByLabel(NOTE).fill(GOOD_NOTE);
  r = await look(page);
  expect(r.passed).toBe(true);
  // Reload: both rows locked with the original content
  await page.reload();
  for (const i of [0, 1]) await expect(exRow(page, i)).toHaveAttribute("data-locked", "true");
  expect((await look(page)).ex).toEqual(ORIGINAL);
});

test("Task 6: backup restore keeps changed example rows and the tagged answer", async ({ page }) => {
  await toTask6(page);
  await FP_STEPS[7](page);
  await seedRenamedExamples(page);
  await panel(page).getByLabel(NOTE).fill("I can only work on one at a time: the walk-through or the supplier price comparison. Which should come first?");
  expect((await look(page)).passed).toBe(true);
  const backup = await page.evaluate(() => PVAGAActivities.getStore().exportBackup());
  await page.evaluate(() => localStorage.clear()); await page.reload();
  expect((await page.evaluate((b) => PVAGAActivities.getStore().restoreBackup(b, { confirmed: true }), backup)).ok).toBe(true);
  await page.reload();
  const r = await look(page);
  expect(r.passed).toBe(true); expect(r.tag).toBe(3);
  await expect(exRow(page, 0).getByLabel(/^Task/)).toHaveValue("Schedule customer walk-through");
  await expect(exRow(page, 0).locator(".ga-restore-example")).toHaveCount(1);
});

test("Task 6: an existing completion (untagged) stays complete until edited", async ({ page }) => {
  await toTask6(page);
  await FP_STEPS[7](page);
  await page.waitForTimeout(1200);
  await page.evaluate((weak) => {
    PVAGAActivities.getStore().saveDraft("fp-t6:conflictnote", weak);
    const key = Object.keys(localStorage).find((k) => { try { return JSON.parse(localStorage.getItem(k)).records; } catch (e) { return false; } });
    const raw = JSON.parse(localStorage.getItem(key));
    delete raw.records["fp-t6"].answer.noteRule;
    raw.records["fp-t6"].answer.conflictNote = weak; raw.records["fp-t6"].status = "passed";
    if (raw.drafts) for (const k of Object.keys(raw.drafts)) if (/conflictnote/.test(k)) raw.drafts[k] = weak;
    localStorage.setItem(key, JSON.stringify(raw));
  }, WEAK);
  await page.reload();
  let r = await look(page);
  expect(r.passed).toBe(true); expect(r.tag).toBe(undefined);
  expect(r.lines.every((l) => /Present/.test(l))).toBe(true); // the checklist matches the stored status
  await panel(page).getByLabel(NOTE).fill(WEAK + " ");
  r = await look(page);
  expect(r.passed).toBe(false); expect(r.tag).toBe(3);
  await panel(page).getByLabel(NOTE).fill(GOOD_NOTE);
  expect((await look(page)).passed).toBe(true);
});

test("Task 6: a legacy backup restores as a completion; the same wording from a new learner fails", async ({ page }) => {
  await toTask6(page);
  await FP_STEPS[7](page);
  await page.waitForTimeout(1200);
  const legacy = await page.evaluate((weak) => {
    const b = JSON.parse(PVAGAActivities.getStore().exportBackup());
    delete b.state.records["fp-t6"].answer.noteRule;
    b.state.records["fp-t6"].answer.conflictNote = weak; b.state.records["fp-t6"].status = "passed";
    if (b.state.drafts) for (const k of Object.keys(b.state.drafts)) if (/conflictnote/.test(k)) b.state.drafts[k] = weak;
    return JSON.stringify(b);
  }, WEAK);
  // A fresh browser restores the legacy backup
  await page.evaluate(() => localStorage.clear()); await page.reload();
  expect((await page.evaluate((b) => PVAGAActivities.getStore().restoreBackup(b, { confirmed: true }), legacy)).ok).toBe(true);
  await page.reload();
  let r = await look(page);
  expect(r.passed).toBe(true); expect(r.tag).toBe(undefined);
  // A new learner in a fresh browser writes the same weak wording: fails
  await toTask6(page);
  await FP_STEPS[7](page);
  await panel(page).getByLabel(NOTE).fill(WEAK);
  r = await look(page);
  expect(r.passed).toBe(false); expect(r.next).toBe(false); expect(r.tag).toBe(3);
  expect(r.lines.find((l) => /explains why they compete/.test(l))).toMatch(/Missing/);
});

test("Task 6 (AUD-005): notes where the VA already decided are rejected on the page; a real request passes; a restored old answer is checked once edited", async ({ page }) => {
  const BOTH = "The installation and the insurance renewal both need the owner on Thursday 8-10 AM";
  const REJECT = [
    `${BOTH}. I decided the installation comes first, and the owner can confirm later.`,
    `${BOTH}. I already moved the renewal to Friday, so the owner's decision is not needed.`,
    `${BOTH}. I put the installation first. Is that okay?`,
  ];
  const VALID = `${BOTH}. Please decide which task takes priority.`;
  const note = () => panel(page).getByLabel(NOTE);
  await toTask6(page);
  await FP_STEPS[7](page);
  for (const text of REJECT) {
    await note().fill(text);
    const r = await look(page);
    expect(r.passed, text).toBe(false); expect(r.next, text).toBe(false); expect(r.tag).toBe(3);
    expect(r.lines.filter((l) => /Missing/.test(l)), text).toEqual([expect.stringMatching(/asks the owner to decide/)]);
  }
  // Reloading or leaving and returning does not let a rejected note through
  await page.reload();
  let r = await look(page);
  expect(r.passed).toBe(false); expect(r.next).toBe(false); expect(r.tag).toBe(3);
  // Typed on the keyboard rather than filled
  await note().fill("");
  await note().pressSequentially(VALID);
  r = await look(page);
  expect(r.passed).toBe(true); expect(r.next).toBe(true); expect(r.lines.every((l) => /Present/.test(l))).toBe(true);
  // An answer from before the noteRule tag, restored from a backup: complete until edited
  const OLD = "The installation and the insurance renewal both need the owner, but I already decided to move the renewal, as the owner chose.";
  const backup = await page.evaluate((old) => {
    const b = JSON.parse(PVAGAActivities.getStore().exportBackup());
    delete b.state.records["fp-t6"].answer.noteRule;
    b.state.records["fp-t6"].answer.conflictNote = old;
    b.state.drafts["fp-t6:conflictnote"] = old;
    return JSON.stringify(b);
  }, OLD);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  expect((await page.evaluate((b) => PVAGAActivities.getStore().restoreBackup(b, { confirmed: true }), backup)).ok).toBe(true);
  await page.reload();
  r = await look(page);
  expect(r.passed).toBe(true); expect(r.next).toBe(true); expect(r.tag).toBe(undefined);
  await note().press("End"); await page.keyboard.type(" ");
  r = await look(page);
  expect(r.passed).toBe(false); expect(r.next).toBe(false); expect(r.tag).toBe(3);
});

// Opens the Final Project on Task 6 from wherever the page starts.
async function openTask6(page) {
  await page.goto("/final-project/");
  for (let i = 0; i < 12; i++) {
    const m = /^Step (\d+)/.exec(await page.locator("#stepLabel").innerText());
    if (m && Number(m[1]) === 7) return;
    await page.locator(m && Number(m[1]) < 7 ? "#nextBtn" : "#prevBtn").click();
  }
  throw new Error("Task 6 not reached");
}

test("Task 6 (AUD-005): a certified learner's unedited noteRule 2 answer keeps the certificate and dates through reload, a visit and backup restore; an edit applies noteRule 3", async ({ page }) => {
  const T = "2026-12-15T02:00:00.000Z";
  const OLD = "The installation and the insurance renewal both need the owner on Thursday 8-10 AM. I decided the installation comes first, and the owner can confirm later.";
  const state = JSON.parse(build("all"));
  const rec = state.records["fp-t6"];
  Object.assign(rec.answer, { conflictNote: OLD, noteRule: 2 });
  Object.assign(state.drafts, { "fp-t6:conflictnote": OLD, "fp-t6:rows": JSON.stringify(rec.answer.rows) });
  state.finalProject = { completedAt: T, finishedAt: T };
  state.cert = { name: "Maria Santos", ack: true, issuedAt: T, completedAt: T, code: "GA-1234-5678" };
  await page.goto("/404-seed");
  await page.evaluate(([k, v]) => { localStorage.clear(); localStorage.setItem(k, v); }, [KEY, JSON.stringify(state)]);
  const saved = () => page.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); return { answer: s.records["fp-t6"].answer, status: s.records["fp-t6"].status, cert: s.cert, fp: s.finalProject }; }, KEY);
  const certified = async () => {
    await page.goto("/"); await expect(page.locator("#certStatus")).toHaveText("Ready");
    await page.goto("/certificate/");
    await expect(page.locator("#certificate")).toBeVisible();
    await expect(page.locator("#certSheet")).toContainText("Completed 15 December 2026");
    const s = await saved();
    expect(s.answer.noteRule).toBe(2); expect(s.answer.conflictNote).toBe(OLD); expect(s.status).toBe("passed");
    expect(s.cert).toEqual(state.cert); expect(s.fp).toEqual(state.finalProject);
  };
  await certified();
  await page.reload();
  await certified();
  // Looking at Task 6, clicking in the note and moving on is not an edit
  await openTask6(page);
  let r = await look(page);
  expect(r.passed).toBe(true); expect(r.next).toBe(true); expect(r.tag).toBe(2); expect(r.lines.every((l) => /Present/.test(l))).toBe(true);
  await panel(page).getByLabel(NOTE).click();
  await page.locator("#nextBtn").click();
  await page.locator("#prevBtn").click();
  await page.waitForTimeout(700);
  await certified();
  // Backup file, cleared browser, restore through the page
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Download progress backup/ }).click()]);
  const file = await dl.path();
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await expect(page.locator("#certificate")).toBeHidden();
  await page.locator("#restoreFile").setInputFiles(file);
  await page.getByRole("button", { name: "Replace my progress with this backup" }).click();
  await expect(page.locator("#certStatusLine")).toContainText("Ready");
  await certified();
  // The first edit is saved with noteRule 3 and checked by it: the certificate locks, the dates stay
  await openTask6(page);
  await panel(page).getByLabel(NOTE).press("End"); await page.keyboard.type(" ");
  r = await look(page);
  expect(r.passed).toBe(false); expect(r.next).toBe(false); expect(r.tag).toBe(3);
  expect(r.lines.filter((l) => /Missing/.test(l))).toEqual([expect.stringMatching(/asks the owner to decide/)]);
  await page.goto("/certificate/");
  await expect(page.locator("#certificate")).toBeHidden();
  let s = await saved();
  expect(s.cert.completedAt).toBe(T); expect(s.fp.completedAt).toBe(T);
  // A real request, then Finish: certified again with the original date
  await openTask6(page);
  await panel(page).getByLabel(NOTE).fill(GOOD_NOTE);
  expect((await look(page)).passed).toBe(true);
  for (let i = 0; i < 5 && /^Step/.test(await page.locator("#stepLabel").innerText()); i++) await page.locator("#nextBtn").click();
  await expect(page.locator("#stepLabel")).toHaveText("Complete");
  await page.goto("/certificate/");
  await expect(page.locator("#certSheet")).toContainText("Completed 15 December 2026");
  s = await saved();
  expect(s.answer.noteRule).toBe(3); expect(s.cert).toEqual(state.cert); expect(s.fp.completedAt).toBe(T);
});

test("Task 6 (AUD-005): a new learner's noteRule 3 answers keep their result through backup restore", async ({ page }) => {
  await toTask6(page);
  await FP_STEPS[7](page);
  const roundTrip = async () => {
    await page.waitForTimeout(900);
    await page.goto("/certificate/");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Download progress backup/ }).click()]);
    const file = await dl.path();
    await page.evaluate(() => localStorage.clear()); await page.reload();
    await page.locator("#restoreFile").setInputFiles(file);
    await page.getByRole("button", { name: "Replace my progress with this backup" }).click();
    await expect(page.locator("#restoreNote")).toHaveText("Progress restored.");
    await openTask6(page);
    return look(page);
  };
  await panel(page).getByLabel(NOTE).fill("The installation and the insurance renewal both need the owner on Thursday 8-10 AM. I put the installation first. Is that okay?");
  let r = await roundTrip();
  expect(r.passed).toBe(false); expect(r.next).toBe(false); expect(r.tag).toBe(3);
  await panel(page).getByLabel(NOTE).fill(GOOD_NOTE);
  r = await roundTrip();
  expect(r.passed).toBe(true); expect(r.next).toBe(true); expect(r.tag).toBe(3);
});
