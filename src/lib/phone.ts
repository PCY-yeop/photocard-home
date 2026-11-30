/** Korean mobile number → '010-1234-5678', or null when it is not a mobile number. */
export function normalizeMobile(input: string): string | null {
  const d = input.replace(/\D/g, '');
  if (!/^01[016789]\d{7,8}$/.test(d)) return null;
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
}

/** Formats while typing: 01012345678 → 010-1234-5678, 021234567 → 02-123-4567, 15886988 → 1588-6988. */
export function formatPhoneInput(input: string): string {
  const d = input.replace(/\D/g, '').slice(0, 11);
  if (d.startsWith('02')) {
    // Seoul area code has two digits: 02-XXX-XXXX or 02-XXXX-XXXX.
    if (d.length <= 2) return d;
    if (d.length <= 5) return `02-${d.slice(2)}`;
    if (d.length <= 9) return `02-${d.slice(2, 5)}-${d.slice(5)}`;
    return `02-${d.slice(2, 6)}-${d.slice(6, 10)}`;
  }
  if (/^1[5-9]/.test(d) && d.length <= 8) return d.length > 4 ? `${d.slice(0, 4)}-${d.slice(4)}` : d; // 1588-xxxx 대표번호
  if (d.length < 4) return d;
  if (d.length < 8) return `${d.slice(0, 3)}-${d.slice(3)}`;
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
}
