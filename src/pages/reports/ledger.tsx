// @ts-nocheck
import React from 'react';
import { Icon } from '@/shared/ui/icons';
import { useT } from '@/shared/i18n/lang';
import { Stat } from '@/shared/ui/stat';
import { apiGetFinanceReport, apiGetMonthlyLedger, apiGetProfitReport, apiGetProfitTrend } from '@/shared/api';
import { fmt, fmtMoneyRoll, monthLabel } from '@/shared/lib/format';
import { loadBilledMonth } from '@/shared/lib/month-billing';
import { paymentSourceLabel } from '@/shared/lib/labels';
import { CATEGORY_COLOR, STATUS_TONE, categoryLabel } from '@/shared/lib/expenses';
import { moneyTone } from '@/shared/ui/status';
import { ExpenseStatusBadge, useMoney } from '@/widgets/expenses';
import { ChartCard } from './analytics';
import { periodLabel } from '@/shared/lib/selected-month';
import { Modal } from '@/shared/ui/modal';
import { FeeMix } from '@/shared/ui/fee-mix';

const num = (v) => Number(v) || 0;

/**
 * The month's cash profit as a sum, line by line: what came in from students
 * on a contract and from pending ones, then what was paid out for expenses
 * (by category) and salaries (in total). Every figure is the server's;
 * nothing is added up here. Shown in "Oy yakuni" and in the net-profit dialog.
 */
function ProfitBreakdown({ pb, expenses, salaries }) {
  const { t } = useT();
  const money = useMoney();
  const signed = (v) => ({ color: num(v) < 0 ? 'var(--danger)' : num(v) > 0 ? 'var(--success)' : 'var(--muted)' });
  const cell = (v, style) => <td className="money" style={{ textAlign: 'right', ...style }}>{fmt.format(Math.round(num(v)))}</td>;
  // Total / paid / left for each line: only "paid" is taken off the income, the rest is shown for context.
  const muted = { color: 'var(--muted)' };
  const paidStyle = { fontWeight: 800 };
  const planStyle = { color: 'var(--text-2)' };
  const salaryLine = (label, value, style) => (
    <div className="receipt-line" style={{ paddingLeft: 18 }}>
      <span className="rl-muted" style={{ fontSize: 12.5 }}>{label}</span>
      <span style={{ fontSize: 12.5, fontVariantNumeric: 'tabular-nums', ...style }}>{money(value)}</span>
    </div>
  );
  return (
    <>
      <div className="receipt-line"><span className="rl-muted">+ {t('lg_income_official')}</span><b>{money(pb.income_official)}</b></div>
      {num(pb.income_pending) > 0 && (
        <div className="receipt-line"><span className="rl-muted">+ {t('lg_income_pending')}</span><b>{money(pb.income_pending)}</b></div>
      )}
      <div className="receipt-line receipt-total"><span className="receipt-label">= {t('lg_f_income_total')}</span><b style={{ color: 'var(--success)' }}>{money(pb.income_total)}</b></div>
      <div className="receipt-tear"/>
      <div className="hint" style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600, margin: '2px 0 8px' }}>{t('lg_paid_only_hint')}</div>
      {/* the heading only — what is taken off is the "paid" figure in the lines under it */}
      <div className="receipt-line"><b>− {t('lg_f_expenses')}</b></div>
      <div className="table-scroll" style={{ margin: '4px 0 8px' }}>
        <table className="table compact-report-table">
          <thead>
            <tr>
              <th>{t('exp_category')}</th>
              <th style={{ textAlign: 'right' }}>{t('lg_planned')}</th>
              <th style={{ textAlign: 'right' }}>{t('exp_totals_paid')}</th>
              <th style={{ textAlign: 'right' }}>{t('lg_left_col')}</th>
            </tr>
          </thead>
          <tbody>
            {(expenses?.by_category || []).length === 0 && <tr className="static"><td colSpan={4} className="empty-cell">{t('an_no_data')}</td></tr>}
            {(expenses?.by_category || []).map(r => (
              <tr key={r.category} className="static" data-sl={STATUS_TONE[settleStatus(r.paid, r.unpaid)] || 'neutral'}>
                <td>{categoryLabel(t, r.category, r.label)}</td>
                {cell(r.expected, planStyle)}{cell(r.paid, paidStyle)}{cell(r.unpaid, muted)}
              </tr>
            ))}
            <tr className="static" data-sl="off">
              <td style={{ fontWeight: 800 }}>{t('total')}</td>
              {cell(expenses?.expected, planStyle)}{cell(expenses?.paid, paidStyle)}{cell(expenses?.unpaid, muted)}
            </tr>
          </tbody>
        </table>
      </div>
      {/* salaries in total only — who earned what lives on the Oyliklar card */}
      <div className="receipt-line"><b>− {t('lg_f_salaries')}</b></div>
      {salaryLine(t('lg_salary_earned'), salaries?.earned_this_month, planStyle)}
      {salaryLine(t('exp_totals_paid'), salaries?.paid_this_month, paidStyle)}
      {salaryLine(t('lg_salary_left'), salaries?.remaining_this_month, muted)}
      <div className="receipt-line receipt-total"><span className="receipt-label">= {t('lg_f_deductions')}</span><b>{money(pb.deductions_total)}</b></div>
      <div className="receipt-tear"/>
      <div className="receipt-line"><span className="rl-muted">{t('lg_f_income_total')} − {t('lg_f_deductions').toLowerCase()}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{money(pb.income_total)} − {money(pb.deductions_total)}</span></div>
      <div className="receipt-line receipt-total"><span className="receipt-label">= {t('lg_f_net')}</span><b style={signed(pb.net_profit)}>{money(pb.net_profit)}</b></div>
    </>
  );
}

