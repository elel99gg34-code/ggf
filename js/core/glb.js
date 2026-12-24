// Reader for the kit GLBs (weapons, props): every part becomes one merged geometry with per-vertex material data.
export function parseKit(buf) {
  const dv = new DataView(buf), jl = dv.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), B = 20 + jl + 8, out = {};
  const acc = i => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], T = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array, 5121: Uint8Array }[a.componentType], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type]; return new T(buf.slice(B + v.byteOffset, B + v.byteOffset + a.count * n * T.BYTES_PER_ELEMENT)); };
  for (const r of J.scenes[0].nodes) {
    const R = J.nodes[r], o = out[R.name] = { parts: {}, marks: {} };
    for (const c of R.children) {
      const n = J.nodes[c]; if (n.name[0] === '@') { o.marks[n.name.slice(1)] = n.translation; continue; }
      let nv = 0, ni = 0; const pr = J.meshes[n.mesh].primitives.map(p => { const q = { P: acc(p.attributes.POSITION), N: acc(p.attributes.NORMAL), C: acc(p.attributes.COLOR_0), I: acc(p.indices), M: J.materials[p.material] }; nv += q.P.length / 3; ni += q.I.length; return q; });
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), A = new Float32Array(nv), M = new Float32Array(nv * 3), I = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni), G = []; let v = 0, k = 0;
      for (const q of pr) { const m = q.M.pbrMetallicRoughness, e = q.M.emissiveFactor || ['screen', 'dot'].includes(q.M.name) ? 1 : 0; P.set(q.P, v * 3); N.set(q.N, v * 3); for (let i = 0; i < q.P.length / 3; i++) { for (let j = 0; j < 3; j++) C[(v + i) * 3 + j] = m.baseColorFactor[j]; A[v + i] = q.C[i * 4] / 255; M[(v + i) * 3] = m.roughnessFactor; M[(v + i) * 3 + 1] = m.metallicFactor; M[(v + i) * 3 + 2] = e; } for (let i = 0; i < q.I.length; i++) I[k + i] = q.I[i] + v; G.push({ name: q.M.name, start: k, count: q.I.length, v0: v, vn: q.P.length / 3 }); v += q.P.length / 3; k += q.I.length; }
      o.parts[n.name] = { at: n.translation, P, N, C, A, M, I, G };
    }
  }
  return out;
}
