// Korea Standard Time helpers. Visit dates are entered and shown in KST regardless of the device time zone.
const TZ = 'Asia/Seoul';

/** 'YYYY-MM-DD' for `date` in KST. */
export function kstDate(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** Minutes since KST midnight for `date`. */
export function kstMinutes(date = new Date()): number {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date).split(':').map(Number);
  return h * 60 + m;
}

/** KST date + 'HH:MM' → ISO timestamp (UTC). */
export function kstToIso(date: string, time: string): string {
  return new Date(`${date}T${time}:00+09:00`).toISOString();
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00+09:00`);
  d.setUTCDate(d.getUTCDate() + days);
  return kstDate(d);
}

/** '11월 30일 (월) 오후 2:00' */
export function formatKst(iso: string, withTime = true): string {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: TZ,
    month: 'long',
    day: 'numeric',
    weekday: 'short',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  }).format(new Date(iso));
}

/** '2026년 12월 1일 (화) 오후 2:00' (KST, with year) — used in the copied request summary. */
export function formatKstFull(iso: string): string {
  const year = new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, year: 'numeric' }).format(new Date(iso)); // '2026년'
  return `${year} ${formatKst(iso)}`;
}

/** Visit time slots, 10:00–18:00 every 30 minutes. */
export const VISIT_SLOTS = Array.from({ length: 17 }, (_, i) => {
  const m = 600 + i * 30;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
});
