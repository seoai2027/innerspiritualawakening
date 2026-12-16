import json,re,os,sys,collections,csv
W=os.path.expanduser('~/work'); sys.path.insert(0,W)
from entities import E
P=json.load(open(f'{W}/pages.json')); G=json.load(open(f'{W}/gsc.json'))
gp=G['pages']; gq=G['queries']
UTIL=re.compile(r'^/(contact|contact-us|terms-conditions|donations|portfolio|blog|videos|spiritual-images|spiritual-quotes-poems|events/.+|nisargadatta-maharaj/image-gallery-\d+)/|/page/\d+/$')
pages={r:v for r,v in P.items() if not re.search(r'/page/\d+/$',r)}
def norm(h):
    h=re.sub(r'^https?://(www\.)?innerspiritualawakening\.com','',h).split('#')[0].split('?')[0]
    if not h.startswith('/') or re.search(r'\.(webp|jpg|png|pdf|mp3|xml)$',h): return None
    return h if h.endswith('/') else h+'/'
# template links / template text
hcount=collections.Counter(); tcount=collections.Counter()
for r,v in pages.items():
    hcount.update({norm(h) for h,b in v['links'] if norm(h)})
    tcount.update({t for b,t in v['texts'] if len(t.strip())>15})
TPL={h for h,n in hcount.items() if n>len(pages)*0.2}
TPLT={t for t,n in tcount.items() if n>4}
exist_out={}; inb=collections.Counter()
for r,v in pages.items():
    s={norm(h) for h,b in v['links'] if norm(h) and norm(h) not in TPL and norm(h)!=r and norm(h) in pages}
    exist_out[r]=s
    for t in s: inb[t]+=1
# phrase owners: curated + GSC queries
owner={}
for r,ph in E.items():
    for p in ph: owner[p.lower()]=r
best={}
for r,qs in gq.items():
    for q,i,pos in qs:
        if i<100 or not re.fullmatch(r"[a-z][a-z' -]{3,60}",q): continue
        n=len(q.split())
        if n<2 or n>5 or re.search(r'inner spiritual|rajiv|agarwal|\bpdf\b|\bin hindi\b|wikipedia|stanford|britannica|near me',q): continue
        if q not in best or best[q][1]<i: best[q]=(r,i)
for q,(r,i) in best.items():
    if q not in owner and r in pages and not UTIL.search(r): owner[q]=r
def rx(p):
    s=re.escape(p).replace("'",r"(?:'|’|&#8217;|&#039;|&rsquo;)").replace(r'\ ',r'(?:\s|&nbsp;|&#160;)+').replace(r'\-',r'[-‐–]')
    return s
phr=sorted(owner,key=lambda p:-len(p))
BIG=re.compile(r'(?<![A-Za-z0-9])(?:'+'|'.join(rx(p) for p in phr)+r')(?![A-Za-z0-9])',re.I)
ckey={}
for p in phr: ckey[p]=p
def lookup(m):
    t=re.sub(r'(&#8217;|&#039;|&rsquo;|’)',"'",m); t=re.sub(r'(&nbsp;|&#160;|\s)+',' ',t); t=re.sub('[‐–]','-',t)
    return owner.get(t.lower())
# bands
def band(r):
    g=gp.get(r,{}); i=g.get('impr',0); pos=g.get('pos',99)
    if r=='/rajiv-agarwal/my-journey/' or UTIL.search(r) or r=='/': return (0,0,'none')
    if i>=10000 and 5<=pos<=17: return (25,30,'top')
    if i>=10000 and pos<5: return (0,15,'top5')
    if i>=1000: return (10,15,'mid')
    return (4,8,'low')
def outcap(w):
    return (12,15) if w>=2000 else (10,12) if w>=1000 else (5,8) if w>=300 else (0,3)
