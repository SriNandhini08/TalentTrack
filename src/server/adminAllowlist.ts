const APPROVED_ADMIN_EMAILS: ReadonlySet<string> = new Set([
  'srinandhinigovindan@gmail.com',
  'expertguidance4u@gmail.com',
]);

export function normalizeAdminEmail(value: string): string {
  return value.trim().normalize('NFKC').toLocaleLowerCase('en-US');
}

export function isApprovedAdminEmail(value: unknown): boolean {
  return typeof value === 'string' && APPROVED_ADMIN_EMAILS.has(normalizeAdminEmail(value));
}
