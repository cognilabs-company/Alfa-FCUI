// @ts-nocheck
import React from 'react';
import { Icon } from '@/shared/ui/icons';
import {
  apiGetStudents, apiGetStudentFullInfo, apiGetStudentTransactions, apiGetStudentGateLogs,
  apiGetGroupsForSelect, apiGetGroups, apiCreateStudent, apiDownloadStudentsComprehensiveExport,
  apiGetStudentAttendanceReport, apiUpdateStudent,
  apiDeleteStudent, apiDeleteStudentsBulk, apiHardDeleteStudent,
  apiUploadStudentPhoto, apiUploadStudentPassport, apiUploadStudentExtraFile,
  apiContractPdfUrl, apiGetContractPdf, apiDownloadStudentFile,
  apiChangeStudentGroup, apiCreatePreContractTrainingPayment, apiGetWaivedMonths,
} from '@/shared/api';
import { SearchableGroupSelect, SearchableSelect } from '@/shared/ui/controls';
import { Modal, DetailGrid } from '@/shared/ui/modal';
import { useT } from '@/shared/i18n/lang';
import { FreezeModal, FreezePanel, FreezeBadge } from './freeze';
import { useFreezeSupport, useWaivedSupport } from '@/shared/lib/freeze';
import { Badge, studentStatusBadge, contractStatusBadge, txStatusBadge, txTone, contractTone } from '@/shared/ui/status';
import { confirmDialog, notify } from '@/shared/ui/dialogs';
import { avatarColor } from '@/shared/lib/avatar';
import { fmt, fmtDate, fmtDateTime, monthLabel } from '@/shared/lib/format';
import { nationalityOptions } from '@/shared/lib/nationality';
import { DateInput } from '@/shared/ui/date-picker';
import { statusChip } from '@/pages/contracts/status-chip';
import { calcAge, fullName, normalizeStatus } from './lib';
import { PreContractTrainingFields, emptyPreContract, preContractError, preContractPayload } from './pre-contract-training';

/**
 * canSeeFinance: the contract and the payments are shown only to roles that may
 * see contracts or transactions; a coach sees the student without the money.
 * canEdit (students:edit): editing, file uploads and the full delete; a coach only looks.
 */
