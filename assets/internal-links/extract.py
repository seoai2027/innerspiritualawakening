import json,re,os,sys,html as H
sys.path.insert(0,os.path.dirname(__file__)); from tok import walk
R=os.path.expanduser('~/mnt/innerspiritualawakening')
pages=json.load(open(f'{R}/src/data/pages.json'))
def main_div(h):
    b=h.find('<body'); b=h.find('>',b)+1
    i=h.find('<div',b)
    # first top-level div: find its matching close by depth
    d=0;pos=i
    for m in re.finditer(r'<(/?)div\b[^>]*>',h[i:]):
        d+= -1 if m.group(1) else 1
        if d==0: return h[i:i+m.end()]
    return h[i:]
out={}
for p in pages:
    r=p['route']
    if p.get('kind')=='404' or p.get('noindex') or 'noindex' in (p.get('robots') or ''): continue
    f=f'{R}/dist{r}index.html'
    if not os.path.exists(f): continue
    h=open(f,encoding='utf8').read(); a=h.find('</header>'); z=h.rfind('<footer'); m=h[a+9:z if z>a else len(h)]
    words=0; links=[]; texts=[]
    stack_a=None
    for kind,val,el,bid,href in walk(m):
        if kind=='open' and val=='a' and href: links.append((href,bid))
        if kind=='text':
            t=H.unescape(val); 
            if el: words+=len(t.split()); texts.append((bid,val))
    h1=p.get('h1') or p.get('title')
    out[r]={'title':p.get('title'),'h1':h1,'words':words,'links':links,'texts':texts}
json.dump(out,open(os.path.expanduser('~/work/pages.json'),'w'))
print(len(out), sum(v['words'] for v in out.values()))
