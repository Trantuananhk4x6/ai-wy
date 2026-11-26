'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

type Map = Record<string, string>;
const Ctx = createContext<{ map: Map | null; set: (m: Map | null) => void }>({ map: null, set: () => {} });

export function AlternatesProvider({ children }: { children: ReactNode }) {
  const [map, set] = useState<Map | null>(null);
  return <Ctx.Provider value={{ map, set }}>{children}</Ctx.Provider>;
}
export const useAlternates = () => useContext(Ctx).map;

/** Trang chi tiết khai báo URL tương ứng ở từng ngôn ngữ để nút đổi ngôn ngữ đi đúng chỗ */
export function SetAlternates({ map }: { map: Map }) {
  const { set } = useContext(Ctx);
  useEffect(() => { set(map); return () => set(null); }, [JSON.stringify(map)]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
