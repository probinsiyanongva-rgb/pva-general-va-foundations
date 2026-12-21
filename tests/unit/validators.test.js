// WP2: structure-check rules (shared/ga/validators.js).
// Each rule: empty fails, filler fails, copied examples fail, a genuine answer passes.
const test = require("node:test");
const assert = require("node:assert");
const V = require("../../shared/ga/validators.js");
const PVAGA = require("../../shared/ga/manifest.js");
const { COPY, ruleNames, statusLabel, helpers } = V.__meta;

const FILLER = "aaaa aaaa aaaa test test test test test xxxxx xxxx ????";
const ok = (name, ans) => V[name](ans);

test("every rule named in the manifest is registered, and no extra rules exist", () => {
  assert.deepStrictEqual([...ruleNames].sort(), [...PVAGA.ruleNames()].sort());
});

test("empty and missing answers fail every rule without throwing", () => {
  for (const n of ruleNames) {
    for (const a of [undefined, null, {}, "", 42, { rows: "x" }]) {
      const r = V[n](a);
      assert.strictEqual(r.ok, false, `${n} with ${JSON.stringify(a)}`);
      assert.ok(r.missing.length > 0);
    }
  }
});

test("filler is not counted as words", () => {
  assert.strictEqual(helpers.wordCount("aaaa bbbb cccc"), 0);
  assert.strictEqual(helpers.wordCount("test test test test test"), 1);
  assert.strictEqual(helpers.wordCount("I checked the invoice list against the tracker"), 7, "words of 2+ letters (spec)");
  assert.strictEqual(helpers.wordCount(FILLER), 1);
  // Review fix: numbers with repeated digits are real words, not filler.
  assert.strictEqual(helpers.wordCount("The fee is 1000 pesos for 2000 units"), 8);
});

test("labels never claim correctness for written work (clarification 3)", () => {
  const bad = /\b(correct|passed|approved|reviewed|accurate)\b/i;
  assert.strictEqual(COPY.complete, "Required parts complete");
  assert.ok(!bad.test(COPY.complete) && !bad.test(COPY.checklistHeading));
  assert.match(COPY.transparency, /Not checked/);
  assert.doesNotMatch(COPY.transparency, /checklist/i); // no lesson has a self-review checklist (WP3a review)
  for (const n of ruleNames) for (const c of V[n]({}).checks) assert.ok(!bad.test(c.label) || /not the suggested/i.test(c.label), `${n}: "${c.label}"`);
  assert.strictEqual(statusLabel({ ok: false, missing: ["A", "B"] }), "Missing: A; B");
});

/* ---------------- genuine answers ---------------- */
const GOOD = require("../fixtures/good-answers.js");

for (const name of ruleNames) {
  test(`${name}: a genuine answer has all required parts`, () => {
    const r = ok(name, GOOD[name]);
    assert.deepStrictEqual(r.missing, [], `${name} missing: ${r.missing.join(" | ")}`);
    assert.strictEqual(r.ok, true);
  });
}

/* ---------------- specific negative cases ---------------- */
test("model answers and lesson examples are rejected", () => {
  const { l02Clarify, l03John } = { l02Clarify: "Which fields should be standardized, and is there an existing format? Should duplicates be removed or flagged? Is there a required folder and naming convention?", l03John: "I have two contacts listed as John. Could you confirm which one you'd like me to schedule with?" };
  assert.strictEqual(ok("l02-clarify", { text: l02Clarify }).ok, false);
  assert.strictEqual(ok("l03-john", { text: l03John }).ok, false);
  assert.strictEqual(ok("l03-john", { text: l03John.replace("Could", "Can") }).ok, false, "lightly edited model");
});

test("unchanged example rows never count (C-02)", () => {
  const onlyExamples = { rows: [
    { subject: "Meeting moved from 10 AM to 2 PM", category: "action", priority: "Medium", action: "Update the calendar now" },
    { subject: "Refund threat re: 1-star review", category: "client_review", priority: "High", action: "Flag to the client" },
  ] };
  assert.strictEqual(ok("l04-ws", onlyExamples).ok, false);
  const l10 = { rows: GOOD["l10-ws"].rows.slice(0, 1).concat([{ task: "Reply to vendor 'urgent' email", owner: "x", priority: "Low", status: "Not started", next: "Send brief acknowledgment" }]) };
  assert.strictEqual(ok("l10-ws", l10).ok, false);
});

test("Lesson 5: a learner's own row may use an example's event name; the unchanged example row never counts", () => {
  const own = (event) => ({ event, confirmed: "10:00 AM", tz: "Manila", notes: "Prep 10 min before" });
  const rows = [own("Team meeting"), own("Presentation"), own("Vendor call"), own("Prospect call")];
  assert.equal(V["l05-ws"]({ rows }).ok, true);
  const withExamples = [{ ...own("Team meeting"), example: true }, { ...own("Presentation"), example: true }, own("Vendor call"), own("Prospect call")];
  assert.equal(V["l05-ws"]({ rows: withExamples }).ok, false);
});

test("WP3b corrections: genuine dates, meaningful owners, whole-word keywords, every started plan row", () => {
  const H = V.__meta.helpers;
  // Date checked must be a real calendar date
  for (const d of ["2026-11-11", "11/11/2026", "11 Nov 2026", "Nov 11, 2026", "31 Dec 2026"]) assert.equal(H.hasDate(d), true, d);
  for (const d of ["today", "Friday", "99/99/9999", "32/13", "2026-02-30", "Nov 31", "soon"]) assert.equal(H.hasDate(d), false, d);
  const cmp = GOOD["l08-compare"].rows;
  assert.equal(V["l08-compare"]({ rows: cmp.map((r) => ({ ...r, checked: "today" })) }).ok, false);
  assert.equal(V["l08-compare"]({ rows: cmp.map((r) => ({ ...r, checked: "99/99/9999" })) }).ok, false);
  // Owner must be meaningful
  for (const o of ["xy", "tbd", "n/a", "test", "someone", "aaa", ""]) assert.equal(H.meaningfulOwner(o), false, o);
  for (const o of ["You", "me", "VA", "Bookkeeper", "Ana", "Mark R."]) assert.equal(H.meaningfulOwner(o), true, o);
  const l10 = GOOD["l10-ws"].rows;
  assert.equal(V["l10-ws"]({ rows: l10.map((r, i) => (i === 2 ? { ...r, owner: "xy" } : r)) }).ok, false);
  // Issue-report keywords match whole words only
  const pad = " alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike november oscar papa quebec romeo sierra tango uniform victor whiskey xray yankee zulu";
  const qa = (report) => V["l13-ws"]({ checks: Array(5).fill({ result: "pass", evidence: "checked every row against the source" }), issueReport: report + pad });
  assert.equal(qa("tissue candidate stillness").ok, false);
  assert.equal(qa("found fixed next").ok, true);
  // Lesson 2: every started plan row must be complete
  const row = GOOD["l02-ws"].rows[0];
  assert.equal(V["l02-ws"]({ rows: [row, { request: "Second request" }] }).ok, true, "an untouched extra request is not started");
  const half = V["l02-ws"]({ rows: [row, { request: "Second request", outcome: "half done plan for a second thing" }] });
  assert.equal(half.ok, false);
  assert.ok(half.missing.some((m) => /every request/.test(m)));
});

