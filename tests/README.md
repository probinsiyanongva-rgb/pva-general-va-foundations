# General Admin VA v2.0 — regression suite

Runs against the repository root served by Cloudflare's own Pages runtime
(`wrangler pages dev`), so routing, `_headers` and 404 handling match Cloudflare.
Browser: the system Google Chrome (`channel: "chrome"`); override with `PVA_BROWSER_CHANNEL`.

```
cd tests
./run_all.sh                                   # branch safety + unit + end-to-end
PVA_BASE_URL=https://<preview>.pages.dev ./run_all.sh   # against a Cloudflare preview
```

| File | Covers |
| --- | --- |
| `run_all.sh` | NT-08 branch safety: `main` and `rc/v2.0-migration` must not move (`production` moves with each release) |
| `unit/cs-isolation.test.js` | RT-36 (files): Customer Support files and the shared files it loads are byte-identical to the baseline |
| `e2e/customer-support-baseline.spec.js` | RT-36 (behaviour): every Customer Support page renders as on the baseline |
| `e2e/site-integrity.spec.js` | Internal links, Cloudflare headers, 404 page |
| `e2e/final-project-t6.spec.js` | Final Project Task 6 learner paths: read-only example rows and editable learner rows; example rows changed before the lock kept as saved and restorable; backup restore; an answer saved before the `noteRule` tag stays complete until edited (also via a legacy backup); a new learner with the earlier weak wording fails; notes where the VA already decided are rejected (AUD-005); new and edited answers use `noteRule` 3, while unedited `noteRule` 2 answers keep their result, certificate and dates |
| `unit/progress-core.test.js` | WP1: storage normalisation, failure modes, V1 read, mastery and rule semantics, Final Project completion, eligibility, `completedAt`, certificate record, backup/restore |
| `e2e/progress-core-browser.spec.js` | WP1 in Chrome: script loading, real localStorage, V1 key untouched, blocked storage |
| `unit/validators.test.js` | WP2: every structure rule — genuine answers pass; empty, filler, copied models and unchanged examples fail; schedule, dataset and research violations; labels never claim correctness |
| `e2e/activities.spec.js` | WP2 activity library on `fixtures/activities-harness.html`: mastery and retry, shuffle, keyboard sorting, written-work checklist, autosave, reveal gating, print sheet, storage banner, contrast, axe-core, 375/320 px |
| `e2e/ga-audit-characterization.spec.js` | Audit C-01/C-02: a wrong-answer, minimal-typing learner must not finish. Pages still affected are marked `test.fail()`; remove a page from `KNOWN_DEFECT` when WP3/WP4 fixes it |
| `e2e/lesson-01.spec.js` | WP3a pilot, Lesson 1 page: wrong answers and filler cannot finish, genuine completion recorded in the v2 store (V1 key untouched), keyboard sort, reload restore with step cap, completed banner, print sheet, axe-core per gated step, no overflow at 375/320 px. `PVA_SHOTS_DIR=<dir>` writes screenshots |
| `e2e/lessons-v2.spec.js` | WP3b, Lessons 2–13 (data in `e2e/lesson-solutions.js`): every gated step starts locked; a genuine learner finishes and completion is recorded in the v2 store; axe-core on each gated step before and after solving; no overflow at 320 px on any step; the correct answer is never the longest option (M-01) and, for the 8 new checks, never the shortest; Lesson 13 step 4 has no overflow after the correct answer at 320–414 px (AUD-001). `PVA_SHOTS_DIR=<dir>` writes screenshots |
| `e2e/lessons-v2-checks.spec.js` | WP3b behaviours: the 8 new checks (wrong answer explained, Continue locked, hint only after the 2nd wrong attempt); U-01 either-answer items; M-09 renewal key; M-02 model answers locked until the work passes; M-10 reload restore and completed banner |

Baselines in `fixtures/` were recorded on `main` @ 5778df5. Never regenerate them on a
later commit: `UPDATE_BASELINE=1` exists only to rebuild them on the baseline itself.

`fixtures/activities-harness.html` is a test-only page (marked `noindex`); its sample items are placeholders, not course content.

The `tests/` folder is never published. Cloudflare Pages runs `bash tools/build-pages.sh`,
which copies only the site files into `dist/` (the build output directory), so `tests/`,
`tools/`, `readme.md` and `netlify.toml` stay in the repository only. The suite itself still
serves the repository root, because `fixtures/activities-harness.html` is loaded from
`/tests/fixtures/`. To check the published output locally:

```
bash tools/build-pages.sh && rm -rf /tmp/pva-dist && mv dist /tmp/pva-dist
npx wrangler pages dev /tmp/pva-dist --port 8791   # in another terminal, from tests/
PVA_BASE_URL=http://127.0.0.1:8791 npx playwright test $(ls e2e/*.spec.js | grep -v activities.spec)
```

Move `dist/` out of the repository first: `site-integrity.spec.js` scans the repository
folder for pages, and a `dist/` copy inside it would be checked as `/dist/...` links.
