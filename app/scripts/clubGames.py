#!/usr/bin/env python3
"""League games per club for the players on the who-played-for pages, and the well-known ones our source gives no dates for (Saka, Dalot): seo/clubGames.json.

Run from app/, after a season or a transfer window:
    python3 -I scripts/clubGames.py <work folder>
Reads the career table on each player's own English Wikipedia page (its numbers
are domestic league games). A club is left out unless the table and our own dates
agree: every row for the club has a number and falls in a spell we know, and
every spell we know has a row (years before the first row are youth years, and
Wikipedia counts first teams only). What disagrees is kept apart in `doubtful`:
never shown, it only stops a ranking that such a player could lead. Clubs are matched by what the table links to,
never by a likely name (Real and Atlético, City and United). Empty the work folder for a fresh read.
"""
import collections,datetime,json,os,re,subprocess,sys
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'lib'))
from career_table import RES,ch,api,fetch,norm
EXPORT="""Promise.all([import('./seo/data.mjs'),import('./seo/pages/players.mjs')]).then(([d,p])=>{const on=new Set();for(const x of p.buildPlayerPages().pages??p.buildPlayerPages())for(const m of JSON.stringify(x.jsonLd??[]).matchAll(/wikidata\\.org\\/wiki\\/(Q\\d+)/g))on.add(m[1]);console.log(JSON.stringify(d.loadPlayers().players.filter(x=>on.has(x.qid)||x.fame>=25||!x.nation||x.nationWiki).map(x=>[x.qid,x.name,x.clubs.filter(c=>!c.wiki).map(c=>[c.qid,c.name,(c.asGiven??c.spells).filter(s=>!s.wiki)]),x.nationWiki?null:x.nation])))})"""
P=json.loads(subprocess.run(['node','--input-type=module','-e',EXPORT],capture_output=True,text=True,check=True).stdout)
print(len(P),'players on pages',flush=True)
YEAR=datetime.date.today().year
SAY={'Congo DR':'DR Congo','Ukrainian':'Ukraine','Italian':'Italy','Czech':'Czech Republic','USSR':'Soviet Union','Dutch':'Netherlands','Czechia':'Czech Republic',"Côte d'Ivoire":'Ivory Coast'}
def country(t,nations):
    """The senior national team in the table. With two that both still exist, the one he played at least five times as often for; otherwise None."""
    t=re.sub(r'<!--.*?-->','',t,flags=re.S); t=re.sub(r'<ref[^>]*/>|<ref.*?</ref>','',t,flags=re.S); out=collections.Counter()
    caps=dict(re.findall(r'\|\s*national_?caps(\d*)\s*=[ \t]*(\d+)',t))
    for m in re.finditer(r'\|\s*national_?team(\d*)\s*=[ \t]*([^\n]*)',t):
        l=re.search(r'\[\[([^\]]*)\]\]|\{\{(?:nft|fb)\|([^}|]*)',m[2])
        if not l: continue
        page,_,shown=(l[1] or l[2]).partition('|'); page=page.split('#')[0].strip()
        if re.search(r'under|olympic|\b[BC]\b|amateur|youth|unofficial|\bU-?\d\d|XI|league|\d\d',page+' '+shown,re.I): continue
        k=re.fullmatch(r"(.+?) (?:men's )?(?:national|international) (?:men's )?(?:football|soccer|association football)(?: team)?",page); k=k[1] if k else page
        out[SAY.get(k,k)]+=int(caps.get(m[1],0) or 0)
    now=[(c,x) for x,c in out.items() if x in nations]
    if len(now)==1: return now[0][1]
    now.sort(reverse=True)
    if len(now)>1 and now[0][0]>=5*max(1,now[1][0]): return now[0][1]
    return 'Germany' if not now and 'West Germany' in out else None
def table(t):
    """[(club names, first year, last year, games or None)], one per row of the senior career."""
    t=re.sub(r'<!--.*?-->','',t,flags=re.S); t=re.sub(r'<ref[^>]*/>|<ref.*?</ref>','',t,flags=re.S)
    t=re.sub(r'\{\{(?:0+|nbsp|spaces?)(?:\|[^{}]*)?\}\}|&nbsp;','',t,flags=re.I)
    f={}
    for m in re.finditer(r'\|\s*((?:years|clubs|caps)\d+)\s*=[ \t]*((?:\[\[.*?\]\]|\{\{.*?\}\}|[^|\n])*)',t): f.setdefault(m[1].lower(),m[2].strip())
    out=[]
    for k,c in f.items():
        m=re.fullmatch(r'clubs(\d+)',k)
        if not m or not c: continue
        link=re.search(r'\[\[([^\]|#]+)',c); names=[z for l in re.findall(r'\[\[([^\]]*)\]\]',c) for z in l.split('|')] or [re.sub(r'[{}\[\]→]|\(.*?\)','',c)]
        y=f.get('years'+m[1],''); z=[int(a) for a in re.findall(r'(?:18|19|20)\d\d',y)]
        g=re.fullmatch(r"'*(\d{1,3})'*",f.get('caps'+m[1],'').strip())
        still=bool(re.search(r'(?:–|-|—|dash\}\}|\{\{nd\}\}|\{\{snd\}\}|&ndash;|present)\s*(?:present)?\s*\}*$',y,re.I))
        out.append((link[1].strip() if link else None,names,z[0] if z else None,(YEAR if still else z[-1]) if z else None,int(g[1]) if g else None,still))
    return out
