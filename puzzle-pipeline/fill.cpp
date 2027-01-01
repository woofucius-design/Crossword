// Crossword filler. Maintained arc consistency over bitset domains, with the
// editorial rules as hard constraints instead of after-the-fact filters:
//   - theme slots take SAT words only
//   - a set number of slots take a phrase clued by an SAT word
//   - at most `maxWeak` weak entries, one of them bad if any are given at all
//   - at most MAXWORN worn ones, the worst of them counting twice
//   - no two answers sharing a root
//
//   g++ -O3 -march=native -std=c++17 -o fill fill.cpp
//   ./fill words.tsv SEED SATBONUS MAXWORN < jobs
//
// words.tsv: WORD <tab> kind (0 SAT, 1 good, 2 weak, 3 phrase, 4 chosen beforehand, 5 bad,
//            6 good but worn: in too many puzzles already, 7 the worst of those,
//            8 good, and can be clued by vocabulary or is a form of it,
//            9 phrase that may fill any slot of a plan) <tab> root id <tab> times used already
// job line:  size grid maxWeak nodeLimit themeMinLen themeMin themeMax restarts phrases cap [plan tries [bad]]
//            (plan = how many slots must hold a chosen word or phrase, trying that many
//            sets of slots; phrases of them are phrases, and none is used over cap times)
//            (phrases = how many slots must hold one, each at most cap times a run)
//            (grid is size*size chars of . and #, and letters already fixed)
//            (bad = whether this one may have a bad entry, 1 if left out)
// reply:     filled grid, or "-" when nothing was found, and whether it was
//            plainly impossible or came close enough to try
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <iostream>
#include <map>
#include <random>
#include <sstream>
#include <string>
#include <vector>
using namespace std;
typedef vector<uint64_t> Bits;

struct Len {
  vector<string> w;
  vector<int> kind, root, used;
  size_t blocks = 0;
  vector<array<Bits, 26>> at;  // [position][letter]
  Bits sat, strong, phrase;    // SAT or phrase; those or good; phrases
  Bits fresh;                  // not worn
  Bits chosen;                 // chosen beforehand, phrases among them
};
map<int, Len> L;
struct Slot { vector<int> cells; int n; vector<pair<int, int>> cross; };  // cross[i] = slot, idx

mt19937_64 rng;
double satBonus = 1.6;
int maxWorn = 1000;
int popc(const Bits& b) { int n = 0; for (auto x : b) n += __builtin_popcountll(x); return n; }

struct Solver {
  vector<Slot> s;
  vector<Bits> dom;
  vector<int> cnt, pick;
  vector<double> pain;  // how often each slot ran out of words; kept across restarts
  int maxWeak, weak = 0, bad = 0, worn = 0;
  long nodes = 0, limit;

