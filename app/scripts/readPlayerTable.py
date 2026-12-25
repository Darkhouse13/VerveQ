"""The live football player table into <folder>/players.jsonl, the grids (boards.json) and the
answer index they were cut from (cells.json, only used to tell which club a grid's team is; it no longer changes and takes a minute, so a
copy already in the folder is kept). Read-only. Run from app/."""
import json,os,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
D=sys.argv[1]
def table(query,keep,n):
    cur=None; out=[]
    while True:
        q=f"const r = await {query}.paginate({{cursor: {json.dumps(cur)}, numItems: {n}}}); return {{c: r.continueCursor, d: r.isDone, p: r.page{keep}}}"
        r=subprocess.run(['npx','convex','run','--prod','--inline-query',q],capture_output=True,text=True)
        if r.returncode: raise SystemExit(r.stderr[-400:])
        x=json.loads(r.stdout); out+=x['p']; cur=x['c']
        if x['d']: return out
K=['externalId','name','firstName','lastName','nationality','birthDate','searchText','position']
with ThreadPoolExecutor(3) as run: # three separate tables, read side by side
    players=run.submit(table,"ctx.db.query('sportsPlayers').withIndex('by_sport', q => q.eq('sport','football'))",".map(x => ["+', '.join(f"x.{k} ?? ''" for k in K)+"])",4000)
    boards=run.submit(table,"ctx.db.query('verveGridBoards')",".filter(x => x.sport === 'football')",200)
    old=D+'/cells.json'
    cells=run.submit(json.load,open(old)) if os.path.exists(old) else run.submit(table,"ctx.db.query('verveGridApprovedIndex').withIndex('by_sport', q => q.eq('sport','football'))",".map(x => [x.externalId, x.rowType, x.rowKey, x.colType, x.colKey, x.playerIds, x.rowLabel, x.colLabel])",600)
    players,boards,cells=players.result(),boards.result(),cells.result()
open(D+'/players.jsonl','w').write('\n'.join(json.dumps({**dict(zip(K,p)),'sport':'football'}) for p in players))
json.dump(boards,open(D+'/boards.json','w')); json.dump(cells,open(D+'/cells.json','w'))
print(len(players),'players,',len(boards),'grids,',len(cells),'boxes')