KIND=[('G',r'goal-?\s?keeper|\bkeeper\b|\bgoalie\b'),('M',r'mid-?\s?field|half-?\s?back|wing[- ]?half|playmaker|\bvolante\b|(?:left|right|cent(?:re|er))[- ]half'),('D',r'defen[dc]er|full-?\s?back|wing-?\s?back|(?:left|right|cent(?:re|er|ral))[- ]?\s?back|\bback\b|sweeper|libero|stopper'),('W',r'\bwing(?:er)?\b|outside[- ](?:left|right|forward)'),('F',r'forward|striker|attacker|inside[- ](?:left|right)')]
def position(t):
    """What the page's box says he played as, the first named first: "WM" for "Winger, attacking midfielder"."""
    t=re.sub(r'<!--.*?-->','',t,flags=re.S); t=re.sub(r'<ref[^>]*/>|<ref.*?</ref>','',t,flags=re.S)
    m=re.search(r'\|\s*position\s*=[ \t]*(.*?)(?=\n\s*\||\n\s*\}\}|\Z)',t,re.S)
    if not m: return ''
    raw=re.sub(r'\[\[[^\]|]*\|([^\]]*)\]\]',r'\1',m[1]); used=[]; out=''
    for a,n,k in sorted((h.start(),-len(h[0]),k) for k,r in KIND for h in re.finditer(r,raw,re.I)):
        if any(b<=a<e for b,e in used): continue
        used.append((a,a-n)); out+='' if k in out else k
    return out
T,W=fetch(sys.argv[1],[p[0] for p in P])
# Which club each table link leads to.
F=os.path.join(sys.argv[1],'clubs.json'); L=json.load(open(F)) if os.path.exists(F) else {}
tables={p[0]:table(W[T[p[0]]]) for p in P if T.get(p[0]) in W}
for i,b in enumerate(ch(sorted({x[0] for r in tables.values() for x in r if x[0]}-set(L)),50)):
    d=api('en.wikipedia.org',action='query',prop='pageprops',ppprop='wikibase_item',titles='|'.join(b),redirects='1')['query']
    to={x['from']:x['to'] for x in d.get('normalized',[])+d.get('redirects',[])}; q={x['title']:x.get('pageprops',{}).get('wikibase_item') for x in d['pages']}
    for x in b:
        z=x
        for _ in range(3): z=to.get(z,z)
        L[x]=q.get(z)
    if i%10==9: json.dump(L,open(F,'w')); print(len(L),'clubs',flush=True)
json.dump(L,open(F,'w'))
OURS={c[0] for p in P for c in p[2]}
# Counted over everybody we have, not only the players read here: Inter Miami's 28 came out as under 25, and Casemiro was left out.
COUNT="""import('./seo/data.mjs').then(({loadPlayers})=>{const n={};for(const p of loadPlayers().players)for(const c of p.clubs)if(!c.wiki)n[c.qid]=(n[c.qid]??0)+1;console.log(JSON.stringify(n))})"""
PAGED={k for k,v in json.loads(subprocess.run(['node','--input-type=module','-e',COUNT],capture_output=True,text=True,check=True).stdout).items() if v>=25}
HELD={f"{x['qid']}|{x['clubQid']}" for x in json.load(open('seo/heldBack.json'))['facts']}; N={}
plain=lambda x:sorted(set(norm(x))-{'fc','cf','afc','sc','ac','bc','the','football','club','de','futbol','calcio'})
def is_club(x,cq,cn):
    """The link's own club; or, for a club with two entries, the same name in full."""
    if any(RES.search(z) for z in x[1]) and not RES.search(cn): return False
    k=L.get(x[0]) if x[0] else None
    return k==cq or (k not in OURS and any(plain(z)==plain(cn) for z in x[1]))
