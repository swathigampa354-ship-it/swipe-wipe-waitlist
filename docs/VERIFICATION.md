# Verification report — Linux local prototype

## Implementation
- Functioning Node.js 24 + built-in SQLite. No external runtime packages, no paid APIs, no cloud accounts created.
- Original customer and admin HTML/CSS/JS, locally served photo-deck images, configurable 4 milestones and referral tracking.
- Public flow: checked signup/consent, private dashboard, rank by valid referrals, secure cookie/one-time access, referral share and unsubscribe. Optional double opt-in gates credited referrals.
- Admin flow: login, CSRF, metrics, device/source segmentation, search, member detail/delete/invitation, formula-safe CSV, editable settings, legal content and dev outbox.
- Actual external email delivery not tested; development outbox dispatches none. Optional guarded Resend adapter is verified with an injected mock only. Actual mobile cleaner app NOT included.
- Original visual approach: cinematic-scroll software story adaptation from local cloned cinematic-scroll skill (read energy-fibres and craft guides). Uses scroll-position-based reversible chapter changes, 3D-styled phone/deck, gradient/soft-shadow/contrast lighting and six original sample images. No reference app artwork used. Realistic 3D principles translated into lightweight CSS rather than heavy scene rendering.
- Assets: original SVG logo, social art and PNG preview (1200x630); local WEBP sample photos. No external asset fetch in website runtime. Working brand requires clearance.

## Test evidence
Run `npm test` in source or extracted release. Tests run actual server subprocesses, loopback HTTP and isolated temporary real SQLite DBs, with no production data or outbound requests. API cases: invalid/empty/unchecked consent, honeypot, cross-origin, signup, duplicate/self, valid referrals, expiry, double opt-in, expired token, private access, admin/CSRF, CSV formula, configurable settings, analytics disabled, campaign/outbox, unsubscribe, deletion, logout, missing env and DB failure, SEO/static assets. Admin UI tests execute actual frontend code with DOM double and real API, not graphical browser. See TEST_RESULTS.txt for measured results.

## Qualification
Responsive breakpoints, mobile-first layout, keyboard handlers, labels, reduced-motion, dark mode and semantic markup implemented and statically reviewed; actual three-width browser screenshot, screen-reader operation, animation and touch behavior cannot be certified from this host because installed Chromium launcher cannot find browser binary. Managed browser runs separately from terminal. Changes were not public-deployed, and no user accounts or credentials were used. A final real-browser review is mandatory before launch.

## Release conditions
Legal text marked draft; brand clearance; HTTPS origin; actual opt-in delivery and sender/provider; trusted reverse-proxy protection; backups/retention; abuse review and real-browser QA. No unsupported claims about app release, pricing or reward delivery.

## Optional email adapter checks
The Resend worker was added with real request construction and a fake injected transport. Two tests cover request shape, acknowledged status, unsubscribe/consent, one-attempt review on failure and prevention of repeat dispatch. External provider transmission remains untested.
