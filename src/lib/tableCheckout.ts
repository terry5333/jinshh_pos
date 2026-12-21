export function tableCheckoutCode(storeId: string, tableNo: string) {
  return `WPOS-TABLE:${encodeURIComponent(storeId)}:${encodeURIComponent(tableNo)}`;
}

export function readTableCheckoutCode(value: string, storeId: string): string | null {
  const parts = value.trim().split(':');
  if (parts.length !== 3 || parts[0] !== 'WPOS-TABLE') return null;
  try {
    return decodeURIComponent(parts[1]) === storeId ? decodeURIComponent(parts[2]) : null;
  } catch { return null; }
}
