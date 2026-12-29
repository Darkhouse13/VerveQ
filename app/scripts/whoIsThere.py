#!/usr/bin/env python3
"""Who is at the club now, and who is out on loan: seo/whoIsThere.json.

Run with settleSpells.py after a transfer window, on the same work folder, from app/:
    python3 -I scripts/whoIsThere.py <work folder>
"2023–present" in a career table also holds for a player lent to another club. The
`current_club` line on his own Wikipedia page tells the two apart: 1 = there (lent
to it counts), a name = out on loan at that club. Anybody it cannot place is left out.
"""
import collections,datetime,json,os,re,subprocess,sys
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'lib'))
from career_table import fetch,rank
EXPORT="""import('./seo/data.mjs').then(({loadPlayers})=>console.log(JSON.stringify(loadPlayers().players.flatMap(p=>p.clubs.filter(c=>c.spells.some(s=>s.now)).map(c=>[p.qid,p.name,c.qid,c.name])))))"""
P=json.loads(subprocess.run(['node','--input-type=module','-e',EXPORT],capture_output=True,text=True,check=True).stdout)
T,W=fetch(sys.argv[1],list(dict.fromkeys(p[0] for p in P)))
links=lambda x:[y.split('|') for y in re.findall(r'\[\[([^\]]+)\]\]',x)]
at={}; n=collections.Counter()
for qid,name,cq,cn in P:
    m=re.search(r'^\s*\|\s*current_?club\s*=[ \t]*(.*)$',W.get(T.get(qid) or '') or '',re.M)
    v=re.sub(r'<!--.*?-->|<ref[^>]*/>|<ref.*?</ref>','',m[1]) if m else ''
    here,_,owner=re.split(r'(loan(?:ed)?\s+(?:from|by))',v,maxsplit=1,flags=re.I) if re.search(r'loan(ed)?\s+(from|by)',v,re.I) else (v,'','')
    if rank(cn,[z for l in links(here) for z in l]): at[f'{qid}|{cq}']=1; n['there']+=1
    elif owner and links(here) and rank(cn,[z for l in links(owner) for z in l]): at[f'{qid}|{cq}']=links(here)[0][-1].strip(); n['out on loan']+=1
    else: n['left out']+=1; print('left out:',name,'/',cn,'/',v[:90])
day=datetime.date.fromtimestamp(os.path.getmtime(os.path.join(sys.argv[1],'pages.json'))).isoformat()
if len(sys.argv)>2: day=sys.argv[2]
json.dump({'checked':day,'at':dict(sorted(at.items()))},open('seo/whoIsThere.json','w'),ensure_ascii=False,indent=0); print(dict(n),day)
