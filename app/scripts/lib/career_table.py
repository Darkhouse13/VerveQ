"""Reading career tables on English Wikipedia, for settleSpells.py and clubGames.py."""
import json,os,re,time,unicodedata,urllib.parse as q,urllib.request as u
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
ch=lambda l,n:[l[i:i+n] for i in range(0,len(l),n)]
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
def fetch(work,ids):
    """Each player's page title and opening section, kept in <work> so a second run picks up where the first stopped."""
    os.makedirs(work,exist_ok=True)
    def kept(name): p=os.path.join(work,name); return json.load(open(p)) if os.path.exists(p) else {}
    def keep(name,x): json.dump(x,open(os.path.join(work,name),'w'))
    T=kept('titles.json')
    for b in ch([x for x in ids if x not in T],50):
        d=api('www.wikidata.org',action='wbgetentities',ids='|'.join(b),props='sitelinks',sitefilter='enwiki'); T.update({k:v.get('sitelinks',{}).get('enwiki',{}).get('title') for k,v in d['entities'].items()}); keep('titles.json',T)
    W=kept('pages.json')
    for i,b in enumerate(ch([v for v in dict.fromkeys(T.get(x) for x in ids) if v and v not in W],40)):
        W.update(text(b))
        if i%10==9: keep('pages.json',W); print(len(W),'pages',flush=True)
    keep('pages.json',W); return T,W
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
