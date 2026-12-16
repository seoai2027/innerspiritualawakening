import os,filecmp,sys
A='dist-base';B='proj/dist';same=0;d=[];md=0
for root,_,fs in os.walk(A):
    for f in fs:
        a=os.path.join(root,f);b=a.replace(A,B,1)
        if not os.path.exists(b): d.append('MISSING '+b);continue
        if filecmp.cmp(a,b,shallow=False): same+=1
        elif f.endswith('.md') or f=='llms.txt': md+=1
        else: d.append(a[len(A):])
for root,_,fs in os.walk(B):
    for f in fs:
        if not os.path.exists(os.path.join(root,f).replace(B,A,1)): d.append('NEW '+os.path.join(root,f))
print('same',same,'md/llms diff',md,'other diff',len(d)); print('\n'.join(d[:30]))
