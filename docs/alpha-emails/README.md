# Alpha emails: what to paste where

Supabase sends only account emails (confirm, reset, change email). Everything else, like the invitation and the welcome note, you send yourself. All text below is ready to use.

## 1. Before inviting anyone: set up a real sender (important)
The built-in Supabase sender allows only a few emails an hour for the whole project, and shows "Supabase Auth" as the sender. With even a handful of alpha testers signing up in one evening, confirmation emails will be delayed or dropped.
1. Create a free account at a transactional email service (Resend is the simplest; Brevo and Postmark also work).
2. Verify a sending address on a domain you own, for example `hello@yourdomain`. No domain yet? Buy a cheap one; sending from a free Gmail address will land in spam.
3. In Supabase: **Authentication, Emails, SMTP Settings**, switch on custom SMTP and paste the host, port, username and password from the service.
4. Set **Sender name** to `ScholarsGram` and the sender address to your verified one.

## 2. Paste the three templates
In Supabase: **Authentication, Emails, Templates**.

| Supabase template | File | Subject line |
|---|---|---|
| Confirm signup | `confirm-signup.html` | Welcome to ScholarsGram. Confirm your email |
| Reset password | `reset-password.html` | Reset your ScholarsGram password |
| Change email address | `change-email.html` | Confirm your new ScholarsGram email |

Open each file, copy everything, paste into the template box, and set the subject. Send yourself a test by signing up with a spare address (check spam too).

The mascot image loads from `scholarsgram.vercel.app/brand/mascot/`, so merge and deploy this change first.

## 3. The invitation (send yourself, personally)
Subject: **You're invited to the ScholarsGram alpha**

> Hi {first name},
>
> I'm building ScholarsGram, a calm place to track every scholarship, admission and job application, and to learn from people who are one step ahead of you. I'd love you to be one of the first to try it.
>
> It's early, so you may hit rough edges. That's exactly why I'm asking you: tell me what's confusing, what's missing, and what you'd use every week.
>
> 1. Open https://scholarsgram.vercel.app
> 2. Create your account and confirm your email
> 3. Add one application you're working on right now
> 4. Tap Support the vision, then Send feedback, and tell me one thing
>
> Your applications are private. Nothing is shared with anyone unless you choose to.
>
> Thank you for helping shape this.
> {your name}

## 4. A welcome note after they join (optional, send by hand)
Subject: **Thanks for joining the alpha**

> Hi {first name}, thanks for trying ScholarsGram. If anything feels off, use Send feedback inside the app (it reaches me directly). I read every message, and I'll tell you what changes because of it.
> {your name}

## 5. Small touches that read as premium
- Always send from a named sender (`ScholarsGram`), never "no-reply".
- Keep subject lines short and warm, without exclamation marks or ALL CAPS.
- Reply to feedback quickly, by name. In an alpha, a fast personal reply is the most premium thing you can offer.
- Name the alpha group (for example "Founding members") and use it in the invitation.
