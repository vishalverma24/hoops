import type { Match, Tournament } from '../api/types';

/**
 * Fixtures as a downloadable PDF: one section per category, each round (and pool) in order, with a match number,
 * court, teams and, once played, the score. No dates or times: the organiser schedules the games. Written by hand (A4, built-in Helvetica), so
 * no library is needed.
 */

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 40;

type Line = { text: string; x: number; size: number; bold?: boolean; color?: [number, number, number] };
type Row = { y: number; parts: Line[]; rule?: boolean; fill?: [number, number, number] };

// Windows-1252 bytes for the few non-ASCII characters we use; anything else becomes "?".
const WIN: Record<string, number> = { '–': 0x96, '—': 0x97, '·': 0xb7, '’': 0x92, '‘': 0x91, '“': 0x93, '”': 0x94, '₹': 0x3f, '★': 0x2a };
function toWin(s: string): string {
  let out = '';
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 63;
    if (c < 128 || (c >= 160 && c < 256)) out += ch;
    else out += String.fromCharCode(WIN[ch] ?? 63);
  }
  return out;
}
const esc = (s: string) => toWin(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

/** Rough Helvetica width, enough to cut long team names. */
function fit(s: string, maxWidth: number, size: number, bold = false): string {
  const per = size * (bold ? 0.56 : 0.52);
  const max = Math.floor(maxWidth / per);
  return s.length <= max ? s : s.slice(0, Math.max(1, max - 2)) + '..';
}

const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

function result(m: Match): string {
  if (m.walkoverWinner) return `W/O ${m.walkoverWinner === 'home' ? m.home.name : m.away.name}`;
  if (m.status === 'FINAL') return `${m.homeScore} – ${m.awayScore}`;
  if (m.status === 'LIVE') return 'Live';
  return '';
}

/** Rounds in playing order: pool rounds first, then the knockout from the earliest round. */
function sections(matches: Match[]): { title: string; games: Match[] }[] {
  const byKey = new Map<string, Match[]>();
  // League, then super league, then knockout (3rd place before the Final).
  const stageOrder = (m: Match) => (m.stage === 'KNOCKOUT' ? 2 : m.stage === 'SUPER_LEAGUE' ? 1 : 0);
  const rank = (m: Match) => [stageOrder(m), m.bracketRound ?? Number((m.round.match(/\d+/) ?? ['0'])[0]), m.round === '3rd place' ? '' : m.pool ?? m.round] as const;
  const order = [...matches].sort((a, b) => {
    const [x, y] = [rank(a), rank(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2]) || a.scheduledAt.localeCompare(b.scheduledAt);
  });
  for (const m of order) {
    const key = m.stage === 'KNOCKOUT' ? m.round : `${m.round}${m.pool ? ` · Pool ${m.pool}` : ''}`;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key)!.push(m);
  }
  return [...byKey].map(([title, games]) => ({ title: games[0].stage === 'KNOCKOUT' && title === 'Final' ? '★ Final' : title, games }));
}

