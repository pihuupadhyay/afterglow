'use strict';

const StillroomCalendar = (() => {
  const MIN = '1900-01-01', MAX = '2099-12-31';
  const stamp = (year, month, day) => new Date(Date.UTC(year, month - 1, day));
  const dateKey = date => date.toISOString().slice(0, 10);
  const keys = date => date.split('-').map(Number);
  const clamp = day => day < MIN ? MIN : day > MAX ? MAX : day;
  const shiftDay = (date, change) => {
    const [year, month, day] = keys(date);
    return clamp(dateKey(stamp(year, month, day + change)));
  };
  const weekday = date => (stamp(...keys(date)).getUTCDay() + 6) % 7;
  function shiftMonth(date, change) {
    const [year, month, day] = keys(date);
    const first = stamp(year, month + change, 1);
    const last = stamp(first.getUTCFullYear(), first.getUTCMonth() + 2, 0).getUTCDate();
    return clamp(dateKey(stamp(first.getUTCFullYear(), first.getUTCMonth() + 1, Math.min(day, last))));
  }
  function monthGrid(date) {
    const [year, month] = keys(date);
    const offset = weekday(`${date.slice(0, 7)}-01`);
    const count = stamp(year, month + 1, 0).getUTCDate();
    return Array.from({ length: Math.ceil((count + offset) / 7) * 7 }, (_, i) => {
      const day = i - offset + 1;
      return day > 0 && day <= count ? dateKey(stamp(year, month, day)) : null;
    });
  }
  function indexDays(entries) {
    const days = new Map();
    for (const entry of entries) {
      if (!days.has(entry.date)) days.set(entry.date, []);
      days.get(entry.date).push(entry);
    }
    return days;
  }
  return { MIN, MAX, monthGrid, shiftDay, shiftMonth, weekday, indexDays };
})();

if (typeof module !== 'undefined') module.exports = StillroomCalendar;