  uint32_t letters(int i, int pos) {
    const Len& l = L[s[i].n];
    uint32_t m = 0;
    for (int c = 0; c < 26; c++) {
      const Bits& b = l.at[pos][c];
      for (size_t k = 0; k < l.blocks; k++) if (dom[i][k] & b[k]) { m |= 1u << c; break; }
    }
    return m;
  }
  // Keep only words of slot i whose letter at pos is in mask.
  bool restrict_(int i, int pos, uint32_t mask) {
    const Len& l = L[s[i].n];
    bool changed = false;
    int n = 0;
    for (size_t k = 0; k < l.blocks; k++) {
      if (!dom[i][k]) continue;
      uint64_t ok = 0;
      for (uint32_t m = mask; m; m &= m - 1) ok |= l.at[pos][__builtin_ctz(m)][k];
      uint64_t v = dom[i][k] & ok;
      if (v != dom[i][k]) { dom[i][k] = v; changed = true; }
      n += __builtin_popcountll(v);
    }
    cnt[i] = n;
    return changed;
  }
  bool propagate(vector<int> q) {
    vector<char> in(s.size(), 0);
    for (int i : q) in[i] = 1;
    while (!q.empty()) {
      int i = q.back(); q.pop_back(); in[i] = 0;
      for (int p = 0; p < s[i].n; p++) {
        auto [j, jp] = s[i].cross[p];
        if (pick[j] >= 0) continue;
        if (restrict_(j, jp, letters(i, p))) {
          if (!cnt[j]) { pain[j] += 1; pain[i] += 0.5; return false; }
          if (!in[j]) { in[j] = 1; q.push_back(j); }
        }
      }
    }
    return true;
  }
  bool solve() {
    int best = -1; double bs = 1e18;
    for (size_t i = 0; i < s.size(); i++) if (pick[i] < 0) {
      double v = cnt[i] / (1.0 + 0.15 * s[i].n) / pain[i];
      if (v < bs) { bs = v; best = i; }
    }
    if (best < 0) return true;
    const int i = best;
    Len& l = L[s[i].n];
    // How many words each crossing could still take, per letter.
    vector<array<float, 26>> room(s[i].n);
    for (int p = 0; p < s[i].n; p++) {
      auto [j, jp] = s[i].cross[p];
      const Len& m = L[s[j].n];
      for (int c = 0; c < 26; c++) {
        int n = 0;
        if (pick[j] >= 0) n = 1;
        else for (size_t k = 0; k < m.blocks; k++) n += __builtin_popcountll(dom[j][k] & m.at[jp][c][k]);
        room[p][c] = n ? log(n + 1.0) : -50;
      }
    }
    vector<pair<double, int>> cand;
    uniform_real_distribution<double> U(0, 1);
    for (size_t k = 0; k < l.blocks; k++) for (uint64_t b = dom[i][k]; b; b &= b - 1) {
      int w = k * 64 + __builtin_ctzll(b);
      double v = U(rng) * 2.5 - 2.0 * log2(1.0 + l.used[w]) + (l.kind[w] == 4 ? 2 * satBonus : l.kind[w] == 0 || l.kind[w] == 3 || l.kind[w] == 9 ? satBonus : l.kind[w] == 2 ? -6 : l.kind[w] == 5 ? -12 : l.kind[w] == 6 ? -3 : l.kind[w] == 7 ? -6 : l.kind[w] == 8 ? satBonus / 2 : 0);
      for (int p = 0; p < s[i].n; p++) v += room[p][l.w[w][p] - 'A'] * 0.6;
      cand.push_back({-v, w});
    }
    size_t take = min<size_t>(cand.size(), 24);
    partial_sort(cand.begin(), cand.begin() + take, cand.end());
    auto dom0 = dom; auto cnt0 = cnt; int weak0 = weak, bad0 = bad, worn0 = worn;
    for (size_t x = 0; x < take; x++) {
      if (++nodes > limit) return false;
      int w = cand[x].second;
      pick[i] = w;
      const bool poor = l.kind[w] == 2 || l.kind[w] == 5;
      if (poor) weak++;
      if (l.kind[w] == 5) bad++;
      if (l.kind[w] == 6 || l.kind[w] == 7) worn += l.kind[w] - 5;
      bool ok = weak <= maxWeak && bad <= 1 && worn <= maxWorn;
      if (ok) {
        fill(dom[i].begin(), dom[i].end(), 0);
        dom[i][w / 64] = 1ull << (w % 64); cnt[i] = 1;
        vector<int> touched{i};
        // Same root anywhere else is out; so are weak words once spent.
        for (size_t j = 0; j < s.size() && ok; j++) if (pick[j] < 0) {
          Len& m = L[s[j].n];
          bool ch = false;
          auto it = roots[s[j].n].find(l.root[w]);
          if (it != roots[s[j].n].end()) for (int v : it->second)
            if (dom[j][v / 64] >> (v % 64) & 1) { dom[j][v / 64] &= ~(1ull << (v % 64)); ch = true; }
          if (weak == maxWeak && poor)
            for (size_t k = 0; k < m.blocks; k++) {
              uint64_t v = dom[j][k] & m.strong[k];
              if (v != dom[j][k]) { dom[j][k] = v; ch = true; }
            }
          if (worn == maxWorn && (l.kind[w] == 6 || l.kind[w] == 7))
            for (size_t k = 0; k < m.blocks; k++) {
              uint64_t v = dom[j][k] & m.fresh[k];
              if (v != dom[j][k]) { dom[j][k] = v; ch = true; }
            }
          if (ch) { cnt[j] = popc(dom[j]); if (!cnt[j]) ok = false; touched.push_back(j); }
        }
        if (ok && propagate(touched) && solve()) return true;
        if (nodes > limit) return false;
      }
      dom = dom0; cnt = cnt0; weak = weak0; bad = bad0; worn = worn0; pick[i] = -1;
    }
    return false;
  }
  static map<int, map<int, vector<int>>> roots;
};
map<int, map<int, vector<int>>> Solver::roots;

