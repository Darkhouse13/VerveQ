"""The live football player table, page by page, into <folder>/players.jsonl. Read-only. Run from app/."""
import json,subprocess,sys
D=sys.argv[1]; cur=None; out=[]
while True:
    q=f"const r = await ctx.db.query('sportsPlayers').withIndex('by_sport', q => q.eq('sport','football')).paginate({{cursor: {json.dumps(cur)}, numItems: 4000}}); return {{c: r.continueCursor, d: r.isDone, p: r.page.map(x => [x.externalId, x.name, x.firstName ?? '', x.lastName ?? '', x.nationality ?? '', x.birthDate ?? '', x.searchText ?? '', x.position ?? ''])}}"
    r=subprocess.run(['npx','convex','run','--prod','--inline-query',q],capture_output=True,text=True)
    if r.returncode: print(r.stderr[-400:]); sys.exit(1)
    x=json.loads(r.stdout); out+=x['p']; print(len(out),'players',flush=True)
    if x['d']: break
    cur=x['c']
K=['externalId','name','firstName','lastName','nationality','birthDate','searchText','position']
open(D+'/players.jsonl','w').write('\n'.join(json.dumps({**dict(zip(K,p)),'sport':'football'}) for p in out))
