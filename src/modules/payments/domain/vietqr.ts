import { QRPay } from 'vietnam-qr-pay';

/** Chuỗi VietQR chuẩn NAPAS (EMVCo): khóa sẵn ngân hàng, tài khoản, số tiền, nội dung = mã đơn */
export function vietQrPayload(i: { bankBin: string; accountNo: string; amountVnd: number; orderCode: string }): string {
  return QRPay.initVietQR({ bankBin: i.bankBin, bankNumber: i.accountNo, amount: String(Math.round(i.amountVnd)), purpose: i.orderCode }).build();
}