test("filler answers fail written rules", () => {
  assert.strictEqual(ok("l03-ws", { clarify: FILLER, progress: FILLER, completion: FILLER, delay: FILLER, error: FILLER }).ok, false);
  assert.strictEqual(ok("l08-ws", { question: FILLER, criteria: FILLER, findings: FILLER, caveats: FILLER, sources: FILLER }).ok, false);
});

test("Lesson 5 schedule: missing can't-fit answer, overlap, lunch and wrong buffer are each detected (NT-05)", () => {
  const base = GOOD["l05-schedule"];
  const miss = (ans) => ok("l05-schedule", ans).missing;
  assert.ok(miss({ ...base, cannotFit: "" }).includes("Identified the request that can't fit"));
  assert.ok(miss({ ...base, cannotFit: "prospect" }).includes("Identified the request that can't fit"));
  // The retired checkbox no longer counts.
  assert.ok(miss({ placements: base.placements, flags: { focusCannotFit: true } }).includes("Identified the request that can't fit"));
  assert.ok(miss({ ...base, placements: { ...base.placements, prospect: "15:00" } }).some((m) => /overlap/.test(m)));
  assert.ok(miss({ ...base, placements: { ...base.placements, prospect: "12:00" } }).some((m) => /afternoon|Lunch/.test(m)));
  assert.ok(miss({ ...base, placements: { ...base.placements, buffer: "14:00" } }).some((m) => /buffer/.test(m)));
  assert.ok(miss({ ...base, placements: { ...base.placements, team: "9:00" } }).some((m) => /requested times/.test(m)));
});

test("Final Project Task 2: each rule violation is detected (NT-05)", () => {
  const base = GOOD["fp-t2"];
  const miss = (patch) => ok("fp-t2", { ...base, placements: { ...base.placements, ...patch } }).missing;
  assert.ok(miss({ walkthrough: { day: "Wed", start: "09:00" } }).some((m) => /Wednesday/.test(m)));
  assert.ok(miss({ supplier: { day: "Tue", start: "15:00" } }).some((m) => /Supplier/.test(m)));
  assert.ok(miss({ insurance: { day: "Thu", start: "14:00" } }).some((m) => /Insurance/.test(m)));
  assert.ok(miss({ checkin: { day: "Wed", start: "12:30" } }).some((m) => /30 minutes/.test(m)));
  assert.ok(miss({ checkin: { day: "Wed", start: "13:15" } }).some((m) => /overlap/.test(m)));
  assert.ok(miss({ insurance: { day: "Fri", start: "16:45" } }).some((m) => /8 AM–5 PM/.test(m)));
});

