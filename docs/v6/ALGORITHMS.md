# ScholarsGram v6 — Algorithms

All rules are deterministic and explainable. Reference code: `js/pipeline.js`, `analytics.js`, `cohorts.js`.

## 1. Pipeline progress

Weights: Not started 0 · In progress 0.4 · Ready 0.8 · Complete 1 · Not required excluded.

$$\text{progress} = \frac{\sum_{t \in T} w(t)}{|T|} \times 100, \quad T = \text{tasks not marked Not required}$$

The same formula per group gives group progress. "x of y complete" counts only Complete.

## 2. Recommended Next Action

Candidates: tasks not Complete and not Not required, excluding optional tasks that haven't been started. Each gets a score and reasons; the highest wins and the two strongest reasons are shown.

| Factor | Points | Reason shown |
|---|---|---|
| Importance (low 1, medium 2, high 3, critical 4) × 10 | 10–40 | "Critical requirement" (critical only) |
| Before submission and task is after-submission | −40 | |
| After submission and task is before-submission | −25 | |
| After submission and task is after-submission | +15 | "Relevant now that you've submitted" |
| Depends on someone else and not started | +18 | "Depends on a recommender, so starting early reduces risk" |
| Status Ready | +14 | "Almost done. Finishing it clears a requirement" |
| Status In progress | +8 | "Already in progress" |
| Task overdue | +40 | "This task is overdue" |
| Task due in ≤ 3 days / ≤ 7 days | +26 / +14 | "Task due in N days" / "Task due this week" |
| Application deadline in ≤ 7 days (pre-submission) | +22 | "Your application deadline is approaching" |
| Application deadline in ≤ 14 days | +10 | "Deadline in under two weeks" |
| Large effort and deadline in ≤ 21 days | +8 | "Large task, so it needs lead time" |
| Small effort and nothing else applies | +4 | "Quick win, under an hour" |

Ties break by checklist order. Across applications, the right rail and Pipeline page sort by each application's top score.

## 3. Tracker sorting

Deadline sort: active before decided; active and overdue first; then ascending deadline; no deadline last.

## 4. Analytics

- Pending decisions = Submitted + Awaiting + Interview.
- Decisions = Offer + Waitlisted + Rejected.
- Offer rate = Offers ÷ Decisions. Decisions resolved = Decisions ÷ (Decisions + Pending).
- Overdue = before submission (Planning or Preparing) with a past deadline.
- Sankey: category → stage group (Preparing = Planning + Preparing, Submitted = Submitted + Awaiting, then Interview, Offer, Waitlisted, Rejected, Withdrawn). Band width ∝ count. Current state only.

## 5. Cohorts "Step ahead" ranking

For a post p and viewer v in the same cohort, let d = p.stage − v.stage.

$$\text{score} = \text{boost}(d) \times \frac{2H + 2B + S + 2C + 5}{(t + 2)^{1.2}}$$

boost: d = 1 → 3 · d = 2 → 2 · d = 0 → 1.5 · d ≥ 3 → 1.2 · d < 0 → 0.6 · viewer not in cohort → 0.8.
H, B, S = Helped, Been there, Same here; C = replies; t = age in hours.

Run server-side (SQL or RPC) with cursor pagination.

## 6. Proven

A person is Proven in a cohort when their private outcome is `passed`. Only the boolean is exposed. Posts and replies in that cohort show the mark.

## 7. Small-group privacy

Any count between 1 and 4 is shown as `<5` (stage counts, applicants, members).

## 8. Hub ordering

Live sessions now (started < 90 min ago) → upcoming events by start time → others by deadline (Closing soon) or by publish time (Newest). Ended events are hidden.

## 9. DM safety checks

- Contact-sharing check (client, optional, once per conversation): email address, Nigerian or international phone numbers, 10+ digit numbers, Instagram/LinkedIn/X/Facebook/WhatsApp/Telegram links. Shows Share or Edit; never blocks. Turned off by "Don't remind me again" or in Profile.
- Scam flag (server, on receive): guarantee/processing fee/pay the fee/send money/Western Union/bitcoin/WhatsApp number/registration fee. Shows a warning under the message and on requests.

