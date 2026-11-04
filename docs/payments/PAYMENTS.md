# Payments and donations

How "Support the vision" takes money, from the simplest option to a full integration. Nothing here is live until you set it up. The app never handles card details in any option below.

> Read the whole of section 6 (safety rules) before you start. Secret keys must never appear in frontend code, the repository, screenshots or chat.

---

## 1. Paystack Payment Page (no code, recommended first)

Best for: getting donations working this week.

1. Create a Paystack account at paystack.com. A starter (individual) account works for small amounts; a registered business unlocks higher limits and settlements to a business account.
2. Dashboard → **Payments → Payment Pages → Create page**.
   - Type: **Single payment**. Leave the amount **blank** so donors choose it.
   - Name: "Support ScholarsGram". Description: one or two lines from the Support sheet.
   - Optional: add a field "Name to show on the supporters wall (optional)" and a "Show my name" checkbox.
   - Redirect after payment: `https://scholarsgram.vercel.app/#/tracker?thanks=1` (optional).
3. Copy the page link, e.g. `https://paystack.shop/pay/scholarsgram`.
4. Set it in `js/support.js`:
   ```js
   paystackUrl: 'https://paystack.shop/pay/scholarsgram',
   ```
   (or inject it from an environment variable at build time).
5. Done. The donate block switches from "opening soon" to amount chips (₦1,000 / ₦2,500 / ₦5,000 / ₦10,000 / Other). Each chip opens the Paystack page in a new tab; the donor confirms the amount there.

What you get: Paystack hosts the checkout, sends the receipt, handles cards, bank transfer and USSD, and settles to your bank. What you don't get: an in-app supporters list or "thank you" state. That needs option 2.

---

## 2. Paystack Popup with your own amounts (server functions)

Best for: in-app thank-you, a supporters wall, and records in Supabase.

### 2.1 Environment variables (Vercel → Settings → Environment Variables)

| Name | Where | Notes |
|---|---|---|
| `PAYSTACK_PUBLIC_KEY` | client | `pk_test_…` / `pk_live_…`. Safe to expose. |
| `PAYSTACK_SECRET_KEY` | server only | `sk_test_…` / `sk_live_…`. Never in the browser. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | server only | To write `donations` rows. |
| `DONATION_CURRENCY` | server | `NGN` (amounts in kobo: ₦1 = 100). |

### 2.2 Flow

```
Browser                         Vercel function                 Paystack                Supabase
  │ POST /api/donate/init  ───────▶ validate amount (₦100–₦5,000,000)
  │   {amount, name?, showName}      create reference sg_<uuid>
  │                                  POST /transaction/initialize ─▶
  │                                  insert donations(status=pending) ─────────────────────────▶
  │ ◀── {access_code, reference}
  │ PaystackPop.resumeTransaction(access_code)
  │ ── onSuccess(reference) ──▶ GET /api/donate/verify?reference=…
  │                                  GET /transaction/verify/:ref ─▶
  │                                  update donations(status=success) ─────────────────────────▶
  │ ◀── {status:'success'}  → show thank-you
                                    POST /api/paystack/webhook ◀── charge.success (source of truth)
```

The webhook is the source of truth. The verify call only gives the donor a fast thank-you.

### 2.3 Initialize (`api/donate/init.js`)

```js
import crypto from 'node:crypto';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { amount, name = '', showName = false, email } = req.body || {};
  const naira = Number(amount);
  if (!Number.isFinite(naira) || naira < 100 || naira > 5_000_000) return res.status(400).json({ error: 'amount' });
  const reference = 'sg_' + crypto.randomUUID();
  const r = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: Math.round(naira * 100), currency: 'NGN', reference,
      email: email || `donor+${reference}@scholarsgram.app`,          // Paystack requires an email
      metadata: { purpose: 'donation', show_name: !!showName, display_name: String(name).slice(0, 40) } })
  }).then(x => x.json());
  if (!r.status) return res.status(502).json({ error: 'paystack' });
  await supabaseInsert('donations', { reference, amount_kobo: Math.round(naira * 100), currency: 'NGN', status: 'pending',
    display_name: String(name).slice(0, 40) || null, show_on_wall: !!showName });
  res.json({ access_code: r.data.access_code, reference });
}
```

### 2.4 Verify (`api/donate/verify.js`)

