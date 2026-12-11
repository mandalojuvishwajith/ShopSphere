const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const inrPreciseFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats a numeric INR value using Indian digit grouping (en-IN),
 * e.g. 124999 -> "₹1,24,999".
 */
export function formatINR(amount: number, withPaise = false): string {
  const safeValue = Number.isFinite(amount) ? amount : 0;
  return withPaise ? inrPreciseFormatter.format(safeValue) : inrFormatter.format(safeValue);
}

export function formatCompactINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (safe >= 10000000) {
    return `₹${(safe / 10000000).toFixed(2)} Cr`;
  }
  if (safe >= 100000) {
    return `₹${(safe / 100000).toFixed(2)} L`;
  }
  return formatINR(safe);
}
