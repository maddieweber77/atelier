/**
 * Pure utility functions for the content calendar.
 * No React, no side effects — fully testable in isolation.
 * Month parameter is 1-indexed (January = 1).
 */

export interface CalendarDay {
  date: Date;
  dayOfMonth: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  dateString: string; // "YYYY-MM-DD"
}

/** Get number of days in a month (1-indexed month). */
export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/** Get the day of week (0=Sun..6=Sat) for the 1st of the month. */
export function getFirstDayOfWeek(year: number, month: number): number {
  return new Date(year, month - 1, 1).getDay();
}

/** Format a Date as "YYYY-MM-DD". */
export function toDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Get month label, e.g. "April 2026". */
export function getMonthLabel(year: number, month: number): string {
  const date = new Date(year, month - 1, 1);
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

/** Navigate to previous month. */
export function getPrevMonth(year: number, month: number): { year: number; month: number } {
  return month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
}

/** Navigate to next month. */
export function getNextMonth(year: number, month: number): { year: number; month: number } {
  return month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
}

/**
 * Build the full calendar grid (42 cells = 6 rows x 7 cols).
 * Includes padding days from previous and next months.
 */
export function buildCalendarGrid(year: number, month: number): CalendarDay[] {
  const todayStr = toDateString(new Date());
  const daysInMonth = getDaysInMonth(year, month);
  const firstDow = getFirstDayOfWeek(year, month);

  const grid: CalendarDay[] = [];

  // Previous month padding
  const prev = getPrevMonth(year, month);
  const daysInPrevMonth = getDaysInMonth(prev.year, prev.month);
  for (let i = firstDow - 1; i >= 0; i--) {
    const day = daysInPrevMonth - i;
    const date = new Date(prev.year, prev.month - 1, day);
    const ds = toDateString(date);
    grid.push({ date, dayOfMonth: day, isCurrentMonth: false, isToday: ds === todayStr, dateString: ds });
  }

  // Current month
  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month - 1, day);
    const ds = toDateString(date);
    grid.push({ date, dayOfMonth: day, isCurrentMonth: true, isToday: ds === todayStr, dateString: ds });
  }

  // Next month padding
  const next = getNextMonth(year, month);
  const remaining = 42 - grid.length;
  for (let day = 1; day <= remaining; day++) {
    const date = new Date(next.year, next.month - 1, day);
    const ds = toDateString(date);
    grid.push({ date, dayOfMonth: day, isCurrentMonth: false, isToday: ds === todayStr, dateString: ds });
  }

  return grid;
}

/**
 * Group entries by their date string(s).
 * Multi-day entries (with endDate) are placed on every day in the range.
 */
export function groupEntriesByDate<T extends { startDate: string; endDate?: string | null }>(
  entries: T[]
): Record<string, T[]> {
  const groups: Record<string, T[]> = {};
  for (const entry of entries) {
    const start = entry.startDate.slice(0, 10);
    const end = entry.endDate ? entry.endDate.slice(0, 10) : start;

    // Walk from start to end, adding the entry to each day
    const current = new Date(start + "T12:00:00");
    const last = new Date(end + "T12:00:00");
    while (current <= last) {
      const key = toDateString(current);
      if (!groups[key]) groups[key] = [];
      groups[key].push(entry);
      current.setDate(current.getDate() + 1);
    }
  }
  return groups;
}
