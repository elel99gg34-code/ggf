// Lightmap / probe / vertex-AO baker.   g++ -O3 -march=native -fopenmp bake.cpp -o bake
//   bake ao   in.bin out.bin
//   bake hide in.bin out.bin          (which patches are buried inside other solids)
//   bake lm   in.bin out.bin spp
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cmath>
#include <vector>
#include <algorithm>
#include <string>
#include <cstdint>
#include <omp.h>
using namespace std;
typedef float F;
struct V { F x, y, z; V(F a = 0, F b = 0, F c = 0) : x(a), y(b), z(c) {} F operator[](int i) const { return (&x)[i]; } F &operator[](int i) { return (&x)[i]; } };
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, F s) { return {a.x * s, a.y * s, a.z * s}; }
static inline V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline F dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline F len(V a) { return sqrtf(dot(a, a)); }
static inline V norm(V a) { F l = len(a); return l > 0 ? a * (1 / l) : a; }
static inline F lum(V c) { return c.x * .3f + c.y * .59f + c.z * .11f; }
struct Rng { uint64_t s; Rng(uint64_t x) { s = x * 0x9E3779B97F4A7C15ull + 0x1234567; next(); next(); } uint32_t next() { s ^= s >> 12; s ^= s << 25; s ^= s >> 27; return (s * 2685821657736338717ull) >> 32; } F f() { return next() * 2.3283064e-10f; } };

