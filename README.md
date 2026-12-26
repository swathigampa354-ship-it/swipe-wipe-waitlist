# Swipe Wipe — early access waitlist

An original, cinematic-scroll inspired website for a planned privacy-first mobile photo and video organizer. Swipe right to keep, left to flag for review. **This is a working waitlist, not the released Android or iPhone app.** No photo permissions or media uploads. Concept features and rewards are planned, not guaranteed. The similar existing third-party app is a design/feature reference only; no affiliation, copied brand assets or download links. Clear product name/domain/trademarks before launch.

## Launch locally (free, no dependencies)
Requires Node 24+ with built-in SQLite. No npm install, cloud services, GPUs or API keys.
```sh
node scripts/setup.mjs
npm start
```
Open http://127.0.0.1:8080/ and http://127.0.0.1:8080/admin. Get the generated **private** ADMIN_PASSWORD from the local .env file. Do not upload it. The database is at data/waitlist.sqlite and is excluded from release packages. Initial run creates tables; later runs preserve data. `.env.example` lists every setting. Do not run publicly with the placeholder legal content.

```sh
npm run lint
npm test
npm run build
node scripts/outbox.mjs
```
The last command lists **not sent** email queue records without showing private links or addresses. For operator testing only, use `node scripts/outbox.mjs --id <number> --show-private` to inspect an individual message. Do not paste token URLs in public logs. The local demo accepts unique emails; returning visitor's session can be restored via HttpOnly cookie or a single-use link from the development outbox. Optional double opt-in credits the member and referral only after confirmation.

## Customer journey

Landing page with original phone illustration, cinematic story, scan/swipe/review concept, feature/space/duplicate/video/memory/premium sections, FAQ and waitlist. Signup requests explicit consent and email with optional name/device. Referral links are individual, expiration is configurable, self/duplicates don't credit other rows. Dashboard displays private position (rank by confirmed referral count, timestamp and ID), progress, share destinations, and configured milestones (1/3/5/10 by default). No actual guarantee of a reward. Changes in the admin config propagate to customer views.

## Admin
Sign in at /admin using locally generated password. See counts, device distribution, recent joins, referral-link visits/confirmed conversions and sources. Search/paginate/filter members, CSV export, delete a fixture/member, update invitation status, prepare segmented dev-outbox messages, configure copy, milestones, public origin, analytics, double opt-in, expiry, social and editable legal documents. No actual message dispatch. Do not mark legal reviewed before legal copy is completed.

## Deployment
This app requires a persistent SQLite volume and long-lived Node process; static hosting alone cannot support signup data. Minimum: 1 CPU, 256MB RAM, 1GB persistent storage for small campaign, subject to traffic and retention. Run on an authorized existing always-on Linux host with Node24 and persistent DB, behind an HTTPS reverse proxy; zero additional software/service fees only if host and domain already available. Temporary notebooks and free static hosting are not permanent backends; free-tier cloud hosting and persistent disk availability are not guaranteed. No hosting account, DNS, paid API, purchase or public deployment was performed.

Set PUBLIC_URL in .env to your real HTTPS origin before generating referral/email links. Admin settings can alter it; an existing persisted DB configuration must match deployed origin. Set HOST=127.0.0.1 and PRODUCTION=1 behind an HTTPS reverse proxy, then secure file permissions and persistent disk. Complete and approve privacy/terms with operator details, brand clearance, deliverability, sender domain and provider configuration, privacy/retention/security review and test with real browser/device before launch. See docs/DEPLOYMENT.md and SECURITY.md.

## Email
Development outbox only (confirmation/access, invitation and launch, referral progress, unsubscribe). No fake sent status, no provider key required and no messages leave the machine. To send live email requires a real approved provider, verified sender/domain, delivery/opt-in compliance, and a worker. An optional Resend adapter is implemented and mock-tested; no actual provider connection or delivery has been verified.

## Files
- server.mjs — HTTP SQLite API, signup/referrals, admin, evidence-free privacy-conscious analytics, dev email outbox
- public/ — original landing page, assets, admin interface
- tests/ — integration tests using temporary SQLite and actual loopback HTTP, DOM-double UI tests where provided
- scripts/ — private configuration, reproducible build, dev outbox inspection
- docs/ — deployment and evidence/verification report

Transactional delivery preparation: see docs/EMAIL_DELIVERY.md. Provider credentials belong only in .env; `node scripts/email-delivery.mjs` reports dry-run totals. The optional Resend adapter requires operator-approved live mode, reviewed legal copy, verified HTTPS origin, sender, key and explicit `--deliver`.
