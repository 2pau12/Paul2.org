#!/usr/bin/env python3
"""Notifications as the server sends them: the locked messages in ios/Tests from invented people, and today's news."""
import html, json, pathlib, re, sys, urllib.request
P = pathlib.Path(sys.argv[1])
box = json.loads((P / 'messages.json').read_text())
mila = {'id': 'u_mila', 'name': 'Mila Jansen', 'username': 'mila', 'avatar': 'face0.jpg', 'collectionId': 'users'}
noor = {'id': 'u_noor', 'name': 'Noor El Amrani', 'username': 'noor', 'avatar': '', 'collectionId': 'users'}
to_me = [m for m in box['one'] if m['to'].startswith('b')]


def send(name, title, body, aps={}, **more):
    d = {'Simulator Target Bundle': 'com.nefima.app', 'aps': {'alert': {'title': title, 'body': body}, 'sound': 'default', 'mutable-content': 1, **aps}, **more}
    (P / f'push-{name}.json').write_text(json.dumps(d))


def push(name, title, body, kind, chat, **more):
    send(name, title, body, {'thread-id': chat, 'category': 'MSG' if kind == 'msg' else 'MISSED'}, k=kind, chat=chat, at='', **more)


def story():
    """A story with a picture that the BBC has right now"""
    ask = urllib.request.Request('https://feeds.bbci.co.uk/news/world/rss.xml', headers={'User-Agent': 'Mozilla/5.0'})
    feed = urllib.request.urlopen(ask, timeout=15).read().decode('utf8', 'replace')
    for it in re.findall(r'<item[ >].*?</item>', feed, re.S):
        title, picture = re.search(r'<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?</title>', it, re.S), re.search(r'<media:thumbnail[^>]* url="([^"]+)"', it)
        if title and picture:
            return html.unescape(title[1]), re.sub(r'/standard/\d+/', '/standard/976/', html.unescape(picture[1]))
    raise SystemExit('no story with a picture')


push('message', 'Mila Jansen', 'New message', 'msg', 'u:u_mila', x=to_me[0]['env'], **{'from': mila})
push('message2', 'Mila Jansen', 'New message', 'msg', 'u:u_mila', x=to_me[1]['env'], **{'from': mila})
push('group', 'Noor El Amrani', 'New message', 'msg', 'g:group0', x=box['group'][0]['env'], gm=box['names'][0]['meta'], **{'from': noor})
push('missed', 'Mila Jansen', 'Missed call', 'missed', 'u:u_mila', video=True, **{'from': mila})
title, picture = story()
send('news', 'BBC News · Big story', title, url='https://nefima.com/#/news/x', img=picture)
