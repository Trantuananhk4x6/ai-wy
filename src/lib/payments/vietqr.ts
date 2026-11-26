import { QRPay, BanksObject } from 'vietnam-qr-pay';
import QRCode from 'qrcode';

// Cấu hình tài khoản nhận tiền (đọc từ .env)
export function bankConfig() {
  return {
    bank: process.env.BANK_CODE || 'MBBank',
    bin: process.env.BANK_BIN || '',
    accountNo: process.env.BANK_ACCOUNT_NO || '0000000000',
    accountName: process.env.BANK_ACCOUNT_NAME || 'WYSKIL',
    base: process.env.QR_IMAGE_BASE || 'https://vietqr.app/img',
  };
}

function resolveBin(): string | null {
  const c = bankConfig();
  if (c.bin) return c.bin;
  const key = c.bank.toLowerCase().replace(/[^a-z0-9]/g, '') as keyof typeof BanksObject;
  return (BanksObject as Record<string, { bin: string }>)[key]?.bin ?? null;
}

/** Link ảnh QR của dịch vụ ngoài (dự phòng). Cấu trúc link: developer.sepay.vn > Tạo QR code. */
export function buildQrUrl(orderCode: string, amountVnd: number): string {
  const c = bankConfig();
  const u = new URL(c.base);
  u.searchParams.set('acc', c.accountNo);
  u.searchParams.set('bank', c.bank);
  u.searchParams.set('amount', String(Math.round(amountVnd)));
  u.searchParams.set('des', orderCode);
  u.searchParams.set('template', 'compact');
  return u.toString();
}

/**
 * Ưu tiên tự sinh mã VietQR chuẩn NAPAS ngay trên máy chủ (không phụ thuộc dịch vụ ngoài),
 * số tiền và nội dung (mã đơn ở đầu) được khóa sẵn. Không tìm được mã BIN ngân hàng → dùng link ảnh.
 */
export async function buildQrImage(orderCode: string, amountVnd: number): Promise<string> {
  const bin = resolveBin();
  if (!bin) return buildQrUrl(orderCode, amountVnd);
  const c = bankConfig();
  const content = QRPay.initVietQR({ bankBin: bin, bankNumber: c.accountNo, amount: String(Math.round(amountVnd)), purpose: orderCode }).build();
  const svg = await QRCode.toString(content, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0a0f2c', light: '#ffffff' } });
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}