struct Tri { V a, e1, e2, n; int id; };
struct Node { V lo, hi; int l, r, s, c; };
struct BVH {
  vector<Tri> t; vector<Node> n;
  void build(const vector<V> &v, const vector<int> &ix) {
    int m = ix.size() / 3; t.resize(m); vector<V> c(m), lo(m), hi(m); vector<int> o(m);
    for (int i = 0; i < m; i++) {
      V a = v[ix[i * 3]], b = v[ix[i * 3 + 1]], d = v[ix[i * 3 + 2]]; t[i] = {a, b - a, d - a, norm(cross(b - a, d - a)), i}; o[i] = i;
      for (int k = 0; k < 3; k++) { lo[i][k] = min(a[k], min(b[k], d[k])); hi[i][k] = max(a[k], max(b[k], d[k])); } c[i] = (lo[i] + hi[i]) * .5f;
    }
    n.reserve(m * 2 + 2); rec(o, lo, hi, c, 0, m); vector<Tri> q(m); for (int i = 0; i < m; i++) q[i] = t[o[i]]; t.swap(q);
  }
  int rec(vector<int> &o, vector<V> &lo, vector<V> &hi, vector<V> &c, int s, int e) {
    int me = n.size(); n.push_back({}); V L(1e9, 1e9, 1e9), H(-1e9, -1e9, -1e9), CL = L, CH = H;
    for (int i = s; i < e; i++) for (int k = 0; k < 3; k++) { L[k] = min(L[k], lo[o[i]][k]); H[k] = max(H[k], hi[o[i]][k]); CL[k] = min(CL[k], c[o[i]][k]); CH[k] = max(CH[k], c[o[i]][k]); }
    n[me].lo = L; n[me].hi = H; n[me].c = 0; int cnt = e - s; if (cnt <= 3) { n[me].s = s; n[me].c = cnt; return me; }
    F best = 1e30; int ba = -1; F bp = 0; const int B = 16;
    for (int a = 0; a < 3; a++) {
      F w = CH[a] - CL[a]; if (w < 1e-6) continue; int bc[B] = {}; V bl[B], bh[B]; for (int i = 0; i < B; i++) { bl[i] = V(1e9, 1e9, 1e9); bh[i] = V(-1e9, -1e9, -1e9); }
      for (int i = s; i < e; i++) { int b = min(B - 1, (int)((c[o[i]][a] - CL[a]) / w * B)); bc[b]++; for (int k = 0; k < 3; k++) { bl[b][k] = min(bl[b][k], lo[o[i]][k]); bh[b][k] = max(bh[b][k], hi[o[i]][k]); } }
      F ra[B]; int rc[B]; V l(1e9, 1e9, 1e9), h(-1e9, -1e9, -1e9); int cc = 0; auto area = [](V l, V h) { V d = h - l; return d.x < 0 ? 0.f : d.x * d.y + d.y * d.z + d.z * d.x; };
      for (int i = B - 1; i > 0; i--) { for (int k = 0; k < 3; k++) { l[k] = min(l[k], bl[i][k]); h[k] = max(h[k], bh[i][k]); } cc += bc[i]; ra[i] = area(l, h); rc[i] = cc; }
      l = V(1e9, 1e9, 1e9); h = V(-1e9, -1e9, -1e9); cc = 0;
      for (int i = 0; i < B - 1; i++) { for (int k = 0; k < 3; k++) { l[k] = min(l[k], bl[i][k]); h[k] = max(h[k], bh[i][k]); } cc += bc[i]; if (!cc || !rc[i + 1]) continue; F cost = area(l, h) * cc + ra[i + 1] * rc[i + 1]; if (cost < best) { best = cost; ba = a; bp = CL[a] + w * (i + 1) / B; } }
    }
    int mid; if (ba < 0) mid = (s + e) / 2; else { mid = partition(o.begin() + s, o.begin() + e, [&](int i) { return c[i][ba] < bp; }) - o.begin(); if (mid == s || mid == e) mid = (s + e) / 2; }
    int l = rec(o, lo, hi, c, s, mid), r = rec(o, lo, hi, c, mid, e); n[me].l = l; n[me].r = r; return me;
  }
  static inline F box(const Node &b, V o, V i, F tm) {
    F a = (b.lo.x - o.x) * i.x, c = (b.hi.x - o.x) * i.x; F l = min(a, c), h = max(a, c);
    a = (b.lo.y - o.y) * i.y; c = (b.hi.y - o.y) * i.y; l = max(l, min(a, c)); h = min(h, max(a, c));
    a = (b.lo.z - o.z) * i.z; c = (b.hi.z - o.z) * i.z; l = max(l, min(a, c)); h = min(h, max(a, c));
    return (h >= max(l, 0.f) && l < tm) ? max(l, 0.f) : 1e30f;
  }
  // returns leaf-order triangle index or -1; any = occlusion query
  int hit(V o, V d, F &tm, bool any) const {
    V inv(1 / (fabsf(d.x) < 1e-9f ? 1e-9f : d.x), 1 / (fabsf(d.y) < 1e-9f ? 1e-9f : d.y), 1 / (fabsf(d.z) < 1e-9f ? 1e-9f : d.z)); int st[64], sp = 0, res = -1; st[sp++] = 0;
    while (sp) {
      const Node &q = n[st[--sp]];
      if (q.c) { for (int i = q.s; i < q.s + q.c; i++) { const Tri &r = t[i]; V p = cross(d, r.e2); F det = dot(r.e1, p); if (fabsf(det) < 1e-12f) continue; F id = 1 / det; V s = o - r.a; F u = dot(s, p) * id; if (u < 0 || u > 1) continue; V w = cross(s, r.e1); F v = dot(d, w) * id; if (v < 0 || u + v > 1) continue; F t0 = dot(r.e2, w) * id; if (t0 > 1e-5f && t0 < tm) { tm = t0; res = i; if (any) return res; } } continue; }
      F a = box(n[q.l], o, inv, tm), b = box(n[q.r], o, inv, tm);
      if (a < b) { if (b < 1e29f) st[sp++] = q.r; if (a < 1e29f) st[sp++] = q.l; } else { if (a < 1e29f) st[sp++] = q.l; if (b < 1e29f) st[sp++] = q.r; }
    }
    return res;
  }
};
struct In { FILE *f; In(const char *p) { f = fopen(p, "rb"); if (!f) { perror(p); exit(1); } } int i() { int v; if (fread(&v, 4, 1, f) != 1) exit(2); return v; } F r() { F v; if (fread(&v, 4, 1, f) != 1) exit(2); return v; } V v() { F a = r(), b = r(), c = r(); return V(a, b, c); } template <class T> void arr(vector<T> &a, size_t n) { a.resize(n); if (n && fread(a.data(), sizeof(T), n, f) != n) exit(3); } };
static void basis(V n, V &a, V &b) { F s = n.z >= 0 ? 1.f : -1.f, q = -1 / (s + n.z), c = n.x * n.y * q; a = V(1 + s * n.x * n.x * q, s * c, -s * n.x); b = V(c, s + n.y * n.y * q, -n.y); }
static V cosdir(V n, F u, F v) { F r = sqrtf(u), p = 6.2831853f * v; V a, b; basis(n, a, b); return norm(a * (r * cosf(p)) + b * (r * sinf(p)) + n * sqrtf(max(0.f, 1 - u))); }

