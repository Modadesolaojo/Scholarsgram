# ScholarsGram v6 — Design system

Reference: `css/styles.css`. Tokens are CSS custom properties on `:root` and `[data-theme="dark"]`.

## 1. The four rules

1. **Calm base, meaningful colour.** Backgrounds and text are neutral. Colour only marks a category, a status, a stage or an alert. Never decoration.
2. **One accent per pillar.** Tracker = cobalt, Hub = sunset, Cohorts = violet, Admin = slate. The accent appears in the active nav icon, the active tab underline, the page icon tile and empty states. Primary buttons are always cobalt.
3. **Glass only where things float, plus story cards.** Header, mobile bottom bar, menus, modals, toasts, the selection bar, and (v6) success story cards. Every other card and list is solid so scrolling stays fast on low-end Android. Blur is never applied full-page.
4. **One scale for everything.** Type 12 / 13 / 15 / 17 / 20 / 26. Spacing 4 / 8 / 12 / 16 / 24 / 32. Radii 8 / 12 / 16 / pill.

## 2. Palette

| Role | Light | Dark | Used for |
|---|---|---|---|
| `--brand` cobalt | `#3358FF` | `#7B93FF` | Primary buttons, links, Tracker accent, Scholarship, Submitted |
| `--sun` sunset | `#F26A2E` | `#FF9562` | Hub accent, Job, "due soon", Waitlisted, Opportunity |
| `--violet` | `#7C4DFF` | `#A98BFF` | Cohorts accent, Admission, Awaiting decision, your DM bubbles, Event |
| `--mint` | `#0FA97A` | `#34D399` | Offer, Complete, Proven, Grant, success |
| `--rose` | `#E8365A` | `#FB7189` | Overdue, Rejected, live, unread, danger |
| `--gold` | `#D99A00` | `#F5C443` | Interview, Ready, pending review, reviewer notes |
| `--sky` | `#0B93D9` | `#4CC0F5` | Preparing, In progress |
| `--slate` | `#64748B` | `#94A3B8` | Planning, Not started, General, Admin accent |

Each colour has a `-soft` tint for backgrounds. Neutrals: `--bg #F8F7F4`, `--surface #FFF`, `--surface-2 #F1F0EC`, `--text #15161C`, `--muted #5F6270`, `--faint #9A9CA8`, `--line #E7E5E0` (dark equivalents in the CSS).

Colour role classes: add `c-brand`, `c-sun`, `c-violet`, `c-mint`, `c-rose`, `c-gold`, `c-sky`, `c-slate` or `c-faint` to any element and use `var(--c)` / `var(--cs)` inside it.

## 3. Mappings

| Thing | Colour |
|---|---|
| Category: Admission / Scholarship / Grant / Job / General | violet / brand / mint / sun / slate |
| Status: Planning, Preparing, Submitted, Awaiting, Interview, Offer, Waitlisted, Rejected, Withdrawn | slate, sky, brand, violet, gold, mint, sun, rose, faint |
| Task: Not started, In progress, Ready, Complete, Not required | slate, sky, gold, mint, faint |
| Cohort stage 0–4 | slate, sky, brand, sun, mint |
| Hub: Opportunity, Event, Live session, Story, Update | sun, violet, rose, mint, brand |
| Submission: Draft, Pending, Changes requested, Rejected, Approved, Published, Archived | slate, gold, sun, rose, sky, mint, faint |

## 4. Brand mark

**v6.1:** the mark is the mascot "Scholar" hugging the gold S book (`logoMark()`), 34 px in the header, 64–72 px on welcome screens, also used for the favicon and image exports. It is static in the header and bobs on hover. The previous description below is kept for history.


Rounded square with a cobalt → violet gradient, white "S", small gold four-point star top right. In-app size 30px; welcome 52px. The star is the only gold-on-brand use.

## 5. Components

- **Buttons**: `btn-primary` (cobalt, soft shadow), `btn-ghost` (outlined), `btn-danger` (rose text), `btn-sm`, `link-btn` (text only). Height 36 (30 small).
- **Tags** (`.tag`): 22px tinted label for category and type. **Status pills** (`.st`): dot + label; as a `<select>` they are inline editors.
- **Tabs** (`.chip` inside `.toolbar`): text with an accent underline. **Segmented control** (`.seg`): view toggles and settings.
- **Tiles**: KPI cards with a coloured icon and a soft corner circle.
- **Lists**: single bordered container with dividers (Threads style), never stacks of cards for feeds.
- **Modals**: 20px radius, sticky header and footer, Escape closes.
- **Toasts**: dark pill bottom centre, 2.8s.
- **Empty states**: accent-tinted icon tile, one sentence, one action.