R={}; D={}; X={}; E={}; B=[]; n=collections.Counter(); ex=collections.defaultdict(list)
for qid,name,clubs,*_ in P:
    r=tables.get(qid)
    for cq,cn,sp in clubs:
        m=[x for x in r or [] if is_club(x,cq,cn)]
        start=lambda s:s.get('start') or s.get('end')
        end=lambda s:s.get('end') or (YEAR if s.get('now') else start(s))
        meets=lambda x,s:start(s)-1<=x[3] and x[2]<=end(s)+1
        # A return our dates miss (Dessena, Cagliari 2012 to 2019): the table's years join ours.
        far=[x for x in m if x[2] is not None and L.get(x[0])==cq and x[4] is not None and x[2]<=x[3] and not any(meets(x,s) for s in sp)]
        if far: X[f'{qid}|{cq}']=[[x[2],None if x[5] else x[3]] for x in far]; sp=sp+[{'start':x[2],'end':x[3]} for x in far]
        v=('no page' if r is None else 'no table' if not r else 'no row' if not m else 'no dates' if any(x[2] is None for x in m)
           else 'no number' if any(x[4] is None for x in m) else 'row outside our dates' if not all(any(meets(x,s) for s in sp) for x in m)
           else 'our spell has no row' if not all(any(meets(x,s) for x in m) or end(s)<=min(x[2] for x in m) for s in sp) else sum(x[4] for x in m))
        # He left years before our source says (Szoboszlai, Salzburg 2021, not 2023): one stay, begun the same year, the table's own end.
        if len(sp)==1 and m and all(L.get(x[0])==cq and x[2] and x[2]<=x[3] for x in m) and sp[0].get('start') and sp[0].get('end') and min(x[2] for x in m)==sp[0]['start'] and not any(x[5] for x in m) and max(x[3] for x in m)<=sp[0]['end']-2: E[f'{qid}|{cq}']=[max(x[3] for x in m),name,cn,sp[0]['start'],sp[0]['end']]
        if v in('row outside our dates','our spell has no row') and all(x[4] is not None for x in m): D[f'{qid}|{cq}']=sum(x[4] for x in m)
        if isinstance(v,int) and v>60*sum(max(1,x[3]-x[2]+1) for x in m): v='too many'
        if v in('no number','no dates') and any(L.get(x[0])==cq for x in m): B.append(f'{qid}|{cq}')
        if isinstance(v,int): R[f'{qid}|{cq}']=v; n['kept']+=1
        else: n[v]+=1; ex[v].append((name,cn,[(s.get('start'),s.get('end')) for s in sp],[(x[1][0],*x[2:]) for x in (m or r or [])][:6]))
    # Clubs our source leaves out altogether: only with games played, and never one we hold back.
    mine={c[0] for c in clubs}
    for x in r or []:
        k=L.get(x[0]) if x[0] else None
        if k in PAGED and k not in mine and f'{qid}|{k}' not in HELD and x[4] and x[2] and x[2]<=x[3] and not any(RES.search(z) for z in x[1]): N.setdefault(f'{qid}|{k}',[]).append([x[2],None if x[5] else x[3],x[4]])
for k,v in N.items(): R[k]=sum(x[2] for x in v)
NATIONS=({p[3] for p in P if p[3]}-{'Yugoslavia','Serbia and Montenegro','Soviet Union','Czechoslovakia','East Germany','West Germany'})|{'South Africa','New Zealand','China','Trinidad and Tobago','Togo','Angola','Belarus'}
C={}
for qid,name,_,nation in P:
    if nation or T.get(qid) not in W: continue
    k=country(W[T[qid]],NATIONS)
    if k: C[qid]=k
O={p[0]:k for p in P if T.get(p[0]) in W and (k:=position(W[T[p[0]]]))}
print('positions found',len(O),'of',len(P),collections.Counter(k[0] for k in O.values()))
print('countries found',len(C),'of',sum(1 for p in P if not p[3]),collections.Counter(C.values()).most_common(12))
print(dict(n)); print('left earlier',len(E),*[v[1:]+v[:1] for v in list(E.values())[::max(1,len(E)//25)]],sep='\n  '); print('returns added',len(X),'clubs added',len(N))
NAME={p[0]:p[1] for p in P}; CLUB={c[0]:c[1] for p in P for c in p[2]}
for k in list(N)[::max(1,len(N)//40)][:40]: print('  new',NAME[k.split('|')[0]],'|',CLUB[k.split('|')[1]],N[k])
for k,l in ex.items():
    if k not in('no page','no table'): print(k,*l[::max(1,len(l)//12)][:12],sep='\n  ')
json.dump({'why':"League games per club from the career table of the player's own English Wikipedia page, where it agrees with our dates (`doubtful`: where it does not; `uncounted`: the club is in the table, the number is not). `positions`: what he played as, first named first (G D M W F: W is a winger). `countries`: the senior national team, for players whose country our source leaves open. `left`: the year he left, where our source has a later one. `returns` and `clubs`: spells [from, to or null for now, games] our source leaves out. Key: player|club. Written by scripts/clubGames.py.",'checked':datetime.date.today().isoformat(),'games':dict(sorted(R.items())),'doubtful':dict(sorted(D.items())),'countries':dict(sorted(C.items())),'positions':dict(sorted(O.items())),'uncounted':sorted(B),'left':{k:v[0] for k,v in sorted(E.items())},'returns':dict(sorted(X.items())),'clubs':dict(sorted(N.items()))},open('seo/clubGames.json','w'),ensure_ascii=False,indent=0)
