"""Repack the Paul2 server with the standalone page embedded in setup.sh."""
import base64, io, tarfile, pathlib, sys
page=pathlib.Path(__file__).with_name('page.html.in').read_text()
page=page.replace('/*SYNC*/',(pathlib.Path(__file__).resolve().parents[1]/'messenger-src/src/assistant-sync.js').read_text())
page=page.replace('/*FILES*/',(pathlib.Path(__file__).resolve().parents[1]/'messenger-src/src/assistant-files.js').read_text())
assert '\nTHALEON_HTML\n' not in page
def assets():
 commands=[]
 for name in ['manifest.webmanifest','sw.js','thaleon-180.png','thaleon-192.png','thaleon-512.png']:
  data=base64.encodebytes(pathlib.Path(__file__).with_name(name).read_bytes()).decode()
  commands.append(f"""  asset_next=$(mktemp /var/www/thaleon/asset.XXXXXX)
  base64 -d > "$asset_next" <<'THALEON_ASSET'
{data}THALEON_ASSET
  chmod 644 "$asset_next"
  mv -f "$asset_next" /var/www/thaleon/{name}
""")
 return ''.join(commands)
def setup(s):
 a=s.index("  cat >> \"$caddy_next\" <<'THALEON'")
 if '  install -d -m 755 /var/www/thaleon' in s:
  a=s.index('  install -d -m 755 /var/www/thaleon')
 b=s.index('\nTHALEON\n',a)
 return s[:a].replace("# Test the new hostname before connecting the standalone Thaleon app.", "# Serve the standalone Thaleon preview on the Paul2 server only.")+"""  install -d -m 755 /var/www/thaleon
"""+assets()+"""  page_next=$(mktemp /var/www/thaleon/index.XXXXXX)
  cat > "$page_next" <<'THALEON_HTML'
"""+page+"""THALEON_HTML
  chmod 644 "$page_next"
  mv -f "$page_next" /var/www/thaleon/index.html
  cat >> "$caddy_next" <<'THALEON'

thaleon.paul2.org {
    header {
        X-Robots-Tag "noindex, nofollow"
        Cache-Control "no-store"
        X-Content-Type-Options nosniff
        Referrer-Policy no-referrer
        Content-Security-Policy "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; img-src 'self' data: https://api.paul2.org; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
    }
    @preview {
        method POST
        path /api/collections/users/auth-refresh /api/collections/users/auth-with-password /api/collections/users/request-otp /api/collections/users/auth-with-otp /api/collections/users/auth-with-oauth2 /api/p2/thaleon/ask /api/p2/thaleon/stt /api/p2/thaleon/sync /api/p2/thaleon/file
    }
    handle @preview {
        reverse_proxy 127.0.0.1:8090
    }
    @google {
        method GET
        path /api/collections/users/auth-methods
    }
    handle @google {
        reverse_proxy 127.0.0.1:8090
    }
    @app path / /manifest.webmanifest /sw.js /thaleon-180.png /thaleon-192.png /thaleon-512.png
    handle @app {
        root * /var/www/thaleon
        file_server
    }
    handle {
        respond 404
    }
}"""+s[b:]
def hooks(s):
 if '/api/p2/thaleon/stt' in s:return s
 # Preserve the Messenger endpoints and apply the owner check to both preview routes.
 marker='routerAdd("POST", "/api/p2/stt", (e) => {'
 assert marker in s
 guard=s.split('routerAdd("POST", "/api/p2/thaleon/ask", answerQuestion, ')[1].split('});',1)[0]+'});'
 pre,stt=s.split(marker)
 return pre+'const transcribeAudio = (e) => {'+stt.replace('}, $apis.requireAuth("users"));',
  '};\nrouterAdd("POST", "/api/p2/stt", transcribeAudio, $apis.requireAuth("users"));\nrouterAdd("POST", "/api/p2/thaleon/stt", transcribeAudio, '+guard,1)
src,dest=map(pathlib.Path,sys.argv[1:])
assert src.resolve()!=dest.resolve()
with tarfile.open(src) as old,tarfile.open(dest,'w:gz') as new:
 for ent in old:
  data=old.extractfile(ent) if ent.isfile() else None
  if ent.name in ['setup.sh','pb_hooks/p2_ai.pb.js']:
   f=setup if ent.name=='setup.sh' else hooks
   b=f(data.read().decode()).encode()
   data=io.BytesIO(b)
   ent.size=len(b)
  new.addfile(ent,data)
