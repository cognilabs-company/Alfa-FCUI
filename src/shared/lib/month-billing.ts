// @ts-nocheck
/*
 * Who is billed in a month, and for how much. GET /reports/fee-distribution counts every contract of
 * the month, also the students whose month was closed ("Oyni yopish") or partly frozen, while the
 * Moliya figure (monthly-ledger) leaves that money out — "300 000 × 134" next to 40.7 mln. The closed
 * months come from GET /reports/waived-months, so taking them out makes count × fee = Moliya.
 */
import { apiGetFeeDistribution, apiGetWaivedMonths } from '@/shared/api';

const num = (v) => Number(v) || 0;

/** take one student off the row of their fee; false when there is no such row */
function dropOne(rows, fee) {
  const r = rows.find((x) => num(x.fee) === num(fee) && num(x.student_count) > 0);
  if (!r) return false;
  r.student_count = num(r.student_count) - 1;
  r.subtotal = num(r.subtotal) - num(fee);
  return true;
}
const filled = (rows) => rows.filter((r) => num(r.student_count) > 0);

/**
 * fee-distribution minus the month's waived money.
 *  students — billed students (closed ones are not counted); byFee / byGroup add up to `total` + `adjust`
 *  closed   — waived-months items of fully closed students
 *  adjust   — waived money no "fee × count" row can show (part-frozen months), ≥ 0
 */
export function billedMonth(dist, waived = []) {
  const byFee = (dist?.by_fee || []).map((r) => ({ ...r }));
  const byGroup = (dist?.by_group || []).map((g) => ({ ...g, fees: (g.fees || []).map((f) => ({ ...f })) }));
  const closed = waived.filter((w) => w.kind === 'muted');
  let adjust = waived.filter((w) => w.kind !== 'muted').reduce((s, w) => s + num(w.waived_amount), 0);
  let students = num(dist?.summary?.active_students);
  let waivedTotal = adjust;
  closed.forEach((w) => {
    waivedTotal += num(w.waived_amount);
    if (!dropOne(byFee, w.full_fee)) { adjust += num(w.waived_amount); return; }
    students -= 1;
    const g = byGroup.find((x) => x.group_id === w.group_id);
    if (g && dropOne(g.fees, w.full_fee)) { g.student_count = num(g.student_count) - 1; g.total = num(g.total) - num(w.full_fee); }
  });
  const left = filled(byFee);
  return {
    students, closed, adjust,
    total: num(dist?.summary?.total_mrr) - waivedTotal,
    byFee: left,
    byGroup: byGroup.map((g) => ({ ...g, fees: filled(g.fees) })).filter((g) => num(g.student_count) > 0),
    distinctFees: left.length,
  };
}

/** billedMonth of a calendar month; a server without waived-months gives the plain distribution */
export async function loadBilledMonth(year, month) {
  const mm = String(month).padStart(2, '0');
  const lastDay = String(new Date(year, month, 0).getDate()).padStart(2, '0');
  const [dist, waived] = await Promise.all([
    apiGetFeeDistribution({ year, month }),
    apiGetWaivedMonths({ date_from: `${year}-${mm}-01`, date_to: `${year}-${mm}-${lastDay}` }).catch(() => null),
  ]);
  const items = (waived?.data?.items || []).filter((w) => num(w.year) === year && num(w.month) === month);
  return billedMonth(dist?.data, items);
}