## 6. Layout

- Desktop: header 60px; grid `220px | content | 280px`; content max 640px. Wide pages (board, analytics, documents, hub browse, messages, admin) drop the right rail.
- ≤1100px: right rail hidden.
- ≤760px: left nav hidden, mobile sub-tabs at top of each pillar, bottom bar (Tracker, Hub, Cohorts, Messages), DMs become one screen at a time.
- Must work at 320px width with no horizontal page scroll.

## 7. Motion

General: short and purposeful, transform and opacity only, no layout shift. 150–250 ms for UI feedback, 350–600 ms for celebratory moments. `prefers-reduced-motion` turns every animation off (global rule at the end of the base styles); the dice lands instantly and the mascot is static.

### 7.1 Reactions (Cohorts)
| Reaction | On | Off (undo) |
|---|---|---|
| Helped (bulb) | icon fills with a 22% brand tint and glows; spring scale 1 → 1.32 (−8°) → 0.92 → 1 over 550 ms (`cubic-bezier(.34,1.56,.64,1)`); radial pulse expands to 1.9× and fades | 350 ms shrink to 0.85 and back at 60% opacity |
| Same here (hand) | high five: rotate 0 → −18° (scale 1.15) → +8° → 0 over 500 ms from the wrist; 8-ray conic burst scales 0.5 → 1.5 and fades | same quiet shrink |
| Been there (compass) | needle spins 380° and settles at 360° over 600 ms | same quiet shrink |
| Count | rolls up from below (420 ms spring) | rolls down from above (360 ms) |

Classes: `.fx-on`, `.fx-off` on the button, `.roll-up`, `.roll-dn` on the count; added by `reactFX()` and removed after 650 ms.

### 7.2 Post buttons
`.glow-post`: violet ring + soft shadow "breathing" (2.4 s, 3 cycles, then rest); hover/focus shows a stronger ring. Never on disabled buttons.

### 7.3 Story cards
- Rise and fade in on scroll (IntersectionObserver, 12% threshold): translateY 34 px → 0, scale .97 → 1, 600–800 ms, staggered 80 ms by position.
- Desktop pointer tilt: rotateX/Y up to 6°, with a moving specular highlight; resets on leave.
- Photo parallax: ±12 px based on position in the viewport (rAF-throttled scroll).
- Landing strip drifts (60 s loop) and pauses on hover, focus or touch.
- Glass recipe: 72→46% surface gradient, `backdrop-filter: blur(18px) saturate(170%)`, 1 px light border, inner top highlight, soft drop shadow; brand-gradient ring around the photo; tip as a gold pull quote.

### 7.4 Mascot
- Idle: bob ±6 px (2 s ease-in-out), shadow scales in sync, book glow pulses (2.4 s), star twinkles (3 s), blink every ~4 s.
- Splash: springs in from below with a squash on landing (700 ms), wordmark fades in, whole splash fades/scales out (450 ms).
- Loader: "read" mood + three bouncing dots (violet, cobalt, gold).
- Wave (landing): one arm waves ±18° every 1.1 s.

## 7a. Mascot ("Scholar")
- A small ghost, cobalt → violet body (`#6E8BFF → #3D5BFF → #6A4BFF → #9A6BFF`), soft white specular, gold book (`#FFD25E → #F2A81D`) with an "S" and the four-point brand star, pink blush, determined smile.
- Sizes: 48 px (loaders), 64–72 px (empty states, callouts), 96–120 px (splash, prompts, landing).
- Moods: calm, happy, wave, read, celebrate (star eyes, book raised above the head, confetti). Celebrate is only for good news: Interview, Waitlisted, Offer, Got it. Never use the mascot as a button or to show errors; keep it for waiting, emptiness and celebration.

## 8. Writing

- Plain, warm, specific. No exclamation marks in UI except celebrations. No emojis.
- Buttons say what happens: "Submit for review", "Edit and resubmit", "Review and merge records".
- Privacy notes are one line, under the action they relate to.

## 9. Accessibility

- All interactive elements are buttons, links or form controls, or have `role="button"` + `tabindex="0"` + Enter/Space handling.
- Visible focus ring (2px cobalt). Labels on every field. `aria-live` on main content, toasts and message log. `aria-pressed` on toggles, `aria-current` on the active pillar.
- Contrast: body text ≥ 4.5:1 in both themes; status text uses the saturated colour on its soft tint.
