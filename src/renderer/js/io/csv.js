// 차트에 넣을 ‘이름, 숫자’ 표 읽기 (CSV, 탭으로 나눈 글)
/** 엑셀이 만든 CSV 는 한글이 EUC-KR 로 들어 있을 때가 많다 */
export async function readText(file) { const b = await file.arrayBuffer(); try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('euc-kr').decode(b); } }
/** ‘이름, 숫자’ 두 칸짜리 표를 읽는다. 첫 줄이 제목이면 건너뛴다 */
export function parseTable(text) {
  const rows = text.replace(/^\ufeff/, '').split(/\r?\n/).filter((l) => l.trim()).map((l) => { const cells = []; let q = ''; let quoted = false; const sep = l.includes('\t') ? '\t' : ','; for (let i = 0; i < l.length; i++) { const c = l[i]; if (c === '"') { if (quoted && l[i + 1] === '"') { q += '"'; i++; } else quoted = !quoted; } else if (c === sep && !quoted) { cells.push(q); q = ''; } else q += c; } cells.push(q); return cells.map((c) => c.trim()); });
  return rows.map(([label, value]) => ({ label: label || '', value: parseFloat(String(value ?? '').replace(/[,\s₩$%원]/g, '')) })).filter((d) => Number.isFinite(d.value)).slice(0, 40);
}
