// @ts-nocheck
import React from 'react';
import { useT } from '@/shared/i18n/lang';
import { SearchableSelect } from '@/shared/ui/controls';
import { Pager } from '@/shared/ui/pager';
import { Modal } from '@/shared/ui/modal';
import { Icon } from '@/shared/ui/icons';
import { fmt, fmtDateTime } from '@/shared/lib/format';
import { apiGetSmsLog } from '@/shared/api/notifications';

const PAGE = 20;

/**
 * Who got which SMS (GET /notifications/sms/log), newest first. Opened from
 * the button at the top of the SMS page, so the page itself stays short.
 */
export function SmsLogModal({ open, onClose, version }) {
  const { t } = useT();
  if (!open) return null;
  return (
    <Modal open onClose={onClose} icon={Icon.ListChecks} title={t('sms_log_title')} size="xl">
      <SmsLogBody version={version}/>
    </Modal>
  );
}

function SmsLogBody({ version }) {
  const { t } = useT();
  const [kind, setKind] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [data, setData] = React.useState(null);
  const [missing, setMissing] = React.useState(false);

  React.useEffect(() => { setPage(1); }, [kind, status, version]);

  React.useEffect(() => {
    let alive = true;
    apiGetSmsLog({ limit: PAGE, offset: (page - 1) * PAGE, kind, status })
      .then(r => alive && setData(r?.data || { total: 0, items: [] }))
      .catch(e => { if (!alive) return; setData({ total: 0, items: [] }); if (e?.status === 404) setMissing(true); });
    return () => { alive = false; };
  }, [kind, status, page, version]);

  if (missing) return <div className="chart-empty">{t('sms_unavailable')}</div>;
  const items = data?.items || [];
  const total = data?.total || 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const who = (by) => !by ? '—' : by === 'scheduler' ? t('sms_log_auto') : by.replace(/^admin:/, '');

  return (
    <div className="sms-log">
      <div className="sms-log-bar">
        <div className="ch-sub">{t('sms_log_sub').replace('{n}', total)}</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <SearchableSelect value={kind} onChange={setKind} options={[
            { value: '', label: t('sms_log_all_kinds') },
            { value: 'manual', label: t('sms_kind_manual') },
            { value: 'debt', label: t('sms_kind_debt') },
            { value: 'greeting', label: t('sms_kind_greeting') },
          ]}/>
          <SearchableSelect value={status} onChange={setStatus} options={[
            { value: '', label: t('sms_log_all_status') },
            { value: 'sent', label: t('sms_st_sent') },
            { value: 'failed', label: t('sms_st_failed') },
          ]}/>
        </div>
      </div>

      {data === null ? (
        <div className="empty loading" style={{ padding: 30 }}>{t('loading')}</div>
      ) : items.length === 0 ? (
        <div className="chart-empty">{t('sms_log_empty')}</div>
      ) : (
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>{t('sms_log_col_time')}</th>
                <th>{t('sms_log_col_to')}</th>
                <th>{t('sms_col_message')}</th>
                <th>{t('sms_log_col_status')}</th>
                <th style={{ textAlign: 'right' }}>{t('sms_log_col_balance')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map(it => {
                const ok = it.status === 'sent';
                return (
                  <tr key={it.id} className="static" data-sl={ok ? 'success' : 'danger'}>
                    <td>
                      <div className="sms-cell">
                        <span>{fmtDateTime(it.created_at)}</span>
                        <small>{t('sms_kind_' + it.kind) || it.kind} · {who(it.triggered_by)}</small>
                      </div>
                    </td>
                    <td>
                      <div className="sms-cell">
                        <span>{it.recipient_name || '—'}</span>
                        <small>+{it.phone}</small>
                      </div>
                    </td>
                    <td>
                      <div className="sms-cell sms-msg">
                        {it.language && <span className="chip">{t('sms_lang_' + it.language)}</span>}
                        <small>{it.message}</small>
                      </div>
                    </td>
                    <td>
                      <div className="sms-cell">
                        <span className={'sms-st ' + (ok ? 'ok' : 'bad')}>{ok ? t('sms_st_sent') : t('sms_st_failed')}</span>
                        {it.error && <small className="sms-err">{it.error}</small>}
                      </div>
                    </td>
                    <td style={{ textAlign: 'right' }} className="money">
                      {it.balance_after == null ? '—' : fmt.format(Math.round(Number(it.balance_after)))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && <Pager page={page} totalPages={pages} onPage={setPage} total={total} pageSize={PAGE}/>}
    </div>
  );
}
