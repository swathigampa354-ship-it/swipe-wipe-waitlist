# Swipe Wipe — redesign and verification

## Design changes
Independent original dark/acid-lime editorial direction, large high-contrast type, photograph-led metallic phone and swipe stack, realistic lighting/reflections, sample cards and committed feedback, compact first fold with one conversion path. The signup form moves into a separate purposeful join band to keep the primary hero visually clear. Responsive bento features, neutral body palette, high-contrast privacy/premium sections, interactive cinematic chapters, revised favicon and 1200×630 social preview. The logo and visuals are original. No competing app artwork copied.

The website is still a **planned app concept**. Live backend remains unchanged, including SQLite accounts/referral rank, consent, opt-in, admin, dev email outbox and optional Resend adapter; no credentials or real provider used. The existing source and published repo were preserved. No live deployment was made.

## Open UI
Consulted repository AI.md, tag index, guide index, and these specific recorded interaction guides:
- [Swypn left/right card swipe 1783809856](https://github.com/21ar/open-ui/blob/main/guides/references/1783809856/DESIGN.md): direction, physical card, button alternative, visible feedback; poster was inspected.
- [Picky card scan/sort 1953047686](https://github.com/21ar/open-ui/blob/main/guides/references/1953047686/DESIGN.md): stable tactile overlapping deck; poster was inspected.
- [Snapseed photos pop shuffle 1238496253](https://github.com/21ar/open-ui/blob/main/guides/references/1238496253/DESIGN.md): photograph-first layered presentation; poster was inspected.

Only individual guides, metadata and poster frames were retrieved. Full reference recordings were not downloaded or timed; no reference code/assets are in the product. Implementation separates pointer progress from commit, short and vertical drag cancellation, fast flick threshold, deliberate horizontal release, buttons/arrow-key alternative, pointer capture/cancel, single committed announcement, reduced-motion immediate swap. CSS uses modest transforms, no external libraries or GPU-heavy rendering.

## Verification
- Actual Node server, SQLite fixture and HTTP API tests including existing admin/referral/security/email adapter.
- Customer actual script executed under DOM double for signup, gestures, accessible keyboard, theme, referrals, access, logout, duplicate, offline.
- Generated static preview tested on real HTTP project-subdirectory /swipe-wipe-waitlist/ and file-relative paths; separate static HTML CSS JS assets, no API requests, signup/sign-in disabled, no private data or fake referral entitlements, draft legal pages.
- Source syntax validation and actual ZIP extraction tests in TEST_RESULTS.txt.
- Social preview artwork visually checked (generated from local original photo and SVG). This is an artwork, not an actual browser screenshot.
- Desktop/mobile breakpoints and reduced motion implemented. Actual desktop and mobile browser screenshots/layout verification remain unavailable: Chromium launcher points at absent binary, and current public GitHub Pages page timed out on terminal request. Real-browser review remains required before publication. No claim of graphical QA.