function NetProfitModal({ pb, expenses, salaries, periodName, onClose }) {
  const { t } = useT();
  return (
    <Modal icon={Icon.TrendingUp} size="lg" onClose={onClose} title={t('lg_net_detail_title')} subtitle={periodName}>
      <div className="receipt">
        <ProfitBreakdown pb={pb} expenses={expenses} salaries={salaries}/>
      </div>
    </Modal>
  );
}

/** A category or an employee is settled when nothing is left, untouched when nothing was paid. */
function settleStatus(paid, unpaid) {
  if (num(unpaid) <= 0) return 'paid';
  return num(paid) > 0 ? 'partial' : 'unpaid';
}

/**
 * Reports → Moliya. For one month (GET /reports/monthly-ledger): income, this
 * month's expenses, what was carried over unpaid from earlier months and why,
 * salaries, and how the month closes. For a from–to range the ledger has no
 * answer, so the range is summed month by month from /reports/profit-trend.
 */
export function LedgerTab({ period, onNav }) {
  const I = Icon;
  const { t, lang } = useT();
  const money = useMoney();
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [unsupported, setUnsupported] = React.useState(false);
  // The former "Moliya hisoboti" for the same month: cash actually received
  // by source, and the one debt figure every report agrees on.
  const [finance, setFinance] = React.useState(null);
  // The month's cash split by who paid: students on a contract, and pending students without one.
  const [studentCash, setStudentCash] = React.useState(null);
  const [showNet, setShowNet] = React.useState(false);
  // range mode: one row per month of the range
  const [trend, setTrend] = React.useState(null);
  const { from_date, to_date, isRange } = period;
  // the month's contract plan by fee ("300 000 × 133"), adding up to income.expected (closed months left out)
  const [billed, setBilled] = React.useState(null);

  React.useEffect(() => {
    let alive = true;
    setBilled(null);
    if (isRange) return;
    loadBilledMonth(period.year, period.month)
      .then(res => alive && setBilled(res))
      .catch(() => {});
    return () => { alive = false; };
  }, [isRange, period.year, period.month, period.version]);

  React.useEffect(() => {
    let alive = true;
    setFinance(null);
    setStudentCash(null);
    const range = { from_date, to_date };
    apiGetFinanceReport(range).then(res => alive && setFinance(res?.data || null)).catch(() => {});
    apiGetProfitReport(range).then(res => alive && setStudentCash(res?.data?.student_finance || null)).catch(() => {});
    return () => { alive = false; };
  }, [from_date, to_date, period.version]);

  React.useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    setData(null);
    setTrend(null);
    const req = isRange
      ? apiGetProfitTrend({ from_date, to_date }).then(res => { if (alive) setTrend(Array.isArray(res?.data) ? res.data : []); })
      : apiGetMonthlyLedger({ year: period.year, month: period.month }).then(res => { if (alive) setData(res?.data || null); });
    req
      .then(() => alive && setUnsupported(false))
      .catch(e => {
        if (!alive) return;
        if (e.status === 404) setUnsupported(true);
        else setError(e.message);
      })
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [isRange, from_date, to_date, period.year, period.month, period.version]);

  const periodName = periodLabel(period, lang);
  const signed = (v) => ({ color: num(v) < 0 ? 'var(--danger)' : num(v) > 0 ? 'var(--success)' : 'var(--muted)' });

  if (unsupported) {
    return (
      <div className="card empty" style={{ padding: 48, display: 'grid', gap: 10, placeItems: 'center' }}>
        <I.Wrench size={28} color="var(--muted)"/>
        <div style={{ fontWeight: 700 }}>{t('ps_unsupported')}</div>
      </div>
    );
  }

  const income = data?.income || {};
  const ex = data?.expenses_this_month || {};
  const carry = data?.carryover || {};
  const sal = data?.salaries || {};
  const tot = data?.totals || {};
  const pf = data?.profit || {};
  const pb = pf.breakdown || null;
  // contract plan plus pending students' payments when the server splits it; the plain plan otherwise
  const expectedTotal = income.expected_total ?? income.expected;
  const received = finance ? num(finance.total_revenue) : null;
  // debt is the current month's only — earlier months are not carried — so it is shown for this month alone
  const showDebt = period.isCurrent && finance?.total_debt != null;
  // every figure here is for one month — the response names which
  const dataMonth = data?.period?.month ? `${monthLabel(num(data.period.month) - 1, lang)} ${data.period.year}` : periodName;

  // where the money came from: students on a contract vs pending ones, and by payment source
  const incomeCards = (
    <>
            {studentCash?.cash_collected_pending != null && (
              <ChartCard t={t} span title={t('lg_students_income_title')} sub={periodName} value={money(studentCash.cash_collected)}>
                <div className="table-scroll">
                  <table className="table compact-report-table">
                    <tbody>
                      <tr className="static" data-sl="success">
                        <td>{t('lg_income_official')}</td>
                        <td className="money" style={{ textAlign: 'right' }}>{fmt.format(Math.round(num(studentCash.cash_collected_official)))}</td>
                      </tr>
                      <tr className="static" data-sl="warning">
                        <td>{t('lg_income_pending')}</td>
                        <td className="money" style={{ textAlign: 'right' }}>{fmt.format(Math.round(num(studentCash.cash_collected_pending)))}</td>
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr className="static">
                        <td style={{ fontWeight: 800 }}>{t('total')}</td>
                        <td className="money" style={{ textAlign: 'right', fontWeight: 800 }}>{fmt.format(Math.round(num(studentCash.cash_collected)))}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </ChartCard>
            )}
            {(finance?.breakdown || []).length > 0 && (
              <ChartCard t={t} span title={t('lg_sources_title')} sub={periodName} value={money(received)}>
                <div className="table-scroll">
                  <table className="table compact-report-table">
                    <thead><tr><th>{t('rpt_source_col')}</th><th style={{ textAlign: 'right' }}>{t('rpt_sum_col')}</th><th style={{ textAlign: 'right' }}>{t('rpt_count_col')}</th></tr></thead>
                    <tbody>
                      {finance.breakdown.map((b, i) => (
                        <tr key={b.source || i} className="static" data-sl="success">
                          <td><span className="chip">{paymentSourceLabel(b.source, t)}</span></td>
                          <td className="money" style={{ textAlign: 'right' }}>{fmt.format(Math.round(num(b.total_amount)))}</td>
                          <td style={{ textAlign: 'right', color: 'var(--muted)' }}>{num(b.transaction_count)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ChartCard>
            )}
    </>
  );

  if (isRange) {
    return <RangeLedger t={t} money={money} lang={lang} rows={trend} loading={loading} error={error}
      finance={finance} periodName={periodName} incomeCards={incomeCards}/>;
  }

  return (
    <div>
      {error && <div className="alert danger" style={{ marginBottom: 14 }}><I.AlertTriangle size={16}/> <span>{error}</span></div>}
      {loading && !data && <div className="empty loading" style={{ padding: 48 }}>{t('loading')}</div>}
      {!loading && !data && !error && <div className="card empty" style={{ padding: 48 }}>{t('pf_empty')}</div>}

      {data && (
        <>
          <div className={showDebt ? 'grid-4' : 'grid-3'} style={{ marginBottom: 14 }}>
            <Stat feature label={t('lg_income_expected')} icon={I.Receipt} value={num(expectedTotal)} format={fmtMoneyRoll} unit={t('currency')}
              sub={`${money(expectedTotal)} · ${dataMonth}`} title={t('lg_expected_tip')}>
              {income.expected_total != null ? (
                // the plan from students on a contract, plus what pending students paid this month
                <div className="stat-sub">
                  {t('lg_expected_official').replace('{amount}', money(income.expected_official))}
                  {num(income.expected_pending) > 0 && <> + {t('lg_expected_pending').replace('{amount}', money(income.expected_pending))}</>}
                </div>
              ) : (
                // the full monthly plan, before part-month joiners are prorated
                income.mrr != null && <div className="stat-sub">{t('lg_mrr_line').replace('{amount}', money(income.mrr))}</div>
              )}
              <FeeMix fees={billed?.byFee} title={t('contracts_fee_mix_tip')}/>
              {billed?.adjust > 0 && <div className="stat-sub">{t('fd_part_frozen')}: −{money(billed.adjust)}</div>}
              {billed?.closed?.length > 0 && (
                <div className="stat-sub" data-testid="lg-closed" title={billed.closed.map(w => w.student_name).join(', ')}>
                  {t('fd_closed').replace('{n}', billed.closed.length)}
                </div>
              )}
            </Stat>
            <Stat label={t('pf_cash_collected')} tone="success" icon={I.HandCoins} value={received ?? '—'} format={fmtMoneyRoll} unit={received != null ? t('currency') : undefined}
              sub={received != null ? money(received) : null}>
              {num(income.pending_collected) > 0 && <div className="stat-sub">{t('lg_of_pending').replace('{amount}', money(income.pending_collected))}</div>}
            </Stat>
            {showDebt && (
              <Stat label={t('rpt_total_debt')} tone="danger" icon={I.AlertCircle} value={num(finance.total_debt)} format={fmtMoneyRoll} unit={t('currency')}
                sub={`${money(finance.total_debt)} · ${t('period_current_month')}`} onClick={onNav ? () => onNav('reports-debtors') : undefined}>
                {income.debt_source === 'official' && <div className="stat-sub">{t('lg_debt_official')}</div>}
              </Stat>
            )}
            <Stat label={t('lg_net_cash')} tone={num(pf.net_cash) < 0 ? 'danger' : 'success'} icon={I.TrendingUp}
              value={num(pf.net_cash)} format={fmtMoneyRoll} unit={t('currency')} sub={`${money(pf.net_cash)} · ${t('lg_net_cash_sub')}`}
              title={pb ? t('lg_net_detail_hint') : undefined} onClick={pb ? () => setShowNet(true) : undefined}/>
          </div>

          <div className="chart-grid-2" style={{ marginBottom: 14 }}>
            {incomeCards}

            <ChartCard t={t} span title={t('lg_expenses_title')} sub={`${periodName} · ${t('lg_expenses_sub')}`}
              right={(
                <div style={{ display: 'grid', gap: 6, justifyItems: 'end' }}>
                  <div className="ch-value">{money(ex.expected)}</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <span className="chip">{t('lg_recurring')}: {money(ex.recurring_total)}</span>
                    <span className="chip">{t('lg_additional')}: {money(ex.additional_total)}</span>
                  </div>
                </div>
              )}>
              {(ex.by_category || []).length === 0
                ? <div className="chart-empty">{t('lg_expenses_empty')}</div>
                : (
                  <div className="table-scroll">
                    <table className="table compact-report-table">
                      <thead>
                        <tr>
                          <th>{t('exp_category')}</th>
                          <th style={{ textAlign: 'right' }}>{t('lg_planned')}</th>
                          <th style={{ textAlign: 'right' }}>{t('exp_totals_paid')}</th>
                          <th style={{ textAlign: 'right' }}>{t('exp_totals_unpaid')}</th>
                          <th>{t('students_col_status')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ex.by_category.map(r => (
                          <tr key={r.category} className="static" data-sl={STATUS_TONE[settleStatus(r.paid, r.unpaid)] || 'neutral'}>
                            <td>
                              <div className="row-name">
                                <span className="cat-dot" style={{ background: CATEGORY_COLOR[r.category] || 'var(--viz-other)' }}/>
                                <div className="meta">
                                  <span className="name">{categoryLabel(t, r.category, r.label)}</span>
                                  <span className="sub">{r.count} {t('exp_records_short')}</span>
                                </div>
                              </div>
                            </td>
                            <td className="money" style={{ textAlign: 'right' }}>{fmt.format(Math.round(num(r.expected)))}</td>
                            <td className="money" style={{ textAlign: 'right', color: 'var(--success)' }}>{fmt.format(Math.round(num(r.paid)))}</td>
                            <td className="money" style={{ textAlign: 'right', color: num(r.unpaid) > 0 ? 'var(--danger)' : 'var(--muted)' }}>{fmt.format(Math.round(num(r.unpaid)))}</td>
                            <td><ExpenseStatusBadge status={settleStatus(r.paid, r.unpaid)}/></td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="static">
                          <td style={{ fontWeight: 800 }}>{t('total')}</td>
                          <td className="money" style={{ textAlign: 'right', fontWeight: 800 }}>{fmt.format(Math.round(num(ex.expected)))}</td>
                          <td className="money" style={{ textAlign: 'right', fontWeight: 800, color: 'var(--success)' }}>{fmt.format(Math.round(num(ex.paid)))}</td>
                          <td className="money" style={{ textAlign: 'right', fontWeight: 800, color: num(ex.unpaid) > 0 ? 'var(--danger)' : 'var(--muted)' }}>{fmt.format(Math.round(num(ex.unpaid)))}</td>
                          <td/>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              {onNav && <button type="button" className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={() => onNav('expenses')}>{t('nav_expenses')} <I.ArrowRight size={14}/></button>}
            </ChartCard>

            <div className={'chart-card carry-card' + (num(carry.total) > 0 ? ' has-debt' : '')}>
              <div className="chart-card-head">
                <div style={{ minWidth: 0 }}>
                  <div className="ch-title">{t('lg_carry_title')}</div>
                  <div className="ch-sub">{t('lg_carry_sub')}</div>
                </div>
                <div className="ch-right"><div className="ch-value" style={{ color: num(carry.total) > 0 ? 'var(--warning)' : undefined }}>{money(carry.total)}</div></div>
              </div>
              {(carry.items || []).length === 0 && num(carry.salary_unpaid_total) <= 0
                ? <div className="chart-empty"><I.CheckCircle size={16} color="var(--success)"/> {t('lg_carry_none')}</div>
                : (
                  <div>
                    {(carry.items || []).map((it, i) => (
                      <div key={it.expense_id ?? i} className="receipt-line carry-line sl" data-sl="warning">
                        <span className="rl-left rl-stack">
                          <span>{it.title || categoryLabel(t, it.category, it.category_label)}</span>
                          <small>{monthLabel(num(it.origin_month) - 1, lang)} {it.origin_year} · {categoryLabel(t, it.category, it.category_label)}</small>
                          {it.reason && <small className="carry-reason">{it.reason}</small>}
                        </span>
                        <span className="rl-right rl-stack" style={{ flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
                          <b style={{ color: 'var(--warning)' }}>{money(it.unpaid)}</b>
                          {num(it.paid) > 0 && <small>{t('lg_of')} {money(it.amount)}</small>}
                        </span>
                      </div>
                    ))}
                    {num(carry.salary_unpaid_total) > 0 && (
                      <div className="receipt-line carry-line sl" data-sl="warning">
                        <span className="rl-left rl-stack">
                          <span>{t('lg_carry_salaries')}</span>
                          <small>{t('lg_carry_salaries_sub')}</small>
                        </span>
                        <span className="rl-right"><b style={{ color: 'var(--warning)' }}>{money(carry.salary_unpaid_total)}</b></span>
                      </div>
                    )}
                  </div>
                )}
            </div>

            <div className="chart-card">
              <div className="chart-card-head">
                <div style={{ minWidth: 0 }}>
                  <div className="ch-title">{t('lg_close_title')}</div>
                  <div className="ch-sub">{periodName}</div>
                </div>
              </div>
              <div className="receipt" style={{ border: 0, padding: 0 }}>
                <div className="receipt-line"><span className="rl-muted">{t('lg_this_month_due')}</span><b>{money(tot.this_month_due)}</b></div>
                <div className="receipt-line"><span className="rl-muted">+ {t('lg_carry_title')}</span><b style={{ color: num(tot.carryover_total) > 0 ? 'var(--warning)' : undefined }}>{money(tot.carryover_total)}</b></div>
                <div className="receipt-line receipt-total"><span className="receipt-label">{t('lg_total_payable')}</span><b>{money(tot.total_payable)}</b></div>
                <div className="receipt-line"><span className="rl-muted">{t('exp_totals_paid')}</span><b style={{ color: 'var(--success)' }}>{money(tot.total_paid)}</b></div>
                <div className="receipt-line receipt-total">
                  <span className="receipt-label">{t('exp_totals_unpaid')}</span>
                  <b style={{ color: num(tot.total_remaining) > 0 ? 'var(--danger)' : 'var(--muted)' }}>{money(tot.total_remaining)}</b>
                </div>
                <div className="receipt-tear"/>
                {pb ? (
                  <ProfitBreakdown pb={pb} expenses={ex} salaries={sal}/>
                ) : (
                  <>
                    {/* a server without the breakdown: what students brought in, then the cash profit */}
                    <div className="receipt-line"><span className="rl-muted">{t('lg_income_collected')}</span><b style={{ color: 'var(--success)' }}>{money(income.collected)}</b></div>
                    {num(income.pending_collected) > 0 && (
                      <>
                        <div className="receipt-line"><span className="rl-muted">· {t('lg_income_official')}</span><span>{money(income.official_collected)}</span></div>
                        <div className="receipt-line"><span className="rl-muted">· {t('lg_income_pending')}</span><span>{money(income.pending_collected)}</span></div>
                      </>
                    )}
                    <div className="receipt-tear"/>
                    <div className="receipt-line"><span className="rl-muted">{t('lg_net_cash')}</span><b style={signed(pf.net_cash)}>{money(pf.net_cash)}</b></div>
                  </>
                )}
                <div className="receipt-tear"/>
                <div className="receipt-line"><span className="rl-muted">{t('lg_net_expected')}</span><b style={signed(pf.net_expected_this_month)}>{money(pf.net_expected_this_month)}</b></div>
                <div className="receipt-line"><span className="rl-muted">{t('lg_net_expected_carry')}</span><b style={signed(pf.net_expected_incl_carryover)}>{money(pf.net_expected_incl_carryover)}</b></div>
              </div>
            </div>

            <ChartCard t={t} span title={t('lg_salaries_title')}
              sub={`${periodName} · ${t('pf_pay_paid')}: ${money(sal.paid_this_month)} · ${t('pf_pay_remaining')}: ${money(sal.remaining_this_month)}`}
              value={money(sal.earned_this_month)}>
              {(sal.by_employee || []).length === 0
                ? <div className="chart-empty">{t('lg_salaries_empty')}</div>
                : (
                  <div className="table-scroll">
                    <table className="table compact-report-table">
                      <thead>
                        <tr>
                          <th>{t('lg_employee')}</th>
                          <th style={{ textAlign: 'right' }}>{t('pf_pay_earned')}</th>
                          <th style={{ textAlign: 'right' }}>{t('pf_pay_paid')}</th>
                          <th style={{ textAlign: 'right' }}>{t('pf_pay_remaining')}</th>
                          <th>{t('students_col_status')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sal.by_employee.map(e => (
                          <tr key={e.user_id} className="static" data-sl={STATUS_TONE[settleStatus(e.paid, e.remaining)] || 'neutral'}>
                            <td style={{ fontWeight: 750 }}>{e.name || `#${e.user_id}`}</td>
                            <td className="money" style={{ textAlign: 'right' }}>{fmt.format(Math.round(num(e.earned)))}</td>
                            <td className="money" style={{ textAlign: 'right', color: 'var(--success)' }}>{fmt.format(Math.round(num(e.paid)))}</td>
                            <td className="money" style={{ textAlign: 'right', color: num(e.remaining) > 0 ? 'var(--danger)' : 'var(--muted)' }}>{fmt.format(Math.round(num(e.remaining)))}</td>
                            <td><ExpenseStatusBadge status={settleStatus(e.paid, e.remaining)}/></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              {num(sal.carryover_prev_unpaid) > 0 && (
                <div className="alert warning" style={{ margin: 0 }}>
                  <I.Clock size={16}/> <span>{t('lg_salary_carry').replace('{amount}', money(sal.carryover_prev_unpaid))}</span>
                </div>
              )}
              {onNav && <button type="button" className="btn sm ghost" style={{ alignSelf: 'flex-start' }} onClick={() => onNav('payroll')}>{t('nav_payroll')} <I.ArrowRight size={14}/></button>}
            </ChartCard>
          </div>
        </>
      )}

      {showNet && pb && (
        <NetProfitModal pb={pb} expenses={ex} salaries={sal} periodName={dataMonth} onClose={() => setShowNet(false)}/>
      )}
    </div>
  );
}

/**
 * Moliya for a from–to range: the range's totals, where the money came from,
 * and each month of the range as a row (GET /reports/profit-trend). The month
 * ledger's own blocks — expense plan by category, carry-over, how the month
 * closes — belong to a single month, so they are left to the month view.
 */
function RangeLedger({ t, money, lang, rows, loading, error, finance, periodName, incomeCards }) {
  const I = Icon;
  const list = rows || [];
  const sum = (k) => list.reduce((s, r) => s + num(r[k]), 0);
  const expected = sum('expected_income');
  const received = finance ? num(finance.total_revenue) : sum('collected_income');
  const expensePaid = sum('expense_paid');
  const salaryPaid = sum('salary_paid');
  const net = sum('net_cash');
  const signed = (v) => ({ color: num(v) < 0 ? 'var(--danger)' : num(v) > 0 ? 'var(--success)' : 'var(--muted)' });
  const cell = (v, style) => <td className="money" style={{ textAlign: 'right', ...style }}>{fmt.format(Math.round(num(v)))}</td>;

  return (
    <div>
      {error && <div className="alert danger" style={{ marginBottom: 14 }}><I.AlertTriangle size={16}/> <span>{error}</span></div>}
      {loading && !rows && <div className="empty loading" style={{ padding: 48 }}>{t('loading')}</div>}

      {rows && (
        <>
          <div className="grid-4" style={{ marginBottom: 14 }}>
            <Stat feature label={t('lg_r_expected')} icon={I.Receipt} value={expected} format={fmtMoneyRoll} unit={t('currency')}
              sub={`${money(expected)} · ${periodName}`}/>
            <Stat label={t('pf_cash_collected')} tone="success" icon={I.HandCoins} value={received} format={fmtMoneyRoll} unit={t('currency')}
              sub={money(received)}/>
            <Stat label={t('lg_r_outflow')} tone="warning" icon={I.Coins} value={expensePaid + salaryPaid} format={fmtMoneyRoll} unit={t('currency')}
              sub={`${t('nav_expenses')}: ${money(expensePaid)} · ${t('nav_payroll')}: ${money(salaryPaid)}`}/>
            <Stat label={t('lg_net_cash')} tone={net < 0 ? 'danger' : 'success'} icon={I.TrendingUp} value={net} format={fmtMoneyRoll} unit={t('currency')}
              sub={`${money(net)} · ${t('lg_net_cash_sub')}`}/>
          </div>

          <div className="chart-grid-2" style={{ marginBottom: 14 }}>
            {incomeCards}

            <ChartCard t={t} span title={t('lg_r_by_month')} sub={periodName} value={money(net)}>
              {list.length === 0
                ? <div className="chart-empty">{t('pf_empty')}</div>
                : (
                  <div className="table-scroll">
                    <table className="table compact-report-table">
                      <thead>
                        <tr>
                          <th>{t('lg_r_month')}</th>
                          <th style={{ textAlign: 'right' }}>{t('lg_r_expected')}</th>
                          <th style={{ textAlign: 'right' }}>{t('pf_cash_collected')}</th>
                          <th style={{ textAlign: 'right' }}>{t('nav_expenses')}</th>
                          <th style={{ textAlign: 'right' }}>{t('nav_payroll')}</th>
                          <th style={{ textAlign: 'right' }}>{t('lg_net_cash')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {list.map(r => (
                          <tr key={r.period || `${r.year}-${r.month}`} className="static" data-sl={moneyTone(r.net_cash)}>
                            <td style={{ fontWeight: 750 }}>{monthLabel(num(r.month) - 1, lang)} {r.year}</td>
                            {cell(r.expected_income)}
                            {cell(r.collected_income, { color: 'var(--success)' })}
                            {cell(r.expense_paid)}
                            {cell(r.salary_paid)}
                            {cell(r.net_cash, signed(r.net_cash))}
                          </tr>
                        ))}
                        <tr className="static" data-sl="off">
                          <td style={{ fontWeight: 800 }}>{t('total')}</td>
                          {cell(expected, { fontWeight: 800 })}
                          {cell(sum('collected_income'), { fontWeight: 800, color: 'var(--success)' })}
                          {cell(expensePaid, { fontWeight: 800 })}
                          {cell(salaryPaid, { fontWeight: 800 })}
                          {cell(net, { fontWeight: 800, ...signed(net) })}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
            </ChartCard>
          </div>

          <div className="alert info">
            <I.Info size={16}/> <span>{t('lg_range_note')}</span>
          </div>
        </>
      )}
    </div>
  );
}
