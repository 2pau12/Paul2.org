#!/usr/bin/env python3
"""Nefima's page with an invented server and invented people inside (messenger-src/mock.js), for pictures of the app.
News gets today's headlines from public feeds. testpage.py out.html"""
import html, json, pathlib, re, subprocess, sys, time, urllib.request
from email.utils import parsedate_to_datetime
R = pathlib.Path(__file__).resolve().parents[2]
out = pathlib.Path(sys.argv[1])
subprocess.run([sys.executable, str(R / 'messenger-src/build.py'), str(out)], check=True, stdout=subprocess.DEVNULL)


def news():
    items = []
    for source, url in (('BBC News', 'https://feeds.bbci.co.uk/news/world/rss.xml'), ('France 24', 'https://www.france24.com/en/rss'), ('DW', 'https://rss.dw.com/rdf/rss-en-all')):
        try:
            feed = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=15).read().decode('utf8', 'replace')
        except Exception as e:
            print(source, e); continue
        for it in re.findall(r'<item[ >].*?</item>', feed, re.S)[:6]:
            def get(tag):
                m = re.search(rf'<{tag}[^>]*>(.*?)</{tag}>', it, re.S)
                return html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'<!\[CDATA\[(.*?)\]\]>', r'\1', m[1], flags=re.S))).strip() if m else ''
            when = get('pubDate')
            picture = re.search(r'<media:thumbnail[^>]* url="([^"]+)"', it)
            items.append(dict(id=f'{source}{len(items)}', source=source, title=get('title'), detail=get('description'), url=get('link'), language='en', topic='world',
                              **({'image': re.sub(r'/standard/\d+/', '/standard/976/', html.unescape(picture[1]))} if picture else {}),
                              stamp=parsedate_to_datetime(when).timestamp() if when else time.time() - 7200, up=0, down=0, mine=0))
    return sorted((x for x in items if x['title'] and x['detail']), key=lambda x: -x['stamp'])


first = f'''<script>if(!/as=/.test(location.search))history.replaceState(null,'','/?as=paul2'+location.hash);
window.P2_FAKE_NOPOLL=1;for(const k of ['alertask','bknudge-u_paul2'])localStorage.setItem('paul2:p2m-'+k,'1');     // no questions in the pictures
window.P2_FAKE_SAFE=()=>({{neutral:1,porn:0,hentai:0,sexy:0,drawing:0}});
(()=>{{let f;const N={json.dumps(news()).replace('</', '<\\/')};Object.defineProperty(window,'P2_FAKE',{{configurable:true,get:()=>f,set:v=>{{f=async(path,o,A)=>{{const q=path.split('?')[0],B=(o&&o.body)||{{}};
 if(q==='/api/p2/keryx')return B.count?{{count:3}}:{{items:B.ids?N.filter(x=>B.ids.includes(x.id)):N.slice(B.offset||0),more:false,now:Date.now()/1000,last:''}};
 if(q==='/api/p2/keryx/prefs')return{{data:'{{}}',version:1}};if(q==='/api/p2/keryx/alerts')return{{on:true}};
 return v(path,o,A)}}}}}})}})()</script>'''
rules = (R / 'messenger-src/src/chess-rules.js').read_text()
mock = (R / 'messenger-src/mock.js').read_text()
page = out.read_text().replace(r"STATS={on:/(^|\.)nefima\.com$/.test(location.hostname)", 'STATS={on:false')
assert 'STATS={on:false' in page     # test runs are not visitors
i = page.index('<body>') + 6
out.write_text(page[:i] + first + f'<script>{rules}</script><script>{mock}</script>' + page[i:])
print(out, 'ready')
