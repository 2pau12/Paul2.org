from pathlib import Path
p=Path('standalone/page.html.in').read_text()
Path('tmp/ui.js').write_text(p.split('<script>')[1].split('</script>')[0])
for l in ['en','it','nl','de','fr','ro']:
 assert len(p.split('\n'+l+':"')[1].split('"')[0].split('|'))==59
for l,d in [('en','false'),('it','true')]:
 test=p.replace('render();googleBack()',f'lang="{l}";dark={d};render();googleBack()')
 Path('preview'+l+'.html').write_text(test)
