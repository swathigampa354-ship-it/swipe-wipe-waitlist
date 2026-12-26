# Transactional email integration — optional guarded Resend adapter

Development is default. The outbox stores consent-aware queued confirmation, access, optional double opt-in, invitation, launch and referral messages. No email has been sent. Run `node scripts/email-delivery.mjs` to report queue counts without transmitting any data.

Optional provider (official [Resend API documentation](https://resend.com/docs/api-reference/emails/send-email)). Configure only after owner chooses and approves a provider, verified sender/domain and privacy/legal copy, and verifies service costs and compliance:
```
EMAIL_DELIVERY=development
EMAIL_PROVIDER=resend
EMAIL_API_KEY=
EMAIL_FROM=
EMAIL_BATCH_LIMIT=10
```
No real credentials are packaged. With PRODUCTION=1, HTTPS PUBLIC_URL, final legal approval in Admin, a verified sender/key and EMAIL_DELIVERY=live, an operator who explicitly approves the batch may run `node scripts/email-delivery.mjs --deliver`. It sends at most 25 queued messages per invocation, rechecks consent/unsubscribe/confirmation, uses a unique idempotency key, and only marks PROVIDER_ACCEPTED after provider response. This is not a delivery receipt. Ambiguous failures are REVIEW_REQUIRED and never automatically retried. A crash leaving SENDING requires operator reconciliation. Provider bounce/complaint webhooks, independent deliverability and production concurrency/security review remain required before unattended delivery. All tests use fake injected transport; no outbound requests, account setup, quota consumption or paid plan was performed.