/* ---------- Final Project Task 3 (WP4, field-level checks) ---------- */
const T3 = () => JSON.parse(JSON.stringify(GOOD["fp-t3"]));
const t3With = (id, patch, base = T3()) => ({ ...base, records: base.records.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
const t3Miss = (a) => ok("fp-t3", a).missing;

test("Final Project Task 3: the answer key and other consistent formats pass", () => {
  assert.deepStrictEqual(t3Miss(T3()), []);
  // all numbers kept in the 09XX-XXX-000N layout
  const dash = T3(); dash.records.forEach((r) => { r.mobile = "09XX-XXX-" + r.mobile.slice(-4); });
  assert.deepStrictEqual(t3Miss(dash), []);
  // all readable dates written as "20 Jan 2026"
  const words = T3(); const M = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  words.records.forEach((r) => { if (r.id !== "R5") { const [y, m, d] = r.date.split("-"); r.date = `${+d} ${M[+m]} ${y}`; } });
  assert.deepStrictEqual(t3Miss(words), []);
  // reverse duplicate, and lower-case statuses used consistently
  assert.deepStrictEqual(t3Miss(t3With("R2", { flag: "duplicate", duplicateOf: "R3" }, t3With("R3", { flag: "none", duplicateOf: "" }))), []);
  const lower = T3(); lower.records.forEach((r) => { r.status = r.status.toLowerCase(); });
  assert.deepStrictEqual(t3Miss(lower), []);
  // R5 accepts a reasonable request to confirm the ambiguous date without requiring
  // the learner to spell out both possible interpretations (which the instructions do not require).
  for (const c of ["Can you check with the customer whether 03/04/26 is 3 April or 4 March 2026?",
                   "Please confirm the date: it could be April 3 or March 4, 2026, depending on the format used.",
                   "Need to verify this date with Ana, because it might mean 3rd April or 4th March.",
                   "Hi, the date is a bit confusing, so I left it as it is. Can you clarify this for me so I can proceed with the task, or you want me to leave it like this?",
                   "Please confirm the date because its format is ambiguous and I want to avoid changing it incorrectly.",
                   "Is 03/04/26 supposed to be April 3 or March 4?",
                   "Which format is 03/04/26 using?",
                   "Should I write 03/04/26 as April 3 or March 4?",
                   "I'm not sure what 03/04/26 means—is it April or March?",
                   "Please clarify whether 03/04/26 is day-first or month-first.",
                   "Please confirm if 03/04/26 is correct before I format it.",
                   // Natural wordings without a question mark or the word "date"
                   "Date is ambiguous — need confirmation from the client before updating.",
                   "Not sure if the date is in day/month or month/day format, please advise.",
                   "The day and month order is unclear here, please confirm.",
                   "Please ask the customer which date they meant for this order.",
                   "Please confirm with the customer if the date is March or April.",
                   "Is the date 2026-04-03 or 2026-03-04? Please confirm with Ana.",
                   "The date may be read two ways, so please confirm it with the customer.",
                   // Accepted by the earlier rule (no word "date"): must stay valid so stored answers
                   // and issued certificates are not re-locked by the certificate page's re-check
                   "Please confirm: is it 3 April or 4 March for Ana's record?",
                   "3 April or 4 March? Please confirm with the customer please."]) {
    assert.deepStrictEqual(t3Miss(t3With("R5", { clarification: c })), [], c);
  }
});

test("Final Project Task 3: each wrong value or flag fails its check (field-level, never word-for-word)", () => {
  const has = (a, re) => t3Miss(a).some((m) => re.test(m));
  assert.ok(has(t3With("R1", { name: "juan santos" }), /^Names/), "lower-case name");
  assert.ok(has(t3With("R8", { name: "Carlo  Mendoza" }), /^Names/), "double space kept");
  assert.ok(has(t3With("R4", { mobile: "+63 9XX XXX 0009" }), /^Mobile/), "changed digit");
  assert.ok(has(t3With("R4", { mobile: "09XX XXX 0004" }), /^Mobile/), "mixed layouts");
  assert.ok(has(t3With("R6", { status: "active" }), /^Status/), "mixed capitalisation");
  assert.ok(has(t3With("R7", { email: "ben.cruz@example.org" }), /^Emails/), "edited email");
  assert.ok(has(t3With("R1", { email: "juan.santos@example.com" }), /^Emails/), "invented email");
  assert.ok(has(t3With("R2", { date: "2026-01-21" }), /^Dates/), "wrong date");
  assert.ok(has(t3With("R3", { date: "20 Jan 2026" }), /^Dates/), "mixed date formats");
  const numeric = T3(); numeric.records.forEach((r) => { if (r.id !== "R5") { const [y, m, d] = r.date.split("-"); r.date = `${d}/${m}/${y}`; } });
  assert.ok(has(numeric, /^Dates/), "numeric day/month target format");
  for (const d of ["2026-04-03", "2026-03-04", "3 April 2026", "", "03/04/26 (confirm)"]) assert.ok(has(t3With("R5", { date: d }), /can't be read safely/), `R5 date ${d}`);
  for (const c of ["", "please confirm", "Could be 3 April or 4 March 2026 depending on format.",
                   "confirm confirm confirm April March 3 4", "Please check this for me.",
                   "Please confirm whether the date is 3 April 2026.",
                   "Please confirm this date with the customer soon.",
                   "Can you check the delivery date on this order?",
                   // "or" / "which" / "whether" alone are not uncertainty about the date
                   "Please confirm the order date or the customer name.",
                   "Can you check the date or the phone number for me?",
                   "Can you confirm whether the date is right or wrong?",
                   "Can you check the date and the phone, which are both here?",
                   "Can you clarify this date with the customer please?",
                   // One-sided guesses, even with "or" or an ambiguity word
                   "Please confirm whether the date is April 3 or later.",
                   "The date is ambiguous so I changed it to 3 April 2026, please confirm.",
                   "Please confirm the date is 2026-04-03.",
                   "Please check the March and April invoices for me."]) {
    assert.ok(has(t3With("R5", { clarification: c }), /can't be read safely/), `R5 clarification "${c}"`);
  }
  // Cross-field protections: a valid clarification cannot compensate for changing R5's date
  // or omitting the required ambiguous-date flag.
  const validClarification = "Is 03/04/26 supposed to be April 3 or March 4?";
  assert.ok(has(t3With("R5", { clarification: validClarification, date: "2026-04-03" }), /can't be read safely/),
    "R5 date must remain exactly as supplied even when clarification is valid");
  assert.ok(has(t3With("R5", { clarification: validClarification, flag: "none" }), /^Missing information/),
    "R5 must retain the ambiguous-date flag even when clarification is valid");
  assert.ok(has(t3With("R1", { flag: "none" }), /^Missing information/), "R1 unflagged");
  assert.ok(has(t3With("R5", { flag: "none" }), /^Missing information/), "R5 unflagged");
  assert.ok(has(t3With("R2", { flag: "duplicate", duplicateOf: "R3" }), /^The duplicate/), "both flagged");
  assert.ok(has(t3With("R3", { flag: "none", duplicateOf: "" }), /^The duplicate/), "neither flagged");
  assert.ok(has(t3With("R3", { duplicateOf: "R4" }), /^The duplicate/), "wrong pair");
  const merged = T3(); merged.records = merged.records.filter((r) => r.id !== "R3");
  assert.strictEqual(ok("fp-t3", merged).ok, false, "deleted duplicate");
  for (const id of ["R4", "R6", "R7", "R8"]) assert.ok(has(t3With(id, { flag: "missing-email" }), /^No other record/), `extra flag on ${id}`);
  assert.ok(has({ ...T3(), rules: "Title Case" }, /cleaning rules/));
});

test("Final Project Task 3: every untouched record fails at least one check under any accepted format", () => {
  // Dataset invariant (R8 decision): a correct final state always means at least one correction per record.
  const variants = [T3()];
  const dash = T3(); dash.records.forEach((r) => { r.mobile = r.mobile.replace("+63 ", "0").replace(/ /g, "-").replace(/^0/, "0"); }); variants.push(dash);
  for (const o of V.__meta.FP_T3_RECORDS) {
    for (const base of variants) {
      const untouched = t3With(o.id, { ...o.original, clarification: "", flag: o.flag, duplicateOf: o.duplicateOf || "" }, base);
      assert.strictEqual(ok("fp-t3", untouched).ok, false, `${o.id} untouched must fail`);
    }
  }
});

// Final Project Task 6 conflict note. Three things, each its own checklist line:
// it names both example tasks (as shown in the table, renamed or not), explains why they compete
// (a shared time, person or resource, not enough time, a shared dependency; 6+ words of the learner's
// own besides the task names), and asks the owner to decide. Answers saved by the current page carry
// noteRule: 3. Answers saved as noteRule: 2, and older untagged ones, keep the check they were saved
// under until edited (compatibility). missing() checks rule 2; current() checks the current rule.
const T6 = (() => {
  const base = GOOD["fp-t6"];
  const RENAMED = base.rows.map((r, i) => (i === 0 ? { ...r, task: "Schedule customer walk-through", due: "Today 2 PM" } : i === 1 ? { ...r, task: "Prepare price comparison for supplier call", due: "Tomorrow 9 AM" } : r));
  const missing = (conflictNote, rows = base.rows, extra = { noteRule: 2 }) => ok("fp-t6", { ...base, rows, conflictNote, ...extra }).missing;
  const current = (conflictNote, rows = base.rows) => missing(conflictNote, rows, { noteRule: helpers.FP_T6_NOTE_RULE });
  const legacy = (conflictNote, rows = base.rows) => { const { noteRule, ...rest } = base; return ok("fp-t6", { ...rest, rows, conflictNote }).missing; };
  const NAMES = /names both example tasks/, WHY = /explains why they compete/, ASK = /asks the owner to decide/;
  const only = (n, re, rows) => { const m = missing(n, rows); assert.deepStrictEqual(m.length, 1, `${n} -> ${m}`); assert.match(m[0], re, n); };
  // Charmagne's note, exactly as she wrote it (reported 10 Dec 2026)
  const CHARMAGNE = "prioritize if both replies arrive at the same time: Schedule customer walk-through or Prepare price comparison for supplier call? The note asks the owner to decide.";
  const onlyNow = (n, re, rows) => { const m = current(n, rows); assert.deepStrictEqual(m.length, 1, `${n} -> ${m}`); assert.match(m[0], re, n); };
  return { base, RENAMED, missing, current, onlyNow, legacy, NAMES, WHY, ASK, only, CHARMAGNE };
})();

test("Final Project Task 6: Charmagne's exact note fails only 'explains why they compete', with her table or the original one", () => {
  // Her only reason is a hypothetical ("if both replies arrive at the same time"); her tasks have
  // different due times and no shared person, slot or dependency, so no practical reason is given.
  T6.only(T6.CHARMAGNE, T6.WHY, T6.RENAMED);
  // With the original example rows she also does not name them.
  const m = T6.missing(T6.CHARMAGNE);
  assert.ok(m.some((x) => T6.NAMES.test(x)) && m.some((x) => T6.WHY.test(x)) && !m.some((x) => T6.ASK.test(x)), m);
  // Saved before the new rule, it failed the earlier check too: compatibility does not pass it.
  assert.ok(T6.legacy(T6.CHARMAGNE, T6.RENAMED).length > 0);
  // Adding one real reason outside the "if" clause is enough.
  assert.deepStrictEqual(T6.missing("If both replies arrive at the same time, I can only work on one at a time: Schedule customer walk-through or Prepare price comparison for supplier call? Which should come first?", T6.RENAMED), []);
});

test("Final Project Task 6: genuine notes pass, in plain or simple English, without 'conflict', 'compete' or 'overlap'", () => {
  for (const n of [
    "The kitchen installation start and the insurance renewal both need the owner on Thursday between 8 and 10 AM. Which one should come first?",
    "The owner is only free Thursday 8 to 10 AM, and he needs to be at the installation start and also sign the insurance renewal then. Which should I book first?",
    "Installation and renewal same time Thursday. Owner only free 8-10. Which one first please?",
    "Sir, installation and insurance renewal both need you Thursday 8 to 10 only. I cannot do both. What first?",
    "The installation start and the insurance renewal both need the owner during the same morning window. Please let me know which task should come first.",
    "The installation and the insurance renewal both need your time on Thursday morning. Should I complete the installation booking first?",
    "Both the installation and the insurance renewal need you on Thursday 8-10 AM. Which task would you like me to prioritize?",
    GOOD["fp-t6"].conflictNote,
  ]) for (const check of [T6.missing, T6.current]) assert.deepStrictEqual(check(n), [], n);
});

test("Final Project Task 6: renamed example tasks referenced naturally pass; generic work words do not name a task", () => {
  for (const n of [
    "The walk-through and the supplier price comparison both need my full focus this afternoon, so which would you like done first?",
    "I only have one hour left today to finish Schedule customer walk-through before 2 PM and gather numbers for Prepare price comparison for supplier call before tomorrow's 9 AM meeting. Which one should I tackle first?",
    "Both the customer walk-through scheduling and the supplier price comparison require waiting on external emails this afternoon, and I won't have enough time to finish both before 5 PM. Could you let me know your top priority?",
    "Boss, I cannot finish Schedule customer walk-through and Prepare price comparison for supplier call today because I only have 1 hour left. Please tell me which one to do first.",
  ]) for (const check of [T6.missing, T6.current]) assert.deepStrictEqual(check(n, T6.RENAMED), [], n);
  // "call" in "another client call" is not the supplier call task
  T6.only("Schedule customer walk-through is due at 2 PM today, and I have another urgent client call at the same time. Which should I prioritize?", T6.NAMES, T6.RENAMED);
  // An original name still counts after renaming; a cleared example row still matches its original name
  assert.deepStrictEqual(T6.missing("The kitchen installation and the insurance renewal both need the owner Thursday 8-10 AM. Which should come first?", T6.RENAMED), []);
  const cleared = T6.base.rows.map((r, i) => (i === 1 ? { ...r, task: "" } : r));
  assert.deepStrictEqual(T6.missing("The kitchen installation and the insurance renewal both need the owner Thursday 8-10 AM. Which should come first?", cleared), []);
});

test("Final Project Task 6: one task, no reason, an irrelevant reason, too few own words, no request, or a VA decision each fail their own line", () => {
  T6.only("The kitchen installation needs the owner on Thursday 8-10 AM and that is the same time as the site visits. Which first?", T6.NAMES);
  T6.only("Kitchen installation and insurance renewal are on the list this week. Which one should I do first?", T6.WHY);
  T6.only("Hi, should I do Schedule customer walk-through or Prepare price comparison for supplier call first?", T6.WHY, T6.RENAMED);
  T6.only("The kitchen installation and the insurance renewal conflict with each other. Please decide which goes first.", T6.WHY);
  T6.only("The installation and the insurance renewal are both on my list and both look important to me. Which first?", T6.WHY);
  T6.only("Schedule customer walk-through and Prepare price comparison for supplier call are both written in blue font on my spreadsheet today. Which one should I prioritize?", T6.WHY, T6.RENAMED);
  T6.only("Installation vs renewal: same time. Which first?", T6.WHY);
  T6.only("The installation and the insurance renewal clash on Thursday morning, so I will move the renewal to Friday.", T6.ASK);
  T6.only("The installation and the insurance renewal both need the owner Thursday morning, so I moved the renewal to Friday.", T6.ASK);
  T6.only("Schedule customer walk-through and Prepare price comparison for supplier call overlap this afternoon, so I went ahead and decided to finish the walk-through first.", T6.ASK, T6.RENAMED);
  // The task titles do not count toward the explanation length
  const stuffed = T6.missing("Owner attends the start of the approved kitchen installation, Owner reviews and signs the $1,200 insurance renewal, same time?");
  assert.ok(stuffed.some((m) => T6.WHY.test(m)), stuffed);
  // Copying the checklist wording is not a note
  const meta = T6.missing("The note names the installation and the insurance renewal. The note explains the conflict. The note asks the owner to decide.");
  assert.ok(meta.some((m) => T6.WHY.test(m)) && meta.some((m) => T6.ASK.test(m)), meta);
});

// AUD-005: the three notes that passed through the real page on 21 Dec 2026.
const T6_BOTH = "The installation and the insurance renewal both need the owner on Thursday 8-10 AM";
const T6_FALSE_PASS = [
  `${T6_BOTH}. I decided the installation comes first, and the owner can confirm later.`,
  `${T6_BOTH}. I already moved the renewal to Friday, so the owner's decision is not needed.`,
  `${T6_BOTH}. I put the installation first. Is that okay?`,
];

test("Final Project Task 6 (AUD-005): the three reported false passes fail only 'asks the owner to decide'", () => {
  for (const n of T6_FALSE_PASS) T6.onlyNow(n, T6.ASK);
});

test("Final Project Task 6 (AUD-005): a decision already made, a confirmation request, no request, or 'no need to decide' each fail", () => {
  for (const tail of [
    // already decided, moved or prioritised, even when a choice question follows
    ". I’ve decided to do the installation first. Do you prefer that?",
    ". I have already rescheduled the renewal. Which one would you like to confirm first?",
    ". I checked the calendar and moved the renewal to Friday. Which do you prefer?",
    ". I took the liberty of moving the renewal to Friday. Which time do you prefer?",
    ". Already moved the renewal to Friday. Should I tell the insurer first?",
    ", so the renewal has been moved to Friday. Is the installation first okay?",
    ". I gave priority to the installation. Is that the right choice or should I change it?",
    ". The decision is already made: installation. Do you prefer that?",
    ". I will move the renewal to Friday. Please let me know your decision.",
    // asks only for confirmation
    ". I put the installation first. Is that okay or not?",
    ". I'm going to do the installation first. Is that okay with your priority?",
    ". Please confirm the installation comes first.",
    ". The installation will go first and the renewal will be on Friday. Is that okay?",
    // mentions the owner without asking for a decision
    ". The owner is very busy this week.",
    ". The owner can confirm later.",
    ". The owner's decision last week was to keep both.",
    ". I asked the owner to attend both.",
    // says the decision is unnecessary
    ". The owner doesn't need to decide because I chose the installation first.",
    ". No need to decide, I will handle the installation first.",
    ". Your decision is no longer required. Installation or renewal, both are fine?",
  ]) T6.onlyNow(T6_BOTH + tail, T6.ASK);
});

test("Final Project Task 6 (AUD-005): genuine escalations still pass, including ones that say nothing has been decided", () => {
  for (const tail of [
    ". Which should come first?",
    ". Which one should be first at 8 a.m.?",
    ". Which one should\ncome first?",
    ". Please decide which task takes priority.",
    ". Please confirm which one should come first.",
    ". I need the owner's decision on which one goes first.",
    ", so I am asking the owner to set the priority.",
    ". I have not decided anything yet. Which should come first?",
    ". I haven't moved either one. Please decide which goes first.",
    ". I decided to ask you first: which one is the priority?",
    ". I will not move anything until you decide. Which goes first?",
    ". Once you choose, I will move the other one to Friday. Which should come first?",
    ". I will put the one you choose first on the calendar. Which one is it?",
    ". I can't choose without asking you. Which one should be first?",
    ". Your decision is not needed until Wednesday, but please choose which goes first.",
    // a recommendation, or a fact about someone else, is not the VA's decision
    ". I recommend the installation first because the crew is booked, but it is your decision. Which would you like first?",
    ". The insurer moved the renewal to Thursday. Which one comes first?",
    ". I moved my other calls to make room, but there is still a clash. Which should come first?",
    ". Should I move the renewal to Friday or keep it and move the installation?",
  ]) assert.deepStrictEqual(T6.current(T6_BOTH + tail), [], tail);
});

test("Final Project Task 6 (AUD-005): historical untagged answers keep the earlier check; editing one applies the current rule", () => {
  const mem = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); } });
  const { noteRule, ...untaggedBase } = T6.base;
  // Accepted by the earlier rule, although it records a decision the VA made
  const OLD = "The installation and the insurance renewal both need the owner, but I already decided to move the renewal, as the owner chose.";
  const first = PVAGA.createProgress({ storage: mem(), rules: V });
  assert.strictEqual(first.recordAttempt("fp-t6", { answer: { ...untaggedBase, conflictNote: OLD } }).passed, true);
  const restored = PVAGA.createProgress({ storage: mem(), rules: V });
  assert.strictEqual(restored.restoreBackup(first.exportBackup(), { confirmed: true }).ok, true);
  assert.strictEqual(restored.requirementStatus("fp-t6").passed, true);
  // The page tags every edited answer: the same text now fails, and a real request passes
  const edit = (conflictNote) => restored.recordAttempt("fp-t6", { answer: { ...untaggedBase, conflictNote, noteRule: helpers.FP_T6_NOTE_RULE } }).passed;
  assert.strictEqual(edit(OLD), false);
  for (const n of T6_FALSE_PASS) assert.strictEqual(edit(n), false, n);
  assert.strictEqual(edit(`${T6_BOTH}. Which should come first?`), true);
});

// ---- noteRule 2 answers saved before rule 3 keep their result until edited ----
const memStore = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); } });
// A whole course completed and certified on 15 Dec 2026 whose Task 6 answer is `answer`.
function certifiedLearner(answer) {
  const storage = memStore();
  let t = "2026-12-15T02:00:00.000Z";
  const open = () => PVAGA.createProgress({ storage, rules: V, now: () => t });
  const p = open();
  const pass = (r) => p.recordAttempt(r.id, r.id === "fp-t6" ? { answer } : r.rule ? { answer: GOOD[r.rule] } : { passed: true });
  for (const l of PVAGA.manifest.lessons) { l.requirements.forEach(pass); p.markLessonComplete(l.n); }
  PVAGA.manifest.finalProject.requirements.forEach(pass);
  assert.strictEqual(p.markFinalProjectComplete().ok, true);
  p.setCertName("Maria Santos"); p.setCertAck(true);
  assert.strictEqual(p.issueCertificate().ok, true);
  t = "2026-12-22T09:00:00.000Z"; // everything after this happens a week later
  return { p, open, storage };
}
const rule2 = (conflictNote) => ({ ...T6.base, conflictNote, noteRule: 2 });
const rule3 = (conflictNote) => ({ ...T6.base, conflictNote, noteRule: 3 });

