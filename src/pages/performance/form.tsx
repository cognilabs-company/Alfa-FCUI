// @ts-nocheck
/* Create / edit a match — same payload as before; calm sheet with a live scoreline preview. */
import React from 'react';
import { Icon } from '@/shared/ui/icons';
import { apiCreatePerformanceMatch, apiUpdatePerformanceMatch } from '@/shared/api';
import { useGroupRosterQuery } from '@/features/performance-table/model/use-performance-table';
import { SearchableSelect } from '@/shared/ui/controls';
import { DateInput } from '@/shared/ui/date-picker';
import { notify } from '@/shared/ui/dialogs';
import { todayISO } from '@/shared/lib/format';
import { avatarColor } from '@/shared/lib/avatar';
import { CardHead, Crest, Choice, LiveDot, BallGlyph, AssistGlyph, SubGlyph } from './ui';
import { DEFAULT_DURATION, DURATION_MAX, validDuration, storedDuration, apiHasDuration, initials } from './lib';
import { tr } from './i18n';

const I = Icon;
const digits = (v, max = 3) => String(v ?? '').replace(/\D/g, '').slice(0, max);
const MAX_MINUTE = DURATION_MAX; // minutes may run past the set length (stoppage time) — only the API limit caps them
const DURATION_PRESETS = [40, 50, 60, 70, 80, 90];

/** hand-made number stepper (no native spinners) */
function Stepper({ value, onChange, label }) {
  const n = Number(value) || 0;
  return (
    <div className="nt-stepper">
      <button type="button" onClick={() => onChange(Math.max(0, n - 1))} aria-label={label + ': ' + tr('kamaytirish')}>−</button>
      <input inputMode="numeric" value={value} aria-label={label}
        onChange={(e) => onChange(digits(e.target.value, 2))} onBlur={() => onChange(Number(value) || 0)} />
      <button type="button" onClick={() => onChange(n + 1)} aria-label={label + ': ' + tr('oshirish')}>+</button>
    </div>
  );
}

/** minute input, never above `max` (the match length) */
function MinuteInput({ value, onChange, max }) {
  return (
    <div className="nt-minin">
      <input className="input" inputMode="numeric" placeholder={tr('daq')} value={value} aria-label={tr('Daqiqa')}
        onChange={(e) => { const v = digits(e.target.value); onChange(v !== '' && Number(v) > max ? String(max) : v); }} />
      <span>’</span>
    </div>
  );
}

/**
 * "O‘yin davomiyligi" / "Joriy daqiqa": − [ 60 ] + daqiqa, plus quick presets.
 * `optional`: the value may stay empty ('' → not set); − / + start from `placeholder`.
 */
function MinutesField({ value, onChange, presets, max = MAX_MINUTE, min = 1, optional = false, placeholder, label, testId }) {
  const empty = value === '' || value == null;
  const n = empty ? Number(placeholder) || 0 : Number(value) || 0;
  const commit = (v) => onChange(String(Math.max(min, Math.min(max, Number(v) || 0))));
  return (
    <div className="nt-dur">
      <div className="nt-dur-step">
        <button type="button" onClick={() => commit(n - 1)} aria-label={tr('kamaytirish')}>−</button>
        <input inputMode="numeric" value={value} placeholder={placeholder != null ? String(placeholder) : undefined} data-testid={testId}
          onChange={(e) => onChange(digits(e.target.value))} onBlur={() => { if (!(optional && value === '')) commit(value); }} aria-label={label || tr('Daqiqa')} />
        <span className="u">{tr('daqiqa')}</span>
        <button type="button" onClick={() => commit(n + 1)} aria-label={tr('oshirish')}>+</button>
      </div>
      {presets && (
        <div className="nt-dur-presets" role="group" aria-label={tr('Tez tanlash')}>
          {presets.map((p) => (
            <button key={p} type="button" className={'nt-dur-p nt-tab' + (!empty && n === p ? ' on' : '')} aria-pressed={!empty && n === p} onClick={() => onChange(String(p))}>{p}’</button>
          ))}
          {optional && !empty && <button type="button" className="nt-dur-p clear" onClick={() => onChange('')}><Icon.X size={12} /> {tr('Tozalash')}</button>}
        </div>
      )}
    </div>
  );
}

