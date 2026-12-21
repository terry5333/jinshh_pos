export function normalizeMemberPhone(phone: string) {
  return phone.replace(/[\s()-]/g, '');
}