test("Final Project Task 6: rule 2 is frozen — same result as when it was released, for accepted and rejected notes", () => {
  assert.strictEqual(helpers.FP_T6_NOTE_RULE, 3);
  const accepted = [...T6_FALSE_PASS, `${T6_BOTH}. Which should come first?`, `${T6_BOTH}. The owner can confirm later.`, `${T6_BOTH}. Please confirm the installation comes first.`,
    `${T6_BOTH}. The owner's decision last week was to keep both.`, `${T6_BOTH}. I asked the owner to attend both.`, `${T6_BOTH}. No need to decide, the owner's call is optional.`];
  const rejected = [`${T6_BOTH}.`, `${T6_BOTH}, so I moved the renewal to Friday.`, `${T6_BOTH}. The owner is very busy this week.`, `${T6_BOTH}. Is that okay?`];
  for (const n of accepted) assert.deepStrictEqual(T6.missing(n), [], n);
  for (const n of rejected) T6.only(n, T6.ASK);
  // Untagged answers accepted by rule 2 wording alone (not by the first check) also still pass
  assert.deepStrictEqual(T6.legacy(`${T6_BOTH}. I put the installation first. Is that okay?`), []);
});

test("Final Project Task 6: a certified learner's unedited rule 2 answer keeps completion, certificate and dates, after reload and backup restore", () => {
  for (const note of T6_FALSE_PASS) {
    const { p, open } = certifiedLearner(rule2(note));
    const before = p.snapshot();
    const check = (s, how) => {
      assert.strictEqual(s.requirementStatus("fp-t6").passed, true, how);
      assert.strictEqual(s.isCertificateEligible(), true, how);
      assert.deepStrictEqual(s.snapshot().cert, before.cert, how); // name, code, issue and completion dates
      assert.deepStrictEqual(s.snapshot().finalProject, before.finalProject, how);
      assert.deepStrictEqual(s.getRecord("fp-t6"), before.records["fp-t6"], how); // still noteRule 2, same text
    };
    check(open(), "reload");
    const other = PVAGA.createProgress({ storage: memStore(), rules: V });
    assert.strictEqual(other.restoreBackup(p.exportBackup(), { confirmed: true }).ok, true);
    check(other, "backup restore");
    assert.strictEqual(before.cert.completedAt, "2026-12-15T02:00:00.000Z");
  }
});

