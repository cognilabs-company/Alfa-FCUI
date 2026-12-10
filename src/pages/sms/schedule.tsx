// @ts-nocheck
import React from 'react';
import { Modal } from '@/shared/ui/modal';
import { Icon } from '@/shared/ui/icons';
import { useT } from '@/shared/i18n/lang';
import { notify } from '@/shared/ui/dialogs';
import { apiGetSmsSchedule } from '@/shared/api/notifications';

const RU_MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const pad = n => String(n).padStart(2, '0');

/** The SMS plan (GET /notifications/sms/schedule); null while loading, false if the server lacks it. */
export function useSmsSchedule() {
  const [data, setData] = React.useState(null);
  React.useEffect(() => {
    let alive = true;
    apiGetSmsSchedule()
      .then(r => alive && setData(r?.data || false))
      .catch(e => { if (!alive) return; setData(false); if (e?.status !== 404) notify.error(e.message); });
    return () => { alive = false; };
  }, []);
  return data;
}

/** "15-dekabr 2026, 11:00" from the API in Uzbek; built from the ISO time in Russian. */
export function nextRunLabel(it, lang) {
  if (lang !== 'ru' || !it?.next_run) return it?.next_run_uz || '';
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(it.next_run);
  if (!m) return it.next_run_uz || '';
  return `${+m[3]} ${RU_MONTHS[+m[2] - 1]} ${m[1]}, ${m[4]}:${m[5]}`;
}

function whenLabel(it, lang, t) {
  if (lang !== 'ru') return it.when_uz;
  const time = `${pad(it.hour ?? 0)}:00`;
  if (it.category === 'debt') return t('sms_sched_monthly').replace('{d}', it.day).replace('{time}', time);
  if (it.month) return `${it.day} ${RU_MONTHS[it.month - 1]}, ${time}`;
  return it.when_uz;
}

/** Earliest upcoming run of one category ('debt' | 'greeting'). */
export function nextOf(schedule, category) {
  const list = (schedule?.items || []).filter(it => it.category === category && it.next_run);
  return list.sort((a, b) => a.next_run.localeCompare(b.next_run))[0] || null;
}

/**
 * When each automatic SMS goes out and with which text. `flags` are the live
 * switch states from the page, so turning one on/off shows here at once.
 */
export function SmsScheduleModal({ open, onClose, schedule, flags }) {
  const { t, lang } = useT();
  const [openKey, setOpenKey] = React.useState('');
  if (!open) return null;
  const all = schedule?.items || [];
  // Debt reminders in calendar order (3 → 15 → 25), holidays soonest first:
  // one list sorted by next run put "3rd of the month" after New Year.
  const groups = [
    ['debt', 'sms_auto_debt', all.filter(it => it.category === 'debt').sort((a, b) => (a.day ?? 0) - (b.day ?? 0))],
    ['greeting', 'sms_auto_greet', all.filter(it => it.category === 'greeting').sort((a, b) => String(a.next_run).localeCompare(String(b.next_run)))],
  ].filter(([, , list]) => list.length);
  const on = it => !!flags?.[it.category === 'debt' ? 'auto_debt_enabled' : 'auto_greetings_enabled'];

  return (
    <Modal open onClose={onClose} icon={Icon.Calendar} title={t('sms_sched_title')} subtitle={t('sms_sched_sub')} size="xl">
      {!schedule ? (
        <div className="chart-empty">{schedule === null ? t('loading') : t('sms_unavailable')}</div>
      ) : (
        <>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('sms_sched_col_what')}</th>
                  <th>{t('sms_sched_col_when')}</th>
                  <th>{t('sms_sched_col_next')}</th>
                  <th>{t('sms_log_col_status')}</th>
                  <th>{t('sms_col_message')}</th>
                </tr>
              </thead>
              {groups.map(([cat, label, list]) => (
              <tbody key={cat}>
                <tr className="static sms-sched-group">
                  <td colSpan={5}>{t(label)} · {flags?.[cat === 'debt' ? 'auto_debt_enabled' : 'auto_greetings_enabled'] ? t('sms_on') : t('sms_off')}</td>
                </tr>
                {list.map(it => {
                  const id = it.category + ':' + it.key;
                  const expanded = openKey === id;
                  const active = on(it);
                  return (
                    <tr key={id} className="static" data-sl={active ? 'success' : undefined}>
                      <td>
                        <div className="sms-cell">
                          <span>{t('sms_sched_key_' + it.key) || it.title_uz}</span>
                          <small>{t(it.category === 'debt' ? 'sms_kind_debt' : 'sms_kind_greeting')}</small>
                        </div>
                      </td>
                      <td>{whenLabel(it, lang, t)}</td>
                      <td><b>{nextRunLabel(it, lang)}</b></td>
                      <td><span className={'sms-st ' + (active ? 'ok' : 'off')}>{active ? t('sms_on') : t('sms_off')}</span></td>
                      <td className="sms-msg">
                        <button type="button" className="sms-sched-text" aria-expanded={expanded}
                          onClick={() => setOpenKey(expanded ? '' : id)}>
                          <span className="chip">{t('sms_lang_uz')} · {t('sms_sched_parts').replace('{n}', it.parts_uz ?? 1)}</span>
                          <span className={expanded ? '' : 'clamp'}>{it.text_uz}</span>
                          {expanded && it.text_kk && (
                            <>
                              <span className="chip">{t('sms_lang_kk')} · {t('sms_sched_parts').replace('{n}', it.parts_kk ?? 1)}</span>
                              <span>{it.text_kk}</span>
                            </>
                          )}
                          {!expanded && it.text_kk && <small>{t('sms_sched_show_kk')}</small>}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              ))}
            </table>
          </div>
          {schedule.note_uz && lang !== 'ru' && <div className="sms-sched-note"><Icon.Info size={14}/> {schedule.note_uz}</div>}
          {lang === 'ru' && <div className="sms-sched-note"><Icon.Info size={14}/> {t('sms_sched_note')}</div>}
        </>
      )}
    </Modal>
  );
}
