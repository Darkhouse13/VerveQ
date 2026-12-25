#!/usr/bin/env python3
"""Settle the club spells Wikidata gives no leaving year for: seo/spellEnds.json.

Run after a transfer window, from app/:
    python3 -I scripts/settleSpells.py <work folder>
Reads the career table on each player's own English Wikipedia page, one slow
request at a time (both sites ask heavy users to wait; it does, and a second run
picks up where the first stopped; empty the work folder for a fresh read).
A spell it cannot settle is left out, and the page then shows its first year only.
"""
import collections,datetime,json,os,re,subprocess,sys,time,unicodedata,urllib.parse as q,urllib.request as u
WORK=sys.argv[1]; os.makedirs(WORK,exist_ok=True)
EXPORT="""import('./seo/data.mjs').then(({loadPlayers})=>{const open=(c)=>c.rawSpells??c.spells;console.log(JSON.stringify(loadPlayers().players.map(p=>[p.qid,p.name,p.clubs.map(c=>[c.qid,c.name,open(c)])]).filter(p=>p[2].some(c=>c[2].some(s=>s.start&&!s.end)))))})"""
P=json.loads(subprocess.run(['node','--input-type=module','-e',EXPORT],capture_output=True,text=True,check=True).stdout)
def api(host,**k):
    k.update(format='json',formatversion='2'); time.sleep(1.5); err=None
    for t in range(8):
        try:
            d=json.load(u.urlopen(u.Request(f'https://{host}/w/api.php',data=q.urlencode(k).encode(),headers={'User-Agent':'career-table-check/1.0 (python-urllib)'}),timeout=40))
            if 'error' in d: raise RuntimeError(d['error'].get('code'))
            return d
        except Exception as e:
            err=e; w=getattr(e,'headers',None); w=w.get('Retry-After') if w else None; time.sleep(min(120,int(w)+1 if w and w.isdigit() else 8*(t+1)))
    raise SystemExit(f'{host}: {err}')
def kept(name): p=os.path.join(WORK,name); return json.load(open(p)) if os.path.exists(p) else {}
def keep(name,x): json.dump(x,open(os.path.join(WORK,name),'w'))
ch=lambda l,n:[l[i:i+n] for i in range(0,len(l),n)]
T=kept('titles.json')
for b in ch([p[0] for p in P if p[0] not in T],50):
    d=api('www.wikidata.org',action='wbgetentities',ids='|'.join(b),props='sitelinks',sitefilter='enwiki'); T.update({k:v.get('sitelinks',{}).get('enwiki',{}).get('title') for k,v in d['entities'].items()}); keep('titles.json',T)
def text(b):
    out={}; k={}
    while True:
        d=api('en.wikipedia.org',action='query',prop='revisions',rvprop='content',rvslots='main',rvsection='0',titles='|'.join(b),redirects='1',**k)
        back={}
        for x in d['query'].get('redirects',[])+d['query'].get('normalized',[]): back.setdefault(x['to'],[]).append(x['from'])
        for p in d['query']['pages']:
            if 'revisions' in p:
                c=p['revisions'][0]['slots']['main']['content']; out[p['title']]=c
                for z in back.get(p['title'],[]): out[z]=c
        if 'continue' not in d: return out
        k={a:b2 for a,b2 in d['continue'].items()}
W=kept('pages.json')
for b in ch([v for v in dict.fromkeys(T.get(p[0]) for p in P) if v and v not in W],40): W.update(text(b)); keep('pages.json',W)
STOP={'fc','cf','afc','sc','ac','as','club','de','futbol','football','fk','sk','cd','ud','rc','us','ss','ssc','bk','if','city','united','the','sv','vfl','vfb','tsg','cp','calcio','clube','esporte','sport','a','la','real','athletic','atletico','deportivo'}
def norm(x):
    x=unicodedata.normalize('NFKD',x.replace('ø','o').replace('ı','i').replace('ł','l').replace('ß','ss').replace('&','and')).encode('ascii','ignore').decode().lower(); return [w for w in re.split(r'[^a-z0-9]+',x) if w and not w.isdigit()]
def same(a,b):
    A,B=norm(a),norm(b)
    if not A or not B: return False
    if ''.join(A)==''.join(B): return True
    a1,b1=set(A)-STOP,set(B)-STOP
    if a1 and b1: return a1<=b1 or b1<=a1
    f=lambda z:{w for w in z if w not in('fc','cf','afc','sc','ac','the','club','de','football','futbol')}
    return bool(f(A)) and (f(A)<=f(B) or f(B)<=f(A))