test("Final Project Task 6: editing a rule 2 answer applies rule 3; the original completion dates survive the lock and the fix", () => {
  const { p, open } = certifiedLearner(rule2(T6_FALSE_PASS[0]));
  const before = p.snapshot();
  assert.strictEqual(p.recordAttempt("fp-t6", { answer: rule3(`${T6_FALSE_PASS[0]} `) }).passed, false);
  let s = open();
  assert.strictEqual(s.isCertificateEligible(), false);
  assert.strictEqual(s.snapshot().finalProject.finishedAt, null);
  assert.strictEqual(s.getCert().completedAt, before.cert.completedAt);
  assert.strictEqual(s.snapshot().finalProject.completedAt, before.finalProject.completedAt);
  // Fixed, then Finish pressed again: eligible, with the original dates and certificate details
  assert.strictEqual(s.recordAttempt("fp-t6", { answer: rule3(`${T6_BOTH}. Which should come first?`) }).passed, true);
  assert.strictEqual(s.isCertificateEligible(), false);
  assert.strictEqual(s.markFinalProjectComplete().ok, true);
  s = open();
  assert.strictEqual(s.isCertificateEligible(), true);
  assert.deepStrictEqual(s.getCert(), before.cert);
  assert.strictEqual(s.snapshot().finalProject.completedAt, before.finalProject.completedAt);
});

