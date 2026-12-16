// @ts-nocheck
import React from 'react';
import { Icon } from '@/shared/ui/icons';
import { useT } from '@/shared/i18n/lang';
import { Stat } from '@/shared/ui/stat';
import { SearchableGroupSelect } from '@/shared/ui/controls';
import { apiGetWaivedMonths } from '@/shared/api';
import { avatarColor } from '@/shared/lib/avatar';
import { fmt, fmtDate, fmtMoneyRoll, monthLabel } from '@/shared/lib/format';
import { periodLabel } from '@/shared/lib/selected-month';
import { useMoney } from '@/widgets/expenses';

const num = (v) => Number(v) || 0;

/** "Noyabr 2026" */
export function waivedMonthName(it, lang) {
  return `${monthLabel(num(it.month) - 1, lang)} ${it.year}`;
}

/**
 * Reports → Yopilgan oylar (GET /reports/waived-months): months a student was
 * not billed for — a whole muted (zaglushit) month, or a month partly frozen —
 * for the Reports period, with who closed it and what was waived. The server
 * does the money; this only shows it.
 */
export function WaivedMonthsTab({ period, groups = [] }) {
  const I = Icon;
  const { t, lang } = useT();
  const money = useMoney();
  const { from_date, to_date } = period;
  const [groupId, setGroupId] = React.useState('');
  const [kind, setKind] = React.useState('all');
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    const params = { date_from: from_date, date_to: to_date };
    if (groupId) params.group_id = groupId;
    if (kind !== 'all') params.kind = kind;
    apiGetWaivedMonths(params)
      .then((res) => { if (alive) setData(res?.data || null); })
      .catch((e) => { if (alive) { setData(null); setError(e.message); } })
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [from_date, to_date, groupId, kind, period.version]);

  const items = data?.items || [];
  const sum = data?.summary || {};
  const span = periodLabel(period, lang);
  const kinds = [
    { key: 'all', label: t('waived_kind_all'), icon: I.Stack },
    { key: 'muted', label: t('waived_kind_muted'), icon: I.Pause },
    { key: 'partial', label: t('waived_kind_partial'), icon: I.Snowflake },
  ];

  return (
    <div data-testid="waived-report">
      <div className="toolbar" style={{ marginBottom: 14 }}>
        <SearchableGroupSelect value={groupId} onChange={(v) => setGroupId(v === 'all' ? '' : v)} groups={groups} placeholder={t('students_all_groups')}/>
        <div className="seg">
          {kinds.map((k) => (
            <button key={k.key} type="button" className={kind === k.key ? 'active' : ''} onClick={() => setKind(k.key)}>
              <k.icon size={14}/> {k.label}
            </button>
          ))}
        </div>
        {(groupId || kind !== 'all') && (
          <button className="btn sm ghost" onClick={() => { setGroupId(''); setKind('all'); }}>
            <I.X size={14}/> {t('clear_filters')}
          </button>
        )}
        <span className="toolbar-meta">{t('waived_sub')}</span>
      </div>

      {error && <div className="alert danger" style={{ marginBottom: 14 }}><I.AlertTriangle size={16}/> <span>{error}</span></div>}

      <div className="grid-4" style={{ marginBottom: 14 }}>
        <Stat feature label={t('waived_students')} icon={I.Users} value={data ? num(sum.students) : '—'} sub={data ? span : null}/>
        <Stat label={t('waived_muted')} icon={I.Pause} value={data ? num(sum.muted_months) : '—'}/>
        <Stat label={t('waived_partial')} tone="info" icon={I.Snowflake} value={data ? num(sum.partial_months) : '—'}/>
        <Stat label={t('waived_total')} tone="success" icon={I.HandCoins} value={data ? num(sum.waived_total) : '—'} format={fmtMoneyRoll}
          unit={data ? t('currency') : undefined} sub={data ? `${money(sum.waived_total)} · ${span}` : null}/>
      </div>

      <div className="table-wrap">
        {loading && !data ? (
          <div className="empty loading" style={{ padding: 40 }}>{t('loading')}</div>
        ) : (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('rpt_payers_col_student')}</th>
                  <th>{t('rpt_payers_col_group')}</th>
                  <th>{t('waived_col_month')}</th>
                  <th>{t('waived_col_kind')}</th>
                  <th style={{ textAlign: 'right' }}>{t('waived_col_days')}</th>
                  <th style={{ textAlign: 'right' }}>{t('waived_col_full')}</th>
                  <th style={{ textAlign: 'right' }}>{t('waived_col_billed')}</th>
                  <th style={{ textAlign: 'right' }}>{t('waived_col_waived')}</th>
                  <th>{t('waived_col_reason')}</th>
                  <th>{t('waived_col_by')}</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 && (
                  <tr className="static"><td colSpan={10} className="empty-cell">{t('waived_empty')}</td></tr>
                )}
                {items.map((it) => {
                  const name = it.student_name || `#${it.student_id}`;
                  const muted = it.kind === 'muted';
                  return (
                    <tr key={`${it.student_id}-${it.year}-${it.month}-${it.kind}`} className="static" data-sl={muted ? 'neutral' : 'info'} data-testid="waived-item">
                      <td>
                        <div className="row-name">
                          <div className="avatar" style={{ background: avatarColor(num(it.student_id)) }}>
                            {name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('')}
                          </div>
                          <div className="meta"><span className="name">{name}</span></div>
                        </div>
                      </td>
                      <td style={{ color: 'var(--text-2)', minWidth: 170 }}>{it.group_name || '—'}</td>
                      <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{waivedMonthName(it, lang)}</td>
                      <td><span className={'chip' + (muted ? '' : ' info')}>{muted ? t('waived_kind_muted') : t('waived_kind_partial')}</span></td>
                      <td className="money" style={{ textAlign: 'right' }}>{num(it.frozen_days)} / {num(it.days_in_month)}</td>
                      <td className="money" style={{ textAlign: 'right', color: 'var(--muted)' }}>{fmt.format(Math.round(num(it.full_fee)))}</td>
                      <td className="money" style={{ textAlign: 'right' }}>{fmt.format(Math.round(num(it.billed_fee)))}</td>
                      <td className="money" style={{ textAlign: 'right', color: 'var(--success)' }}>{fmt.format(Math.round(num(it.waived_amount)))}</td>
                      <td style={{ color: 'var(--text-2)', minWidth: 160, maxWidth: 260 }}>{it.reason || '—'}</td>
                      <td style={{ color: 'var(--muted)', fontSize: 12.5, whiteSpace: 'nowrap' }}>
                        {it.created_by_name || '—'}{it.created_at ? <div>{fmtDate(it.created_at)}</div> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