cl=lambda r:r.strip('/').split('/')[0]
# candidates
cands=collections.defaultdict(list)  # target -> list
for s,v in pages.items():
    if UTIL.search(s) or s=='/rajiv-agarwal/my-journey/' and False: pass
    if UTIL.search(s): continue
    seen=set()
    for b,t in v['texts']:
        if t in TPLT: continue
        for m in BIG.finditer(t):
            tg=lookup(m.group(0))
            if not tg or tg==s or tg in exist_out[s] or tg not in pages or band(tg)[2]=='none' or (s,tg) in seen: continue
            seen.add((s,tg))
            words=len(m.group(0).split())
            score=(3 if cl(s)==cl(tg) else 0)+min(words,4)+(1 if m.group(0)[0].isupper() else 0)
            i0,i1=m.start(),m.end()
            cands[tg].append(dict(s=s,t=tg,b=b,a=t[i0:i1],pre=t[max(0,i0-40):i0],post=t[i1:i1+25],score=score))
# allocation
outc={r:len(exist_out[r]) for r in pages}; blk=collections.Counter()
for r,v in pages.items():
    for h,b in v['links']:
        if norm(h) in exist_out[r]: blk[(r,b)]+=1
newin=collections.Counter(); chosen=[]; used=set()
def can(c):
    s=c['s']
    return (s,c['t']) not in used and outc[s]<outcap(pages[s]['words'])[1] and blk[(s,c['b'])]<2
def take(c):
    chosen.append(c); used.add((c['s'],c['t'])); outc[c['s']]+=1; blk[(c['s'],c['b'])]+=1; newin[c['t']]+=1
order={'top':0,'mid':1,'low':2,'top5':3}
targets=sorted(cands,key=lambda t:(order[band(t)[2]],-gp.get(t,{}).get('impr',0)))
# pass 1: reach minimum; pass 2: up to max. prefer sources below their min outgoing
for phase in (0,1):
    for t in targets:
        lo,hi,_=band(t); goal=(lo if phase==0 else hi)
        for c in sorted(cands[t],key=lambda c:(-(outc[c['s']]<outcap(pages[c['s']]['words'])[0]),-c['score'])):
            if inb[t]+newin[t]>=goal: break
            if can(c): take(c)
# report
rows=[]
for r,v in sorted(pages.items()):
    lo,hi,bn=band(r)
    rows.append(dict(route=r,band=bn,words=v['words'],impr=gp.get(r,{}).get('impr',0),pos=gp.get(r,{}).get('pos',''),in_before=inb[r],in_after=inb[r]+newin[r],in_target=f'{lo}-{hi}',out_before=len(exist_out[r]),out_after=outc[r],out_target='%d-%d'%outcap(v['words']),gap=max(0,lo-inb[r]-newin[r])))
with open(f'{W}/report.csv','w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
links=collections.defaultdict(list)
for c in chosen: links[c['s']].append({'a':c['a'],'pre':c['pre'],'post':c['post'],'href':c['t']})
json.dump(links,open(f'{W}/internal-links.json','w'),ensure_ascii=False,indent=0)
with open(f'{W}/link-plan.csv','w',newline='') as f:
    w=csv.writer(f); w.writerow(['source','anchor','target','context'])
    for c in chosen: w.writerow([c['s'],c['a'],c['t'],(c['pre']+'['+c['a']+']'+c['post']).replace('\n',' ')])
B=collections.Counter(x['band'] for x in rows)
print('links',len(chosen),'bands',B)
for bn in ('top','top5','mid','low'):
    rs=[x for x in rows if x['band']==bn]; 
    if rs: print(bn,'in_after avg',round(sum(x['in_after'] for x in rs)/len(rs),1),'met',sum(1 for x in rs if x['gap']==0),'/',len(rs))
src=[x for x in rows if x['band']!='none' and x['words']>=1000]
print('out_after avg (1000+ words)',round(sum(x['out_after'] for x in src)/len(src),1))
tot=sum(len(v) for v in cands.values()); print('cands',tot)
for t in [x['route'] for x in rows if x['band']=='top'][:36]:
    print(t, 'cands',len(cands[t]),'exist',inb[t],'new',newin[t])
full=sum(1 for r in pages if outc[r]>=outcap(pages[r]['words'])[1]); print('sources at cap',full)