test("Final Project Task 6: rule 3 answers are held to rule 3 after reload and backup restore, even if marked passed by hand", () => {
  const storage = memStore();
  const p = PVAGA.createProgress({ storage, rules: V });
  for (const n of T6_FALSE_PASS) assert.strictEqual(p.recordAttempt("fp-t6", { answer: rule3(n) }).passed, false, n);
  assert.strictEqual(PVAGA.createProgress({ storage, rules: V }).requirementStatus("fp-t6").passed, false);
  const forged = JSON.parse(p.exportBackup());
  Object.assign(forged.state.records["fp-t6"], { status: "passed", firstPassAt: "2026-12-22T09:00:00.000Z" });
  const other = PVAGA.createProgress({ storage: memStore(), rules: V });
  assert.strictEqual(other.restoreBackup(JSON.stringify(forged), { confirmed: true }).ok, true);
  assert.strictEqual(other.requirementStatus("fp-t6").passed, false);
  // A valid rule 3 answer stays complete after restore
  assert.strictEqual(p.recordAttempt("fp-t6", { answer: rule3(`${T6_BOTH}. Which should come first?`) }).passed, true);
  const third = PVAGA.createProgress({ storage: memStore(), rules: V });
  third.restoreBackup(p.exportBackup(), { confirmed: true });
  assert.strictEqual(third.requirementStatus("fp-t6").passed, true);
  assert.strictEqual(third.getRecord("fp-t6").answer.noteRule, 3);
});

test("Final Project Task 6: compatibility — untagged (earlier) answers keep the earlier check; new or edited answers use the current one", () => {
  const weak = "The installation and the insurance renewal: I asked the owner to decide which goes first.";
  assert.deepStrictEqual(T6.legacy(weak), [], "existing completed work stays complete");
  T6.only(weak, T6.WHY); // a new learner (tagged answer) with the same weak wording
  // Every note the earlier rule accepted still passes when saved untagged.
  const a1 = ["installation", "kitchen installation", "install", "installation start", "installing"];
  const a2 = ["insurance renewal", "renewal", "insurance", "insurance papers"];
  const tails = ["need the owner on Thursday morning, so I asked the owner to decide which one goes first.",
    "both happen Thursday 8-10 AM. Please ask the owner to choose.", "are at the same time; I will check with the owner.",
    "are listed. I asked the owner for a decision.", "need the owner but I already decided to move the renewal, as the owner chose."];
  for (const x of a1) for (const y of a2) for (const t of tails) assert.deepStrictEqual(T6.legacy(`The ${x} and the ${y} ${t}`), [], `${x} / ${y} / ${t}`);
  // Untagged answers that the current rule accepts also pass; filler never does.
  assert.deepStrictEqual(T6.legacy("Both the installation and the insurance renewal need you on Thursday 8-10 AM. Which task would you like me to prioritize?"), []);
  assert.ok(T6.legacy(FILLER).length > 0);
});

test("Final Project Task 6: legacy completion vs new submission, through the progress store and backup restore", () => {
  const mem = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); } });
  const WEAK = "The installation and the insurance renewal: I asked the owner to decide which goes first.";
  const untagged = (note) => { const { noteRule, ...rest } = T6.base; return { ...rest, conflictNote: note }; };
  const tagged = (note) => ({ ...T6.base, conflictNote: note, noteRule: helpers.FP_T6_NOTE_RULE });
  // 1. A learner who completed Task 6 before this version (production saved it untagged)
  const old = PVAGA.createProgress({ storage: mem(), rules: V });
  assert.strictEqual(old.recordAttempt("fp-t6", { answer: untagged(WEAK) }).passed, true);
  const backup = old.exportBackup();
  // 2. Restored into a fresh browser: still a completion (the certificate re-check uses requirementStatus)
  const restored = PVAGA.createProgress({ storage: mem(), rules: V });
  assert.strictEqual(restored.restoreBackup(backup, { confirmed: true }).ok, true);
  assert.strictEqual(restored.requirementStatus("fp-t6").passed, true);
  assert.strictEqual(restored.getRecord("fp-t6").answer.noteRule, undefined);
  // 3. Editing the restored answer saves it tagged: the current rule applies
  assert.strictEqual(restored.recordAttempt("fp-t6", { answer: tagged(WEAK + " ") }).passed, false);
  assert.strictEqual(restored.requirementStatus("fp-t6").passed, false);
  assert.strictEqual(restored.recordAttempt("fp-t6", { answer: tagged("The installation and the insurance renewal both need the owner on Thursday 8-10 AM. Which should come first?") }).passed, true);
  // 4. A new learner (tagged) with the same weak wording fails
  const fresh = PVAGA.createProgress({ storage: mem(), rules: V });
  assert.strictEqual(fresh.recordAttempt("fp-t6", { answer: tagged(WEAK) }).passed, false);
  // 5. A backup whose tagged weak answer is marked passed (edited by hand) is still re-checked: not complete
  const forged = JSON.parse(old.exportBackup());
  forged.state.records["fp-t6"].answer.noteRule = helpers.FP_T6_NOTE_RULE;
  const f = PVAGA.createProgress({ storage: mem(), rules: V });
  assert.strictEqual(f.restoreBackup(JSON.stringify(forged), { confirmed: true }).ok, true);
  assert.strictEqual(f.requirementStatus("fp-t6").passed, false);
  // 6. An untagged answer that failed the earlier rule is not completed by restoring it either
  const failedOld = PVAGA.createProgress({ storage: mem(), rules: V });
  assert.strictEqual(failedOld.recordAttempt("fp-t6", { answer: untagged(T6.CHARMAGNE) }).passed, false);
  const r2 = PVAGA.createProgress({ storage: mem(), rules: V });
  r2.restoreBackup(failedOld.exportBackup(), { confirmed: true });
  assert.strictEqual(r2.requirementStatus("fp-t6").passed, false);
});

