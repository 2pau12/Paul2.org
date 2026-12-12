"""Render the existing Thaleon favicon as full-bleed app icons."""
import base64, pathlib, re
import gi
gi.require_version("GdkPixbuf", "2.0")
from gi.repository import GdkPixbuf
root = pathlib.Path(__file__).parent
svg = base64.b64decode(re.search('svg\\+xml;base64,([^"]+)', (root/'page.html.in').read_text())[1])
for size in (180,192,512):
    loader = GdkPixbuf.PixbufLoader.new_with_type('svg')
    loader.set_size(size,size)
    loader.write(svg.replace(b' rx="10"',b''))
    loader.close()
    loader.get_pixbuf().savev(str(root/f'thaleon-{size}.png'),'png',[],[])