export function StudentProfile({ studentId, onBack, canSeeFinance = true, canEdit = true }) {
  const I = Icon;
  const { t, tp, lang } = useT();
  const [info, setInfo] = React.useState(null);
  const [transactions, setTransactions] = React.useState([]);
  const [gateLogs, setGateLogs] = React.useState([]);
  const [attendanceReport, setAttendanceReport] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [tab, setTab] = React.useState('overview');
  const [groups, setGroups] = React.useState([]);
  const [showEditModal, setShowEditModal] = React.useState(false);
  const [editForm, setEditForm] = React.useState({});
  const [pdfDownloading, setPdfDownloading] = React.useState(false);
  const [downloadingFile, setDownloadingFile] = React.useState(null);
  const [editLoading, setEditLoading] = React.useState(false);
  const [editError, setEditError] = React.useState('');
  const [uploadingFile, setUploadingFile] = React.useState(null);
  const [showHardDeleteModal, setShowHardDeleteModal] = React.useState(false);
  // Sessions trained before this contract existed, entered after the fact
  const [showPctModal, setShowPctModal] = React.useState(false);
  const [pct, setPct] = React.useState(emptyPreContract);
  const [pctSaving, setPctSaving] = React.useState(false);
  const [hardDeleting, setHardDeleting] = React.useState(false);
  // freeze ("muzlatish") — only once the backend has the freeze API
  const freezeOn = useFreezeSupport();
  const [showFreeze, setShowFreeze] = React.useState(false);
  const [reloadKey, setReloadKey] = React.useState(0);
  // closed (zaglushit) and part-frozen months, shown among the payments; needs finance:transactions:view (403 → none)
  const waivedOn = useWaivedSupport();
  const [waived, setWaived] = React.useState([]);
  React.useEffect(() => {
    if (!canSeeFinance || !waivedOn || !studentId) { setWaived([]); return; }
    let alive = true;
    const y = new Date().getFullYear(); // 36 months: last year … next year
    apiGetWaivedMonths({ student_id: studentId, date_from: `${y - 1}-01-01`, date_to: `${y + 1}-12-31` })
      .then((r) => { if (alive) setWaived(r?.data?.items || []); })
      .catch(() => { if (alive) setWaived([]); });
    return () => { alive = false; };
  }, [studentId, canSeeFinance, waivedOn, reloadKey]);
  const toast = (msg, kind) => (kind === 'error' ? notify.error(msg) : notify.success(msg));

  React.useEffect(() => {
    apiGetGroupsForSelect().then(res => setGroups(res?.data || [])).catch(() => {});
  }, []);

  React.useEffect(() => {
    if (!studentId) {
      setInfo(null);
      setLoading(false);
      return;
    }
    // a freeze change (reloadKey) refetches quietly — no spinner, no scroll jump
    if (!reloadKey) setLoading(true);
    // only the student is required: a side list the role may not read (403) leaves its part empty
    const optional = (req) => req.catch(() => null);
    Promise.all([
      apiGetStudentFullInfo(studentId),
      canSeeFinance ? optional(apiGetStudentTransactions(studentId)) : Promise.resolve(null),
      optional(apiGetStudentGateLogs(studentId)),
      optional(apiGetStudentAttendanceReport(studentId)),
    ]).then(([infoRes, txRes, gateRes, reportRes]) => {
      setInfo(infoRes?.data || null);
      setTransactions(txRes?.data || []);
      setGateLogs(gateRes?.data || []);
      setAttendanceReport(reportRes?.data || null);
      if (infoRes?.data?.student) {
        const s = infoRes.data.student;
        setEditForm({
          first_name: s.first_name || '',
          last_name: s.last_name || '',
          date_of_birth: s.date_of_birth || '',
          height: s.height || '',
          weight: s.weight || '',
          pnfl: s.pnfl || '',
          phone: s.phone || '',
          parent_phone: s.parent_phone || '',
          ampula: s.ampula || 'O(+)',
          millati: s.millati || "O'zbek",
          address: s.address || '',
          group_id: infoRes.data.group?.id ? String(infoRes.data.group.id) : '',
          status: s.status || 'active',
        });
      }
    }).catch(() => {}).finally(() => setLoading(false));
  }, [studentId, canSeeFinance, reloadKey]);

  if (loading) return <div className="empty loading" style={{ padding: 64 }}>{t('loading')}</div>;
  if (!info) return <div className="empty" style={{ padding: 48 }}>{t('students_not_found')}</div>;

  const s = info.student;
  const group = info.group;
  const coach = info.coach;
  const contract = info.contract;
  // No contract yet, but a paid first period means one is scheduled for its end date.
  const pendingContractDate = contract ? null
    : (transactions.find(tx => tx.payment_type === 'INITIAL' && tx.period_end_date)?.period_end_date || null);
  const attendances = info.attendances || [];
  const name = fullName(s);
  const age = calcAge(s.date_of_birth);
  const studentStatus = normalizeStatus(s.status);

  const presentCount = attendances.filter(a => a.status === 'present').length;
  const absentCount = attendances.filter(a => a.status === 'absent').length;
  const lateCount = attendances.filter(a => a.status === 'late').length;

  return (
    <div>
      <button className="btn ghost sm back-link" onClick={onBack}><I.ArrowLeft size={15}/> {t('profile_back')}</button>

      <section className="profile-hero">
        <div className="who">
          <div className="avatar xl" style={{ background: avatarColor(s.id) }}>
            {s.first_name?.[0]}{s.last_name?.[0]}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="chips">
              {studentStatus === 'active'
                ? <Badge tone="success" icon={I.CheckCircle}>{t('profile_active_student')}</Badge>
                : studentStatusBadge(s.status, t)}
              {freezeOn && <FreezeBadge student={s} t={t} />}
              {attendances.length > 0 && (
                <span className="chip solid">{t('profile_attendance_label')} {Math.round((presentCount / attendances.length) * 100)}%</span>
              )}
            </div>
            <h1>{name}</h1>
            <div className="facts">
              <span>{age} {tp('students_years', age)} · {fmtDate(s.date_of_birth)}</span>
              {group && <span>{group.name}</span>}
              {coach && <span>{t('profile_coach')}: {coach.full_name}</span>}
            </div>
          </div>
        </div>

        <div className="actions">
          {canEdit && <button className="btn" onClick={() => setShowEditModal(true)}><I.Edit size={15}/> {t('edit')}</button>}
          {canEdit && freezeOn && studentStatus === 'active' && !s.is_frozen && (
            <button className="btn" onClick={() => setShowFreeze(true)} data-testid="freeze-open"><I.Snowflake size={15}/> {t('freeze_action')}</button>
          )}
          {canSeeFinance && contract && <button className="btn" onClick={() => setTab('contract')}><I.FileText size={15}/> {t('profile_contract')}</button>}
          {canEdit && studentStatus === 'deleted' && <button className="btn danger" onClick={() => setShowHardDeleteModal(true)}><I.Trash2 size={15}/> {t('student_full_delete')}</button>}
        </div>
      </section>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="tabs">
          {[
            { id: 'overview', labelKey: 'profile_overview' },
            { id: 'attendance', labelKey: 'profile_attendance' },
            { id: 'contract', labelKey: 'profile_contract', finance: true },
            { id: 'transactions', labelKey: 'profile_payments', finance: true },
            { id: 'files', labelKey: 'profile_files' },
          ].filter(tb => canSeeFinance || !tb.finance).map(tb => (
            <button key={tb.id} type="button" className={'tab' + (tab === tb.id ? ' active' : '')} onClick={() => setTab(tb.id)}>
              {t(tb.labelKey)}
            </button>
          ))}
        </div>

        {tab === 'overview' && (
          <div className="split" style={{ padding: 20, gap: 22 }}>
            <div>
              <div className="card-title" style={{ marginBottom: 14 }}>{t('profile_personal')}</div>
              <DetailGrid items={[
                { label: t('profile_dob'), value: fmtDate(s.date_of_birth), icon: I.Calendar },
                { label: t('profile_nationality'), value: s.millati || '—', icon: I.Globe },
                { label: t('profile_blood'), value: s.ampula || '—', icon: I.Drop },
                { label: t('profile_height_weight'), value: `${s.height} ${t('unit_cm')} · ${s.weight} ${t('unit_kg')}`, icon: I.Ruler },
                { label: t('profile_pnfl'), value: s.pnfl, icon: I.IdCard },
                { label: t('profile_phone'), value: s.phone || '—', icon: I.Phone },
                { label: t('profile_parent_phone'), value: s.parent_phone || '—', icon: I.Phone },
                { label: t('profile_address'), value: s.address || '—', icon: I.MapPin },
                { label: t('profile_joined'), value: fmtDate(s.created_at), icon: I.UserPlus },
              ]}/>
              {contract?.custom_fields?.customer && (
                <div style={{ marginTop: 22 }}>
                  <div className="card-title" style={{ marginBottom: 14 }}>{t('profile_parent')}</div>
                  <DetailGrid items={[
                    { label: t('profile_col_fullname'), value: contract.custom_fields.customer.full_name || '—', icon: I.User },
                    { label: t('profile_upload_passport'), value: contract.custom_fields.customer.passport_number || '—', icon: I.IdCard },
                    { label: t('profile_address'), value: contract.custom_fields.customer.address || '—', icon: I.MapPin },
                  ]}/>
                </div>
              )}
            </div>
            <div>
              <div className="card-title" style={{ marginBottom: 14 }}>{t('profile_stats')}</div>
              <div className="list-stack">
                {[
                  { l: t('profile_total_trainings'), v: String(attendances.length), sub: t('profile_this_season'), tone: 'info' },
                  { l: t('profile_present_absent'), v: `${presentCount}/${absentCount}`, sub: t('profile_attendance_label'), tone: absentCount > presentCount ? 'danger' : 'success' },
                  { l: t('profile_late'), v: String(lateCount), sub: t('profile_last_records'), tone: lateCount > 0 ? 'warning' : 'neutral' },
                  ...(canSeeFinance ? [{ l: t('profile_monthly_fee'), v: contract ? `${fmt.format(contract.monthly_fee ?? contract.monthly_fee_amount ?? 0)} ${t('currency')}` : '—', sub: t('profile_contract_label'), tone: contract ? contractTone(contract.status || 'ACTIVE') : 'neutral' }] : []),
                ].map(it => (
                  <div key={it.l} className="list-row sl" data-sl={it.tone}>
                    <div className="grow">
                      <div className="title" style={{ fontSize: 13 }}>{it.l}</div>
                      <div className="subtitle">{it.sub}</div>
                    </div>
                    <div className="big">{it.v}</div>
                  </div>
                ))}
                {freezeOn && (
                  <div style={{ marginTop: 18 }}>
                    <FreezePanel studentId={studentId} canEdit={canEdit} reloadKey={reloadKey} onChanged={() => setReloadKey((k) => k + 1)} onToast={toast} />
                  </div>
                )}
                {attendanceReport && (
                  <div className="list-row sl" data-sl="violet">
                    <div className="grow">
                      <div className="title" style={{ fontSize: 13 }}>{t('profile_official_report')}</div>
                      <div className="subtitle">{attendanceReport.present_count || 0} / {attendanceReport.absent_count || 0} / {attendanceReport.late_count || 0}</div>
                    </div>
                    <div className="big">
                      {attendanceReport.total_sessions || 0} <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>{tp('sessions_sfx_short', attendanceReport.total_sessions || 0)}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'attendance' && (
          <div style={{ padding: 20 }}>
            <div className="card-title" style={{ marginBottom: 14 }}>{t('profile_last_trainings')} {Math.min(attendances.length, 14)} {tp('profile_last_trainings_suffix', Math.min(attendances.length, 14))}</div>
            {attendances.length === 0 && <div className="empty">{t('profile_no_attendance')}</div>}
            <div className="attendance-strip">
              {attendances.slice(0, 14).map((a, i) => {
                const kind = a.status === 'present' ? 'present' : a.status === 'absent' ? 'absent' : 'late';
                const label = kind === 'present' ? '✓' : kind === 'absent' ? '✗' : 'L';
                return (
                  <div key={i} title={a.status} className={'att-cell ' + kind}>{label}</div>
                );
              })}
            </div>
            <div className="legend" style={{ marginTop: 16 }}>
              <span style={{ color: 'var(--success)' }}><i style={{ background: 'var(--success)' }}/> {t('profile_present')} {presentCount}</span>
              <span style={{ color: 'var(--warning)' }}><i style={{ background: 'var(--warning)' }}/> {t('profile_late_chip')} {lateCount}</span>
              <span style={{ color: 'var(--danger)' }}><i style={{ background: 'var(--danger)' }}/> {t('profile_absent')} {absentCount}</span>
            </div>
          </div>
        )}

        {canSeeFinance && tab === 'contract' && (
          <div className="grid-2" style={{ padding: 20, gap: 18 }}>
            <div>
              <div className="card-title" style={{ marginBottom: 14 }}>{t('profile_current_contract')}</div>
              {!contract && !pendingContractDate && <div className="empty">{t('profile_contract_not_found')}</div>}
              {!contract && pendingContractDate && (
                <div className="alert info" style={{ marginBottom: 0 }}>
                  <I.Calendar size={16}/> <span>{t('profile_contract_pending').replace('{date}', fmtDate(pendingContractDate))}</span>
                </div>
              )}
              {contract && (
                <DetailGrid items={[
                  { label: t('contracts_number'), value: contract.contract_number },
                  { label: t('contracts_status'), value: contractStatusBadge(contract.status || 'ACTIVE', t) },
                  { label: t('contracts_start_date'), value: fmtDate(contract.start_date) },
                  { label: t('contracts_end_date'), value: fmtDate(contract.end_date) },
                  { label: t('contracts_monthly_fee'), value: `${fmt.format(contract.monthly_fee ?? contract.monthly_fee_amount ?? 0)} ${t('currency')}` },
                ]}/>
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                {contract && (
                  <button className="btn" disabled={pdfDownloading} onClick={async () => {
                    setPdfDownloading(true);
                    try {
                      const blob = await apiGetContractPdf(contract.id);
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `shartnoma-${contract.contract_number || contract.id}.pdf`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                    } catch (err) {
                      notify.error(`${t('err_pdf_download')}: ${err.message}`);
                    } finally {
                      setPdfDownloading(false);
                    }
                  }}>
                    <I.Download size={14}/> {pdfDownloading ? t('loading') : 'PDF ' + t('download')}
                  </button>
                )}
              </div>
            </div>
            <div>
              <div className="card-title" style={{ marginBottom: 14 }}>{t('profile_parent')}</div>
              <div className="detail-item" style={{ fontSize: 13.5 }}>
                {contract?.custom_fields?.customer ? (
                  <>
                    <div style={{ fontWeight: 600, marginBottom: 6 }}>{contract.custom_fields.customer.full_name || '—'}</div>
                    <div style={{ color: 'var(--muted)', marginBottom: 8 }}>{t('profile_upload_passport')}: {contract.custom_fields.customer.passport_number || '—'}</div>
                    <div style={{ color: 'var(--muted)' }}>{contract.custom_fields.customer.address || '—'}</div>
                  </>
                ) : <div className="empty">{t('not_found')}</div>}
              </div>
            </div>
          </div>
        )}

        {canSeeFinance && tab === 'transactions' && (
          <div style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
              <button className="btn soft sm" onClick={() => { setPct(emptyPreContract()); setShowPctModal(true); }}>
                <I.Plus size={14}/> {t('pct_add_btn')}
              </button>
            </div>
            {transactions.length === 0 && waived.length === 0 && <div className="empty">{t('profile_no_payments')}</div>}
            {(transactions.length > 0 || waived.length > 0) && (
              <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>{t('profile_tx_date_time')}</th><th>{t('profile_tx_source')}</th><th>{t('tx_months_col')}</th><th style={{ textAlign: 'right' }}>{t('profile_tx_amount')}</th><th>{t('profile_tx_status')}</th></tr>
                </thead>
                <tbody>
                  {[
                    ...transactions.slice(0, 10).map((tx) => ({ tx, at: String(tx.paid_at || '') })),
                    ...waived.map((w) => ({ w, at: String(w.created_at || `${w.year}-${String(w.month).padStart(2, '0')}-01`) })),
                  ].sort((a, b) => b.at.localeCompare(a.at)).map(({ tx, w }) => w ? (
                    <tr key={`w-${w.year}-${w.month}-${w.kind}`} className="waived-row" data-sl={w.kind === 'muted' ? 'neutral' : 'info'} data-testid="waived-row">
                      <td style={{ fontVariantNumeric: 'tabular-nums', fontSize: 12.5, color: 'var(--muted)' }}>{w.created_at ? fmtDateTime(w.created_at) : '—'}</td>
                      <td>
                        <span className="chip">{w.kind === 'muted' ? t('waived_row_muted') : t('waived_days_frozen').replace('{n}', String(w.frozen_days ?? 0))}</span>
                        <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 4 }}>
                          {w.reason || '—'}{w.created_by_name ? ' · ' + t('freeze_by').replace('{name}', w.created_by_name) : ''}
                        </div>
                      </td>
                      <td style={{ color: 'var(--muted)', fontSize: 12.5 }}>{monthLabel(Number(w.month) - 1)} {w.year}</td>
                      <td className="money" style={{ textAlign: 'right', color: 'var(--muted)' }}>
                        {w.kind === 'muted'
                          ? <>0 {t('currency')}</>
                          : <>{fmt.format(Math.round(Number(w.billed_fee) || 0))} / {fmt.format(Math.round(Number(w.full_fee) || 0))} {t('currency')}</>}
                      </td>
                      <td>
                        <Badge tone={w.kind === 'muted' ? 'neutral' : 'info'} icon={w.kind === 'muted' ? I.Pause : I.Snowflake}>
                          {w.kind === 'muted' ? t('mute_chip') : t('waived_kind_partial')}
                        </Badge>
                      </td>
                    </tr>
                  ) : (
                    <tr key={tx.id} data-sl={txTone(tx.status)}>
                      <td style={{ fontVariantNumeric: 'tabular-nums', fontSize: 12.5 }}>{fmtDateTime(tx.paid_at)}</td>
                      <td>
                        <span className="chip">{tx.source}</span>
                        {tx.payment_type === 'INITIAL' && <span className="chip warning" style={{ marginLeft: 6 }}>{t('tx_type_initial')}</span>}
                        {tx.payment_type === 'pre_contract_training' && <span className="chip warning" style={{ marginLeft: 6 }}>{t('tx_type_pre_contract')}</span>}
                      </td>
                      {tx.payment_type === 'pre_contract_training' ? (
                        // paid for a stretch of sessions, not for months
                        <td style={{ color: 'var(--muted)', fontSize: 12.5, lineHeight: 1.4 }}>
                          <div>{fmtDate(tx.period_start_date)} → {fmtDate(tx.period_end_date)}</div>
                          {Number(tx.training_session_count) > 0 && (
                            <div>
                              {tx.training_session_count} {tp('ps_sessions_sfx', Number(tx.training_session_count))}
                              {Number(tx.training_price_per_session) > 0 ? ` × ${fmt.format(tx.training_price_per_session)} ${t('currency')}` : ''}
                            </div>
                          )}
                        </td>
                      ) : (
                        <td style={{ color: 'var(--muted)', fontSize: 12.5 }}>{tx.payment_months?.map(m => monthLabel(Number(m) - 1) || m).join(', ') || '—'}</td>
                      )}
                      <td className="money" style={{ textAlign: 'right' }}>{fmt.format(tx.amount || 0)} {t('currency')}</td>
                      <td>
                        {txStatusBadge(tx.status, t)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}
          </div>
        )}

        {/* tab === 'gatelogs' && (
          <div style={{ padding: 20 }}>
            {gateLogs.length === 0 && <div className="empty">{t('profile_no_gate')}</div>}
            {gateLogs.slice(0, 30).map(log => (
              <div key={log.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                <div style={{ width: 36, height: 36, borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: log.allowed ? 'var(--success-soft)' : 'var(--accent-soft)',
                  color: log.allowed ? 'var(--success)' : 'var(--danger)' }}>
                  {log.allowed ? <I.Check size={15}/> : <I.X size={15}/>}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>{log.allowed ? t('profile_gate_entry') : t('profile_gate_exit')}</div>
                  {log.reason && <div style={{ fontSize: 12, color: 'var(--muted)' }}>{log.reason}</div>}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>
                  {log.gate_timestamp ? log.gate_timestamp.slice(0, 16).replace('T', ' ') : '—'}
                </div>
              </div>
            ))}
          </div>
        ) */}

        {tab === 'files' && (
          <div className="grid-3" style={{ padding: 20, gap: 14 }}>
            {[
              { name: t('file_photo_label'), urlKey: 'photo_url', icon: 'Camera', apiKey: 'photo', accept: 'image/*', uploadFn: apiUploadStudentPhoto },
              { name: t('file_passport_label'), urlKey: 'passport_url', icon: 'File', apiKey: 'passport', accept: 'image/*,.pdf', uploadFn: apiUploadStudentPassport },
              { name: t('file_extra_label'), urlKey: 'extra_file_url', icon: 'FileText', apiKey: 'extra_file', accept: '*', uploadFn: apiUploadStudentExtraFile },
            ].map((f) => {
              const Ic = I[f.icon];
              const url = s[f.urlKey];
              const uploading = uploadingFile === f.apiKey;
              return (
                <div key={f.apiKey} className={'file-tile sl' + (url ? ' has' : '')} data-sl={url ? 'success' : 'neutral'}>
                  <div className="head">
                    <div className="ic">
                      <Ic size={20}/>
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 750, fontSize: 13.5, marginBottom: 2 }}>{f.name}</div>
                      <div style={{ fontSize: 12, fontWeight: 600, color: url ? 'var(--success)' : 'var(--muted)' }}>{url ? t('file_available') : t('file_missing')}</div>
                    </div>
                    {url && (
                      <button className="icon-btn" disabled={downloadingFile === f.apiKey} title={t('download_btn')} aria-label={t('download_btn')}
                        onClick={async () => {
                          setDownloadingFile(f.apiKey);
                          try {
                            const { blob, filename } = await apiDownloadStudentFile(url);
                            const dlUrl = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = dlUrl;
                            a.download = filename || f.name;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                            URL.revokeObjectURL(dlUrl);
                          } catch (err) {
                            notify.error(err.message);
                          } finally {
                            setDownloadingFile(null);
                          }
                        }}>
                        {downloadingFile === f.apiKey ? <span style={{ fontSize: 10, fontWeight: 700 }}>...</span> : <I.Download size={15}/>}
                      </button>
                    )}
                  </div>
                  {canEdit && <label className="btn sm block" style={{ cursor: uploading ? 'not-allowed' : 'pointer', opacity: uploading ? 0.6 : 1 }}>
                    {uploading ? t('loading') : <><I.Upload size={13}/> {url ? t('reupload_btn') : t('upload_btn')}</>}
                    <input type="file" style={{ display: 'none' }} accept={f.accept} disabled={uploading} onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploadingFile(f.apiKey);
                      try {
                        const fd = new FormData();
                        fd.append(f.apiKey, file);
                        await f.uploadFn(studentId, fd);
                        const infoRes = await apiGetStudentFullInfo(studentId);
                        setInfo(infoRes?.data || null);
                      } catch (err) {
                        notify.error(err.message);
                      } finally {
                        setUploadingFile(null);
                        e.target.value = '';
                      }
                    }}/>
                  </label>}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showPctModal && (
        <Modal icon={I.HandCoins}
          onClose={() => { if (!pctSaving) setShowPctModal(false); }}
          title={t('pct_toggle')}
          subtitle={t('pct_hint')}
          footer={<>
            <button className="btn ghost" onClick={() => setShowPctModal(false)} disabled={pctSaving}>{t('cancel')}</button>
            <button className="btn primary" disabled={pctSaving} onClick={async () => {
              const bad = preContractError(pct);
              if (bad) { notify.error(t(bad)); return; }
              setPctSaving(true);
              try {
                await apiCreatePreContractTrainingPayment(studentId, preContractPayload(pct));
                notify.success(t('pct_added'));
                setShowPctModal(false);
                const res = await apiGetStudentTransactions(studentId);
                setTransactions(res?.data || []);
              } catch (e) {
                notify.error(e.message);
              } finally { setPctSaving(false); }
            }}>
              <I.Check size={14}/> {pctSaving ? t('saving') : t('save')}
            </button>
          </>}
        >
          <div className="grid-2" style={{ gap: 14 }}>
            <PreContractTrainingFields hideToggle value={pct} onChange={setPct}/>
          </div>
        </Modal>
      )}

      {showFreeze && (
        <FreezeModal studentId={studentId} studentName={name} onClose={() => setShowFreeze(false)}
          onDone={(msg) => { setShowFreeze(false); toast(msg); setReloadKey((k) => k + 1); }} />
      )}
      {showHardDeleteModal && info && (
        <Modal icon={I.Trash} tone="danger" size="sm"
          onClose={() => { if (!hardDeleting) setShowHardDeleteModal(false); }}
          title={t('student_full_delete_confirm_title')}
          footer={<>
            <button className="btn ghost" onClick={() => setShowHardDeleteModal(false)} disabled={hardDeleting}>{t('cancel')}</button>
            <button className="btn danger" onClick={async () => {
              setHardDeleting(true);
              try {
                await apiHardDeleteStudent(studentId);
                setShowHardDeleteModal(false);
                onBack?.();
              } catch (e) {
                notify.error(e.message);
              } finally {
                setHardDeleting(false);
              }
            }} disabled={hardDeleting}>{hardDeleting ? t('deleting') : t('student_full_delete')}</button>
          </>}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <div style={{ width: 40, height: 40, borderRadius: 'var(--radius-sm)', background: 'var(--danger-soft)', color: 'var(--danger)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><I.Trash2 size={20}/></div>
            <div style={{ color: 'var(--text-2)', fontSize: 13.5, lineHeight: 1.55 }}>
              {t('student_full_delete_confirm_desc')}
            </div>
          </div>
        </Modal>
      )}

      {showEditModal && info && (
        <Modal icon={I.Edit}
          onClose={() => { if (!editLoading) setShowEditModal(false); }}
          size="lg"
          title={`${t('edit')} — ${t('students_title')}`}
          footer={<>
            <button className="btn ghost" onClick={() => setShowEditModal(false)} disabled={editLoading}>{t('cancel')}</button>
            <button className="btn primary" onClick={async () => {
                setEditError('');
                if (!editForm.first_name || !editForm.last_name || !editForm.date_of_birth || !editForm.pnfl) {
                  setEditError(t('required_student_fields'));
                  return;
                }
                setEditLoading(true);
                try {
                  const fd = new FormData();
                  ['first_name', 'last_name', 'date_of_birth', 'height', 'weight', 'pnfl', 'phone', 'ampula', 'millati', 'address', 'status'].forEach(k => {
                    if (editForm[k]) fd.append(k, editForm[k]);
                  });
                  // parent_phone is optional: always send it (even empty) so it can be set or cleared
                  fd.append('parent_phone', editForm.parent_phone || '');
                  await apiUpdateStudent(studentId, fd);
                  if (editForm.group_id && String(editForm.group_id) !== String(info?.group?.id || '')) {
                    await apiChangeStudentGroup(studentId, editForm.group_id);
                  }
                  setShowEditModal(false);
                  setLoading(true);
                  const infoRes = await apiGetStudentFullInfo(studentId);
                  setInfo(infoRes?.data || null);
                  setEditForm({
                    first_name: infoRes.data.student.first_name,
                    last_name: infoRes.data.student.last_name,
                    date_of_birth: infoRes.data.student.date_of_birth,
                    height: infoRes.data.student.height,
                    weight: infoRes.data.student.weight,
                    pnfl: infoRes.data.student.pnfl,
                    phone: infoRes.data.student.phone,
                    parent_phone: infoRes.data.student.parent_phone || '',
                    ampula: infoRes.data.student.ampula,
                    millati: infoRes.data.student.millati,
                    address: infoRes.data.student.address,
                    group_id: infoRes.data.group?.id ? String(infoRes.data.group.id) : '',
                    status: infoRes.data.student.status || 'active',
                  });
                  setLoading(false);
                } catch (e) {
                  setEditError(e.message);
                } finally {
                  setEditLoading(false);
                }
              }} disabled={editLoading}>{editLoading ? t('saving') : t('save')}</button>
          </>}>
          {editError && <div className="alert danger" style={{ marginBottom: 14 }}>{editError}</div>}
          <div className="form-row">
            {[
              [t('student_new_first_name'), 'first_name'],
              [t('student_new_last_name'), 'last_name'],
              [t('profile_dob'), 'date_of_birth'],
              [t('field_height'), 'height'],
              [t('field_weight'), 'weight'],
              [t('profile_pnfl'), 'pnfl'],
              [t('profile_phone'), 'phone'],
              [t('profile_parent_phone'), 'parent_phone'],
              [t('profile_address'), 'address'],
            ].map(([label, field]) => (
              <div key={field} className="field">
                <label>{label}</label>
                {field === 'date_of_birth' ? (
                  <DateInput value={editForm.date_of_birth || ''} onChange={v => setEditForm(p => ({ ...p, date_of_birth: v }))}/>
                ) : (
                  <input
                    type={field === 'height' || field === 'weight' ? 'number' : 'text'}
                    value={editForm[field] || ''}
                    onChange={(e) => setEditForm(p => ({ ...p, [field]: e.target.value }))}
                    disabled={editLoading}
                  />
                )}
              </div>
            ))}
            <div className="field">
              <label>{t('profile_blood')}</label>
              <SearchableSelect
                value={editForm.ampula || 'O(+)'}
                onChange={v => setEditForm(p => ({ ...p, ampula: v }))}
                options={['O(+)', 'O(-)', 'A(+)', 'A(-)', 'B(+)', 'B(-)', 'AB(+)', 'AB(-)'].map(v => ({ value: v, label: v }))}
                style={{ width: '100%' }}
              />
            </div>
            <div className="field">
              <label>{t('field_nationality')}</label>
              <SearchableSelect
                value={editForm.millati || ''}
                onChange={v => setEditForm(p => ({ ...p, millati: v }))}
                options={nationalityOptions(lang, editForm.millati)}
                style={{ width: '100%' }}
              />
            </div>
            <div className="field">
              <label>{t('field_group')}</label>
              <SearchableGroupSelect
                value={editForm.group_id || ''}
                onChange={v => setEditForm(p => ({ ...p, group_id: v }))}
                groups={groups}
                placeholder={t('students_all_groups')}
                style={{ width: '100%' }}
                direction="up"
              />
            </div>
            <div className="field">
              <label>{t('students_all_statuses')}</label>
              <SearchableSelect
                value={editForm.status || 'active'}
                onChange={v => setEditForm(p => ({ ...p, status: v }))}
                options={[
                  { value: 'active', label: t('status_active') },
                  { value: 'inactive', label: t('status_inactive') },
                  // archiving is a contract-level action, so it is not offered here;
                  // an already archived student still sees their own status
                  ...(editForm.status === 'archived' ? [{ value: 'archived', label: t('status_archived') }] : []),
                ]}
                style={{ width: '100%' }}
                direction="up"
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

