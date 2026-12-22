// @ts-nocheck
import React from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/shared/ui/icons';
import { DateInput, DateTimeInput } from '@/shared/ui/date-picker';
import { SearchableGroupSelect, SearchableSelect } from '@/shared/ui/controls';
import { useT } from '@/shared/i18n/lang';
import { PageIcon } from '@/shared/ui/page-head';
import { txStatusBadge, txTone } from '@/shared/ui/status';
import { confirmDialog, notify } from '@/shared/ui/dialogs';
import {
  apiGetContracts,
  apiGetContract,
  apiGetContractPdf,
  apiRegenerateContractPdf,
  apiGetContractStats,
  apiTerminateContract,
  apiPatchContractMonthlyFee,
  apiPatchContractDates,
  apiPatchContractStatus,
  apiGetGateLogs,
  apiGetGroups,
  apiGetUsers,
  apiCreateUser,
  apiUpdateUser,
  apiDeleteUser,
  apiUpdateUserRoles,
  apiGetRoles,
  apiCreateRole,
  apiUpdateRole,
  apiDeleteRole,
  apiGetPermissions,
  apiGetSettings,
  apiGetSettingsRaw,
  apiUpdateSettings,
  apiGetArchiveStats,
  apiArchiveYear,
  apiUnarchiveYear,
  apiTriggerManualBackup,
  apiGetBackupStatus,
  apiImportStudents,
  apiGetTransactions,
  apiGetTransactionsWithName,
  apiGetTransaction,
  apiGetUnassignedTransactions,
  apiGetTransactionStats,
  apiCreateManualTransaction,
  apiCancelTransaction,
  apiAssignTransaction,
  apiGetReportsSummary,
  apiGetAttendanceGroupsReport,
  apiGetReportsTerminatedSummary,
  apiGetDebtors,
  apiGetFinanceReport,
  apiGetPayers,
  apiDebtorsExportUrl,
  apiDownloadDebtors,
  apiDownloadPayers,
  apiPayersExportUrl,
  apiPaymentsExcelUrl,
  apiDownloadPaymentsExcel,
  apiGetWaitingList,
  apiCreateWaitingList,
  apiUpdateWaitingList,
  apiDeleteWaitingList,
  apiGetStudent,
  apiGetStudentTransactions,
  apiDeleteUsersBulk,
  apiGetTerminatedContracts,
  apiUpdateContract,
  apiDeleteTransaction,
  apiDeleteTransactionsBulk,
  apiCreateManualTransactionWithProof,
  apiGetWaitingListNext,
  apiGetAuditLogs,
  apiGetStudentPayments,
} from '@/shared/api';

import { fmt, fmtDate, fmtDateTime, monthLabel, toLocalISO } from '@/shared/lib/format';
import { Stat } from '@/shared/ui/stat';
import { Modal, DetailGrid } from '@/shared/ui/modal';

import { statusChip } from './status-chip';
import { monthTag } from '@/pages/reports/student-payments';

