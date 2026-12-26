# GitHub Pages design preview

The main branch contains the complete tested Node.js/SQLite application. GitHub Pages serves the separately generated static `gh-pages` branch: the product design and interactive photo demo, not the live signup service. No email collection, real referral credit, account session, admin API, database, analytics or transactional email runs on GitHub Pages. Signups stay unavailable until a secure backend and reviewed launch policies are configured. The app name is a working name requiring clearance before commercial launch.

Regenerate the preview: `python3 scripts/build-pages-preview.py /tmp/swipe-pages https://swathigampa354-ship-it.github.io/swipe-wipe-waitlist/`.

For functional local signup/admin, follow README.md with Node 24 and SQLite. For public signup, configure a persistent backend over HTTPS and review deployment/security docs. Never commit .env, database files, outbox, access tokens or real user information.
