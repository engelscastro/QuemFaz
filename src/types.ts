export type Role = 'dual' | 'client' | 'provider' | 'admin' | 'devHub';

export type ServiceCategory = 'encanador' | 'eletricista' | 'pintor' | 'marceneiro' | 'servicos_gerais' | 'mudanca_frete' | 'pedreiro' | 'dedetizacao';

export type ServiceStatus = 
  | 'idle' 
  | 'searching' 
  | 'accepted' 
  | 'arrived' 
  | 'in_progress' 
  | 'completed' 
  | 'disputed';

export interface Message {
  id: string;
  sender: 'client' | 'provider' | 'system';
  text: string;
  timestamp: string;
}

export interface Provider {
  id: string;
  name: string;
  avatar: string;
  category: ServiceCategory;
  rating: number;
  jobsCount: number;
  status: 'online' | 'offline';
  location: { x: number; y: number }; // Simulated map coordinates (0-100 grid)
  documentsVerified: boolean;
  backgroundCheckStatus: 'pending' | 'verified' | 'failed';
  bio: string;
  portfolio: string[]; // Mock links or labels
}

export interface Job {
  id: string;
  clientId: string;
  clientName: string;
  providerId: string | null;
  providerName: string | null;
  category: ServiceCategory;
  status: ServiceStatus;
  description: string;
  address: string;
  location: { x: number; y: number };
  estimatedPrice: number;
  finalPrice: number | null;
  paymentMethod: 'pix' | 'card' | 'cash';
  paymentStatus: 'pending' | 'paid' | 'refunded';
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  ratingFromClient?: number;
  reviewFromClient?: string;
  ratingFromProvider?: number;
  timerMinutes?: number;
  timerSeconds?: number;
  chatHistory: Message[];
  commissionPercent: number;
  disputeReason?: string;
  disputeResolved?: boolean;
  logs: string[];
}

export interface Coupon {
  code: string;
  discount: number;
  type: 'percentage' | 'fixed';
}

export interface SystemStats {
  commissionPercent: number;
  totalEarnings: number;
  totalJobs: number;
  disputesCount: number;
}
