# Stage 1 Auth screenshots

Paired captures compare the existing approved templates using isolated UI fixtures; they are not real-service acceptance evidence. See [AUTH.md](AUTH.md) for the remaining email-inbox checks and functional availability differences. No CSS or account template layout was redesigned.

## 1320px · light

| Screen | Before | After |
| --- | --- | --- |
| landing | [Before](screenshots/before-1320-light-landing.jpg) | [After](screenshots/after-1320-light-landing.jpg) |
| tracker | [Before](screenshots/before-1320-light-tracker.jpg) | [After](screenshots/after-1320-light-tracker.jpg) |
| login | [Before](screenshots/before-1320-light-login.jpg) | [After](screenshots/after-1320-light-login.jpg) |
| signup | [Before](screenshots/before-1320-light-signup.jpg) | [After](screenshots/after-1320-light-signup.jpg) |
| forgot | [Before](screenshots/before-1320-light-forgot.jpg) | [After](screenshots/after-1320-light-forgot.jpg) |
| sent | [Before](screenshots/before-1320-light-sent.jpg) | [After](screenshots/after-1320-light-sent.jpg) |
| verification | [Before](screenshots/before-1320-light-verification.jpg) | [After](screenshots/after-1320-light-verification.jpg) |
| account | [Before](screenshots/before-1320-light-account.jpg) | [After](screenshots/after-1320-light-account.jpg) |
| reset | [Before](screenshots/before-1320-light-reset.jpg) | [After](screenshots/after-1320-light-reset.jpg) |

## 1320px · dark

| Screen | Before | After |
| --- | --- | --- |
| landing | [Before](screenshots/before-1320-dark-landing.jpg) | [After](screenshots/after-1320-dark-landing.jpg) |
| tracker | [Before](screenshots/before-1320-dark-tracker.jpg) | [After](screenshots/after-1320-dark-tracker.jpg) |
| login | [Before](screenshots/before-1320-dark-login.jpg) | [After](screenshots/after-1320-dark-login.jpg) |
| signup | [Before](screenshots/before-1320-dark-signup.jpg) | [After](screenshots/after-1320-dark-signup.jpg) |
| forgot | [Before](screenshots/before-1320-dark-forgot.jpg) | [After](screenshots/after-1320-dark-forgot.jpg) |
| sent | [Before](screenshots/before-1320-dark-sent.jpg) | [After](screenshots/after-1320-dark-sent.jpg) |
| verification | [Before](screenshots/before-1320-dark-verification.jpg) | [After](screenshots/after-1320-dark-verification.jpg) |
| account | [Before](screenshots/before-1320-dark-account.jpg) | [After](screenshots/after-1320-dark-account.jpg) |
| reset | [Before](screenshots/before-1320-dark-reset.jpg) | [After](screenshots/after-1320-dark-reset.jpg) |

## 390px · light

| Screen | Before | After |
| --- | --- | --- |
| landing | [Before](screenshots/before-390-light-landing.jpg) | [After](screenshots/after-390-light-landing.jpg) |
| tracker | [Before](screenshots/before-390-light-tracker.jpg) | [After](screenshots/after-390-light-tracker.jpg) |
| login | [Before](screenshots/before-390-light-login.jpg) | [After](screenshots/after-390-light-login.jpg) |
| signup | [Before](screenshots/before-390-light-signup.jpg) | [After](screenshots/after-390-light-signup.jpg) |
| forgot | [Before](screenshots/before-390-light-forgot.jpg) | [After](screenshots/after-390-light-forgot.jpg) |
| sent | [Before](screenshots/before-390-light-sent.jpg) | [After](screenshots/after-390-light-sent.jpg) |
| verification | [Before](screenshots/before-390-light-verification.jpg) | [After](screenshots/after-390-light-verification.jpg) |
| account | [Before](screenshots/before-390-light-account.jpg) | [After](screenshots/after-390-light-account.jpg) |
| reset | [Before](screenshots/before-390-light-reset.jpg) | [After](screenshots/after-390-light-reset.jpg) |

## 390px · dark

| Screen | Before | After |
| --- | --- | --- |
| landing | [Before](screenshots/before-390-dark-landing.jpg) | [After](screenshots/after-390-dark-landing.jpg) |
| tracker | [Before](screenshots/before-390-dark-tracker.jpg) | [After](screenshots/after-390-dark-tracker.jpg) |
| login | [Before](screenshots/before-390-dark-login.jpg) | [After](screenshots/after-390-dark-login.jpg) |
| signup | [Before](screenshots/before-390-dark-signup.jpg) | [After](screenshots/after-390-dark-signup.jpg) |
| forgot | [Before](screenshots/before-390-dark-forgot.jpg) | [After](screenshots/after-390-dark-forgot.jpg) |
| sent | [Before](screenshots/before-390-dark-sent.jpg) | [After](screenshots/after-390-dark-sent.jpg) |
| verification | [Before](screenshots/before-390-dark-verification.jpg) | [After](screenshots/after-390-dark-verification.jpg) |
| account | [Before](screenshots/before-390-dark-account.jpg) | [After](screenshots/after-390-dark-account.jpg) |
| reset | [Before](screenshots/before-390-dark-reset.jpg) | [After](screenshots/after-390-dark-reset.jpg) |

## Enabled mock-Auth flows

| Screen | 1320px | 390px |
| --- | --- | --- |
| login | [Desktop](screenshots/enabled-1320-login.jpg) | [Mobile](screenshots/enabled-390-login.jpg) |
| verification | [Desktop](screenshots/enabled-1320-verification.jpg) | [Mobile](screenshots/enabled-390-verification.jpg) |
| account | [Desktop](screenshots/enabled-1320-account.jpg) | [Mobile](screenshots/enabled-390-account.jpg) |
| reset | [Desktop](screenshots/enabled-1320-reset.jpg) | [Mobile](screenshots/enabled-390-reset.jpg) |

## Recovery callback fix (PR #4 follow-up)

Baseline is PR #4 commit 7a1f937968ab4f781809d97a45d567b89fb35dd2. Isolated mocked Auth supplies the same recovery event to both versions; no production session or inbox is simulated. All six paired JPEGs are byte-identical, with deterministic animation randomness and reduced motion.

| Width | Screen | Before | After |
| --- | --- | --- | --- |
| 1320 | forgot | [Before](recovery-screenshots/before-1320-forgot.jpg) | [After](recovery-screenshots/after-1320-forgot.jpg) |
| 1320 | sent | [Before](recovery-screenshots/before-1320-sent.jpg) | [After](recovery-screenshots/after-1320-sent.jpg) |
| 1320 | reset | [Before](recovery-screenshots/before-1320-reset.jpg) | [After](recovery-screenshots/after-1320-reset.jpg) |
| 390 | forgot | [Before](recovery-screenshots/before-390-forgot.jpg) | [After](recovery-screenshots/after-390-forgot.jpg) |
| 390 | sent | [Before](recovery-screenshots/before-390-sent.jpg) | [After](recovery-screenshots/after-390-sent.jpg) |
| 390 | reset | [Before](recovery-screenshots/before-390-reset.jpg) | [After](recovery-screenshots/after-390-reset.jpg) |
