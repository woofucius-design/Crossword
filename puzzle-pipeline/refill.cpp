// Fills the open squares of a grid, for refill.py, in as many ways as it finds. The rest of the
// grid stays. As fill.cpp, but each word put in is followed through the grid: every square keeps
// the letters that both its words allow.
//
//   g++ -O3 -march=native -std=c++17 -o refill refill.cpp
//   ./refill MS KEEP SEED SECONDS < input
//
// input:  how many words, then each with what it is worth
//         how many grids, then each: its size, and its squares ('#' black, '.' open, or a letter)
// output: which grid, what the new words are worth together, the filled grid
// MS is for each grid, KEEP the most to print of each, SECONDS for all of them.
#include <bits/stdc++.h>
using namespace std; typedef unsigned long long u;
struct Len{vector<string>w;vector<float>s;vector<vector<u>>ix;int B=0;}; Len D[22];mt19937 rng;
struct Slot{vector<int>c;Len*L;}; vector<Slot>sl; struct St{vector<vector<u>>d;vector<unsigned>m;};
int n;string G;double endt;long nodes,lim;float alpha;vector<pair<float,string>>out;set<string>seen,stay;vector<float>wt;vector<vector<pair<int,int>>>at;
double now(){return chrono::duration<double>(chrono::steady_clock::now().time_since_epoch()).count();}
int cnt(const vector<u>&d){int k=0;for(u x:d)k+=__builtin_popcountll(x);return k;}
bool prop(St&s,vector<int>q){vector<char>in(sl.size());for(int i:q)in[i]=1;
 while(!q.empty()){int i=q.back();q.pop_back();in[i]=0;Slot&S=sl[i];auto&d=s.d[i];int B=S.L->B;
  for(size_t j=0;j<S.c.size();j++){unsigned m=s.m[S.c[j]];if((m&(m-1))==0&&0)continue;vector<u>k(B,0);for(unsigned y=m;y;y&=y-1){auto&x=S.L->ix[j*26+__builtin_ctz(y)];for(int b=0;b<B;b++)k[b]|=x[b];}for(int b=0;b<B;b++)d[b]&=k[b];}
  bool any=0;for(u x:d)any|=x!=0;if(!any){wt[i]+=1;return 0;}
  for(size_t j=0;j<S.c.size();j++){int x=S.c[j];unsigned m=s.m[x],k=0;for(unsigned y=m;y;y&=y-1){int l=__builtin_ctz(y);auto&z=S.L->ix[j*26+l];for(int b=0;b<B;b++)if(z[b]&d[b]){k|=1u<<l;break;}}
   if(k!=m){s.m[x]=k;for(auto&p:at[x])if(p.first!=i&&!in[p.first]){in[p.first]=1;q.push_back(p.first);}}}}
 return 1;}
void dfs(St&s,vector<char>&done,set<string>&used,float sc){
 if(nodes>lim||(nodes&15)==0&&now()>endt)return;nodes++;
 int bi=-1;float bk=1e18;for(size_t i=0;i<sl.size();i++)if(!done[i]){int k=cnt(s.d[i]);float v=k/wt[i];if(k==1)v=0;if(v<bk){bk=v;bi=i;}}
 if(bi<0){string g=G;for(size_t x=0;x<g.size();x++)if(g[x]=='.')g[x]='A'+__builtin_ctz(s.m[x]);if(seen.insert(g).second)out.push_back({sc,g});return;}
 Slot&S=sl[bi];vector<pair<float,int>>c;for(int b=0;b<S.L->B;b++)for(u x=s.d[bi][b];x;x&=x-1){int j=b*64+__builtin_ctzll(x);auto&w=S.L->w[j];if(used.count(w)||stay.count(w))continue;c.push_back({alpha*S.L->s[j]+(rng()%1000)/250.f,j});}
 size_t top=min<size_t>(c.size(),25);partial_sort(c.begin(),c.begin()+top,c.end(),greater<>());done[bi]=1;
 for(size_t q=0;q<top;q++){int j=c[q].second;St t=s;fill(t.d[bi].begin(),t.d[bi].end(),0);t.d[bi][j/64]=1ull<<(j%64);auto&w=S.L->w[j];if(prop(t,{bi})){used.insert(w);dfs(t,done,used,sc+S.L->s[j]);used.erase(w);}if(nodes>lim||now()>endt)break;}
 done[bi]=0;}
int main(int a,char**v){double ms=atof(v[1]);size_t keep=atoi(v[2]);rng.seed(atoi(v[3]));int N,M;cin>>N;while(N--){string w;float s;cin>>w>>s;D[w.size()].w.push_back(w);D[w.size()].s.push_back(s);}
 for(int l=1;l<22;l++){Len&L=D[l];L.B=(L.w.size()+63)/64;L.ix.assign(l*26,vector<u>(L.B,0));for(size_t i=0;i<L.w.size();i++)for(int j=0;j<l;j++)L.ix[j*26+L.w[i][j]-'A'][i/64]|=1ull<<(i%64);}
 cin>>M;double T1=now()+(a>4?atof(v[4]):1e9);for(int t=0;t<M&&now()<T1;t++){cin>>n>>G;sl.clear();stay.clear();out.clear();seen.clear();at.assign(n*n,{});
  for(int d=0;d<2;d++)for(int r=0;r<n;r++){vector<int>c;for(int k=0;k<=n;k++){int x=d?k*n+r:r*n+k;if(k<n&&G[x]!='#'){c.push_back(x);continue;}if(c.size()>1){bool f=0;string w;for(int y:c){f|=G[y]=='.';w+=G[y];}if(f)sl.push_back({c,&D[c.size()]});else stay.insert(w);}c.clear();}}
  for(size_t i=0;i<sl.size();i++)for(size_t j=0;j<sl[i].c.size();j++)at[sl[i].c[j]].push_back({(int)i,(int)j});
  St s;s.m.assign(n*n,(1u<<26)-1);for(int x=0;x<n*n;x++)if(G[x]>='A')s.m[x]=1u<<(G[x]-'A');vector<int>all;for(size_t i=0;i<sl.size();i++){all.push_back(i);int B=sl[i].L->B;s.d.push_back(vector<u>(B,~0ull));int r=sl[i].L->w.size()%64;if(r&&B)s.d.back()[B-1]=(1ull<<r)-1;}
  wt.assign(sl.size(),1);if(!prop(s,all))continue;
  endt=now()+ms/1000;lim=150;while(now()<endt&&out.size()<1500){nodes=0;alpha=(rng()%100)/100.f;alpha*=alpha;St q=s;vector<char>done(sl.size(),0);set<string>us;dfs(q,done,us,0);lim=min(3000l,lim+lim/8);}
  sort(out.rbegin(),out.rend());for(size_t i=0;i<out.size()&&i<keep;i++)printf("%d %.1f %s\n",t,out[i].first,out[i].second.c_str());fflush(stdout);}
}