RES=re.compile(r"castilla|mestalla|\bii\b|\bb\b|reserves?|\bu-?\d\d|under-\d|academy|primavera|atl[eè]tic$|jong |amateure|fabril|deportivo aragon|next gen",re.I)
ALIAS={'LAFC':'Los Angeles FC','QPR':'Queens Park Rangers','PSV':'PSV Eindhoven','Wolves':'Wolverhampton Wanderers','Hertha Berlin':'Hertha BSC','West Brom':'West Bromwich Albion','Johor Darul Takzim':"Johor Darul Ta'zim",'Alshariqa':'Sharjah','Grasshoppers':'Grasshopper Club Zürich','TSV 1860 München':'TSV 1860 Munich','Deportivo La Coruña':'Deportivo de A Coruña'}
def rank(cn,names):
    """2: the same club by name; 1: probably; 0: not."""
    cn=ALIAS.get(cn,cn); best=0
    for z in names:
        if RES.search(z) and not RES.search(cn): return 0
        if not same(cn,z): continue
        A,B=set(norm(cn))-STOP,set(norm(z))-STOP; best=max(best,2 if A==B else 1)
    return best
def rows(t):
    t=re.sub(r'<!--.*?-->','',t,flags=re.S); t=re.sub(r'<ref[^>]*/>|<ref.*?</ref>','',t,flags=re.S)
    f={m[1].lower():m[2].strip() for m in re.finditer(r'^\s*\|\s*([A-Za-z]+\d*)\s*=[ \t]*(.*)$',t,re.M)}
    f.update({m[1].lower():m[2].strip() for m in re.finditer(r'\|\s*(years\d+|clubs\d+|currentclub)\s*=\s*((?:\[\[.*?\]\]|\{\{.*?\}\}|[^|\n])*)',t)})
    out=[]
    for k,v in f.items():
        m=re.fullmatch(r'years(\d+)',k)
        if not m: continue
        c=f.get('clubs'+m[1],''); names=[z for l in re.findall(r'\[\[([^\]]*)\]\]',c) for z in l.split('|')] or [re.sub(r'[{}\[\]→]','',c)]
        y=re.sub(r'\{\{(?:nowrap|0|nbsp|spaces?|circa)\|?','',v,flags=re.I); y=re.sub(r'\{\{(?:nd|snd|en ?dash|spnd|dash)\}\}|&ndash;|&nbsp;|—|-','–',y,flags=re.I).replace('}}','')
        for part in re.split(r',|<br',y):
            z=re.findall(r'(?:19|20)\d\d',part)
            if not z: continue
            a=int(z[0]); e=int(z[1]) if len(z)>1 else ('now' if '–' in part.split(z[0],1)[1] or 'present' in part.lower() else a)
            out.append((names,a,e,'loan' in c.lower()))
    return out,f.get('currentclub','')
R={}; n=collections.Counter(); ex=collections.defaultdict(list)
for qid,name,clubs in P:
    t=W.get(T.get(qid) or '')
    r,cur=rows(t) if t else ([],'')
    for cq,cn,sp in clubs:
        for s in sp:
            if s.get('end') or not s.get('start'): continue
            st=s['start']; k=f'{qid}|{cq}|{st}'
            m=[(*x,rank(cn,x[0])) for x in r]; top=max([x[4] for x in m],default=0); m=[x for x in m if x[4]==top and top]
            g=[x for x in m if abs(x[1]-st)<=1] or [x for x in m if x[1]<=st and (x[2]=='now' or x[2]>=st)]
            if not t: v='no page'
            elif not r: v='no table'
            elif not g: v='no row'
            else:
                g.sort(key=lambda x:(x[3],abs(x[1]-st))); v=g[0][2]
                cl=[z for l in re.findall(r'\[\[([^\]]*)\]\]',cur) for z in l.split('|')] or [cur]
                if isinstance(v,int) and v>=2025 and rank(cn,cl)==2 and not g[0][3]: v='now'
                if v=='now' and any(x[1]>g[0][1] and not x[3] and x is not g[0] and x[2]=='now' and x[0][0] and not any(RES.search(z) for z in x[0]) for x in r): v='unclear'
            if isinstance(v,int) and v<st: v='earlier'
            if isinstance(v,int): R[k]=v; n['left']+=1; ex['left'].append((name,cn,st,v))
            elif v=='now': R[k]='now'; n['now']+=1; ex['now'].append((name,cn,st))
            else: n[v]+=1; ex[v].append((name,cn,st,[(x[0][0],x[1],x[2]) for x in r][-4:]))
print(len(P),'players',dict(n))
for k in ('no row','unclear','earlier'): print(k,*ex[k],sep='\n  ')
day=datetime.date.today().isoformat()
json.dump({'why':"Spells Wikidata gives no leaving year for, settled by the career table of the player's own English Wikipedia page (first teams): the year he left, or \"now\". Key: player|club|first year. Written by scripts/settleSpells.py.",'checked':day,'ends':dict(sorted(R.items()))},open('seo/spellEnds.json','w'),ensure_ascii=False,indent=0)
