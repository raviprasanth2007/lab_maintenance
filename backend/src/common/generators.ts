import crypto from 'crypto';

export function generateDocNumber(prefix: string): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${y}${m}${d}-${rand}`;
}

export function generateAssetTag(labCode: string, skuPrefix: string): string {
  const cleanLab = labCode.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6);
  const cleanSku = skuPrefix.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 5);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${cleanLab}-${cleanSku}-${rand}`;
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function rowsToCsv(headers: string[], rows: Record<string, unknown>[]): string {
  const lines = [headers.map(csvEscape).join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => csvEscape(row[h])).join(','));
  }
  return lines.join('\r\n');
}
