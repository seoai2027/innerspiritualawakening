import re,html as H
VOID={'area','base','br','col','embed','hr','img','input','link','meta','source','track','wbr'}
SKIPTAG={'a','h1','h2','h3','h4','h5','h6','script','style','button','figcaption','nav','header','footer','form','select','textarea','svg','iframe','noscript','label','title'}
SKIPCLS=re.compile(r'comment|widget-posts|posts-container|post__card|nav-menu|share|breadcrumb|toc|byline|subscribe|wpcf7|newsletter')
BLOCK={'p','li','td','th','blockquote','dd','dt'}
TOK=re.compile(r'(<!--.*?-->|<[^>]+>)',re.S)
def walk(s):
    """yield (kind, value, eligible, block_id, link_href) over raw html"""
    stack=[]; bid=0
    for part in TOK.split(s):
        if not part: continue
        if part.startswith('<!--'): continue
        if part.startswith('<'):
            m=re.match(r'<\s*(/)?\s*([a-zA-Z0-9]+)([^>]*)>',part)
            if not m: continue
            close,tag,attrs=m.group(1),m.group(2).lower(),m.group(3)
            if close:
                for i in range(len(stack)-1,-1,-1):
                    if stack[i][0]==tag: del stack[i:]; break
                yield ('close',tag,None,bid,None)
                continue
            selfc=attrs.rstrip().endswith('/') or tag in VOID
            cls=re.search(r'class\s*=\s*"([^"]*)"',attrs); cls=cls.group(1) if cls else ''
            idm=re.search(r'\bid\s*=\s*"([^"]*)"',attrs); idv=idm.group(1) if idm else ''
            skip=tag in SKIPTAG or bool(SKIPCLS.search(cls)) or bool(SKIPCLS.search(idv))
            href=None
            if tag=='a':
                hm=re.search(r'href\s*=\s*"([^"]*)"',attrs); href=hm.group(1) if hm else None
            if tag in BLOCK: bid+=1
            yield ('open',tag,attrs,bid,href)
            if not selfc: stack.append((tag,skip,tag in BLOCK,bid))
        else:
            skip=any(x[1] for x in stack)
            inblock=next((x[3] for x in reversed(stack) if x[2]),None)
            yield ('text',part,(not skip) and inblock is not None,inblock,None)
