"""Repack the Paul2 server with the standalone page embedded in setup.sh."""
import io, tarfile, pathlib, sys
page=pathlib.Path(__file__).with_name('page.html.in').read_text()
assert '\nTHALEON_HTML\n' not in page
def setup(s):
 a=s.index("  cat >> \"$caddy_next\" <<'THALEON'")
 b=s.index('\nTHALEON\n',a)
 return s[:a].replace("# Test the new hostname before connecting the standalone Thaleon app.", "# Serve the standalone Thaleon preview on the Paul2 server only.")+"""  install -d -m 755 /var/www/thaleon
  page_next=$(mktemp /var/www/thaleon/index.XXXXXX)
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
        Content-Security-Policy "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
    }
    @preview {
        method POST
        path /api/collections/users/auth-with-password /api/collections/users/request-otp /api/collections/users/auth-with-otp /api/p2/thaleon/ask
    }
    handle @preview {
        reverse_proxy 127.0.0.1:8090
    }
    handle / {
        root * /var/www/thaleon
        file_server
    }
    handle {
        respond 404
    }
}"""+s[b:]
def hooks(s):
 if '/api/p2/thaleon/ask' in s:return s
 old='routerAdd("POST", "/api/p2/ai/ask", (e) => {'
 assert old in s
 s=s.replace(old,'const answerQuestion = (e) => {',1)
 return s.replace('}, $apis.requireAuth("users"));','''};
routerAdd("POST", "/api/p2/ai/ask", answerQuestion, $apis.requireAuth("users"));
routerAdd("POST", "/api/p2/thaleon/ask", answerQuestion, $apis.requireAuth("users"), (e) => {
  if (!e.auth || !e.auth.getBool("mod") || e.auth.getString("username") !== "paul2") {
    throw new ForbiddenError();
  }
  return e.next();
});''',1)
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
