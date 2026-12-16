// @ts-nocheck
/*
 * Taqqoslash — students or groups side by side, from the same GET /coach/performance/player-minutes
 * report the O‘yinchilar tab reads (no extra backend). Same page filters (season, period, match type);
 * the server decides what this user may see (a coach only gets their own groups back).
 *  - O‘quvchilar: players of the current Guruh filter (one group → all its students; all groups → who took part).
 *  - Guruhlar: the report without a group (`groups` rows); assists / absences are summed from its players.
 */
import React from 'react';
import { Icon } from '@/shared/ui/icons';
import { SearchableSelect } from '@/shared/ui/controls';
import { usePlayerMinutesQuery } from '@/features/performance-table/model/use-performance-table';
import { initials } from './lib';
import { Segmented, Crest, CardHead } from './ui';
import { CoverageNote } from './minutes';
import { tr } from './i18n';

const I = Icon;
const MAX = 4;
const num = (v) => (v == null || Number.isNaN(Number(v)) ? null : Number(v));
const thin = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const one = (n) => (Math.round(n * 10) / 10).toString().replace('.', ',');

/** metric rows: get(entity) → number | null; fmt → shown text; low = smaller is better */
const PLAYER_ROWS = () => [
  { key: 'games', label: tr('O‘yin'), get: (p) => num(p.games), fmt: (v) => String(v) },
  { key: 'starts', label: tr('Asosiy tarkibda'), get: (p) => num(p.starts), fmt: (v) => String(v) },
  { key: 'minutes', label: tr('Daqiqa'), get: (p) => (p.games > 0 && p.simple_games >= p.games ? null : num(p.minutes)), fmt: (v, p) => (p.estimated && v > 0 ? '~' : '') + thin(v) },
  { key: 'avg', label: tr('O‘rtacha daqiqa'), get: (p) => num(p.avg_minutes), fmt: (v) => `${Math.round(v)}’` },
  { key: 'share', label: tr('O‘yin vaqti ulushi'), get: (p) => num(p.minutes_share), fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'goals', label: tr('Gol'), get: (p) => num(p.goals), fmt: (v) => String(v) },
  { key: 'assists', label: tr('Assist'), get: (p) => num(p.assists), fmt: (v) => String(v) },
  // no lineup at all in the period → no absence figure (else a non-player would "win" this row)
  { key: 'absences', label: tr('Kelmadi'), get: (p) => (num(p.games) || num(p.absences) || num(p.bench_unused) ? num(p.absences) : null), fmt: (v) => String(v), low: true },
];

const GROUP_ROWS = () => [
  { key: 'matches', label: tr('O‘yinlar'), get: (g) => num(g.matches), fmt: (v) => String(v) },
  { key: 'players', label: tr('O‘ynaganlar'), get: (g) => num(g.players), fmt: (v) => String(v) },
  { key: 'minutes', label: tr('Jami daqiqa'), get: (g) => num(g.player_minutes), fmt: (v) => thin(v) },
  { key: 'avg', label: tr('O‘rtacha daqiqa (o‘yinchiga)'), get: (g) => num(g.avg_minutes_per_player), fmt: (v) => `${Math.round(v)}’` },
  { key: 'goals', label: tr('Gollar'), get: (g) => num(g.goals), fmt: (v) => String(v) },
  { key: 'gpm', label: tr('Gol / o‘yin'), get: (g) => (g.matches ? g.goals / g.matches : null), fmt: (v) => one(v) },
  { key: 'assists', label: tr('Assistlar'), get: (g) => num(g.assists), fmt: (v) => String(v) },
  { key: 'absences', label: tr('Kelmaganlar'), get: (g) => num(g.absences), fmt: (v) => String(v), low: true },
  { key: 'att', label: tr('Kelish'), get: (g) => num(g.attendance_rate), fmt: (v) => `${Math.round(v * 100)}%` },
];