## 10. Future: where machine learning fits (not in v5)

Order of value once real data exists:

1. Safety classifiers for toxicity and doxxing (launch-ready models, human review).
2. Duplicate-question detection with text embeddings ("already answered in your cohort").
3. Learning-to-rank to replace the hand-set weights in §5 using Helped as the label.
4. Cohort recommendations via collaborative filtering.
5. Cycle timing insights (cohort-level only, e.g. "invites came 3–5 weeks after the deadline").

Never train on DM content. Never use private tracker data without explicit opt-in.

## 11. List import (v6)

- **Delimiter:** count `,` `;` tab `|` outside quotes on the first non-empty line; the most frequent wins. Treated as a table only if ≥ 60% of the first 8 lines contain it; otherwise each line is parsed as free text.
- **CSV parser:** RFC 4180-style quotes (`""` escapes, newlines inside quotes), trims cells, drops empty rows.
- **Free-text lines:** strip bullets/numbering, pull out the first URL and the first date, remove "deadline/due/closes/apply by", split the rest on ` - `, ` – `, ` | `, `;` or ", Capital" → Title, Organisation.
- **Header row:** used when at least one cell matches a known header word and no cell is a URL.
- **Column mapping:** header words first (title/name/opportunity/programme…, organisation/university/company…, deadline/due/closing/date…, link/url/website/apply…, category/type, location/country/city, notes/description/requirements…); then content: > 50% URLs → Link, > 50% dates → Deadline; remaining longest-text columns → Title then Organisation.
- **Dates:** ISO `yyyy-mm-dd` (sure); `a/b/yyyy` (and `.`/`-`): if a > 12 → day/month, if b > 12 → month/day (sure), otherwise **day/month assumed and flagged**; `12 Mar 2027`, `12th of March, 2027`, `March 12, 2027` (sure); `Mar 2027` → last day of the month (flagged); Excel serial numbers 30000–80000 (sure). Two-digit years → 20xx. Invalid calendar dates rejected.
- **Category guess** (first match): scholarship words (scholarship, scholars programme, bursary) → Scholarship; grant/fellowship → Grant; job words (job, intern, trainee, analyst, engineer, officer, associate, developer, manager, role, position, vacancy, NYSC) → Job; degree words (MSc, MPhil, PhD, MBA, LLM, master, bachelor, degree, admission, programme, university) → Admission; else General. A mapped Category column overrides when it contains a known category.
- **Duplicates:** `normTitle(title) + "|" + normTitle(org)` against existing applications and earlier rows in the same file.
- **Hub match:** normalised title equal, or one contains the other when ≥ 8 characters; first published opportunity/event, then cohorts.

## 12. Private-info detection (Library, v6)

Highlight, never auto-delete: emails; Nigerian (`+234`/`0` + 7/8/9 + 0/1 …) and international phone numbers; URLs, `www.`, and LinkedIn/GitHub/Instagram/Twitter/X profile paths; street addresses (number + 1–4 capitalised words + Street/Road/Avenue/Close/Crescent/Way/Lane/Drive/Estate/Layout); names introduced in the text ("My name is …", "I am …", "Name:", sign-offs such as "Regards," followed by 1–3 capitalised words), the user's account name, guest name and each name part ≥ 3 letters. Overlapping matches are merged. "Redact all" replaces each with `[REDACTED]`. The same rules run server-side to give reviewers a warning count.

## 13. Pseudonym checks (v6)

Order: length 3–24 → no email → no link → no 7+ digit run → allowed characters → start/end alphanumeric → reserved words → profanity → not the current or reserved (90-day) name of anyone else (case-insensitive). The owner may reuse their own previous names. One change per 30 days; the first choice doesn't count.
