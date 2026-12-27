// @ts-nocheck
/*
 * Profile → Davomat: the last trainings, newest first, each with its date. A mark only carries session_id and
 * the moment it was saved (often a day or two after the training), so the date is taken from the session itself.
 */
import React from 'react';
import { apiGetSessionDetails, apiGetSessions } from '@/shared/api';
import { useT } from '@/shared/i18n/lang';
import { fmtDate, monthShort, toLocalISO, weekdayLong, weekdayShort } from '@/shared/lib/format';

const SHOWN = 14;
const DAY = 86400000;

/** session_id → 'YYYY-MM-DD' for the given marks (one list request; single sessions only for what it lacks) */
async function sessionDates(marks) {
  const ids = [...new Set(marks.map((a) => a.session_id).filter((x) => x != null))];
  const saved = marks.map((a) => Date.parse(a.created_at)).filter(Number.isFinite);
  const out = {};
  if (!ids.length) return out;
  if (saved.length) {
    // marked after the training as a rule, sometimes long after
    const res = await apiGetSessions({ from_date: toLocalISO(new Date(Math.min(...saved) - 31 * DAY)), to_date: toLocalISO(new Date(Math.max(...saved) + 7 * DAY)) }).catch(() => null);
    (res?.data || []).forEach((s) => { if (ids.includes(s.id)) out[s.id] = s.session_date; });
  }
  await Promise.all(ids.filter((id) => !out[id]).map((id) => apiGetSessionDetails(id)
    .then((r) => { if (r?.data?.session_date) out[id] = r.data.session_date; }).catch(() => {})));
  return out;
}

export function AttendanceStrip({ attendances }) {
  const { t, lang } = useT();
  const [dates, setDates] = React.useState(null); // null = loading
  // newest marks first; a few more than shown, since the training order can differ from the marking order
  const marks = React.useMemo(() => [...attendances]
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))).slice(0, SHOWN + 6), [attendances]);
  React.useEffect(() => {
    let alive = true;
    setDates(null);
    sessionDates(marks).then((d) => alive && setDates(d));
    return () => { alive = false; };
  }, [marks]);

  const rows = React.useMemo(() => {
    const list = marks.map((a) => ({ a, day: dates?.[a.session_id] ? String(dates[a.session_id]).slice(0, 10) : null }));
    if (dates && list.every((r) => r.day)) list.sort((x, y) => y.day.localeCompare(x.day));
    return list.slice(0, SHOWN);
  }, [marks, dates]);

  return (
    <div className="attendance-strip">
      {rows.map(({ a, day }, i) => {
        const kind = a.status === 'present' ? 'present' : a.status === 'absent' ? 'absent' : 'late';
        const word = kind === 'present' ? t('profile_present') : kind === 'absent' ? t('profile_absent') : t('profile_late_chip');
        const d = day ? new Date(day + 'T00:00:00') : null;
        return (
          <div key={a.id ?? i} className={'att-cell ' + kind} data-testid="att-cell"
            title={[d && `${fmtDate(day)}, ${weekdayLong(d, lang)}`, word, a.comment].filter(Boolean).join(' · ')}>
            <span className="mk" aria-label={word}>{kind === 'present' ? '✓' : kind === 'absent' ? '✗' : 'L'}</span>
            <span className="dt">{d ? <>{d.getDate()} {monthShort(d.getMonth(), lang)}<small>{weekdayShort(d, lang)}</small></> : dates ? '—' : '…'}</span>
          </div>
        );
      })}
    </div>
  );
}
