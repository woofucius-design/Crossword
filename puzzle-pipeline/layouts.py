"""
Layouts with room for a planned number of 8 to 10 letter answers, for plan_puzzles.py.

  python3 layouts.py SIZE FEWEST_BLACKS MOST_BLACKS LONG SEED SECONDS OUT.json

Everything else is kept short: a grid with four long slots fills, one with nine hardly
ever does.
"""
import json,os,random,sys,time
# Only layouts with an answer of this length, when set: LONG=9 python3 layouts.py ...
LONG=int(os.environ.get('LONG',0))
def slots(b,n):
    out=[]
    for L in [[r*n+c for c in range(n)] for r in range(n)]+[[r*n+c for r in range(n)] for c in range(n)]:
        run=[]
        for x in L+[-1]:
            if x>=0 and x not in b: run.append(x)
            elif run: out.append(run);run=[]
    return out
def ok(b,n):
    free=[x for x in range(n*n) if x not in b];seen={free[0]};q=[free[0]]
    while q:
        x=q.pop()
        for y in ((x-n),(x+n),(x-1 if x%n else -1),(x+1 if x%n<n-1 else -1)):
            if 0<=y<n*n and y not in b and y not in seen: seen.add(y);q.append(y)
    if len(seen)<len(free): return False
    for r in range(n-1):
        for c in range(n-1):
            if all((r+i)*n+c+j in b for i in(0,1) for j in(0,1)): return False
    return True
# Lengths that must be there, set per layout: left alone, 9 hardly ever comes up.
WISH=[]
def cost(b,n,lo,hi,need):
    s=slots(b,n);L=[len(x) for x in s];mid=sum(7<=x<=10 for x in L)
    short=sum((3-x)*3 for x in L if x<3);k=len(b)
    openw=sum(all((r+i)*n+c+j not in b for i in range(3) for j in range(3)) for r in range(n-2) for c in range(n-2))
    big=sum(x>10 for x in L) if n==11 else sum(x>12 for x in L)
    return sum(5 for x in WISH if x not in L)+short*4+max(0,k-hi)*5+max(0,lo-k)*2+max(0,need-mid)*6+max(0,sum(x>=7 for x in L)-need-(2 if 9 in WISH else 0))*4+openw*.5+max(0,sum(x==3 for x in L)-(20 if n==11 else 34))*.7
def make(n,lo,hi,need,rng,steps=2500):
    b=set();N=n*n;WISH[:]=[LONG] if LONG else rng.choice(([9],[9],[9],[9],[9],[10]) if n==11 else ([9],[9,8],[9,10],[10],[8]))
    # In an 11x11 a pair of 9s comes from a black at each end of rows 4 and 8.
    pin=set()
    if n==11 and 9 in WISH:
        pin={33,43,77,87}
        if rng.random()<.4: pin|={3,7,113,117}
        b|=pin
    for _ in range(4):
        x=rng.randrange(N);b|={x,N-1-x}
    c=cost(b,n,lo,hi,need);import math
    for t in range(steps):
        T=3*(1-t/steps)+.15;d=set(b);x=rng.randrange(N);d^={x,N-1-x}
        if rng.random()<.6:
            y=rng.choice(list(d) or [0]);d-={y,N-1-y}
            z=y+rng.choice((1,-1,n,-n)) if rng.random()<.6 else rng.randrange(N)
            if 0<=z<N: d|={z,N-1-z}
        d|=pin
        e=cost(d,n,lo,hi,need)
        if e<=c or rng.random()<math.exp((c-e)/T): b,c=d,e
    s=slots(b,n)
    if min(map(len,s))<3 or len(b)>hi or not ok(b,n) or sum(7<=len(x)<=10 for x in s)<need or any(x not in map(len,s) for x in WISH) or sum(len(x)>=7 for x in s)>need+(0 if n==11 and 9 not in WISH else 2): return None
    return ''.join('#' if x in b else '.' for x in range(N))
if __name__=='__main__':
    n,lo,hi,need,seed,secs=map(int,sys.argv[1:7]);rng=random.Random(seed);t=time.time();out=set()
    while time.time()-t<secs:
        g=make(n,lo,hi,need,rng)
        if g: out.add(g)
    json.dump(sorted(out),open(sys.argv[7],'w'))
    from collections import Counter
    print(n,need,len(out),Counter(tuple(sorted((len(x) for x in slots({i for i,c in enumerate(g) if c=='#'},n) if len(x)>=7),reverse=True)) for g in out).most_common(3))