int main(int argc, char** argv) {
  ios::sync_with_stdio(false);
  rng.seed(stoull(argv[2]));
  if (argc > 3) satBonus = stod(argv[3]);
  if (argc > 4) maxWorn = stoi(argv[4]);
  ifstream f(argv[1]);
  string w; int kind, root, used;
  while (f >> w >> kind >> root >> used) {
    Len& l = L[w.size()];
    Solver::roots[w.size()][root].push_back(l.w.size());
    l.w.push_back(w); l.kind.push_back(kind); l.root.push_back(root); l.used.push_back(used);
  }
  for (auto& [n, l] : L) {
    l.blocks = (l.w.size() + 63) / 64;
    l.at.resize(n);
    for (auto& a : l.at) for (auto& b : a) b.assign(l.blocks, 0);
    l.sat.assign(l.blocks, 0); l.strong.assign(l.blocks, 0); l.fresh.assign(l.blocks, 0); l.phrase.assign(l.blocks, 0); l.chosen.assign(l.blocks, 0);
    for (size_t i = 0; i < l.w.size(); i++) {
      uint64_t bit = 1ull << (i % 64);
      for (int p = 0; p < n; p++) l.at[p][l.w[i][p] - 'A'][i / 64] |= bit;
      if (l.kind[i] == 3) l.phrase[i / 64] |= bit;
      if (l.kind[i] == 0 || l.kind[i] == 3 || l.kind[i] == 9) l.sat[i / 64] |= bit;
      if (l.kind[i] == 3 || l.kind[i] == 4) l.chosen[i / 64] |= bit;
      if (l.kind[i] != 6 && l.kind[i] != 7) l.fresh[i / 64] |= bit;
      if (l.kind[i] != 2 && l.kind[i] != 5) l.strong[i / 64] |= bit;
    }
  }
  string line;
  while (getline(cin, line)) {
    istringstream in(line);
    int N, maxWeak, minLen, tMin, tMax, restarts = 1, phrases = 0, cap = 1, plan = 0, tries = 0, mayBad = 1; long limit; string g;
    in >> N >> g >> maxWeak >> limit >> minLen >> tMin >> tMax >> restarts >> phrases >> cap >> plan >> tries;
    if (!(in >> mayBad)) mayBad = 1;
    Solver S; S.maxWeak = maxWeak; S.limit = limit;
    vector<array<pair<int, int>, 2>> own(N * N);
    bool ok = true;
    for (int d = 0; d < 2; d++) for (int a = 0; a < N; a++) for (int b = 0; b < N;) {
      auto cell = [&](int x) { return d ? x * N + a : a * N + x; };
      if (g[cell(b)] == '#') { b++; continue; }
      Slot sl; int e = b;
      while (e < N && g[cell(e)] != '#') { own[cell(e)][d] = {(int)S.s.size(), e - b}; sl.cells.push_back(cell(e)); e++; }
      sl.n = e - b; S.s.push_back(sl); b = e;
    }
    for (size_t i = 0; i < S.s.size(); i++) {
      if (!L.count(S.s[i].n)) { ok = false; break; }
      bool down = S.s[i].n > 1 && S.s[i].cells[1] - S.s[i].cells[0] == N;
      for (int c : S.s[i].cells) S.s[i].cross.push_back(own[c][!down]);
      const Len& l = L[S.s[i].n];
      Bits b(l.blocks, ~0ull);
      if (l.w.size() % 64) b.back() = (1ull << (l.w.size() % 64)) - 1;
      for (int p = 0; p < S.s[i].n; p++) {
        char ch = g[S.s[i].cells[p]];
        if (ch >= 'A' && ch <= 'Z') for (size_t k = 0; k < l.blocks; k++) b[k] &= l.at[p][ch - 'A'][k];
      }
      if (!popc(b)) ok = false;
      if (!mayBad) for (size_t w = 0; w < l.w.size(); w++) if (l.kind[w] == 5) b[w / 64] &= ~(1ull << (w % 64));
      S.dom.push_back(b); S.cnt.push_back(popc(b)); S.pick.push_back(-1); S.pain.push_back(1);
    }
    vector<int> theme;
    if (ok && !plan) {
      // Longest slots first, always together with their mirror image.
      vector<int> order(S.s.size()); for (size_t i = 0; i < order.size(); i++) order[i] = i;
      shuffle(order.begin(), order.end(), rng);
      stable_sort(order.begin(), order.end(), [&](int a, int b) { return S.s[a].n > S.s[b].n; });
      vector<char> t(S.s.size(), 0);
      for (int i : order) {
        if (S.s[i].n < minLen || t[i]) continue;
        int first = N * N - 1 - S.s[i].cells.back(), j = -1;
        bool down = S.s[i].cells[1] - S.s[i].cells[0] == N;
        for (size_t k = 0; k < S.s.size(); k++)
          if (S.s[k].cells[0] == first && (S.s[k].cells[1] - first == N) == down) j = k;
        if (j < 0) continue;
        int add = i == j ? 1 : 2;
        if ((int)theme.size() + add > tMax) continue;
        t[i] = t[j] = 1; theme.push_back(i); if (i != j) theme.push_back(j);
      }
      if ((int)theme.size() < tMin) ok = false;
      for (int i : theme) { S.dom[i] = L[S.s[i].n].sat; S.cnt[i] = popc(S.dom[i]); if (!S.cnt[i]) ok = false; }
      // Phrases go anywhere they fit, not only in the longest slots, or the
      // few phrases of that length would come up again and again. Each is
      // used at most `cap` times in a run.
      int left = phrases;
      vector<int> any(S.s.size()); for (size_t i = 0; i < any.size(); i++) any[i] = i;
      shuffle(any.begin(), any.end(), rng);
      for (int i : any) {
        if (left <= 0) break;
        const Len& l = L[S.s[i].n];
        if (S.s[i].n < 6) continue;
        Bits b(l.blocks, 0); int n = 0;
        for (size_t w = 0; w < l.w.size(); w++)
          if (l.kind[w] == 3 && l.used[w] < cap) { b[w / 64] |= 1ull << (w % 64); n++; }
        if (n >= 5) { S.dom[i] = b; S.cnt[i] = n; left--; }
      }
      // Everywhere else, no phrase that has had its turn.
      for (size_t i = 0; i < S.s.size(); i++) {
        const Len& l = L[S.s[i].n];
        for (size_t w = 0; w < l.w.size(); w++)
          if (l.kind[w] == 3 && l.used[w] >= cap) S.dom[i][w / 64] &= ~(1ull << (w % 64));
        S.cnt[i] = popc(S.dom[i]); if (!S.cnt[i]) ok = false;
      }
      if (left > 0) ok = false;
    }
    vector<int> all; for (size_t i = 0; i < S.s.size(); i++) all.push_back(i);
    bool done = false, tried = false;
    if (ok && plan) {
      // No chosen word that has had its turn, nor a phrase that wasn't asked for.
      vector<Bits> turn(S.s.size());
      for (size_t i = 0; i < S.s.size(); i++) {
        const Len& l = L[S.s[i].n];
        turn[i] = l.chosen;
        for (size_t w = 0; w < l.w.size(); w++) {
          if ((l.kind[w] == 3 || l.kind[w] == 4 || l.kind[w] == 9) && l.used[w] >= cap) { turn[i][w / 64] &= ~(1ull << (w % 64)); S.dom[i][w / 64] &= ~(1ull << (w % 64)); }
          if (l.kind[w] == 3) S.dom[i][w / 64] &= ~(1ull << (w % 64));
        }
        S.cnt[i] = popc(S.dom[i]); if (!S.cnt[i]) ok = false;
      }
      if (ok && S.propagate(all)) {
        const auto dom0 = S.dom; const auto cnt0 = S.cnt;
        for (int t = 0; t < tries && !done; t++) {
          S.dom = dom0; S.cnt = cnt0;
          fill(S.pick.begin(), S.pick.end(), -1); fill(S.pain.begin(), S.pain.end(), 1);
          vector<int> order; for (size_t i = 0; i < S.s.size(); i++) if (S.s[i].n >= minLen) order.push_back(i);
          shuffle(order.begin(), order.end(), rng);
          int put = 0, left = phrases;
          for (int i : order) {
            if (put == plan) break;
            const Len& l = L[S.s[i].n];
            Bits b = turn[i]; auto d1 = S.dom; auto c1 = S.cnt;
            for (size_t k = 0; k < l.blocks; k++) b[k] &= left > 0 ? l.phrase[k] : S.dom[i][k];
            if (popc(b) < 4) continue;
            S.dom[i] = b; S.cnt[i] = popc(b);
            bool fits = S.propagate({i});
            // Phrases start out allowed nowhere, so look at their crossings too.
            if (fits && left > 0) {
              vector<int> near{i}; for (auto& x : S.s[i].cross) near.push_back(x.first);
              fits = S.propagate(near);
            }
            if (!fits || S.cnt[i] < 3) { S.dom = d1; S.cnt = c1; continue; }
            put++; if (left > 0) left--;
          }
          if (put < plan || left > 0) continue;
          tried = true;
          auto dom = S.dom; auto cnt = S.cnt; auto pick = S.pick;
          for (int r = 0; r < restarts && !done; r++) {
            S.dom = dom; S.cnt = cnt; S.pick = pick; S.weak = S.bad = S.worn = 0; S.nodes = 0;
            done = S.solve();
            if (S.nodes <= limit && !done) break;
          }
        }
      }
    } else if (ok && S.propagate(all)) {
      // Many short tries beat one long one: each starts at the slots that
      // have caused the most dead ends so far.
      auto dom = S.dom; auto cnt = S.cnt; auto pick = S.pick;
      tried = true;
      for (int r = 0; r < restarts && !done; r++) {
        S.dom = dom; S.cnt = cnt; S.pick = pick; S.weak = S.bad = S.worn = 0; S.nodes = 0;
        done = S.solve();
        if (S.nodes <= limit && !done) break;  // proved impossible
      }
    }
    if (!done) { cout << (tried ? "- close" : "- impossible") << endl; continue; }
    string out(N * N, '#');
    for (size_t i = 0; i < S.s.size(); i++) {
      Len& l = L[S.s[i].n]; l.used[S.pick[i]]++;
      for (int p = 0; p < S.s[i].n; p++) out[S.s[i].cells[p]] = l.w[S.pick[i]][p];
    }
    cout << out;
    for (int i : theme) cout << ' ' << L[S.s[i].n].w[S.pick[i]];
    cout << endl;
  }
}
