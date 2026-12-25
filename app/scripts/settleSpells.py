#!/usr/bin/env python3
"""Settle the club spells Wikidata gives no leaving year for: seo/spellEnds.json.

Run after a transfer window, from app/:
    python3 -I scripts/settleSpells.py <work folder>
Reads the career table on each player's own English Wikipedia page, one slow
request at a time (both sites ask heavy users to wait; it does, and a second run
picks up where the first stopped; empty the work folder for a fresh read).
A spell it cannot settle is left out, and the page then shows its first year only.
"""
import collections,datetime,json,os,re,subprocess,sys
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'lib'))
from career_table import RES,fetch,rank
EXPORT="""import('./seo/data.mjs').then(({loadPlayers})=>{const open=(c)=>c.rawSpells??c.spells;console.log(JSON.stringify(loadPlayers().players.map(p=>[p.qid,p.name,p.clubs.map(c=>[c.qid,c.name,open(c)])]).filter(p=>p[2].some(c=>c[2].some(s=>s.start&&!s.end)))))})"""
P=json.loads(subprocess.run(['node','--input-type=module','-e',EXPORT],capture_output=True,text=True,check=True).stdout)
T,W=fetch(sys.argv[1],[p[0] for p in P])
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
