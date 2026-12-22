#!/usr/bin/env python3
"""Builds the single-file messenger index.html from src/."""
import re, sys, pathlib, hashlib
ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / 'src'
REPO = ROOT.parent
out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else REPO / 'index.html'
if (ROOT / 'OFFLINE').exists() and len(sys.argv) < 2:
    # the site is switched off: see the OFFLINE file. "build.py some/path.html" still builds the app itself.
    for name in ('index.html', '404.html'):
        (REPO / name).write_text((ROOT / 'offline.html').read_text())
    print('Nefima is offline: wrote the offline page, not the app (see messenger-src/OFFLINE)')
    sys.exit()
logo = (ROOT / 'logo.svg').read_text()
logo = re.sub(r'<\?xml[^>]*>', '', logo).strip().replace('\n', '').replace('`', '')
logo = logo.replace('<svg ', '<svg aria-hidden="true" ', 1)
word = (ROOT / 'wordmark.svg').read_text().strip().replace('<svg ', '<svg role="img" aria-label="Nefima" ', 1)
old = (REPO / 'index.html').read_text(errors='ignore') if (REPO / 'index.html').exists() else ''
m = re.search(r"window\.P2_CONTACT\|\|'([^']+)'", old) or re.search(r'mailto:([^"]+)"', old)
contact = m.group(1) if m else 'website@paul2.org'
order = ['data.js', 'media.js', 'prefs.js', 'ui.js', 'app.js', 'assistant-sync.js', 'assistant-files.js', 'chat.js', 'people.js', 'services.js', 'hub.js', 'remind.js', 'more.js', 'notif.js', 'invite.js', 'presence.js', 'feedback.js', 'gifs.js', 'ai.js', 'dictate.js', 'link.js', 'backup.js', 'legal.js', 'settings.js', 'auth.js', 'call.js', 'chess-rules.js', 'chess-pieces.js', 'chess.js', 'chess-thaleon.js', 'i18n.js', 'native.js']
js = '\n'.join((SRC / f).read_text() for f in order if (SRC / f).exists())
js = js.replace('/*LOGO*/', logo).replace('/*WORD*/', word).replace('/*CONTACT*/', contact)
js = "(()=>{'use strict';\n" + js + "\nboot();\n})();"
js = js.replace('/*PUBLISHER_MARKS*/{}', (SRC/'publishers.json').read_text())
css = (SRC / 'style.css').read_text()
build_id = hashlib.sha1((js + css).encode()).hexdigest()[:10]
js = js.replace('/*BUILD*/', build_id)
description = ('Nefima is a free messaging app with end-to-end encrypted messages. Chat privately, '
               'start group conversations, and make voice and video calls without ads.')
html = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<script>if(location.protocol==='http:'&&/^(www\\.)?nefima\\.com$/.test(location.hostname))location.replace('https://nefima.com'+location.pathname+location.search+location.hash)</script>
<script>(function(d,n){{if(window.NEFIMA_APP)d.classList.add('native');else if(/[?&]state=app\\./.test(location.search)){{window.P2_AWAY=1;location.replace('nefima://auth'+location.search)}}
if(/iPad|iPhone|iPod/.test(n.userAgent)||(n.platform==='MacIntel'&&n.maxTouchPoints>1))d.classList.add('ios')}})(document.documentElement,navigator)</script>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<title>Nefima</title>
<meta name="description" content="{description}">
<meta name="theme-color" content="#ffffff">
<meta name="p2-build" content="{build_id}">
<meta name="p2-native" content="1">
<meta name="color-scheme" content="light dark">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Nefima">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta property="og:title" content="Nefima">
<meta property="og:description" content="{description}">
<meta property="og:site_name" content="Nefima">
<meta property="og:image" content="https://nefima.com/share.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://api.nefima.com" crossorigin>
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<script>try{{var p=JSON.parse(localStorage.getItem('p2m-prefs')||'{{}}');if(p.theme==='dark'||(p.theme!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)){{document.documentElement.classList.add('dark');document.querySelector('meta[name=theme-color]').content='#000000'}}}}catch(e){{}}</script>
<style>
{css}
</style>
</head>
<body>
<div class="loading" id="loading"><div class="lmid"><div class="logo">{logo}</div><div class="lname">{word}</div></div><div class="lbar"><i></i></div></div>
<noscript>Nefima needs JavaScript to run.</noscript>
<script>
{js}
</script>
</body>
</html>
'''
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html)
print(out, len(html), 'bytes')
