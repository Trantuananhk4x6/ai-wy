// Form "Wyskil cho doanh nghiệp" – quy tắc thuần (FR-B2B-05). Validate bằng zod, không IO.
import { z } from 'zod';
import { MAX_SEATS } from './seats';

export type LeadStatus = 'NEW' | 'CONTACTED' | 'QUOTED' | 'WON' | 'LOST';

export const LeadInput = z.object({
  companyName: z.string().trim().min(2).max(160),
  contactName: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().pipe(z.email().max(160)),
  phone: z.string().trim().min(8).max(20).regex(/^[0-9+().\s-]+$/).nullable().catch(null),
  seats: z.coerce.number().int().min(1).max(MAX_SEATS).nullable().catch(null),
  note: z.string().trim().max(2000).nullable().catch(null),
  locale: z.enum(['vi', 'en']).catch('vi'),
});
export type LeadInput = z.infer<typeof LeadInput>;

/** Dòng chảy do admin đổi: NEW → CONTACTED → QUOTED → WON/LOST. LOST có thể mở lại khi khách quay lại. */
const TRANSITIONS: Record<LeadStatus, LeadStatus[]> = {
  NEW: ['CONTACTED', 'LOST'],
  CONTACTED: ['QUOTED', 'LOST'],
  QUOTED: ['WON', 'LOST'],
  WON: [],
  LOST: ['CONTACTED'],
};

export const canTransitionLead = (from: LeadStatus, to: LeadStatus): boolean => TRANSITIONS[from].includes(to);
export const nextLeadStatuses = (from: LeadStatus): LeadStatus[] => [...TRANSITIONS[from]];
export const isClosedLead = (s: LeadStatus): boolean => s === 'WON' || s === 'LOST';
