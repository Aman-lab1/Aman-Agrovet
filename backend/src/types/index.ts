export type UserRole = 'owner' | 'manager';

export interface AuthUserProfile {
  id: number;
  username: string;
  fullName: string;
  role: UserRole;
  defaultHouseId: number | null;
}

export interface HealthCheckResponse {
  status: 'ok';
  service: string;
  environment: string;
  timestamp: string;
}
