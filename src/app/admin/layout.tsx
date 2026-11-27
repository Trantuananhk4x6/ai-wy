import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { requireRole } from '@/modules/identity';
import { LayoutDashboard, Sparkles, Receipt, AlertTriangle, ExternalLink, GraduationCap, Package, TicketPercent, FolderGit2, Users, ScrollText, FileText, Scale, Undo2, Boxes, Layers, KeyRound } from 'lucide-react';

export const metadata: Metadata = { title: 'Quản trị · Wyskil', robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireRole('ADMIN', 'EDITOR', 'SUPPORT');
  const nav = [
    { href: '/admin', label: 'Tổng quan', icon: LayoutDashboard, roles: ['ADMIN', 'SUPPORT', 'EDITOR'] },
    { href: '/admin/skills', label: 'Skill', icon: Sparkles, roles: ['ADMIN', 'EDITOR'] },
    { href: '/admin/courses', label: 'Khóa học', icon: GraduationCap, roles: ['ADMIN', 'EDITOR'] },
    { href: '/admin/resources', label: 'Tài nguyên', icon: FolderGit2, roles: ['ADMIN', 'EDITOR'] },
    { href: '/admin/posts', label: 'Bài viết', icon: FileText, roles: ['ADMIN', 'EDITOR'] },
    { href: '/admin/products', label: 'Combo & gói Pro', icon: Package, roles: ['ADMIN'] },
    { href: '/admin/bundles', label: 'Gói & combo', icon: Boxes, roles: ['ADMIN'] },
    { href: '/admin/price-tiers', label: 'Bậc giá', icon: Layers, roles: ['ADMIN'] },
    { href: '/admin/coupons', label: 'Mã giảm giá', icon: TicketPercent, roles: ['ADMIN'] },
    { href: '/admin/orders', label: 'Đơn hàng', icon: Receipt, roles: ['ADMIN', 'SUPPORT'] },
    { href: '/admin/payments', label: 'Giao dịch chưa khớp', icon: AlertTriangle, roles: ['ADMIN', 'SUPPORT'] },
    { href: '/admin/reconciliation', label: 'Đối soát SePay', icon: Scale, roles: ['ADMIN', 'SUPPORT'] },
    { href: '/admin/refunds', label: 'Hoàn tiền', icon: Undo2, roles: ['ADMIN', 'SUPPORT'] },
    // TODO(giai đoạn 3): mở lại khi có trang. Nghiệp vụ đã xong ở modules/teams.
    // { href: '/admin/organizations', label: 'Doanh nghiệp', icon: Building2, roles: ['ADMIN'] },
    // { href: '/admin/leads', label: 'Yêu cầu báo giá', icon: Handshake, roles: ['ADMIN', 'SUPPORT'] },
    { href: '/admin/users', label: 'Người dùng', icon: Users, roles: ['ADMIN'] },
    { href: '/admin/api-tokens', label: 'Token cho AI', icon: KeyRound, roles: ['ADMIN'] },
    { href: '/admin/audit', label: 'Nhật ký', icon: ScrollText, roles: ['ADMIN'] },
  ].filter((n) => n.roles.includes(user.role));
  return (
    <html lang="vi">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=JetBrains+Mono&display=swap" />
      </head>
      <body className="min-h-screen">
        <div className="bg-aurora" aria-hidden />
        <div className="flex min-h-screen">
          <aside className="hidden w-60 shrink-0 border-r border-white/5 bg-base/70 p-4 md:block">
            <div className="px-2 text-lg font-extrabold">wyskil <span className="text-xs font-normal text-cyan">admin</span></div>
            <nav className="mt-6 space-y-1">
              {nav.map((n) => <Link key={n.href} href={n.href} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-mute hover:bg-white/5 hover:text-ink"><n.icon size={16} />{n.label}</Link>)}
              <a href="/vi" className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-mute hover:text-ink"><ExternalLink size={16} />Xem website</a>
            </nav>
            <p className="mt-8 px-2 text-xs text-mute">{user.name}<br />{user.role}</p>
          </aside>
          <main className="min-w-0 flex-1 p-4 sm:p-8">
            <nav className="mb-4 flex gap-2 overflow-x-auto md:hidden">{nav.map((n) => <Link key={n.href} href={n.href} className="btn btn-ghost !min-h-9 text-xs">{n.label}</Link>)}</nav>
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