test("Final Project Task 6: example rows, renamed or not, never count as the learner's own tasks", () => {
  const own = T6.base.rows.filter((r) => !r.example);
  for (const rows of [T6.base.rows, T6.RENAMED]) {
    const exOnly = rows.filter((r) => r.example);
    assert.ok(ok("fp-t6", { rows: exOnly, conflictNote: T6.base.conflictNote, noteRule: 2 }).missing.some((m) => /At least 3 tasks of your own/.test(m)));
    // Duplicated example rows (stored data only: the page has no duplicate control) still never count
    assert.ok(ok("fp-t6", { rows: [...exOnly, ...exOnly, ...exOnly], conflictNote: T6.base.conflictNote, noteRule: 2 }).missing.some((m) => /At least 3 tasks of your own/.test(m)));
  }
  // Learner rows that copy the example names count as their own (no example flag)
  const copied = [...T6.base.rows.filter((r) => r.example), ...own.slice(0, 2), { ...own[0], task: "Schedule customer walk-through" }];
  assert.ok(!ok("fp-t6", { rows: copied, conflictNote: T6.base.conflictNote, noteRule: 2 }).missing.some((m) => /At least 3 tasks/.test(m)));
  const rows = (owner) => ok("fp-t6", { ...T6.base, rows: T6.base.rows.map((r, i) => (i === 3 ? { ...r, owner } : r)) }).missing;
  for (const o of ["Owner", "the owner", "VA", "Dan (owner)"]) assert.deepStrictEqual(rows(o), [], o);
  for (const o of ["xy", "tbd", "n/a", ""]) assert.ok(rows(o).some((m) => /owner \(a name or role\)/.test(m)), o);
});

test("Final Project Task 6: the validator's original example names match the page, and the page tags new answers", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "../../final-project/final-project.js"), "utf8");
  for (const t of helpers.FP_T6_EXAMPLE_TASKS) assert.ok(src.includes(`task: "${t}"`), t);
  assert.ok(/collect: \(inputs\) => \(\{ rows: t6\.getRows\(\), conflictNote: [^\n]*noteRule: t6NoteRule/.test(src) && src.includes("t6NoteRule = V.__meta.helpers.FP_T6_NOTE_RULE"),
    "final-project.js must tag saved Task 6 answers with the current noteRule once the learner edits");
});

test("time and date detection: word boundaries work (templates escaped as \\\\b)", () => {
  for (const s of ["2 PM", "9:00 AM", "2:00pm", "today", "tomorrow", "March 4", "4 March"]) assert.ok(helpers.hasWhen(s), s);
  for (const s of ["room2pm", "item2pm", "12345", "ID 20260304", "abc9:00amx", "SKU-1230"]) assert.ok(!helpers.hasWhen(s), s);
  assert.ok(helpers.hasTime("Call at 2 PM") && helpers.hasDate("Meet March 4") && !helpers.hasTime("Meet March 4"));
});

test("Final Project keyword checks: whole words only; stuffing and filler fail; natural answers pass (red-team F3)", () => {
  const t5 = (Trigger) => ok("fp-t5", { fields: { ...GOOD["fp-t5"].fields, Trigger } }).missing.some((m) => /Trigger/.test(m));
  assert.strictEqual(t5("A customer books a repair job online"), false);
  assert.strictEqual(t5("Whenever a new customer is scheduled"), false);
  for (const t of ["A Facebook message arrives", "Someone updates the notebook", "The owner sends a message"]) assert.strictEqual(t5(t), true, t);
  const t7 = (verify) => ok("fp-t7", { ...GOOD["fp-t7"], verify }).missing;
  assert.deepStrictEqual(t7("I compared every name and amount in the draft against the original email before sending it"), []);
  assert.ok(t7("I made an update to the manufacturer section and it all looked fine to me afterwards").some((m) => /names at least one check/.test(m)));
  const t8 = (explanation) => ok("fp-t8", { ...GOOD["fp-t8"], explanation }).missing;
  assert.deepStrictEqual(t8(GOOD["fp-t8"].explanation), []);
  assert.deepStrictEqual(t8("I'd say no to sharing the password, message the owner straight away, and ask them to create a separate account for the subcontractor so the job can go ahead after that."), []);
  assert.ok(t8("Two-factor authentication matters and passwords must stay private, so I would refuse politely and wait for things to settle down by themselves.").some((m) => /who is told/.test(m)), "authentication is not 'then'");
  assert.ok(t8("owner owner owner owner next next next next access access access owner owner next next access access owner next access").some((m) => /20\+ words/.test(m)), "keyword stuffing");
  assert.ok(t8("owner owners owner's next nexts access accessed accessing accesses then thens account accounts until after owner next access account then until").some((m) => /20\+ words/.test(m)), "repeated variations");
  assert.ok(t8("blah blah blah blah blah blah blah blah blah blah blah blah blah blah blah blah blah blah owner next").some((m) => /20\+ words/.test(m)), "filler with keywords");
});

test("Final Project Task 8: copied feedback fails; an original answer sharing common words passes (Q10)", () => {
  const fb = V.__meta.FP_T8.options.find((o) => o.correct).feedback;
  const t8 = (explanation) => ok("fp-t8", { correct: true, explanation }).missing;
  assert.ok(t8(fb).some((m) => /own words/.test(m)), "pasted feedback");
  assert.ok(t8(fb.replace("Correct. ", "").replace("even under time pressure", "even when time is short")).some((m) => /own words/.test(m)), "lightly edited feedback");
  assert.deepStrictEqual(t8("I won't share the owner's login. I'll tell the owner what happened and ask them to set up separate access for the subcontractor, then confirm with the subcontractor once it works."), []);
});

