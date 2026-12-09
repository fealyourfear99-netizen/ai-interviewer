const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
export function formatInr(amount: number) {
  return rupees.format(amount);
}

export function priceInRupees(usd: number, rate?: number) {
  return rate && rate > 0 ? formatInr(usd * rate) : '—';
}