export function ContractView({ contractId, onBack, onToast, onNavigateToStudent }) {
  const I = Icon;
  const { t, tp, lang } = useT();
  const [contract, setContract] = React.useState(null);
  const [student, setStudent] = React.useState(null);
  const [transactions, setTransactions] = React.useState([]);
  const [txLoading, setTxLoading] = React.useState(false);
  // this student's row in Hisobotlar → To'lovlar: undefined while loading, null if absent
  const [standing, setStanding] = React.useState(undefined);
  const standingFor = React.useRef(null);
  const [loading, setLoading] = React.useState(true);
  const [regenerating, setRegenerating] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  // modals
  const [terminateModal, setTerminateModal] = React.useState(false);
  const [terminateReason, setTerminateReason] = React.useState('');
  const [terminateAt, setTerminateAt] = React.useState('');
  const [feeModal, setFeeModal] = React.useState(false);
  const [newFee, setNewFee] = React.useState('');
  const [feeFrom, setFeeFrom] = React.useState('');
  const [datesModal, setDatesModal] = React.useState(false);
  const [datesForm, setDatesForm] = React.useState({ start_date: '', end_date: '' });
  const [editModal, setEditModal] = React.useState(false);
  const [editForm, setEditForm] = React.useState({ customer_full_name: '', customer_passport_number: '', customer_address: '' });
  const [statusModal, setStatusModal] = React.useState(false);
  const [newStatus, setNewStatus] = React.useState('');
  const [moreOpen, setMoreOpen] = React.useState(false);
  const moreRef = React.useRef(null);
  const morePopRef = React.useRef(null);
  // the page head clips what spills out of it, so the menu lives on <body>, under its button
  const [morePos, setMorePos] = React.useState(null);
  const toggleMore = () => {
    if (moreOpen) { setMoreOpen(false); return; }
    const r = moreRef.current?.getBoundingClientRect();
    if (r) setMorePos({ top: r.bottom + 8, right: Math.max(window.innerWidth - r.right, 8) });
    setMoreOpen(true);
  };

  React.useEffect(() => {
    if (!moreOpen) return;
    const close = (e) => {
      if (moreRef.current?.contains(e.target) || morePopRef.current?.contains(e.target)) return;
      setMoreOpen(false);
    };
    const shut = () => setMoreOpen(false);
    document.addEventListener('mousedown', close);
    window.addEventListener('resize', shut);
    window.addEventListener('scroll', shut, true);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('resize', shut);
      window.removeEventListener('scroll', shut, true);
    };
  }, [moreOpen]);

  // The debt comes from the server (GET /reports/student-payments), the same
  // figure the reports show. Counting it here from the contract's length
  // charged months not yet due and doubled it (FRONTEND_PROFIL_QARZ.md).
  async function loadStanding(c, s) {
    standingFor.current = c.id;
    setStanding(undefined);
    const mine = (items) => {
      const rows = (items || []).filter(r => String(r.student_id) === String(c.student_id));
      return rows.find(r => r.contract_number === c.contract_number) || rows[0] || null;
    };
    const done = (row, data) => { if (standingFor.current === c.id) setStanding(row ? { row, period: data?.period?.label } : null); };
    try {
      const groupId = s?.group_id ?? s?.group?.id;
      if (groupId) {
        const res = await apiGetStudentPayments({ group_id: groupId, page_size: 500 });
        const row = mine(res?.data?.items);
        if (row) return done(row, res?.data);
        // every month of the span closed (zaglushit): the list leaves them out, ask for them
        const mres = await apiGetStudentPayments({ group_id: groupId, status: 'muted', page_size: 500 });
        const mrow = mine(mres?.data?.items);
        if (mrow) return done(mrow, mres?.data);
      }
      // no group, or moved since: look through everyone
      for (let page = 1; page <= 20; page++) {
        const res = await apiGetStudentPayments({ page, page_size: 500 });
        const row = mine(res?.data?.items);
        if (row) return done(row, res?.data);
        if (page >= (Number(res?.data?.pagination?.total_pages) || 1)) break;
      }
      // no group, or moved since, and closed: the closed rows of everyone
      const mres = await apiGetStudentPayments({ status: 'muted', page_size: 500 });
      const mrow = mine(mres?.data?.items);
      if (mrow) return done(mrow, mres?.data);
      done(null);
    } catch {
      done(null);
    }
  }

  async function load() {
    if (!contractId) { setLoading(false); return; }
    setLoading(true);
    try {
      const res = await apiGetContract(contractId);
      const c = res?.data || null;
      setContract(c);
      if (c?.student_id) {
        apiGetStudent(c.student_id)
          .then(sr => { setStudent(sr?.data || null); loadStanding(c, sr?.data); })
          .catch(() => loadStanding(c, null));
        setTxLoading(true);
        apiGetStudentTransactions(c.student_id)
          .then(tr => { const list = tr?.data || (Array.isArray(tr) ? tr : []); setTransactions(list); })
          .catch(() => setTransactions([]))
          .finally(() => setTxLoading(false));
      }
    } catch { }
    finally { setLoading(false); }
  }

  React.useEffect(() => { load(); }, [contractId]);

  async function openPdf() {
    try {
      const blob = await apiGetContractPdf(contractId);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) {
      notify.error(`${t('err_pdf_open')}: ${e.message}`);
    }
  }

  async function regenerate() {
    try {
      setRegenerating(true);
      await apiRegenerateContractPdf(contractId);
      await openPdf();
    } catch (e) {
      notify.error(e.message);
    } finally {
      setRegenerating(false);
    }
  }

  async function confirmTerminate() {
    if (!terminateReason.trim()) return;
    setSaving(true);
    try {
      await apiTerminateContract(contractId, {
        termination_reason: terminateReason,
        terminated_at: terminateAt ? new Date(terminateAt).toISOString() : new Date().toISOString(),
      });
      setTerminateModal(false);
      onToast?.(t('toast_contract_terminated'));
      load();
    } catch (e) {
      onToast?.(e.message, 'error');
    } finally { setSaving(false); }
  }

  async function saveFee() {
    if (!feeValid) return;
    setSaving(true);
    try {
      await apiPatchContractMonthlyFee(contractId, { monthly_fee_amount: Number(newFee), effective_from: feeFrom });
      setFeeModal(false);
      onToast?.(t('toast_monthly_updated'));
      load();
    } catch (e) {
      onToast?.(e.message, 'error');
    } finally { setSaving(false); }
  }

  async function saveDates() {
    if (!datesForm.start_date || !datesForm.end_date) return;
    setSaving(true);
    try {
      await apiPatchContractDates(contractId, { start_date: datesForm.start_date, end_date: datesForm.end_date });
      setDatesModal(false);
      onToast?.(t('toast_dates_updated'));
      load();
    } catch (e) {
      onToast?.(e.message, 'error');
    } finally { setSaving(false); }
  }

  async function saveEdit() {
    setSaving(true);
    try {
      const body = {
        customer_full_name: editForm.customer_full_name,
        customer_passport_number: editForm.customer_passport_number,
        customer_address: editForm.customer_address,
      };
      await apiUpdateContract(contractId, body);
      setEditModal(false);
      onToast?.(t('toast_contract_updated'));
      load();
    } catch (e) {
      onToast?.(e.message, 'error');
    } finally { setSaving(false); }
  }

  async function saveStatus() {
    if (!newStatus) return;
    setSaving(true);
    try {
      await apiPatchContractStatus(contractId, { status: newStatus });
      setStatusModal(false);
      onToast?.(t('toast_status_updated'));
      load();
    } catch (e) {
      onToast?.(e.message, 'error');
    } finally { setSaving(false); }
  }

  if (loading) return <div className="empty loading" style={{ padding: 64 }}>{t('loading')}</div>;
  if (!contract) return <div className="empty" style={{ padding: 48 }}>{t('contracts_not_found')}</div>;

  const cf = contract.custom_fields || {};
  const cust = cf.customer || {};
  const studentName = student ? `${student.first_name || ''} ${student.last_name || ''}`.trim() : `#${contract.student_id || '—'}`;

  const openEdit = () => {
    setMoreOpen(false);
    setEditForm({
      customer_full_name: contract.customer_full_name ?? cust.full_name ?? '',
      customer_passport_number: contract.customer_passport_number ?? cust.passport_number ?? '',
      customer_address: contract.customer_address ?? cust.address ?? '',
    });
    setEditModal(true);
  };
  // A fee counts per month, so the date is always a month's 1st: from the contract's
  // first month to its last (a year ahead without an end).
  const firstOfMonth = (iso) => (iso ? `${iso.slice(0, 7)}-01` : '');
  const feeMin = firstOfMonth(String(contract.start_date || '').slice(0, 10));
  const feeMax = firstOfMonth(String(contract.end_date || '').slice(0, 10)
    || toLocalISO(new Date(new Date().getFullYear() + 1, new Date().getMonth(), 1)));
  const feeFromValid = !!feeFrom && (!feeMin || feeFrom >= feeMin) && feeFrom <= feeMax;
  const feeValid = Number.isInteger(Number(newFee)) && Number(newFee) > 0 && feeFromValid;
  const openFee = () => {
    setMoreOpen(false);
    setNewFee('');
    // this month, kept inside the contract's months
    const first = toLocalISO(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    setFeeFrom(feeMin && first < feeMin ? feeMin : first > feeMax ? feeMax : first);
    setFeeModal(true);
  };
  const feeHistory = [...(cf.payment?.fee_history || [])].sort((a, b) => String(a.effective_from).localeCompare(String(b.effective_from)));
  const openDates = () => {
    setMoreOpen(false);
    setDatesForm({
      start_date: contract.contract_start_date ?? contract.start_date ?? '',
      end_date: contract.contract_end_date ?? contract.end_date ?? '',
    });
    setDatesModal(true);
  };
  const openStatus = () => { setMoreOpen(false); setNewStatus(contract.status); setStatusModal(true); };
  const openTerminateModal = () => {
    setMoreOpen(false);
    setTerminateReason('');
    const _n = new Date();
    _n.setMinutes(_n.getMinutes() - _n.getTimezoneOffset());
    setTerminateAt(_n.toISOString().slice(0, 16));
    setTerminateModal(true);
  };

  return (
    <div>
      <button className="btn ghost sm back-link" onClick={onBack}><I.ArrowLeft size={15} /> {t('contracts_title')}</button>
      <div className="page-head">
        <PageIcon icon={I.Scroll}/>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <h1 className="page-title">{contract.contract_number}</h1>
            {statusChip(contract.status, t)}
          </div>
          <div className="page-sub">{t('contracts_detail_subtitle')}</div>
        </div>
        <div className="page-actions">
          {contract.student_id && onNavigateToStudent && (
            <button className="btn ghost" onClick={() => onNavigateToStudent(contract.student_id)}>
              <I.User size={15} /> {studentName}
            </button>
          )}
          <button className="btn" onClick={openEdit}>
            <I.Edit size={15} /> {t('edit')}
          </button>
          {/* the fee is changed often enough to sit in the row, not in the menu */}
          {contract.status !== 'TERMINATED' && (
            <button className="btn" onClick={openFee}>
              <I.Money size={15} /> {t('contracts_edit_fee')}
            </button>
          )}
          <div ref={moreRef}>
            <button className="btn" aria-haspopup="menu" aria-expanded={moreOpen} aria-label={t('actions')} onClick={toggleMore}>
              <I.More size={16} /> <I.ChevronDown size={14} />
            </button>
            {moreOpen && morePos && createPortal(
              <div ref={morePopRef} className="popover" role="menu" style={{ position: 'fixed', top: morePos.top, right: morePos.right, minWidth: 240 }}>
                <button type="button" className="menu-item" onClick={openDates}>
                  <I.Calendar size={15} /> {t('contracts_change_dates_btn')}
                </button>
                {contract.status !== 'TERMINATED' && (
                  <button type="button" className="menu-item" onClick={openStatus}>
                    <I.ShieldOff size={15} /> {t('contracts_change_status_title')}
                  </button>
                )}
                <button type="button" className="menu-item" onClick={() => { setMoreOpen(false); openPdf(); }}>
                  <I.FileText size={15} /> {t('contracts_pdf_open_btn')}
                </button>
                {contract.status === 'ACTIVE' && (
                  <>
                    <div className="menu-sep" />
                    <button type="button" className="menu-item danger" onClick={openTerminateModal}>
                      <I.XCircle size={15} /> {t('contracts_cancel_modal_title')}
                    </button>
                  </>
                )}
              </div>,
              document.body,
            )}
          </div>
          <button className="btn primary" onClick={regenerate} disabled={regenerating}>
            <I.RefreshCw size={15} /> {regenerating ? t('loading') : t('contracts_pdf_regen_btn')}
          </button>
        </div>
      </div>

      <div className="split">
        <div className="card" style={{ padding: 20 }}>
          <div className="card-title" style={{ marginBottom: 14 }}>{t('contracts_info_card')}</div>
          <DetailGrid items={[
            { label: t('contracts_contract_number_label'), value: contract.contract_number },
            { label: t('contracts_status'), value: statusChip(contract.status, t) },
            { label: t('contracts_student'), value: studentName },
            { label: t('contracts_client_label'), value: cust.full_name || '—' },
            { label: t('contracts_start_date'), value: fmtDate(contract.start_date) },
            { label: t('contracts_end_date'), value: fmtDate(contract.end_date) },
            { label: t('contracts_monthly_fee'), value: `${fmt.format(contract.monthly_fee || 0)} ${t('currency')}` },
            { label: t('contracts_contract_year_label'), value: contract.contract_year || '—' },
          ]} />
          {feeHistory.length > 0 && (
            <div className="fee-history">
              <div className="section-label">{t('contracts_fee_history')}</div>
              {feeHistory.map((h, i) => (
                <div key={h.effective_from} className="fee-history-row sl" data-sl={i === feeHistory.length - 1 ? 'accent' : 'neutral'}>
                  <b>{fmt.format(Number(h.amount) || 0)} {t('currency')}</b> — {t('contracts_fee_since').replace('{date}', fmtDate(h.effective_from))}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card" style={{ padding: 20 }}>
          <div className="card-title" style={{ marginBottom: 14 }}>{t('contracts_extra_card')}</div>
          <div className="list-stack">
            {[
              [t('contracts_passport_label'), cust.passport_number || '—'],
              [t('profile_address'), cust.address || '—'],
              [t('contracts_birth_year_label'), contract.birth_year || '—'],
              [t('contracts_created'), fmtDateTime(contract.created_at)],
            ].map(([l, v]) => (
              <div key={l} className="detail-item">
                <div className="label">{l}</div>
                <div className="value">{v}</div>
              </div>
            ))}
          </div>
          {contract.termination_reason && (
            <div className="alert danger" style={{ marginTop: 10, display: 'block' }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{t('contracts_termination_reason_label')}</div>
              <div style={{ fontSize: 13.5, color: 'var(--text)', marginTop: 4 }}>{contract.termination_reason}</div>
            </div>
          )}
        </div>
      </div>

      {/* Payments & Debt section */}
      {(() => {
        // student transactions come back as SETTLED / UNASSIGNED / CANCELLED; older rows use success / completed
        const isPaid = st => ['success', 'completed', 'settled'].includes(String(st || '').toLowerCase());
        const successTx = transactions.filter(tx => isPaid(tx.status));
        const totalPaid = successTx.reduce((s, tx) => s + (tx.amount || 0), 0);
        const row = standing?.row;
        const debt = row ? Number(row.debt) || 0 : null;
        const unpaid = row?.unpaid_month_labels || [];
        const monthsTotal = Number(row?.months_total) || 0;

        const srcLabel = s => ({ cash: t('tx_src_cash'), bank: t('tx_src_bank'), click: 'Click', payme: 'Payme' }[s] || s || '—');
        const stChip = st => {
          const s = String(st || '').toLowerCase();
          return txStatusBadge(isPaid(s) ? 'success' : s, t);
        };

        return (
          <div style={{ marginTop: 16 }}>
            <div className="grid-3" style={{ marginBottom: 16 }}>
              <Stat label={t('tx_st_success')} tone="success" icon={I.CheckCircle}
                value={totalPaid} unit={t('currency')}
                sub={`${successTx.length} ${tp('contract_payments_sfx', successTx.length)}`} />
              <Stat label={t('sp_expected_total')} icon={I.Wallet}
                value={row ? Number(row.expected_total) || 0 : (standing === undefined ? '…' : '—')} unit={row ? t('currency') : undefined}
                sub={row ? `${Number(row.months_paid) || 0} / ${monthsTotal} ${tp('sp_months_sfx', monthsTotal)}${standing.period ? ` · ${standing.period}` : ''}` : null} />
              <Stat label={t('rpt_debtors_col_debt')} tone={debt == null ? 'default' : debt > 0 ? 'danger' : 'success'}
                icon={debt > 0 ? I.AlertCircle : I.CheckCircle}
                value={debt ?? (standing === undefined ? '…' : '—')} unit={debt != null ? t('currency') : undefined}
                sub={debt == null
                  ? (standing === null ? t('contract_debt_no_data') : null)
                  : debt > 0
                    ? `${t('contract_debt_unpaid')}${unpaid.length ? `: ${unpaid.map(l => monthTag(l, lang)).join(', ')}` : ''}`
                    : t('contract_debt_none')} />
            </div>

            <div className="table-wrap">
              <div className="table-title">
                {t('nav_transactions')} <small>({transactions.length})</small>
              </div>
              {txLoading ? (
                <div className="empty loading">{t('loading')}</div>
              ) : transactions.length === 0 ? (
                <div className="empty">{t('contract_no_payments')}</div>
              ) : (
                <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>{t('tx_amount_col')}</th>
                      <th>{t('transactions_col_source')}</th>
                      <th>{t('tx_pd_label')}</th>
                      <th>{t('audit_col_created')}</th>
                      <th>{t('contracts_col_status')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map(tx => (
                      <tr key={tx.id} className="static" data-sl={txTone(isPaid(String(tx.status || '').toLowerCase()) ? 'success' : tx.status)}>
                        <td className="muted num" style={{ fontWeight: 700, fontSize: 12.5 }}>#{tx.id}</td>
                        <td className="money">{fmt.format(tx.amount || 0)} {t('currency')}</td>
                        <td><span className="chip">{srcLabel(tx.source)}</span></td>
                        <td className="num" style={{ fontSize: 12.5 }}>{tx.payment_month ? `${monthLabel(Number(tx.payment_month) - 1)} ${tx.payment_year || ''}` : '—'}</td>
                        <td className="num" style={{ fontSize: 12.5 }}>{fmtDate(tx.created_at)}</td>
                        <td>{stChip(tx.status)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Terminate modal */}
      {terminateModal && (
        <Modal icon={I.XCircle} tone="danger"
          size="sm"
          onClose={() => setTerminateModal(false)}
          title={t('contracts_cancel_modal_title')}
          footer={<>
            <button className="btn ghost" onClick={() => setTerminateModal(false)}>{t('cancel')}</button>
            <button className="btn danger" onClick={confirmTerminate} disabled={saving || !terminateReason.trim()}>
              {saving ? t('loading') : t('contracts_cancel_modal_title')}
            </button>
          </>}
        >
          <div className="field" style={{ marginBottom: 12 }}>
            <label>{t('contracts_cancel_reason_field')}</label>
            <textarea rows={3} value={terminateReason} onChange={e => setTerminateReason(e.target.value)} placeholder="" />
          </div>
          <div className="field">
            <label>{t('contracts_cancel_date_field')}</label>
            <DateTimeInput value={terminateAt} onChange={setTerminateAt} />
          </div>
        </Modal>
      )}

      {/* Fee modal */}
      {feeModal && (
        <Modal icon={I.Money}
          size="sm"
          onClose={() => setFeeModal(false)}
          title={t('contracts_edit_fee')}
          footer={<>
            <button className="btn ghost" onClick={() => setFeeModal(false)}>{t('cancel')}</button>
            <button className="btn primary" onClick={saveFee} disabled={saving || !feeValid}>
              {saving ? t('saving') : t('save')}
            </button>
          </>}
        >
          <div className="field">
            <label>{t('contracts_new_fee_label')}</label>
            <input type="number" min="1" step="1" value={newFee} onChange={e => setNewFee(e.target.value)} placeholder={String(Number(contract.monthly_fee) || 500000)} />
          </div>
          <div className="field" style={{ marginTop: 14 }}>
            <label>{t('contracts_fee_from_label')}</label>
            <DateInput value={feeFrom} onChange={v => setFeeFrom(firstOfMonth(v))} />
            {feeFrom && (
              <span className="hint">
                {t('contracts_fee_from_hint').replace('{month}', `${monthLabel(Number(feeFrom.slice(5, 7)) - 1, lang)} ${feeFrom.slice(0, 4)}`)}
              </span>
            )}
            {feeFrom && !feeFromValid && (
              <span className="hint" style={{ color: 'var(--danger)' }}>
                {t('contracts_fee_from_range').replace('{min}', fmtDate(feeMin)).replace('{max}', fmtDate(feeMax))}
              </span>
            )}
          </div>
        </Modal>
      )}

      {/* Dates modal */}
      {datesModal && (
        <Modal icon={I.Calendar}
          size="sm"
          onClose={() => setDatesModal(false)}
          title={t('contracts_change_dates_btn')}
          footer={<>
            <button className="btn ghost" onClick={() => setDatesModal(false)}>{t('cancel')}</button>
            <button className="btn primary" onClick={saveDates} disabled={saving || !datesForm.start_date || !datesForm.end_date}>
              {saving ? t('saving') : t('save')}
            </button>
          </>}
        >
          <div className="field" style={{ marginBottom: 10 }}>
            <label>{t('contracts_start_date')} *</label>
            <DateInput value={datesForm.start_date} onChange={v => setDatesForm(f => ({ ...f, start_date: v }))} />
          </div>
          <div className="field">
            <label>{t('contracts_end_date')} *</label>
            <DateInput value={datesForm.end_date} onChange={v => setDatesForm(f => ({ ...f, end_date: v }))} />
          </div>
        </Modal>
      )}

      {/* Edit modal */}
      {editModal && (
        <Modal icon={I.Edit}
          onClose={() => setEditModal(false)}
          title={t('contracts_edit_modal_title')}
          footer={<>
            <button className="btn ghost" onClick={() => setEditModal(false)}>{t('cancel')}</button>
            <button className="btn primary" onClick={saveEdit} disabled={saving}>
              {saving ? t('saving') : t('save')}
            </button>
          </>}
        >
          {[
            [t('contracts_client_name_label'), 'customer_full_name', 'text', ''],
            [t('contracts_passport_no_label'), 'customer_passport_number', 'text', 'AA1234567'],
            [t('profile_address'), 'customer_address', 'text', ''],
          ].map(([label, key, type, ph]) => (
            <div className="field" key={key} style={{ marginBottom: 10 }}>
              <label>{label}</label>
              <input type={type} value={editForm[key]} onChange={e => setEditForm(f => ({ ...f, [key]: e.target.value }))} placeholder={ph} />
            </div>
          ))}
        </Modal>
      )}

      {/* Status modal */}
      {statusModal && (
        <Modal icon={I.Sealed}
          size="sm"
          onClose={() => setStatusModal(false)}
          title={t('contracts_change_status_title')}
          footer={<>
            <button className="btn ghost" onClick={() => setStatusModal(false)}>{t('cancel')}</button>
            <button className="btn primary" onClick={saveStatus} disabled={saving || !newStatus}>
              {saving ? t('saving') : t('save')}
            </button>
          </>}
        >
          <div className="field">
            <label>{t('contracts_new_status_label')}</label>
            <SearchableSelect
              value={newStatus}
              onChange={v => setNewStatus(v)}
              options={[
                { value: 'ACTIVE', label: `${t('status_active')} (ACTIVE)` },
                { value: 'EXPIRED', label: `${t('status_cancelled')} (EXPIRED)` },
                { value: 'ARCHIVED', label: `${t('status_archived')} (ARCHIVED)` },
              ]}
              style={{ width: '100%' }}
            />
          </div>
        </Modal>
      )}
    </div>
  );
}

// ─── Gate ────────────────────────────────────────────────────────────────────