export function fixturesPdf(t: Tournament, matches: Match[], categoryId: string | null): Blob {
  const cats = t.ageGroups.length
    ? t.ageGroups.filter((g: { id: string }) => !categoryId || g.id === categoryId).map((g) => ({ id: g.id as string | null, name: g.name }))
    : [{ id: null as string | null, name: '' }];

  const pages: Row[][] = [];
  let page: Row[] = [];
  let y = PAGE_H - MARGIN;
  const newPage = () => { pages.push(page); page = []; y = PAGE_H - MARGIN; };
  const need = (h: number) => { if (y - h < MARGIN + 20) newPage(); };
  const push = (h: number, parts: Line[], extra: Partial<Row> = {}) => { need(h); y -= h; page.push({ y, parts, ...extra }); };

  push(22, [{ text: t.name, x: MARGIN, size: 18, bold: true }]);
  const sub = [t.venue, `${day(t.startDate)} – ${day(t.endDate)}`].filter(Boolean).join(' · ');
  push(16, [{ text: `Fixtures · ${sub}`, x: MARGIN, size: 10, color: [0.35, 0.35, 0.35] }]);

  const cols = { date: MARGIN, court: MARGIN + 34, home: MARGIN + 92, vs: MARGIN + 262, away: MARGIN + 276, score: PAGE_W - MARGIN - 62 };
  let no = 0;
  let any = false;
  for (const c of cats) {
    const games = matches.filter((m) => (c.id ? m.ageGroupId === c.id : true) && m.published !== false);
    if (games.length === 0) continue;
    any = true;
    y -= 10;
    if (c.name) push(24, [{ text: c.name, x: MARGIN, size: 14, bold: true, color: [0.93, 0.45, 0.13] }]);
    for (const s of sections(games)) {
      push(20, [{ text: s.title, x: MARGIN, size: 11, bold: true }]);
      push(14, [
        { text: '#', x: cols.date, size: 7, bold: true, color: [0.45, 0.45, 0.45] },
        { text: 'COURT', x: cols.court, size: 7, bold: true, color: [0.45, 0.45, 0.45] },
        { text: 'HOME', x: cols.home, size: 7, bold: true, color: [0.45, 0.45, 0.45] },
        { text: 'AWAY', x: cols.away, size: 7, bold: true, color: [0.45, 0.45, 0.45] },
        { text: 'RESULT', x: cols.score, size: 7, bold: true, color: [0.45, 0.45, 0.45] },
      ], { rule: true });
      s.games.forEach((m, i) => {
        const won = m.status === 'FINAL' ? (m.walkoverWinner ?? (m.homeScore > m.awayScore ? 'home' : m.awayScore > m.homeScore ? 'away' : null)) : null;
        push(16, [
          { text: String(++no), x: cols.date, size: 8.5, color: [0.45, 0.45, 0.45] },
          { text: fit(m.court, 46, 8.5), x: cols.court, size: 8.5 },
          { text: fit(m.home.name, 162, 9, won === 'home'), x: cols.home, size: 9, bold: won === 'home', color: [0.85, 0.4, 0.1] },
          { text: 'v', x: cols.vs, size: 8.5, color: [0.5, 0.5, 0.5] },
          { text: fit(m.away.name, 150, 9, won === 'away'), x: cols.away, size: 9, bold: won === 'away', color: [0.15, 0.4, 0.85] },
          { text: result(m), x: cols.score, size: 9, bold: true },
        ], i % 2 === 1 ? { fill: [0.95, 0.95, 0.96] } : {});
      });
      y -= 6;
    }
  }
  if (!any) push(18, [{ text: 'No published fixtures yet.', x: MARGIN, size: 11 }]);
  pages.push(page);

  // ---- PDF objects ----
  const objs: string[] = [];
  const add = (s: string) => { objs.push(s); return objs.length; };
  const fontR = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontB = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const pagesId = objs.length + 1;
  objs.push(''); // placeholder for /Pages
  const kids: number[] = [];
  pages.forEach((rows, n) => {
    let s = '';
    for (const r of rows) {
      if (r.fill) s += `${r.fill.join(' ')} rg ${MARGIN - 4} ${r.y - 4} ${PAGE_W - 2 * MARGIN + 8} 15 re f\n`;
      if (r.rule) s += `0.8 0.8 0.8 RG 0.5 w ${MARGIN} ${r.y - 4} m ${PAGE_W - MARGIN} ${r.y - 4} l S\n`;
      for (const p of r.parts) {
        const [cr, cg, cb] = p.color ?? [0.07, 0.07, 0.08];
        s += `BT ${cr} ${cg} ${cb} rg /${p.bold ? 'F2' : 'F1'} ${p.size} Tf ${p.x} ${r.y} Td (${esc(p.text)}) Tj ET\n`;
      }
    }
    s += `BT 0.55 0.55 0.55 rg /F1 8 Tf ${MARGIN} ${MARGIN - 10} Td (${esc(`${t.name} · fixtures · page ${n + 1} of ${pages.length}`)}) Tj ET\n`;
    const content = add(`<< /Length ${s.length} >>\nstream\n${s}endstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${fontR} 0 R /F2 ${fontB} 0 R >> >> /Contents ${content} 0 R >>`));
  });
  objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  const catalog = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;

  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return new Blob([bytes], { type: 'application/pdf' });
}

/** Saves the PDF, named after the tournament and category. */
export function downloadFixturesPdf(t: Tournament, matches: Match[], categoryId: string | null) {
  const cat = t.ageGroups.find((g) => g.id === categoryId)?.name;
  const name = `${t.name}${cat ? ` ${cat}` : ''} fixtures`.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-');
  const url = URL.createObjectURL(fixturesPdf(t, matches, categoryId));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
