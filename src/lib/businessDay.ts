import type { ShiftRecord } from '@/types/pos';

export function businessDate(timestamp: number) {
  return new Date(timestamp).toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' });
}

export function hasTodayShift(shifts: ShiftRecord[] | undefined, now = Date.now()) {
  return Boolean(shifts?.some((shift) => !shift.endedAt && businessDate(shift.startedAt) === businessDate(now)));
}
