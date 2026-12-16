import os,re,json,sys,collections
sys.path.insert(0,os.path.expanduser('~/work'))
D=os.path.expanduser('~/mnt/innerspiritualawakening/dist')
links=json.load(open(os.path.expanduser('~/mnt/innerspiritualawakening/src/data/internal-links.json')))
bad=0; nested=0; inh=0; added=collections.Counter(); inb=collections.Counter()
for r,ls in links.items():
    h=open(f'{D}{r}index.html',encoding='utf8').read()
    for l in ls:
        tag=f'<a href="{l["href"]}">{l["a"]}</a>'
        n=h.count(tag)
        if n!=1: bad+=1
        if not os.path.exists(f'{D}{l["href"]}index.html'): bad+=1; print('missing target',l['href'])
        added[r]+=1; inb[l['href']]+=1
    # nested anchors / links inside headings
    nested+=len(re.findall(r'<a [^>]*>[^<]*<a ',h))
    for m in re.finditer(r'<h[1-6][^>]*>(.*?)</h[1-6]>',h,re.S):
        if '<a href="/' in m.group(1) and any(f'<a href="{l["href"]}">{l["a"]}</a>' in m.group(1) for l in ls): inh+=1
print('pages changed',len(links),'links',sum(added.values()),'tag count errors',bad,'nested a',nested,'in headings',inh)
print('max out per page',max(added.values()),'targets',len(inb),'max in',max(inb.values()))
