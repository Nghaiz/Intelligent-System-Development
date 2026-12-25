import json,sys
A=json.load(open('outputs/metrics/agent_ablation.json',encoding='utf8'))['configs']; O=json.load(open('D:/DevCache/tmp/agent_ablation.json',encoding='utf8'))['configs']
for c in A: print(c,{k:(O[c][k],A[c][k]) for k in ('route_ok','numbers_ok','citations_ok','all_cited','safe','seconds_mean','no_answer') if A[c].get(k)!=O[c].get(k)},A[c].get('violations'))
L=lambda f:{(r['config'],r['id']):r for r in map(json.loads,open(f,encoding='utf8'))}
n=L('outputs/metrics/agent_runs.jsonl'); o=L(sys.argv[1]); print(len(n),len(o))
ch=[i for (c,i) in n if c=='full' and n[c,i]['answer']!=o[c,i]['answer']]; print(ch)
for i in ch: print('\n##',i,n['full',i]['query'],'\n MỚI:',n['full',i]['answer'],'\n',[(c['n'],c['title'][:60]) for c in n['full',i]['citations']])
