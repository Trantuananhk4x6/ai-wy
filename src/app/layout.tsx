import type { ReactNode } from 'react';
import './globals.css';

// Layout gốc chỉ trả children; <html> nằm ở app/[locale]/layout.tsx và app/admin/layout.tsx
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