```js
export default async function handler(req, res) {
  const ref = String(req.query.reference || '');
  if (!/^sg_[0-9a-f-]{36}$/.test(ref)) return res.status(400).end();
  const r = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(ref)}`,
    { headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` } }).then(x => x.json());
  const ok = r.status && r.data.status === 'success';
  if (ok) await markSuccess(ref, r.data);       // same idempotent function the webhook uses
  res.json({ status: ok ? 'success' : r.data?.status || 'unknown' });
}
```

### 2.5 Webhook (`api/paystack/webhook.js`)

Set the webhook URL in Paystack → Settings → API Keys & Webhooks: `https://scholarsgram.vercel.app/api/paystack/webhook`.

```js
import crypto from 'node:crypto';
export const config = { api: { bodyParser: false } };       // need the raw body for the signature
export default async function handler(req, res) {
  const raw = await new Promise(r => { let d = ''; req.on('data', c => d += c); req.on('end', () => r(d)); });
  const sig = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY).update(raw).digest('hex');
  const given = String(req.headers['x-paystack-signature'] || '');
  if (given.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(given))) return res.status(401).end();
  const evt = JSON.parse(raw);
  if (evt.event === 'charge.success') await markSuccess(evt.data.reference, evt.data);
  if (evt.event === 'refund.processed') await markRefunded(evt.data.transaction_reference);
  res.status(200).end();                                      // reply fast; Paystack retries on non-2xx
}
// Idempotent by reference: a unique index on donations.reference + "where status <> 'success'" guard.
async function markSuccess(reference, data) {
  await supabaseUpdate('donations', { reference, status_not: 'success' },
    { status: 'success', paid_at: data.paid_at, channel: data.channel, amount_kobo: data.amount, paystack_id: data.id });
}
```

Rules: verify the signature on the **raw** body before parsing; ignore unknown events; never trust the amount from the browser; treat repeated deliveries as no-ops (idempotent by `reference`).

### 2.6 Client (`js/support.js`)

Load `https://js.paystack.co/v2/inline.js` only when the donor taps an amount, call `/api/donate/init`, then:

```js
const pop = new PaystackPop();
pop.resumeTransaction(access_code, { onSuccess: t => verify(t.reference), onCancel: () => toast('Payment cancelled') });
```

Add `https://js.paystack.co` to `script-src` and `https://api.paystack.co` + `https://checkout.paystack.com` to `connect-src`/`frame-src` in the CSP.

### 2.7 Table

See `supabase/drafts/v6_schema_draft.sql` → `donations`. Only admins read it; the public supporters wall is a view that returns `display_name` and month for rows where `show_on_wall` and `status = 'success'`. No amounts on the public wall unless you decide otherwise.

---

## 3. Monthly supporters (Paystack Plans and Subscriptions)

1. Dashboard → **Products → Plans → Create plan**: "Monthly supporter", interval **monthly**, amount e.g. ₦2,000 (one plan per tier).
2. Initialize a transaction with `plan: 'PLN_xxx'` (amount is taken from the plan). Paystack creates the subscription after the first charge.
3. Webhooks to handle: `subscription.create`, `charge.success` (each month), `invoice.payment_failed`, `subscription.not_renew`, `subscription.disable`.
4. Store `subscriptions(subscription_code, email_token, plan_code, status, next_payment_date)`.
5. Let supporters cancel: send them the Paystack-managed link (`/subscription/:code/manage/link`) or call `subscription/disable` with the `email_token`.

Requires an email address, so only offer monthly support to signed-in members, and say clearly how to cancel.

---

## 4. Alternatives

| Provider | Fits when | Notes |
|---|---|---|
| **Flutterwave** | You want more African currencies and mobile money (Ghana, Kenya, Uganda, Rwanda, Francophone Africa) | Similar model: Standard checkout (hosted link) or inline; webhook verification uses a secret hash header (`verif-hash`). Good if many supporters are outside Nigeria but in Africa. |
| **Stripe** | Most supporters pay with international cards (diaspora, UK/US/EU) | Stripe Checkout or Payment Links (no code). Account availability depends on where the business is registered; a Nigerian-registered business generally can't open a Stripe account directly. Verify webhooks with `stripe.webhooks.constructEvent`. |
| **Buy Me a Coffee / Ko-fi / GitHub Sponsors** | You want zero setup and are happy with a third-party page | Fastest; fees and payout options vary; no in-app records. |

You can run Paystack (Nigeria) and one international option side by side: show the second as "Paying from outside Nigeria?" under the amount chips.

---

## 5. Test vs live

- Build everything with **test keys** (`pk_test`, `sk_test`) and Paystack's test cards (e.g. 4084 0840 8408 4081, any future date, CVV 408, OTP 123456). Test failed payments and duplicate webhooks too.
- Use a separate Vercel environment (Preview) with test keys and Production with live keys. Never mix them.
- Switch to live only after the go-live checklist below.

## 6. Safety rules

- Secret keys live only in server environment variables. Rotate immediately if one leaks (Paystack → Settings → API Keys → Generate new).
- Never send the amount, status or reference to Supabase from the browser; only server functions write `donations`.
- Verify every webhook signature; reject anything else with 401.
- Don't store card details, full PANs or bank details. Paystack holds them.
- Rate-limit `/api/donate/init` (e.g. 10/min per IP) to stop abuse.
- Donations are not purchases: don't promise features in return. If you later give perks, check tax and consumer rules first.

## 7. Refunds and receipts

- Refunds: Paystack Dashboard → Transactions → the payment → **Refund**, or `POST /refund` from an admin-only server function. Mark the row `refunded` from the `refund.processed` webhook.
- Receipts: Paystack emails a receipt automatically when an email is supplied. For a custom thank-you email, send it from the webhook handler (Resend, Postmark or Supabase SMTP).
- Keep a simple monthly export (CSV from Supabase) for your records and any tax filing.

## 8. Go-live checklist

- [ ] Paystack account verified (KYC complete) and settlement bank added
- [ ] Payment Page link set in `CONFIG.support.paystackUrl` (option 1) **or** functions deployed with live keys (option 2)
- [ ] Webhook URL set; a test event returns 200; signature check rejects a tampered body
- [ ] Duplicate webhook delivery doesn't create a second success
- [ ] Thank-you state shows after payment; cancel shows "Payment cancelled"
- [ ] CSP updated for Paystack domains
- [ ] Supporters wall shows only opted-in names
- [ ] "Your data" page mentions donations (what's stored: reference, amount, optional name)
- [ ] Refund tested once in test mode
