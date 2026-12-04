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
import { Crest, Segmented, LiveDot } from './ui';

const I = Icon;
const digits = (v, max = 3) => String(v ?? '').replace(/\D/g, '').slice(0, max);

/** hand-made number stepper (no native spinners) */
function Stepper({ value, onChange, label }) {
  const n = Number(value) || 0;
  return (
    <div className="nt-stepper">
      <button type="button" onClick={() => onChange(Math.max(0, n - 1))} aria-label={label + ': kamaytirish'}>−</button>
      <input inputMode="numeric" value={value} aria-label={label}
        onChange={(e) => onChange(digits(e.target.value, 2))} onBlur={() => onChange(Number(value) || 0)} />
      <button type="button" onClick={() => onChange(n + 1)} aria-label={label + ': oshirish'}>+</button>
    </div>
  );
}
function MinuteInput({ value, onChange }) {
  return (
    <div className="nt-minin">
      <input className="input" inputMode="numeric" placeholder="daq" value={value} onChange={(e) => onChange(digits(e.target.value))} aria-label="Daqiqa" />
      <span>’</span>
    </div>
  );
}

/* one team's lineup column with its own search box */
function SostavCol({ list, label, showHeader, sostav, setPStatus }) {
  const [q, setQ] = React.useState('');
  const term = q.trim().toLowerCase();
  const filtered = term ? list.filter((r) => String(r.student_name || '').toLowerCase().includes(term)) : list;
  const counts = list.reduce((a, r) => { const s = sostav[r.student_id]; if (s) a[s] = (a[s] || 0) + 1; return a; }, {});
  return (
    <div className="nt-sost">
      {showHeader && (
        <div className="nt-sost-h">
          <Crest name={label} ours size="sm" />
          <b title={label}>{label}</b>
          <span className="cnt"><em className="s">{counts.start || 0}</em> asosiy · <em className="z">{counts.sub || 0}</em> zaxira</span>
        </div>
      )}
      {!showHeader && (
        <div className="nt-sost-h plain">
          <span className="cnt"><em className="s">{counts.start || 0}</em> asosiy · <em className="z">{counts.sub || 0}</em> zaxira · <em>{counts.out || 0}</em> o‘ynamadi</span>
        </div>
      )}
      {list.length > 6 && (
        <label className="nt-sost-search">
          <I.Search size={15} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="O‘yinchini qidirish…" />
        </label>
      )}
      <div className="nt-sost-list nt-scroll">
        {filtered.map((r) => {
          const s = sostav[r.student_id];
          return (
            <div className={'nt-sost-row' + (s ? ' is-' + s : '')} key={r.student_id}>
              <span className="nm" title={r.student_name}>{r.student_name}</span>
              <div className="nt-s3" role="group" aria-label={r.student_name}>
                <button type="button" className={s === 'start' ? 'on-s' : ''} onClick={() => setPStatus(r.student_id, 'start')}>Asosiy</button>
                <button type="button" className={s === 'sub' ? 'on-z' : ''} onClick={() => setPStatus(r.student_id, 'sub')}>Zaxira</button>
                <button type="button" className={s === 'out' ? 'on-x' : ''} onClick={() => setPStatus(r.student_id, 'out')}>O‘ynamadi</button>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && <div className="nt-muted" style={{ padding: 14 }}>Topilmadi</div>}
      </div>
    </div>
  );
}

export function MatchForm({ groups, seasonYear, initial, defaultGroupId, onCancel, onDone }) {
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

  function setPStatus(sid, stt) { setSostav((prev) => ({ ...prev, [sid]: prev[sid] === stt ? undefined : stt })); }

  async function save() {
    if (!groupId) { notify.error('Guruhni tanlang'); return; }
    if (type === 'ext' && !opponent.trim()) { notify.error('Raqib nomini kiriting'); return; }
    if (type === 'int' && !opponentGroupId) { notify.error('Ikkinchi guruhni tanlang'); return; }
    const payload = {
      season_year: seasonYear,
      match_date: date || null,
      tour_label: tour.trim() || null,
      status,
      live_minute: status === 'live' ? (initial?.live_minute ?? 0) : null,
      home_score: Number(homeScore) || 0,
      away_score: Number(awayScore) || 0,
      opponent: type === 'ext' ? opponent.trim() : null,
      opponent_group_id: type === 'int' ? Number(opponentGroupId) : null,
      participations: Object.entries(sostav).filter(([, s]) => s).map(([sid, s]) => ({ student_id: Number(sid), status: s })),
      goals: goals.filter((g) => g.student_id).map((g) => ({ student_id: Number(g.student_id), minute: g.minute === '' || g.minute == null ? null : Number(g.minute), assist_student_id: g.assist_student_id ? Number(g.assist_student_id) : null })),
      subs: subs.filter((s) => s.out_student_id && s.in_student_id).map((s) => ({ out_student_id: Number(s.out_student_id), in_student_id: Number(s.in_student_id), minute: s.minute === '' || s.minute == null ? null : Number(s.minute) })),
    };
    setSaving(true);
    try {
      if (editing) await apiUpdatePerformanceMatch(initial.id, payload);
      else await apiCreatePerformanceMatch(groupId, payload);
      notify.success(editing ? 'O‘yin yangilandi' : 'O‘yin qo‘shildi');
      onDone();
    } catch (e) { notify.error(e.message || 'Saqlashda xatolik'); }
    finally { setSaving(false); }
  }

  const groupName = (groups.find((g) => g.id === groupId) || {}).name || 'Biz';
  const awayLabel = type === 'int' ? ((groups.find((g) => g.id === opponentGroupId) || {}).name || 'Ikkinchi guruh') : (opponent || 'Raqib');

  return (
    <div className="nt-formpage">
      <div className="nt-subhead">
        <button className="nt-back" onClick={onCancel}><I.ChevronLeft size={16} /> Orqaga</button>
      </div>

      <header className="nt-fhead">
        <span className="nt-kicker">{editing ? 'Tahrirlash' : 'Yangi o‘yin'} · {seasonYear}-mavsum</span>
        <h1 className="nt-h1 sm">{editing ? 'O‘yinni tahrirlash' : 'Yangi o‘yin qo‘shish'}</h1>
        <p className="nt-muted">Hisob, tarkib, gollar va almashtirishlarni kiriting.</p>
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
        <header className="nt-card-h"><div className="t"><span className="nt-kicker">1</span><h3>O‘yin ma’lumotlari</h3></div></header>
        <div className="nt-fgrid two">
          <div className="nt-field">
            <label>O‘yin turi</label>
            <Segmented value={type} onChange={setType} className="full" options={[
              { value: 'ext', label: 'Tashqi raqib' },
              { value: 'int', label: 'Ichki (guruhlararo)' },
            ]} />
          </div>
          <div className="nt-field">
            <label>Holat</label>
            <Segmented value={status} onChange={setStatus} className={'full st-' + status} options={[
              { value: 'scheduled', label: 'Rejada', icon: <I.Clock size={14} /> },
              { value: 'live', label: 'Jonli', icon: <LiveDot /> },
              { value: 'finished', label: 'Tugadi', icon: <I.Check size={14} /> },
            ]} />
          </div>
        </div>
        <div className="nt-fgrid four">
          <div className="nt-field">
            <label>Guruh (biz)</label>
            <SearchableSelect value={String(groupId || '')} onChange={(v) => { setGroupId(Number(v)); if (!editing) { setSostav({}); setGoals([]); setSubs([]); } }} options={groupOptions} />
          </div>
          <div className="nt-field">
            <label>{type === 'ext' ? 'Raqib jamoa' : 'Ikkinchi guruh'}</label>
            {type === 'ext'
              ? <input type="text" className="input" value={opponent} onChange={(e) => setOpponent(e.target.value)} placeholder="Raqib jamoa nomi" />
              : <SearchableSelect value={String(opponentGroupId || '')} onChange={(v) => setOpponentGroupId(Number(v))} options={oppOptions} placeholder="Tanlang" />}
          </div>
          <div className="nt-field">
            <label>Sana</label>
            <DateInput value={date} onChange={setDate} />
          </div>
          <div className="nt-field">
            <label>Tur / bosqich</label>
            <input type="text" className="input" value={tour} onChange={(e) => setTour(e.target.value)} placeholder="Tur raqami yoki bosqich" />
          </div>
        </div>
      </section>

      <section className="nt-card nt-fsec">
        <header className="nt-card-h"><div className="t"><span className="nt-kicker">2</span><h3>Tarkib</h3></div><span className="nt-card-note">Har bir o‘yinchi uchun holatni belgilang</span></header>
        {rosterA.isLoading ? <div className="nt-muted">Yuklanmoqda…</div>
          : allPlayers.length === 0 ? <div className="nt-muted">Bu guruhda o‘quvchi topilmadi.</div>
          : type === 'int'
            ? <div className="nt-sost-cols">
                <SostavCol list={rosterAList} label={groupName} showHeader sostav={sostav} setPStatus={setPStatus} />
                <SostavCol list={rosterBList} label={awayLabel} showHeader sostav={sostav} setPStatus={setPStatus} />
              </div>
            : <SostavCol list={rosterAList} label={groupName} showHeader={false} sostav={sostav} setPStatus={setPStatus} />}
      </section>

      <div className="nt-fsplit">
        <section className="nt-card nt-fsec">
          <header className="nt-card-h"><div className="t"><span className="nt-kicker">3</span><h3>Gollar</h3></div><span className="nt-tally nt-tab">{goals.length}</span></header>
          <div className="nt-evrows">
            {goals.map((g, i) => (
              <div className="nt-evrow" key={i}>
                <span className="ix">{i + 1}</span>
                <div className="sel"><SearchableSelect value={String(g.student_id || '')} onChange={(v) => setGoals((p) => p.map((x, j) => j === i ? { ...x, student_id: v } : x))} options={playerOptions} placeholder="Gol urgan" /></div>
                <div className="sel"><SearchableSelect value={String(g.assist_student_id || '')} onChange={(v) => setGoals((p) => p.map((x, j) => j === i ? { ...x, assist_student_id: v } : x))} options={[{ value: '', label: 'Assist yo‘q' }, ...playerOptions]} placeholder="Assist" /></div>
                <MinuteInput value={g.minute} onChange={(v) => setGoals((p) => p.map((x, j) => j === i ? { ...x, minute: v } : x))} />
                <button className="rm" onClick={() => setGoals((p) => p.filter((_, j) => j !== i))} aria-label="O‘chirish"><I.X size={16} /></button>
              </div>
            ))}
          </div>
          <button className="nt-addrow" onClick={() => setGoals((p) => [...p, { student_id: '', minute: '', assist_student_id: '' }])}><I.Plus size={16} /> Gol qo‘shish</button>
        </section>

        <section className="nt-card nt-fsec">
          <header className="nt-card-h"><div className="t"><span className="nt-kicker">4</span><h3>Almashtirishlar</h3></div><span className="nt-tally nt-tab">{subs.length}</span></header>
          <div className="nt-evrows">
            {subs.map((s, i) => (
              <div className="nt-evrow" key={i}>
                <span className="ix">{i + 1}</span>
                <div className="sel"><SearchableSelect value={String(s.out_student_id || '')} onChange={(v) => setSubs((p) => p.map((x, j) => j === i ? { ...x, out_student_id: v } : x))} options={playerOptions} placeholder="↓ Chiqdi" /></div>
                <div className="sel"><SearchableSelect value={String(s.in_student_id || '')} onChange={(v) => setSubs((p) => p.map((x, j) => j === i ? { ...x, in_student_id: v } : x))} options={playerOptions} placeholder="↑ Kirdi" /></div>
                <MinuteInput value={s.minute} onChange={(v) => setSubs((p) => p.map((x, j) => j === i ? { ...x, minute: v } : x))} />
                <button className="rm" onClick={() => setSubs((p) => p.filter((_, j) => j !== i))} aria-label="O‘chirish"><I.X size={16} /></button>
              </div>
            ))}
          </div>
          <button className="nt-addrow" onClick={() => setSubs((p) => [...p, { out_student_id: '', in_student_id: '', minute: '' }])}><I.Plus size={16} /> Almashtirish qo‘shish</button>
        </section>
      </div>

      <div className="nt-fbar">
        <span className="sum"><Crest name={groupName} ours size="xs" /><b className="nt-tab">{Number(homeScore) || 0} : {Number(awayScore) || 0}</b><Crest name={awayLabel} ours={type === 'int'} size="xs" /></span>
        <span className="sp" />
        <button className="btn ghost" onClick={onCancel} disabled={saving}>Bekor</button>
        <button className="btn primary" onClick={save} disabled={saving}>{saving ? 'Saqlanmoqda…' : (editing ? 'Saqlash' : 'Qo‘shish')}</button>
      </div>
    </div>
  );
}
