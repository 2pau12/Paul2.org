"""VRT NWS links its feed items with vrtnws.be (Dec 21): they must not be dropped, and look-alike hosts must.
Run: python3 keryx-vrt-link.py <unpacked server>/ai"""
import sys
sys.path.insert(0,sys.argv[1]);import keryx as k
feed=lambda u:('<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="nl"><entry><title>Trein rijdt weer</title><published>2026-12-21T10:00:00Z</published><summary>De trein rijdt weer.</summary><link rel="self" href="https://www.vrt.be/x.rss.xml"/><link rel="alternate" href="'+u+'"/></entry></feed>').encode()
rows=lambda u,s='VRT NWS',d='vrt.be':list(k.rss(feed(u),s,'World',d))
assert len(rows('https://vrtnws.be/p.E1dY78aZB'))==1
assert len(rows('https://www.vrt.be/vrtnws/nl/2026/12/21/a/'))==1
for bad in ('https://notvrtnws.be/a','https://vrtnws.be.example.org/a','http://vrtnws.be/a'):assert not rows(bad),bad
assert not rows('https://vrtnws.be/a','NOS','nos.nl')
# the short address may lead to www.vrt.be, nowhere else
assert k.safe('https://www.vrt.be/vrtnws/nl/a/','vrtnws.be') and not k.safe('https://example.org/','vrtnws.be')
print('keryx-vrt-link: ok')
