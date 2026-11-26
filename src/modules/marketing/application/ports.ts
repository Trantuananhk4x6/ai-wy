export interface MarketingRepository {
  subscribe(email: string, locale: string, source: string): Promise<void>;
  logToolUsage(toolId: string, result: string): Promise<void>;
}