test("research rules require price-or-not-published, source and date (M-07)", () => {
  const rows = GOOD["l08-compare"].rows;
  assert.strictEqual(ok("l08-compare", { rows: rows.map((r) => ({ ...r, source: "" })) }).ok, false);
  assert.strictEqual(ok("l08-compare", { rows: rows.map((r) => ({ ...r, checked: "" })) }).ok, false);
  assert.strictEqual(ok("l08-compare", { rows: rows.map((r) => ({ ...r, price: "cheap" })) }).ok, false);
});

test("fp-checklist needs all 8, fp-t8 needs the safer option", () => {
  assert.strictEqual(ok("fp-checklist", { checked: [true, true, true, true, true, true, false, true] }).ok, false);
  assert.strictEqual(ok("fp-t8", { ...GOOD["fp-t8"], correct: false }).ok, false);
});

test("wired into the progress core: a stored genuine answer passes, an edit to filler fails", () => {
  const store = { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); } };
  const p = PVAGA.createProgress({ storage: store, rules: V });
  assert.strictEqual(p.recordAttempt("l03-ws", { answer: GOOD["l03-ws"] }).passed, true);
  assert.strictEqual(p.recordAttempt("l03-ws", { answer: { ...GOOD["l03-ws"], error: FILLER } }).passed, false);
});

/* ---------- Correction pass D1–D6: positive and negative fixtures ---------- */
test("D1 naming convention: whole date/version tokens only", () => {
  const rule = (naming) => V["l06-ws"]({ ...GOOD["l06-ws"], rows: GOOD["l06-ws"].rows.map((r, i) => (i === 1 ? { ...r, naming } : r)) });
  for (const n of ["YYYY-MM-DD_Topic", "Report_v01", "Proposal v2", "ProposalV2", "2026-11_Report", "Report_20261114", "14112026_Report",
                   "ClientName_Report_[date]", "Topic - version 3", "Invoice_REV02", "yyyymmdd_invoice", "Notes_MMM_YY", "Report_vX"]) assert.equal(rule(n).ok, true, n);
  for (const n of ["Client address list", "Odd addenda", "Hidden summary", "Commander notes", "Report_final", "Vendor contract", "Addendum"]) assert.equal(rule(n).ok, false, n);
});

test("D2 version rule must name how versions are marked", () => {
  const rule = (versionRule) => V["l06-ws"]({ ...GOOD["l06-ws"], versionRule }).ok;
  for (const t of ["Drafts use v01, v02; the approved file is renamed FINAL and moved",
                   "Every time I edit a file I save a new version with the next number",
                   "Older revisions go into the 03_Archive folder at the end of each week",
                   "Keep one working draft and mark the signed copy as final in its name",
                   "We never overwrite; each change gets V2, V3 and so on in the file name"]) assert.equal(rule(t), true, t);
  for (const t of ["Files are named nicely and kept somewhere safe always",
                   "I will keep everything organised in the right folders for the client",
                   "Make sure names are consistent and easy to understand for everyone"]) assert.equal(rule(t), false, t);
});

test("D3 quality check must say how the work was checked", () => {
  const rule = (qaCheck) => V["l07-ws"]({ ...GOOD["l07-ws"], qaCheck }).ok;
  for (const t of ["I compared every cleaned row with the original export before saving",
                   "Counted the rows before and after cleaning to make sure none were lost",
                   "Spot-checked ten random records against the source sheet for typos",
                   "Double checked that each phone number now uses the same +63 format",
                   "I'll verify the totals match the original file and review blank cells",
                   "Cross-checked the emails with the CRM export and confirmed no duplicates"]) assert.equal(rule(t), true, t);
  for (const t of ["I looked at the sheet and it seemed fine to me",
                   "Everything looks good and clean now and ready to send over",
                   "The data is tidy and I am happy with how it turned out", "I used a checklist and it all looks fine now honestly"]) assert.equal(rule(t), false, t);
});

test("D4 never-paste list must name a kind of data", () => {
  const rule = (neverPaste) => V["l11-ws"]({ ...GOOD["l11-ws"], neverPaste }).ok;
  for (const t of ["Customer names, phone numbers and home addresses",
                   "Never paste passwords, bank details or card numbers into any AI tool",
                   "Anything personal or confidential from the client's files",
                   "Salary figures, contracts and medical information about staff",
                   "No order numbers or e-mail addresses from the support inbox",
                   "Client data of any kind, including IDs and dates of birth"]) assert.equal(rule(t), true, t);
  for (const t of ["I will be careful with everything I paste",
                   "Only paste what is really needed for the job and nothing more",
                   "Think twice before using these tools for any of the work"]) assert.equal(rule(t), false, t);
});

test("D5 keyboard mashes are not words (heuristic); abbreviations and real words still count", () => {
  const H = V.__meta.helpers;
  assert.equal(H.wordCount("asdf qwer zxcv hjkl"), 2, "asdf and qwer have a vowel and still count (heuristic)");
  assert.equal(H.wordCount("qwrt zxcv hjkl bnmp"), 0);
  // Common abbreviations and vowel-less English words that use y still count
  assert.equal(H.wordCount("Update the SOP and the CRM, export a PDF and CSV"), 10);
  assert.equal(H.wordCount("Send the URL by SMS before the mtg, RSVP by 3 PM PST"), 12);
  assert.equal(H.wordCount("Why my gym rhythm try"), 5);
  // Numbers, mixed tokens and non-ASCII words are untouched
  assert.equal(H.wordCount("Call 0917 at 2pm about Q3 kpis"), 7);
  assert.equal(H.wordCount("Nag-follow up na ako sa kliyente, salamat"), 7);
  assert.equal(H.isMash("ltd"), false);
  assert.equal(H.isMash("xkcd"), true, "a heuristic: some real tokens are treated as mashes");
  // Effect on a written rule
  assert.equal(V["l03-ws"]({ ...GOOD["l03-ws"], clarify: "asdf qwer zxcv hjkl bnmv tyui" }).ok, false);
});

test("D6 Calendar Plan time zone must look like a time zone", () => {
  const H = V.__meta.helpers;
  for (const t of ["Manila (UTC+8)", "UTC+8", "GMT -5", "PHT", "pst", "EST/EDT", "Berlin", "Client's local time", "Asia/Manila", "Philippine time", "UTC"]) assert.equal(H.hasTimeZone(t), true, t);
  for (const t of ["ok", "x", "tbd", "n/a", "?", "123", "same", "qwrt", ""]) assert.equal(H.hasTimeZone(t), false, t);
  const rows = GOOD["l05-ws"].rows;
  assert.equal(V["l05-ws"]({ rows: rows.map((r, i) => (i === 1 ? { ...r, tz: "ok" } : r)) }).ok, false);
  assert.equal(V["l05-ws"]({ rows }).ok, true);
});