/* lineup status → the attendance page's colour classes (present / late / absent) */
const PSTATES = [
  { k: 'start', cls: 'present', label: () => tr('Asosiy'), Ic: I.CheckCircle },
  { k: 'sub', cls: 'late', label: () => tr('Zaxira'), Ic: I.Hourglass },
  { k: 'out', cls: 'absent', label: () => tr('O‘ynamadi'), Ic: I.Prohibit },
];

/* one team's lineup: counters + search + full 3-column card grid (no inner scroll) */
function SostavBlock({ list, title, sostav, setPStatus }) {
  const [q, setQ] = React.useState('');
  const term = q.trim().toLowerCase();
  const filtered = term ? list.filter((r) => String(r.student_name || '').toLowerCase().includes(term)) : list;
  const counts = list.reduce((a, r) => { const s = sostav[r.student_id]; if (s) a[s] = (a[s] || 0) + 1; return a; }, {});
  const cnt = (
    <span className="nt-sost-cnt nt-tab">
      <span className="c s"><i />{tr('{n} asosiy', { n: counts.start || 0 })}</span>
      <span className="c z"><i />{tr('{n} zaxira', { n: counts.sub || 0 })}</span>
      <span className="c x"><i />{tr('{n} o‘ynamadi', { n: counts.out || 0 })}</span>
    </span>
  );
  return (
    <div className={'nt-sost' + (title ? ' titled' : '')}>
      {title
        ? <div className="nt-sost-h">
            <Crest name={title} ours size="md" />
            <div className="t"><b title={title}>{title}</b><span>{tr('{n} o‘quvchi', { n: list.length })}</span></div>
            {cnt}
          </div>
        : <div className="nt-sost-h plain">{cnt}</div>}
      {list.length > 6 && (
        <label className="nt-sost-search">
          <I.Search size={15} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('O‘yinchini qidirish…')} />
        </label>
      )}
      <div className="nt-sost-grid">
        {filtered.map((r) => {
          const s = sostav[r.student_id];
          const cur = PSTATES.find((x) => x.k === s);
          const CurIc = cur ? cur.Ic : I.Dashed;
          return (
            <div className={'mark-card nt-pcard ' + (cur ? cur.cls : 'unmarked')} key={r.student_id}>
              <div className="mark-head">
                <div className="avatar" style={{ background: avatarColor(r.student_id), width: 36, height: 36, borderRadius: 'var(--radius-sm)' }}>{initials(r.student_name)}</div>
                <div className="meta"><span className="name" title={r.student_name}>{r.student_name}</span></div>
                <span className="mark-state"><CurIc size={14} weight={cur ? 'fill' : 'duotone'} /> {cur ? cur.label() : tr('Belgilanmagan')}</span>
              </div>
              <div className="att-toggle" role="radiogroup" aria-label={r.student_name}>
                {PSTATES.map((b) => {
                  const on = s === b.k;
                  return (
                    <button key={b.k} type="button" role="radio" aria-checked={on} className={b.cls + (on ? ' on' : '')}
                      onClick={() => setPStatus(r.student_id, b.k)}>
                      <b.Ic size={17} weight={on ? 'fill' : 'duotone'} /><span>{b.label()}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {filtered.length === 0 && <div className="nt-muted" style={{ padding: '6px 2px' }}>{tr('Topilmadi')}</div>}
    </div>
  );
}

export function MatchForm({ groups, seasonYear, initial, defaultGroupId, legacyDuration = false, onCancel, onDone }) {
  const editing = Boolean(initial);
  const initType = initial ? (initial.is_internal ? 'int' : 'ext') : 'ext';
  const [type, setType] = React.useState(initType);
  const [groupId, setGroupId] = React.useState(initial ? initial.home_group_id : (defaultGroupId || (groups[0] && groups[0].id) || null));
  const [opponentGroupId, setOpponentGroupId] = React.useState(initial && initial.is_internal ? initial.away_group_id : null);
  const [opponent, setOpponent] = React.useState(initial && !initial.is_internal ? (initial.away_name || '') : '');
  const [date, setDate] = React.useState(initial ? (initial.match_date || todayISO()) : todayISO());
  const [tour, setTour] = React.useState(initial ? (initial.tour_label || '') : '');
  const [status, setStatus] = React.useState(initial ? initial.status : 'finished');
  const [homeScore, setHomeScore] = React.useState(initial ? (initial.home_score ?? 0) : 0);
  const [awayScore, setAwayScore] = React.useState(initial ? (initial.away_score ?? 0) : 0);
  // duration_minutes: optional (empty → null → the timeline falls back to 90')
  const [duration, setDuration] = React.useState(() => { const d = storedDuration(initial); return d != null ? String(d) : ''; });
  const [liveMin, setLiveMin] = React.useState(String(initial && initial.status === 'live' ? (initial.live_minute ?? 0) : 0));
  const [sostav, setSostav] = React.useState(() => {
    const o = {}; if (initial) initial.participations.forEach((p) => { o[p.student_id] = p.status; }); return o;
  });
  const [goals, setGoals] = React.useState(() => initial ? initial.goals.map((g) => ({ student_id: String(g.student_id), minute: g.minute ?? '', assist_student_id: g.assist_student_id ? String(g.assist_student_id) : '' })) : []);
  const [subs, setSubs] = React.useState(() => initial ? initial.subs.map((s) => ({ out_student_id: String(s.out_student_id), in_student_id: String(s.in_student_id), minute: s.minute ?? '' })) : []);
  const [saving, setSaving] = React.useState(false);

  const rosterA = useGroupRosterQuery(groupId, seasonYear, Boolean(groupId));
  const rosterB = useGroupRosterQuery(opponentGroupId, seasonYear, type === 'int' && Boolean(opponentGroupId));
  const rosterAList = rosterA.data || [];
  const rosterBList = type === 'int' ? (rosterB.data || []) : [];
  const allPlayers = [...rosterAList, ...rosterBList];
  const playerOptions = allPlayers.map((r) => ({ value: String(r.student_id), label: r.student_name }));

  const groupOptions = groups.map((g) => ({ value: String(g.id), label: g.name }));
  const oppOptions = groups.filter((g) => g.id !== groupId).map((g) => ({ value: String(g.id), label: g.name }));

  // a minute past the set length is allowed (stoppage time) but flagged
  const durN = validDuration(duration) ? Number(duration) : null;
  const legacy = initial ? !apiHasDuration(initial) : legacyDuration;
  const maxMin = durN ?? MAX_MINUTE;
  const over = (v) => v !== '' && v != null && Number(v) > maxMin;
  const clampMin = (v) => (v === '' || v == null ? null : Math.min(MAX_MINUTE, Number(v)));

  function setPStatus(sid, stt) { setSostav((prev) => ({ ...prev, [sid]: prev[sid] === stt ? undefined : stt })); }

  async function save() {
    if (!groupId) { notify.error(tr('Guruhni tanlang')); return; }
    if (type === 'ext' && !opponent.trim()) { notify.error(tr('Raqib nomini kiriting')); return; }
    if (type === 'int' && !opponentGroupId) { notify.error(tr('Ikkinchi guruhni tanlang')); return; }
    if (duration !== '' && !validDuration(duration)) { notify.error(tr('O‘yin davomiyligi 1 dan {max} gacha daqiqa bo‘lishi kerak', { max: DURATION_MAX })); return; }
    const payload = {
      season_year: seasonYear,
      match_date: date || null,
      tour_label: tour.trim() || null,
      status,
      // live → current minute; otherwise keep whatever the match already had
      // live → current minute. Finished: keep the match's live_minute; only a backend without
      // duration_minutes (key absent in the API) gets the length copied into live_minute.
      live_minute: status === 'live' ? Math.min(MAX_MINUTE, Number(liveMin) || 0) : status === 'scheduled' ? null
        : (legacy ? (durN ?? initial?.live_minute ?? null) : (initial?.live_minute ?? null)),
      duration_minutes: durN,
      home_score: Number(homeScore) || 0,
      away_score: Number(awayScore) || 0,
      opponent: type === 'ext' ? opponent.trim() : null,
      opponent_group_id: type === 'int' ? Number(opponentGroupId) : null,
      participations: Object.entries(sostav).filter(([, s]) => s).map(([sid, s]) => ({ student_id: Number(sid), status: s })),
      goals: goals.filter((g) => g.student_id).map((g) => ({ student_id: Number(g.student_id), minute: clampMin(g.minute), assist_student_id: g.assist_student_id ? Number(g.assist_student_id) : null })),
      subs: subs.filter((s) => s.out_student_id && s.in_student_id).map((s) => ({ out_student_id: Number(s.out_student_id), in_student_id: Number(s.in_student_id), minute: clampMin(s.minute) })),
    };
    setSaving(true);
    try {
      if (editing) await apiUpdatePerformanceMatch(initial.id, payload);
      else await apiCreatePerformanceMatch(groupId, payload);
      notify.success(editing ? tr('O‘yin yangilandi') : tr('O‘yin qo‘shildi'));
      onDone();
    } catch (e) { notify.error(e.message || tr('Saqlashda xatolik')); }
    finally { setSaving(false); }
  }

  const groupName = (groups.find((g) => g.id === groupId) || {}).name || tr('Biz');
  const awayLabel = type === 'int' ? ((groups.find((g) => g.id === opponentGroupId) || {}).name || tr('Ikkinchi guruh')) : (opponent || tr('Raqib'));
  const overHint = tr('O‘yin davomiyligi {n}’ — qo‘shilgan vaqtmi?', { n: maxMin });

  return (
    <div className="nt-formpage">
      <div className="nt-subhead">
        <button className="nt-back" onClick={onCancel}><I.ChevronLeft size={16} /> {tr('Orqaga')}</button>
      </div>

      <header className="nt-fhead">
        <span className="nt-kicker">{editing ? tr('Tahrirlash') : tr('Yangi o‘yin')} · {tr('{y}-mavsum', { y: seasonYear })}</span>
        <h1 className="nt-h1 sm">{editing ? tr('O‘yinni tahrirlash') : tr('Yangi o‘yin qo‘shish')}</h1>
        <p className="nt-muted">{tr('Hisob, tarkib, gollar va almashtirishlarni kiriting.')}</p>
      </header>

      <section className="nt-card nt-fscore">
        <div className="tm"><Crest name={groupName} ours size="lg" /><b title={groupName}>{groupName}</b></div>
        <div className="sc">
          <Stepper value={homeScore} onChange={setHomeScore} label={groupName} />
          <span className="colon" aria-hidden="true" />
          <Stepper value={awayScore} onChange={setAwayScore} label={awayLabel} />
        </div>
        <div className="tm r"><Crest name={awayLabel} ours={type === 'int'} size="lg" /><b title={awayLabel}>{awayLabel}</b></div>
      </section>

      <section className="nt-card nt-fsec">
        <CardHead icon={I.Clipboard} tone="blue" k="1" title={tr('O‘yin ma’lumotlari')} />
        <div className="nt-fgrid two">
          <div className="nt-field">
            <label>{tr('O‘yin turi')}</label>
            <Choice value={type} onChange={setType} ariaLabel={tr('O‘yin turi')} options={[
              { value: 'ext', label: tr('Tashqi raqib'), icon: <I.Flag size={16} /> },
              { value: 'int', label: tr('Ichki (guruhlararo)'), icon: <I.Users size={16} /> },
            ]} />
          </div>
          <div className="nt-field">
            <label>{tr('Holat')}</label>
            <Choice value={status} onChange={setStatus} ariaLabel={tr('Holat')} options={[
              { value: 'scheduled', label: tr('Rejada'), icon: <I.Clock size={16} /> },
              { value: 'live', label: tr('Jonli'), icon: <LiveDot />, tone: 'live' },
              { value: 'finished', label: tr('Tugadi'), icon: <I.Flag size={16} />, tone: 'fin' },
            ]} />
          </div>
        </div>
        <div className="nt-fgrid four">
          <div className="nt-field">
            <label>{tr('Guruh (biz)')}</label>
            <SearchableSelect value={String(groupId || '')} onChange={(v) => { setGroupId(Number(v)); if (!editing) { setSostav({}); setGoals([]); setSubs([]); } }} options={groupOptions} />
          </div>
          <div className="nt-field">
            <label>{type === 'ext' ? tr('Raqib jamoa') : tr('Ikkinchi guruh')}</label>
            {type === 'ext'
              ? <input type="text" className="input" value={opponent} onChange={(e) => setOpponent(e.target.value)} placeholder={tr('Raqib jamoa nomi')} />
              : <SearchableSelect value={String(opponentGroupId || '')} onChange={(v) => setOpponentGroupId(Number(v))} options={oppOptions} placeholder={tr('Tanlang')} />}
          </div>
          <div className="nt-field">
            <label>{tr('Sana')}</label>
            <DateInput value={date} onChange={setDate} />
          </div>
          <div className="nt-field">
            <label>{tr('Tur / bosqich')}</label>
            <input type="text" className="input" value={tour} onChange={(e) => setTour(e.target.value)} placeholder={tr('Tur raqami yoki bosqich')} />
          </div>
        </div>
        <div className={'nt-fgrid ' + (status === 'live' ? 'two' : 'one')}>
          <div className="nt-field">
            <label htmlFor="nt-duration">{tr('O‘yin davomiyligi (daqiqa)')}</label>
            <MinutesField value={duration} onChange={setDuration} presets={DURATION_PRESETS} max={DURATION_MAX} optional
              placeholder={DEFAULT_DURATION} label={tr('O‘yin davomiyligi (daqiqa)')} testId="nt-duration" />
            <p className="nt-field-hint">{durN
              ? tr('Xronologiya 0–{n}’ bo‘lib chiziladi.', { n: durN })
              : tr('Bo‘sh qolsa, xronologiya 90 daqiqa deb chiziladi. 1–{max} daqiqa.', { max: DURATION_MAX })}</p>
          </div>
          {status === 'live' && (
            <div className="nt-field">
              <label>{tr('Joriy daqiqa')}</label>
              <MinutesField value={liveMin} onChange={setLiveMin} min={0} />
              <p className="nt-field-hint">{tr('Jonli o‘yinda hozirgi daqiqa.')}</p>
            </div>
          )}
        </div>
      </section>

      <section className="nt-card nt-fsec">
        <CardHead icon={I.Users} tone="green" k="2" title={tr('Tarkib')}><span className="nt-card-note">{tr('Har bir o‘yinchi uchun holatni belgilang')}</span></CardHead>
        {rosterA.isLoading ? <div className="nt-muted">{tr('Yuklanmoqda…')}</div>
          : allPlayers.length === 0 && type !== 'int' ? <div className="nt-muted">{tr('Bu guruhda o‘quvchi topilmadi.')}</div>
          : type === 'int'
            ? <div className="nt-sost-blocks">
                <SostavBlock list={rosterAList} title={groupName} sostav={sostav} setPStatus={setPStatus} />
                {opponentGroupId
                  ? (rosterB.isLoading ? <div className="nt-muted">{tr('Yuklanmoqda…')}</div>
                    : <SostavBlock list={rosterBList} title={awayLabel} sostav={sostav} setPStatus={setPStatus} />)
                  : <div className="nt-sost-pick"><I.Users size={18} /> {tr('Ikkinchi guruhni tanlang — uning tarkibi shu yerda chiqadi.')}</div>}
              </div>
            : <div className="nt-sost-blocks"><SostavBlock list={rosterAList} title={null} sostav={sostav} setPStatus={setPStatus} /></div>}
      </section>

      <div className="nt-fsplit">
        <section className="nt-card nt-fsec nt-evcard goal">
          <header className="nt-card-h">
            <div className="nt-evhead"><span className="nt-evico goal" aria-hidden="true"><BallGlyph size={20} /></span>
              <div className="t"><span className="nt-kicker">3</span><h3>{tr('Gollar')}</h3></div></div>
            <span className="nt-tally nt-tab">{goals.length}</span>
          </header>
          <div className="nt-evrows">
            {goals.length === 0 && <div className="nt-evempty"><BallGlyph size={18} /> {tr('Hali gol kiritilmagan')}</div>}
            {goals.map((g, i) => (
              <div className={'nt-evrow goal' + (over(g.minute) ? ' over' : '')} key={i}>
                <span className="ix" aria-hidden="true"><BallGlyph size={15} /><em className="nt-tab">{i + 1}</em></span>
                <div className="f"><label>{tr('Gol urgan')}</label><SearchableSelect value={String(g.student_id || '')} onChange={(v) => setGoals((p) => p.map((x, j) => j === i ? { ...x, student_id: v } : x))} options={playerOptions} placeholder={tr('O‘yinchini tanlang')} /></div>
                <div className="f"><label><AssistGlyph size={12} /> {tr('Assist')}</label><SearchableSelect value={String(g.assist_student_id || '')} onChange={(v) => setGoals((p) => p.map((x, j) => j === i ? { ...x, assist_student_id: v } : x))} options={[{ value: '', label: tr('Assist yo‘q') }, ...playerOptions.filter((o) => o.value !== String(g.student_id))]} placeholder={tr('Ixtiyoriy')} /></div>
                <div className="f mi" title={over(g.minute) ? overHint : undefined}><label>{tr('Daqiqa')}</label><MinuteInput max={MAX_MINUTE} value={g.minute} onChange={(v) => setGoals((p) => p.map((x, j) => j === i ? { ...x, minute: v } : x))} /></div>
                <button type="button" className="rm" onClick={() => setGoals((p) => p.filter((_, j) => j !== i))} aria-label={tr('O‘chirish')} title={tr('O‘chirish')}><I.X size={16} /></button>
              </div>
            ))}
          </div>
          <button type="button" className="nt-addrow goal" onClick={() => setGoals((p) => [...p, { student_id: '', minute: '', assist_student_id: '' }])}><I.Plus size={16} /> {tr('Gol qo‘shish')}</button>
        </section>

        <section className="nt-card nt-fsec nt-evcard sub">
          <header className="nt-card-h">
            <div className="nt-evhead"><span className="nt-evico sub" aria-hidden="true"><SubGlyph size={20} /></span>
              <div className="t"><span className="nt-kicker">4</span><h3>{tr('Almashtirishlar')}</h3></div></div>
            <span className="nt-tally nt-tab">{subs.length}</span>
          </header>
          <div className="nt-evrows">
            {subs.length === 0 && <div className="nt-evempty"><SubGlyph size={18} /> {tr('Hali almashtirish kiritilmagan')}</div>}
            {subs.map((s, i) => (
              <div className={'nt-evrow sub' + (over(s.minute) ? ' over' : '')} key={i}>
                <span className="ix" aria-hidden="true"><SubGlyph size={15} /><em className="nt-tab">{i + 1}</em></span>
                <div className="f out"><label><I.ArrowRight size={12} weight="bold" style={{ transform: 'rotate(90deg)' }} /> {tr('Chiqdi')}</label><SearchableSelect value={String(s.out_student_id || '')} onChange={(v) => setSubs((p) => p.map((x, j) => j === i ? { ...x, out_student_id: v } : x))} options={playerOptions.filter((o) => o.value !== String(s.in_student_id))} placeholder={tr('O‘yinchini tanlang')} /></div>
                <div className="f in"><label><I.ArrowRight size={12} weight="bold" style={{ transform: 'rotate(-90deg)' }} /> {tr('Kirdi')}</label><SearchableSelect value={String(s.in_student_id || '')} onChange={(v) => setSubs((p) => p.map((x, j) => j === i ? { ...x, in_student_id: v } : x))} options={playerOptions.filter((o) => o.value !== String(s.out_student_id))} placeholder={tr('O‘yinchini tanlang')} /></div>
                <div className="f mi" title={over(s.minute) ? overHint : undefined}><label>{tr('Daqiqa')}</label><MinuteInput max={MAX_MINUTE} value={s.minute} onChange={(v) => setSubs((p) => p.map((x, j) => j === i ? { ...x, minute: v } : x))} /></div>
                <button type="button" className="rm" onClick={() => setSubs((p) => p.filter((_, j) => j !== i))} aria-label={tr('O‘chirish')} title={tr('O‘chirish')}><I.X size={16} /></button>
              </div>
            ))}
          </div>
          <button type="button" className="nt-addrow sub" onClick={() => setSubs((p) => [...p, { out_student_id: '', in_student_id: '', minute: '' }])}><I.Plus size={16} /> {tr('Almashtirish qo‘shish')}</button>
        </section>
      </div>

      {/* sits at the very end of the form — never floats over the cards */}
      <div className="nt-fbar">
        <span className="sum"><Crest name={groupName} ours size="xs" /><b className="nt-tab">{Number(homeScore) || 0} : {Number(awayScore) || 0}</b><Crest name={awayLabel} ours={type === 'int'} size="xs" />
          {durN != null && <span className="dur nt-tab"><I.Timer size={14} /> {durN}’</span>}</span>
        <span className="sp" />
        <button className="btn ghost" onClick={onCancel} disabled={saving}>{tr('Bekor')}</button>
        <button className="btn primary" onClick={save} disabled={saving}>{saving ? tr('Saqlanmoqda…') : (editing ? tr('Saqlash') : tr('Qo‘shish'))}</button>
      </div>
    </div>
  );
}
