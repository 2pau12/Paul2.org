#!/usr/bin/env python3
"""Notifications as the server sends them, from the locked messages in ios/Tests, and pictures for the invented people."""
import base64, json, pathlib, re, sys
P = pathlib.Path(sys.argv[1])
box = json.loads((P / 'messages.json').read_text())
mila = {'id': 'u_mila', 'name': 'Mila Jansen', 'username': 'mila', 'avatar': 'face0.jpg', 'collectionId': 'users'}
noor = {'id': 'u_noor', 'name': 'Noor El Amrani', 'username': 'noor', 'avatar': '', 'collectionId': 'users'}
to_me = [m for m in box['one'] if m['to'].startswith('b')]


def push(name, title, body, kind, chat, **more):
    d = {'Simulator Target Bundle': 'com.nefima.app',
         'aps': {'alert': {'title': title, 'body': body}, 'sound': 'default', 'thread-id': chat, 'category': 'MSG' if kind == 'msg' else 'MISSED', 'mutable-content': 1},
         'k': kind, 'chat': chat, 'at': '', **more}
    (P / f'push-{name}.json').write_text(json.dumps(d))


push('message', 'Mila Jansen', 'New message', 'msg', 'u:u_mila', x=to_me[0]['env'], **{'from': mila})
push('message2', 'Mila Jansen', 'New message', 'msg', 'u:u_mila', x=to_me[1]['env'], **{'from': mila})
push('group', 'Noor El Amrani', 'New message', 'msg', 'g:group0', x=box['group'][0]['env'], gm=box['names'][0]['meta'], **{'from': noor})
push('missed', 'Mila Jansen', 'Missed call', 'missed', 'u:u_mila', video=True, **{'from': mila})