// ---- scene for light transport
struct Lamp { int type; V p, u, v, n, c; F r, cone; };  // 0 sphere, 1 rect(p centre,u,v half axes), 2 spot
struct Scene {
  BVH b; vector<int> mat; vector<V> alb, emi; vector<F> flags; vector<Lamp> L; V sunD, sunC, skyZ, skyH, skyG, glowC; F glowP; F sunR;
  V sky(V d) const { F h = d.y; V c; if (h >= 0) { F k = powf(1 - h, 3.2f); c = skyZ * (1 - k) + skyH * k; } else { F k = min(1.f, -h * 6); c = skyH * (1 - k) + skyG * k; } F g = max(0.f, dot(d, sunD)); return c + glowC * powf(g, glowP); }
  V lampAt(const Lamp &l, V p, V n, Rng &r, V &dir) const {   // returns irradiance/pi arriving through l
    V q = l.p, ln = l.n;
    if (l.type == 1) q = l.p + l.u * (2 * r.f() - 1) + l.v * (2 * r.f() - 1);
    else { V o; do o = V(2 * r.f() - 1, 2 * r.f() - 1, 2 * r.f() - 1); while (dot(o, o) > 1); q = l.p + o * l.r; }
    V d = q - p; F D2 = dot(d, d), D = sqrtf(D2); d = d * (1 / D); dir = d; F c = dot(d, n); if (c <= 0) return V(); F g;
    if (l.type == 1) { F cl = -dot(d, ln); if (cl <= 0) return V(); g = c * cl * 4 * len(l.u) * len(l.v) / max(D2, 0.01f) * .3183f; }
    else { g = c / max(D2, 0.03f) * .3183f; if (l.type == 2) { F s = -dot(d, ln); F k = (s - l.cone) / (1 - l.cone); if (k <= 0) return V(); k = min(1.f, k * 2.2f); g *= k * k * (3 - 2 * k); } }
    if (g * lum(l.c) < 2e-5f) return V(); F t = D - 0.02f; if (b.hit(p, d, t, true) >= 0) return V(); return l.c * g;
  }
  V direct(V p, V n, Rng &r, bool sun) const {
    V s; if (sun && lum(sunC) > 0) { V a, b2; basis(sunD, a, b2); F u = sqrtf(r.f()) * sunR, w = 6.2831853f * r.f(); V d = norm(sunD + a * (u * cosf(w)) + b2 * (u * sinf(w))); F c = dot(d, n); if (c > 0) { F t = 1e9; if (b.hit(p, d, t, true) < 0) s = s + sunC * (c * .3183f); } }
    int m = L.size(); if (m) { if (m <= 3) { V d; for (auto &l : L) s = s + lampAt(l, p, n, r, d); } else { // reservoir pick by unshadowed estimate
        F W = 0; int pick = -1; F pw = 0; for (int i = 0; i < m; i++) { V d = L[i].p - p; F w = lum(L[i].c) * (L[i].type == 1 ? 4 * len(L[i].u) * len(L[i].v) : 1) / (dot(d, d) + .3f); W += w; if (r.f() * W < w) { pick = i; pw = w; } } V d; if (pick >= 0) s = s + lampAt(L[pick], p, n, r, d) * (W / pw); } }
    return s;
  }
  V radiance(V o, V d, Rng &r, int depth, F &dist, bool &back) const {   // light arriving at o from direction d
    V T(1, 1, 1), S; back = false; dist = 1e9;
    for (int k = 0; k < depth; k++) {
      F t = 1e9; int i = b.hit(o, d, t, false); if (k == 0) dist = t; if (i < 0) { S = S + T * sky(d); break; }
      const Tri &q = b.t[i]; int m = mat[q.id]; V n = q.n; if (dot(n, d) > 0) { if (flags[m] > 0) n = n * -1; else { if (k == 0) back = true; break; } }
      S = S + T * emi[m]; V p = o + d * t + n * 0.002f; V a = alb[m]; S = S + T * a * direct(p, n, r, true); T = T * a; F c = max(T.x, max(T.y, T.z)); if (k > 1) { if (r.f() > c) break; T = T * (1 / c); } d = cosdir(n, r.f(), r.f()); o = p;
    }
    return S;
  }
};
int main(int ac, char **av) {
  string mode = av[1]; In in(av[2]); FILE *out = fopen(av[3], "wb");
  if (mode == "ao") {
    int nj = in.i();
    for (int j = 0; j < nj; j++) {
      int nv = in.i(), nt = in.i(); F dist = in.r(); int S = in.i(); vector<V> v, n; vector<int> ix; in.arr(v, nv); in.arr(n, nv); in.arr(ix, nt * 3); BVH b; b.build(v, ix); vector<F> o(nv);
#pragma omp parallel for schedule(dynamic, 256)
      for (int i = 0; i < nv; i++) { Rng r(i + 1); F h = 0; V N = norm(n[i]); for (int s = 0; s < S; s++) { V d = cosdir(N, (s + r.f()) / S, r.f()); F t = dist; if (b.hit(v[i] + N * 0.0006f, d, t, false) >= 0) h += 1 - powf(t / dist, .7f); } o[i] = 1 - h / S; }
      fwrite(o.data(), 4, nv, out);
    }
    fclose(out); return 0;
  }
  // common scene block
  Scene sc; int nv = in.i(), nt = in.i(), nm = in.i(), nl = in.i(); vector<V> v; vector<int> ix; in.arr(v, nv); in.arr(ix, nt * 3); in.arr(sc.mat, nt); in.arr(sc.alb, nm); in.arr(sc.emi, nm); in.arr(sc.flags, nm);
  for (int i = 0; i < nl; i++) { Lamp l; l.type = in.i(); l.p = in.v(); l.u = in.v(); l.v = in.v(); l.n = in.v(); l.c = in.v(); l.r = in.r(); l.cone = in.r(); sc.L.push_back(l); }
  sc.sunD = norm(in.v()); sc.sunC = in.v(); sc.sunR = in.r(); sc.skyZ = in.v(); sc.skyH = in.v(); sc.skyG = in.v(); sc.glowC = in.v(); sc.glowP = in.r(); sc.b.build(v, ix);
  if (mode == "hide") { // groups of sample points per patch
    int np = in.i(); vector<int> cnt; in.arr(cnt, np); int tot = 0; vector<int> st(np); for (int i = 0; i < np; i++) { st[i] = tot; tot += cnt[i]; } vector<V> p, n; in.arr(p, tot); in.arr(n, tot); vector<int> hid(np);
#pragma omp parallel for schedule(dynamic, 32)
    for (int i = 0; i < np; i++) { Rng r(i + 7); bool vis = false; for (int k = 0; k < cnt[i] && !vis; k++) { int bk = 0, S = 24; for (int s = 0; s < S; s++) { V N = n[st[i] + k]; V d = cosdir(N, r.f(), r.f()); F t = 1e9; int h = sc.b.hit(p[st[i] + k] + N * .004f, d, t, false); if (h >= 0) { const Tri &q = sc.b.t[h]; if (dot(q.n, d) > 0 && sc.flags[sc.mat[q.id]] <= 0) bk++; else if (t < 0.012f) bk++; } } if (bk < S * .5) vis = true; } hid[i] = !vis; }
    fwrite(hid.data(), 4, np, out); fclose(out); return 0;
  }
  int spp = atoi(av[4]); int N = in.i(), P = in.i(); vector<V> p, n; in.arr(p, N); in.arr(n, N); vector<V> pp; in.arr(pp, P);
  vector<F> res((size_t)N * 14); int done = 0; int nd = max(24, spp / 4);
#pragma omp parallel for schedule(dynamic, 128)
  for (int i = 0; i < N; i++) {
    Rng r(i * 7919ull + 13); V o = p[i] + n[i] * 0.004f, E, D; F W = 0; int bk = 0; V sum; F L1 = 0, L2 = 0; int sq = max(1, (int)sqrtf(spp)); int S = sq * sq;
    for (int s = 0; s < S; s++) { V d = cosdir(n[i], (s % sq + r.f()) / sq, (s / sq + r.f()) / sq); F t; bool b; V c = sc.radiance(o, d, r, 6, t, b); if (b) { bk++; continue; } F m = max(c.x, max(c.y, c.z)); if (m > 14) c = c * (14 / m); sum = sum + c; F w = lum(c); D = D + d * w; W += w; L1 += w; L2 += w * w; }
    int ok = S - bk; if (ok > 0) { E = sum * (1.f / ok); D = D * (1.f / ok); W /= ok; L1 /= ok; L2 = max(0.f, L2 / ok - L1 * L1) / ok; }
    V El, Dl;
    // lamps straight onto the texel (sun stays real-time)
    if (sc.L.size()) for (auto &l : sc.L) { V c, dd; F ww = 0; V dv; int k = max(4, nd / 6); for (int s = 0; s < k; s++) { V x = sc.lampAt(l, o, n[i], r, dv); if (s == 1 && lum(c) == 0 && lum(x) == 0) { V dq = l.p - o; if (lum(l.c) / dot(dq, dq) < 1e-3f) { k = s + 1; c = c + x; break; } } c = c + x; F w = lum(x); dd = dd + dv * w; ww += w; } El = El + c * (1.f / k); Dl = Dl + dd * (1.f / k); }
    F *q = &res[(size_t)i * 14]; q[0] = E.x; q[1] = E.y; q[2] = E.z; q[3] = D.x; q[4] = D.y; q[5] = D.z; q[6] = bk > S * .6 ? 0.f : 1.f; q[7] = El.x; q[8] = El.y; q[9] = El.z; q[10] = Dl.x; q[11] = Dl.y; q[12] = Dl.z; q[13] = L2;
#pragma omp atomic
    done++;
    if (omp_get_thread_num() == 0 && (i & 8191) == 0) { fprintf(stderr, "\r  lightmap %5.1f%%", 100. * done / N); fflush(stderr); }
  }
  fwrite(res.data(), 4, res.size(), out);
  vector<F> sh((size_t)P * 13);
#pragma omp parallel for schedule(dynamic, 8)
  for (int i = 0; i < P; i++) {
    Rng r(i * 104729ull + 5); F *q = &sh[(size_t)i * 13]; int S = 700, bk = 0;
    for (int s = 0; s < S; s++) { F z = 1 - 2 * (s + r.f()) / S, a = 6.2831853f * r.f(), k = sqrtf(max(0.f, 1 - z * z)); V d(k * cosf(a), z, k * sinf(a)); F t; bool b; V c = sc.radiance(pp[i], d, r, 5, t, b); if (b) { bk++; continue; } F m = max(c.x, max(c.y, c.z)); if (m > 40) c = c * (40 / m); for (int j = 0; j < 3; j++) { q[j] += c[j]; q[3 + j] += c[j] * d.x; q[6 + j] += c[j] * d.y; q[9 + j] += c[j] * d.z; } }
    for (int j = 0; j < 12; j++) q[j] *= 1.f / max(1, S - bk);   // mean radiance and first moment
    for (auto &l : sc.L) { V c, dv; int k = 24; V acc, m[3]; for (int s = 0; s < k; s++) { V to = norm(l.p - pp[i]); c = sc.lampAt(l, pp[i], to, r, dv); F w = .25f; acc = acc + c * w; for (int a = 0; a < 3; a++) m[a] = m[a] + c * (w * dv[a]); } for (int j = 0; j < 3; j++) { q[j] += acc[j] / k; q[3 + j] += m[0][j] / k; q[6 + j] += m[1][j] / k; q[9 + j] += m[2][j] / k; } }
    q[12] = bk > S * .3 ? 0.f : 1.f;
  }
  fwrite(sh.data(), 4, sh.size(), out); fclose(out); fprintf(stderr, "\r  lightmap done      \n"); return 0;
}
