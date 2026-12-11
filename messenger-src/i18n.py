import json,pathlib
k=json.load(open(pathlib.Path(__file__).resolve().parent/'i18n'/'keys.json'))
out='/* translations: English text is the key */\n'
for lang in ['nl','fr','de','ro','it']:
    d={}
    for line in pathlib.Path(pathlib.Path(__file__).resolve().parent/'i18n'/f'{lang}.txt').read_text().split('\n'):
        if not line.strip():continue
        n,tx=line.split('|',1);n=int(n)
        assert n<len(k),(lang,n)
        for ph in ['{n}','{e}']:
            assert (ph in k[n])==(ph in tx),(lang,n,k[n],tx)
        d[k[n]]=tx
    missing=[x for x in k if x not in d];assert not missing,(lang,missing[:5])
    out+='TR.'+lang+'='+json.dumps(d,ensure_ascii=False,separators=(',',':'))+';\n'
pathlib.Path(pathlib.Path(__file__).resolve().parent/'src'/'i18n.js').write_text(out);print('i18n ok',len(k))
