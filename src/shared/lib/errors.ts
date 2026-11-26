/** Lỗi nghiệp vụ có mã ổn định để tầng trình bày dịch ra thông báo (không lộ chi tiết kỹ thuật) */
export class DomainError extends Error {
  constructor(public readonly code: string, message?: string) {
    super(message ?? code);
    this.name = 'DomainError';
  }
}

export const isDomainError = (e: unknown, code?: string): e is DomainError =>
  e instanceof DomainError && (!code || e.code === code);
