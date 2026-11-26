import QRCode from 'qrcode';
import { BanksObject } from 'vietnam-qr-pay';
import { env } from '@/shared/config/env';
import { vietQrPayload } from '../domain/vietqr';

export function bankInfo() {
  const e = env();
  return { bank: e.BANK_CODE, accountNo: e.BANK_ACCOUNT_NO, accountName: e.BANK_ACCOUNT_NAME };
}

function resolveBin(): string | null {
  const e = env();
  if (e.BANK_BIN) return e.BANK_BIN;
  const key = e.BANK_CODE.toLowerCase().replace(/[^a-z0-9]/g, '');
  return (BanksObject as Record<string, { bin: string }>)[key]?.bin ?? null;
}

/** Link ảnh QR của dịch vụ ngoài – chỉ dùng khi không tra được mã BIN ngân hàng */
export function remoteQrUrl(orderCode: string, amountVnd: number) {
  const e = env();
  const u = new URL(e.QR_IMAGE_BASE);
  u.search = new URLSearchParams({ acc: e.BANK_ACCOUNT_NO, bank: e.BANK_CODE, amount: String(Math.round(amountVnd)), des: orderCode, template: 'compact' }).toString();
  return u.toString();
}

/** Ảnh QR (data URL SVG) tự sinh ngay trên máy chủ – không phụ thuộc dịch vụ ngoài */
export async function qrImage(orderCode: string, amountVnd: number): Promise<string> {
  const bin = resolveBin();
  if (!bin) return remoteQrUrl(orderCode, amountVnd);
  const svg = await QRCode.toString(vietQrPayload({ bankBin: bin, accountNo: env().BANK_ACCOUNT_NO, amountVnd, orderCode }), { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0a0f2c', light: '#ffffff' } });
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}
