"""Create the static GitHub Pages design preview. Does not collect personal data."""
from pathlib import Path
import re, shutil, sys
base=Path(__file__).resolve().parent.parent
out=Path(sys.argv[1]).resolve()
url=sys.argv[2].rstrip('/')+'/'
if not url.startswith('https://') or not out.name:
    raise SystemExit("Supply an output directory and HTTPS public preview URL.")
out.mkdir(parents=True,exist_ok=True)
src=base/'public'
shutil.copytree(src/'assets',out/'assets',dirs_exist_ok=True)
html=(src/'index.html').read_text()
html=re.sub(r'<form id="signup-form".*?</noscript>', '''<div class="preview-notice" role="status"><strong>Website preview · waitlist not open yet</strong><p>This static preview demonstrates the planned experience. Real signups, referrals and invitations will open once the secure backend is connected. No email is collected here.</p><a class="button button-primary" href="#preview">Explore the product demo ↗</a></div>''',html,flags=re.S)
html=re.sub(r'<section id="member-dashboard".*?</section>','',html,flags=re.S)
html=html.replace('Launching soon · Early access','Development preview · Launching soon').replace('Join the waitlist','Preview the app').replace('Get launch updates','Explore preview').replace('Get my personal invitation','Explore the referral concept')
html=html.replace('No photo permissions. No credit card. Just early access.','No photo permissions. No account or email collection in this preview.')
html=html.replace('Loading referral milestones…','Planned rewards: early launch updates, priority access, a premium trial and extended premium access. Live referrals are not active in this preview.')
html=html.replace('Be among the first to hear when Swipe Wipe is ready.','The launch waitlist will open after backend and legal configuration are completed.')
html=html.replace('You can register iPhone interest in the waitlist.','An iPhone interest option is planned for the live waitlist.')
html=html.replace('Join the early-access waitlist for Swipe Wipe','Explore the independent Swipe Wipe concept').replace('Join the early-access waitlist.','Static product preview; signups not active.')
html=html.replace('Independent product concept · app not released yet.','Independent product concept · app not released yet · not affiliated with the reference app.')
html=html.replace('src="/assets/','src="./assets/').replace('href="/assets/','href="./assets/').replace('href="/styles.css"','href="./styles.css"').replace('src="/app.js"','src="./app.js"')
html=html.replace('href="/"','href="./"').replace('href="/privacy"','href="./privacy.html"').replace('href="/terms"','href="./terms.html"')
html=html.replace('content="/assets/social.png"','content="'+url+'assets/social.png"')
html=html.replace('<link rel="canonical" href="./">','<link rel="canonical" href="'+url+'">\n<meta name="robots" content="noindex,nofollow">\n<meta property="og:url" content="'+url+'">')
(out/'index.html').write_text(html)
js=(src/'app.js').read_text()
theme=js[js.index('const themeButton ='):js.index('if(ref) byId')]
demo=js[js.index('const examples='):].replace('loadConfig().then(refreshMe);','').replace('"/assets/','"./assets/')
(out/'app.js').write_text('"use strict";\nconst byId = id => document.getElementById(id);\nconst reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");\n'+theme+demo)
(out/'styles.css').write_text((src/'styles.css').read_text()+'''\n.preview-notice{border:1px solid var(--line,#d4ded6);background:var(--card,#eef4ec);color:var(--ink,#16382d);border-radius:20px;padding:20px;margin:20px 0;line-height:1.55}.preview-notice strong{font-size:1.12rem}.preview-notice p{margin:8px 0 18px}[data-theme=dark] .preview-notice{background:#1c302a;color:#e8f2ec;border-color:#38544a}\n''')
for filename,title,body in [
 ('privacy.html','Preview privacy notice','This static design preview does not collect email addresses, operate a waitlist database, request gallery permissions, or load third-party analytics. It uses local storage only to retain your theme preference. GitHub Pages may process ordinary hosting request data. The future live service requires its own reviewed privacy policy before collecting information.'),
 ('terms.html','Preview terms','This is an independent product concept, not the released Android app. It is not affiliated with the reference app. Features, rewards, pricing and dates are illustrative plans; no signup, purchase, invitation or reward is made available by this static preview.')]:
    (out/filename).write_text(f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>{title} — Swipe Wipe</title><link rel="stylesheet" href="./styles.css"></head><body><main class="shell section"><a class="text-link" href="./">← Back to preview</a><h1>{title}</h1><p>{body}</p></main></body></html>')
(out/'.nojekyll').write_text('')
(out/'robots.txt').write_text('User-agent: *\nDisallow: /\n')
print("Static preview built:",len([x for x in out.rglob('*') if x.is_file()]),"files")
