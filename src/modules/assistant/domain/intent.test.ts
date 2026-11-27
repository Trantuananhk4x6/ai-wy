import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractCouponCode, matchCatalogProducts, parseUserIntent } from './intent';
import type { PublicCatalogProduct } from './types';

const SAMPLE_CATALOG: PublicCatalogProduct[] = [
  {
    productId: 'p-skill-tiktok',
    kind: 'SKILL',
    slug: 'kich-ban-tiktok-30-giay',
    title: 'Kịch bản TikTok 30 giây bán hàng',
    subtitle: '3 kịch bản video ngắn giữ chân 3 giây đầu',
    priceVnd: 29000,
    listPriceVnd: 29000,
    isFree: false,
    goals: ['video-motion', 'content-seo'],
    aiTools: ['ChatGPT', 'Claude'],
    href: '/vi/ky-nang/kich-ban-tiktok-30-giay',
  },
  {
    productId: 'p-pro-year',
    kind: 'MEMBERSHIP',
    slug: 'pro-nam',
    title: 'Pro 1 năm',
    subtitle: 'Mở toàn bộ thư viện Pro',
    priceVnd: 790000,
    listPriceVnd: 790000,
    isFree: false,
    isFeatured: true,
    accessDays: 365,
    href: '/vi/bang-gia',
  },
  {
    productId: 'p-combo-sme',
    kind: 'COMBO',
    slug: 'combo-chu-shop',
    title: 'Combo Chủ shop & doanh nghiệp nhỏ',
    subtitle: 'Khóa AI cho chủ shop + 2 skill bán hàng',
    priceVnd: 899000,
    listPriceVnd: 899000,
    isFree: false,
    href: '/vi/combo/combo-chu-shop',
  },
];

describe('assistant intent & catalog matcher', () => {
  it('parses checkout intent and coupon code', () => {
    const parsed = parseUserIntent('Chốt đơn gói Pro 1 năm áp mã SINHVIEN20 giúp tôi');
    assert.equal(parsed.intent, 'CREATE_ORDER');
    assert.equal(parsed.couponCode, 'SINHVIEN20');
  });

  it('extracts explicit coupon token', () => {
    assert.equal(extractCouponCode('dùng coupon: tet2026'), 'TET2026');
    assert.equal(extractCouponCode('hello world'), null);
  });

  it('matches Pro yearly plan accurately', () => {
    const hits = matchCatalogProducts('mua gói Pro 1 năm', SAMPLE_CATALOG, { paidOnly: true });
    assert.equal(hits[0]?.productId, 'p-pro-year');
  });

  it('matches TikTok skill by keyword', () => {
    const hits = matchCatalogProducts('tìm skill viết kịch bản tiktok', SAMPLE_CATALOG);
    assert.equal(hits[0]?.productId, 'p-skill-tiktok');
  });
});