/** chips of the picked entities + a select to add one more (custom select, never a native one) */
function Picker({ picked, options, onAdd, onRemove, placeholder, testid }) {
  const free = options.filter((o) => !picked.includes(o.value));
  return (
    <div className="cmp-pick" data-testid={testid}>
      {picked.map((id) => {
        const o = options.find((x) => x.value === id);
        return (
          <span className="cmp-chip" key={id}>
            <span className="mini">{initials(o?.label || '')}</span>
            <b title={o?.label}>{o?.label || '—'}</b>
            <button type="button" className="x" onClick={() => onRemove(id)} aria-label={tr('Olib tashlash')}><I.X size={13} /></button>
          </span>
        );
      })}
      {picked.length < MAX && free.length > 0 && (
        <SearchableSelect key={picked.join(',')} value="" placeholder={placeholder} style={{ minWidth: 220 }}
          options={free.map((o) => ({ value: o.value, label: o.label }))} onChange={onAdd} />
      )}
    </div>
  );
}

/** the side-by-side grid: one column per entity, one row per metric, the best value marked */
function Grid({ items, rows, head }) {
  return (
    <div className="cmp-scroll">
      <div className="cmp-grid" role="table" style={{ '--n': items.length }}>
        <div className="cmp-row head" role="row">
          <span className="m" role="columnheader" />
          {items.map((it) => <span className="v" role="columnheader" key={it.id}>{head(it)}</span>)}
        </div>
        {rows.map((r) => {
          const vals = items.map((it) => r.get(it.d));
          const known = vals.filter((v) => v != null);
          const best = known.length > 1 && new Set(known).size > 1 ? (r.low ? Math.min(...known) : Math.max(...known)) : null;
          const max = Math.max(...known.map((v) => Math.abs(v)), 0) || 1;
          return (
            <div className="cmp-row" role="row" key={r.key} data-testid={'cmp-' + r.key}>
              <span className="m" role="rowheader">{r.label}</span>
              {items.map((it, i) => {
                const v = vals[i];
                const lead = best != null && v === best;
                return (
                  <span className={'v nt-tab' + (lead ? ' lead' : '') + (v == null ? ' na' : '')} role="cell" key={it.id} style={{ '--w': v == null ? 0 : Math.abs(v) / max }}>
                    <b>{v == null ? '—' : r.fmt(v, it.d)}</b>
                    <i className="bar" aria-hidden="true" />
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Empty({ text }) {
  return <div className="cmp-empty"><I.Info size={15} /> <span>{text}</span></div>;
}

/** O‘quvchilar: up to 4 students of the current filter */
function PlayersCompare({ params, gid, picked, setPicked }) {
  const q = usePlayerMinutesQuery(params);
  const players = q.data?.players || [];
  // one group → every student (zeros too); all groups → who took part, like the O‘yinchilar tab
  const pool = players.filter((p) => gid || p.games > 0 || p.goals > 0 || p.assists > 0 || p.absences > 0);
  // all groups → the group in the label, so two students with the same name stay apart
  const options = pool.map((p) => ({ value: String(p.student_id), label: gid ? p.student_name : `${p.student_name} · ${p.group_name}` }))
    .sort((a, b) => a.label.localeCompare(b.label));
  // a pick the new filters don't have any more drops out
  React.useEffect(() => {
    if (!q.data || q.isPlaceholderData) return;
    const ids = new Set(options.map((o) => o.value));
    if (picked.some((id) => !ids.has(id))) setPicked(picked.filter((id) => ids.has(id)));
  }, [q.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = picked.map((id) => ({ id, d: players.find((p) => String(p.student_id) === id) })).filter((x) => x.d);
  if (q.isLoading) return <Empty text={tr('Yuklanmoqda…')} />;
  if (q.isError) return <Empty text={q.error?.message || tr('Yuklab bo‘lmadi')} />;
  return (
    <>
      <Picker testid="cmp-pick-players" picked={picked} options={options} placeholder={tr('O‘quvchi qo‘shish')}
        onAdd={(v) => setPicked([...picked, v])} onRemove={(v) => setPicked(picked.filter((x) => x !== v))} />
      {options.length < 2 ? <Empty text={tr('Bu tanlovda taqqoslash uchun o‘quvchi yetarli emas')} />
        : items.length < 2 ? <Empty text={tr('Taqqoslash uchun kamida 2 ta o‘quvchini tanlang (ko‘pi bilan {n} ta)', { n: MAX })} />
        : <Grid items={items} rows={PLAYER_ROWS()} head={(it) => (
            <span className="cmp-h"><span className="mini">{initials(it.d.student_name)}</span>
              <span className="id"><b title={it.d.student_name}>{it.d.student_name}</b>{!gid && <em title={it.d.group_name}>{it.d.group_name}</em>}</span></span>
          )} />}
      <CoverageNote c={q.data?.coverage} />
    </>
  );
}

/** Guruhlar: up to 4 groups, the report without a group filter */
function GroupsCompare({ params, picked, setPicked }) {
  const q = usePlayerMinutesQuery(params);
  const d = q.data;
  const groups = React.useMemo(() => {
    const per = {};
    (d?.players || []).forEach((p) => {
      const e = per[p.group_id] || (per[p.group_id] = { assists: 0, absences: 0 });
      e.assists += p.assists || 0; e.absences += p.absences || 0;
    });
    return (d?.groups || []).map((g) => ({ ...g, ...(per[g.group_id] || { assists: 0, absences: 0 }) }));
  }, [d]);
  // a group without a match in these filters has nothing to compare
  const options = groups.filter((g) => g.matches > 0).map((g) => ({ value: String(g.group_id), label: g.group_name }));
  React.useEffect(() => {
    if (!d || q.isPlaceholderData) return;
    const ids = new Set(options.map((o) => o.value));
    if (picked.some((id) => !ids.has(id))) setPicked(picked.filter((id) => ids.has(id)));
  }, [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = picked.map((id) => ({ id, d: groups.find((g) => String(g.group_id) === id) })).filter((x) => x.d);
  if (q.isLoading) return <Empty text={tr('Yuklanmoqda…')} />;
  if (q.isError) return <Empty text={q.error?.message || tr('Yuklab bo‘lmadi')} />;
  return (
    <>
      <Picker testid="cmp-pick-groups" picked={picked} options={options} placeholder={tr('Guruh qo‘shish')}
        onAdd={(v) => setPicked([...picked, v])} onRemove={(v) => setPicked(picked.filter((x) => x !== v))} />
      {options.length < 2 ? <Empty text={tr('Bu tanlovda o‘yini bor guruh 2 tadan kam — davr yoki o‘yin turini o‘zgartiring')} />
        : items.length < 2 ? <Empty text={tr('Taqqoslash uchun kamida 2 ta guruhni tanlang (ko‘pi bilan {n} ta)', { n: MAX })} />
        : <Grid items={items} rows={GROUP_ROWS()} head={(it) => (
            <span className="cmp-h"><Crest name={it.d.group_name} ours size="xs" /><span className="id"><b title={it.d.group_name}>{it.d.group_name}</b></span></span>
          )} />}
      <CoverageNote c={d?.coverage} />
    </>
  );
}

/** Taqqoslash tab. `params` = the page filters (same object the O‘yinchilar tab uses). */
export function CompareView({ params, gid, matchType }) {
  const [mode, setMode] = React.useState('players');
  const [players, setPlayers] = React.useState([]);
  const [groups, setGroups] = React.useState([]);
  // group vs group ignores the Guruh filter (it IS the choice of groups); internal games only when the
  // page asked for them for a picked group — otherwise external, like every all-groups number here
  const groupParams = { ...params, group_id: null, match_type: gid ? matchType : 'ext' };
  return (
    <section className="nt-card cmp" data-testid="compare">
      <CardHead icon={I.Users} tone="violet" k={tr('Taqqoslash')} title={mode === 'players' ? tr('O‘quvchi va o‘quvchi') : tr('Guruh va guruh')}>
        <Segmented value={mode} onChange={setMode} variant="mini" ariaLabel={tr('Taqqoslash')} options={[
          { value: 'players', label: tr('O‘quvchilar') }, { value: 'groups', label: tr('Guruhlar') },
        ]} />
      </CardHead>
      <div className="cmp-body">
        {mode === 'players'
          ? <PlayersCompare params={params} gid={gid} picked={players} setPicked={setPlayers} />
          : <GroupsCompare params={groupParams} picked={groups} setPicked={setGroups} />}
      </div>
    </section>
  );
}
