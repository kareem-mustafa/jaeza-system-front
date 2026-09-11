export interface Prize {
  _id: string;
  title: string;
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
