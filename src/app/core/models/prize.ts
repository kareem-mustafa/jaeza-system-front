// =========================================================
// قائمة الجوائز الثابتة (Enum) — مطابقة تماماً لما يتوقعه الـ Backend
// =========================================================
export const PRIZE_TITLES = [
  'جائزة الجامعة التقديرية',
  'جائزة الجامعة التشجيعية',
  'جائزة الجامعة للتفوق',
  'جائزة مساهمة تكليف النشر العلمى'
] as const;

export type PrizeTitle = typeof PRIZE_TITLES[number];

export interface Prize {
  _id: string;
  title: PrizeTitle;
  createdAt?: string;
  updatedAt?: string;
}

export interface PrizeResponse {
  success: boolean;
  message?: string;
  data: Prize;
}

export interface PrizesResponse {
  success: boolean;
  message?: string;
  data: Prize[];
}

export interface ApiResponse {
  success: boolean;
  message: string;
}
