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
  apiChangeStudentGroup, apiGetContracts, apiGetStudent,
} from '@/shared/api';
import { SearchableGroupSelect, SearchableSelect } from '@/shared/ui/controls';
import { Pager, menuPosition } from '@/shared/ui/pager';
import { useT } from '@/shared/i18n/lang';
import { PageIcon } from '@/shared/ui/page-head';
import { studentStatusBadge, studentTone } from '@/shared/ui/status';
import { confirmDialog, notify } from '@/shared/ui/dialogs';
import { avatarColor } from '@/shared/lib/avatar';
import { fmtDate } from '@/shared/lib/format';
import { calcAge, fullName, normalizeStatus } from './lib';
import { StudentsTabs } from './students-tabs';

// Filters survive navigating into a student profile and back (the list
// unmounts on route change, so plain state would reset them).
const FILTERS_KEY = 'alpha_students_filters';
function loadSavedFilters() {
  try { return JSON.parse(sessionStorage.getItem(FILTERS_KEY)) || {}; } catch { return {}; }
}

import { FreezeBadge } from './freeze';
import { useFreezeSupportQuery } from '@/shared/lib/freeze';

export function StudentsList({ onOpen, onNew, onToast, onTab }) {
  const freezeQ = useFreezeSupportQuery();
  const freezeOn = Boolean(freezeQ.data);
  const I = Icon;
  const { t, tp } = useT();
  const [students, setStudents] = React.useState([]);
  const [groups, setGroups] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [q, setQ] = React.useState(() => loadSavedFilters().q || '');
  const [status, setStatus] = React.useState(() => loadSavedFilters().status || 'all');
  // a saved "Muzlatilgan" filter on a backend without freezes falls back to all statuses
  React.useEffect(() => { if (freezeQ.isFetched && !freezeQ.data && status === 'frozen') setStatus('all'); }, [freezeQ.isFetched, freezeQ.data, status]);
  const [groupId, setGroupId] = React.useState(() => loadSavedFilters().groupId || '');
  const [selected, setSelected] = React.useState([]);
  const [page, setPage] = React.useState(() => loadSavedFilters().page || 1);

  React.useEffect(() => {
    try { sessionStorage.setItem(FILTERS_KEY, JSON.stringify({ q, status, groupId, page })); } catch { /* private mode */ }
  }, [q, status, groupId, page]);
  const [totalPages, setTotalPages] = React.useState(1);
  const [totalCount, setTotalCount] = React.useState(0);
  const [bulkDeleting, setBulkDeleting] = React.useState(false);
  const [openMenuStudentId, setOpenMenuStudentId] = React.useState(null);
  const [menuPos, setMenuPos] = React.useState({ x: 0, y: 0 });
  // student_id -> contract_number. Source of truth for the row label + contract-number search.
  const [contractByStudent, setContractByStudent] = React.useState({});
  // Full roster for local search (phone / PNFL / address); the server only searches names.
  const rosterRef = React.useRef(null);
  async function roster() {
    if (rosterRef.current) return rosterRef.current;
    try {
      const res = await apiGetStudents({ page_size: 500, include_archived: true });
      rosterRef.current = res?.data || [];
    } catch { rosterRef.current = []; }
    return rosterRef.current;
  }
  const digits = (v) => String(v || '').replace(/\D/g, '');
  const PAGE_SIZE = 10;
  const loadedOnce = React.useRef(false);

  async function loadStudents(overrides = {}) {
    setLoading(true);
    try {
      const params = { page, page_size: PAGE_SIZE };
      if (q) params.search = q;
      // without a status the API returns only ACTIVE students; frozen students are active ones with a freeze
      if (status === 'frozen') params.frozen = true;
      else if (status !== 'all') params.status = status;
      else params.include_archived = true;
      if (groupId) params.group_id = groupId;
      Object.assign(params, overrides);
      const res = await apiGetStudents(params);
      let data = res?.data || [];
      let totalPages = res?.meta?.total_pages || 1;
      let totalCount = res?.meta?.total || 0;

      // The server search only covers names. On page 1 the query is also matched
      // locally against phone, PNFL, address and contract number, and any
      // students the server missed are merged in (respecting the status/group filters).
      const effPage = overrides.page ?? page;
      const query = String(overrides.search ?? q ?? '').trim().toLowerCase();
      const qDigits = digits(query);
      if (query && effPage === 1) {
        const have = new Set(data.map(s => s.id));
        const effStatus = overrides.status ?? status;
        const effGroup = overrides.group_id ?? groupId;
        const extra = (await roster()).filter((s) => {
          if (have.has(s.id)) return false;
          if (effStatus === 'frozen') { if (!s.is_frozen) return false; }
          else if (effStatus !== 'all' && String(s.status || '').toLowerCase() !== String(effStatus).toLowerCase()) return false;
          if (effGroup && String(s.group_id) !== String(effGroup)) return false;
          const byDigits = qDigits.length >= 4 && (digits(s.phone).includes(qDigits) || digits(s.pnfl).includes(qDigits));
          const byText = [s.pnfl, s.address, contractByStudent[s.id]].some(v => String(v || '').toLowerCase().includes(query));
          return byDigits || byText;
        }).slice(0, 50);
        if (extra.length) {
          data = [...extra, ...data];
          totalCount = totalCount + extra.length;
        }
      }

      setStudents(data);
      setTotalPages(totalPages);
      setTotalCount(totalCount);
    } catch {} finally {
      setLoading(false);
    }
  }

  React.useEffect(() => {
    apiGetGroupsForSelect().then(res => setGroups(res?.data || [])).catch(() => {});
  }, []);

  // Pull every contract once and index by student. A student may have several
  // contracts (renewals) — keep the newest (highest id) as the current one.
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const newest = {}; // student_id -> { number, id }
      try {
        let p = 1, totalPages = 1;
        do {
          const res = await apiGetContracts({ page: p, page_size: 200 });
          (res?.data || []).forEach(c => {
            const sid = c.student_id;
            if (sid == null || !c.contract_number) return;
            const prev = newest[sid];
            if (!prev || Number(c.id) > Number(prev.id)) newest[sid] = { number: c.contract_number, id: c.id };
          });
          totalPages = res?.meta?.total_pages || 1;
          p++;
        } while (p <= totalPages && p <= 40);
      } catch { /* leave map empty; rows fall back to #id */ }
      if (cancelled) return;
      const map = {};
      Object.entries(newest).forEach(([sid, v]) => { map[sid] = v.number; });
      setContractByStudent(map);
    })();
    return () => { cancelled = true; };
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => { setPage(1); loadStudents({ page: 1 }); }, q ? 400 : 0);
    return () => clearTimeout(timer);
  }, [q, status, groupId]);

  React.useEffect(() => { loadStudents(); }, [page]);

  React.useEffect(() => {
    const closeMenu = () => setOpenMenuStudentId(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  const groupMap = React.useMemo(() => {
    const m = {};
    groups.forEach(g => { m[g.id] = g.name; });
    return m;
  }, [groups]);

  const isDeletedStatusFilter = normalizeStatus(status) === 'deleted';
  const allSelected = students.length > 0 && students.every(s => selected.includes(s.id));

  async function handleDeleteStudent(id) {
    if (!await confirmDialog(t('confirm_delete_student'))) return;
    try {
      await apiDeleteStudent(id);
      setSelected(prev => prev.filter(x => x !== id));
      setOpenMenuStudentId(null);
      onToast?.(t('toast_student_deleted'));
      loadStudents();
    } catch (e) {
      onToast?.(e.message, 'error');
    }
  }

  async function handleBulkDelete() {
    if (selected.length === 0) return;
    if (!await confirmDialog(tp('confirm_delete_students', selected.length))) return;
    setBulkDeleting(true);
    try {
      await apiDeleteStudentsBulk(selected);
      setSelected([]);
      onToast?.(tp('toast_students_deleted', selected.length));
      loadStudents();
    } catch (e) {
      onToast?.(e.message, 'error');
    } finally {
      setBulkDeleting(false);
    }
  }

  async function handleExport() {
    try {
      const blob = await apiDownloadStudentsComprehensiveExport();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `students-export-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      onToast?.(e.message, 'error');
    }
  }

  // Full-page loader only for the very first fetch; later filter changes keep
  // the toolbar mounted and dim the table instead.
  if (loading && !loadedOnce.current) return <div className="empty loading" style={{ padding: 64 }}>{t('loading')}</div>;
  if (!loading) loadedOnce.current = true;

  return (
    <div>
      <div className="page-head">
        <PageIcon icon={I.Student}/>
        <div>
          <h1 className="page-title">{t('students_title')}</h1>
          <div className="page-sub">
            {t('students_sub')} · {(q || status !== 'all' || groupId)
              ? tp('students_filtered_count', totalCount)
              : t('students_total_count').replace('{n}', String(totalCount))}
          </div>
        </div>
        <div className="page-actions">
          {selected.length > 0 && !isDeletedStatusFilter && (
            <button className="btn danger" onClick={handleBulkDelete} disabled={bulkDeleting}>
              <I.Trash2 size={14}/> {bulkDeleting ? t('deleting') : `${t('delete')} (${selected.length})`}
            </button>
          )}
          <button className="btn" onClick={handleExport}><I.Download size={15}/> {t('students_excel_export')}</button>
          <button className="btn primary" onClick={onNew}><I.UserPlus size={15}/> {t('students_new')}</button>
        </div>
      </div>

      <StudentsTabs active="students" onChange={onTab}/>

      <div className={"table-wrap" + (loading ? " is-loading" : "")}>
        <div className="seg" style={{ marginBottom: 12 }} role="tablist">
          {[
            { value: 'all', label: t('students_all_statuses'), icon: I.Stack },
            { value: 'active', label: t('status_active'), icon: I.CheckCircle },
            { value: 'inactive', label: t('status_inactive'), icon: I.Pause },
            ...(freezeOn ? [{ value: 'frozen', label: t('freeze_filter'), icon: I.Snowflake }] : []),
            { value: 'DELETED', label: t('status_deleted'), icon: I.Prohibit },
          ].map(opt => (
            <button key={opt.value} type="button" role="tab" aria-selected={status === opt.value}
              className={status === opt.value ? 'active' : ''}
              onClick={() => { setStatus(opt.value); setPage(1); }}>
              <opt.icon size={16} weight={status === opt.value ? 'fill' : 'duotone'}/> {opt.label}
            </button>
          ))}
        </div>
        <div className="table-toolbar">
          <div className="search">
            <span className="icon-l"><I.Search size={15}/></span>
            <input value={q} onChange={e => setQ(e.target.value)} placeholder={t('students_search')}/>
          </div>
          <SearchableGroupSelect value={groupId} onChange={v => { setGroupId(v === 'all' ? '' : v); setPage(1); }} groups={groups} placeholder={t('students_all_groups')} />
          <div className="toolbar-meta">
            {selected.length > 0 && <span className="chip solid">{selected.length} {t('students_selected')}</span>}
            <span>{totalCount} {tp('students_results', totalCount)}</span>
          </div>
        </div>
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 36, paddingRight: 0 }}>
                  <input type="checkbox" checked={allSelected} onChange={e => setSelected(e.target.checked ? students.map(s => s.id) : [])}/>
                </th>
                <th>{t('students_col_name')}</th>
                <th>{t('students_col_group')}</th>
                <th>{t('students_col_birth')}</th>
                <th>{t('students_col_phone')}</th>
                <th>{t('students_col_status')}</th>
                <th style={{ width: 40 }}></th>
              </tr>
            </thead>
            <tbody>
              {students.length === 0 && !loading && (
                <tr className="static"><td colSpan={7} className="empty-cell">{t('students_not_found')}</td></tr>
              )}
              {students.map(s => {
                const name = fullName(s);
                const age = calcAge(s.date_of_birth);
                const grpName = groupMap[s.group_id] || '—';
                const contractNo = contractByStudent[s.id] || s.contract_number || '';
                return (
                  <tr key={s.id} data-sl={studentTone(s.status)} className={selected.includes(s.id) ? 'selected' : undefined} onClick={() => onOpen(s.id)}>
                    <td onClick={e => e.stopPropagation()}>
                      <input type="checkbox" checked={selected.includes(s.id)} onChange={e => setSelected(e.target.checked ? [...selected, s.id] : selected.filter(x => x !== s.id))}/>
                    </td>
                    <td>
                      <div className="row-name">
                        <div className="avatar sm" style={{ background: avatarColor(s.id) }}>{s.first_name?.[0]}{s.last_name?.[0]}</div>
                        <div className="meta">
                          <span className="name">{name}</span>
                          <span className="sub">{contractNo || '#' + String(s.id).padStart(4, '0')} · {age} {tp('students_years', age)}</span>
                        </div>
                      </div>
                    </td>
                    <td><span className="chip navy">{grpName}</span></td>
                    <td style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-2)' }}>{fmtDate(s.date_of_birth)}</td>
                    <td style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-2)' }}>{s.phone || '—'}</td>
                    <td>
                      <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
                        {studentStatusBadge(s.status, t)}
                        {freezeOn && <FreezeBadge student={s} t={t} />}
                      </span>
                    </td>
                    <td onClick={e => e.stopPropagation()} style={{ position: 'relative' }}>
                      <button className="icon-btn plain" aria-label={t('actions')} onClick={(e) => {
                        e.stopPropagation();
                        if (openMenuStudentId === s.id) {
                          setOpenMenuStudentId(null);
                        } else {
                          setMenuPos(menuPosition(e.currentTarget, 2));
                          setOpenMenuStudentId(s.id);
                        }
                      }}><I.More size={16}/></button>
                      {openMenuStudentId === s.id && (
                        <div className="menu" style={{ position: 'fixed', top: menuPos.y, left: menuPos.x }} onClick={e => e.stopPropagation()}>
                          <button className="menu-item" onClick={() => { onOpen(s.id); setOpenMenuStudentId(null); }}>
                            <I.Eye size={14} /> {t('open')}
                          </button>
                          <button className="menu-item danger" onClick={() => handleDeleteStudent(s.id)}>
                            <I.Trash2 size={14} /> {t('delete')}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager page={page} totalPages={totalPages} onPage={setPage} total={totalCount} pageSize={PAGE_SIZE}/>
      </div>

    </div>
  );
}

