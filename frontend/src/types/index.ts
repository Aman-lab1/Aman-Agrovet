export type UserRole = 'owner' | 'manager';

export interface AuthUser {
  id: number;
  username: string;
  fullName: string;
  role: UserRole;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}

export interface HealthCheckResponse {
  status: 'ok';
  service: string;
  environment: string;
  timestamp: string;
}

export interface House {
  id: number;
  houseCode: string;
  houseName: string;
  primarySupervisorName: string | null;
  isActive: boolean;
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface FlockBatch {
  id: number;
  houseId: number;
  houseCode: string;
  houseName: string;
  primarySupervisorName: string | null;
  batchCode: string;
  placementDate: string;
  startingAgeWeeks: number;
  initialFemales: number;
  initialMales: number;
  status: 'active' | 'depleted' | 'closed';
  closedDate: string | null;
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface Employee {
  id: number;
  employeeCode: string;
  fullName: string;
  phone: string | null;
  designation: string;
  assignedHouseId: number | null;
  assignedHouseName: string | null;
  joiningDate: string;
  monthlySalary: string;
  status: 'active' | 'inactive';
  deactivatedAt: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface AppUser {
  id: number;
  username: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: number;
  actorUserId: number;
  actorUsername: string;
  actorName: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'VOID' | 'REVERSE' | 'DEACTIVATE';
  entityType: string;
  entityId: number;
  summaryText: string;
  previousValues: Record<string, unknown> | null;
  updatedValues: Record<string, unknown> | null;
  reason: string | null;
  createdAt: string;
}

export type AttendanceStatus = 'present' | 'half_day' | 'absent' | 'leave';

export interface AttendanceRosterItem {
  id: number;
  employeeCode: string;
  fullName: string;
  designation: string;
  assignedHouseId: number | null;
  assignedHouseName: string | null;
  attendance: {
    id: number;
    employeeId: number;
    houseId: number | null;
    recordDate: string;
    status: AttendanceStatus;
    notes: string | null;
    version: number;
    updatedAt: string;
  } | null;
}

export interface EggProductionRecord {
  id: number;
  houseId: number;
  houseName: string;
  batchId: number;
  batchCode: string;
  initialFemales: number;
  openingLiveFemales: number;
  collectionDate: string;
  hatchingEggs: number;
  commercialEggs: number;
  rejectEggs: number;
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type BirdSex = 'female' | 'male';

export interface FeedConsumptionRecord {
  id: number;
  houseId: number;
  houseName: string;
  batchId: number;
  batchCode: string;
  feedDate: string;
  birdSex: BirdSex;
  feedType: string;
  quantity: string;
  unit: 'bags' | 'kg';
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface FeedStockEntry {
  id: number;
  entryDate: string;
  houseId: number;
  houseName: string;
  birdSex: BirdSex;
  feedType: string;
  quantity: string;
  unit: 'bags' | 'kg';
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface FeedStockSummaryRow {
  houseId: number;
  houseCode: string;
  houseName: string;
  birdSex: BirdSex;
  inwardBags: string;
  inwardKg: string;
  usedBags: string;
  usedKg: string;
  remainingBags: string;
  remainingKg: string;
}

export interface MortalityRecord {
  id: number;
  houseId: number;
  houseName: string;
  batchId: number;
  batchCode: string;
  mortalityDate: string;
  femalesCount: number;
  malesCount: number;
  reasonCategory: string;
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type DashboardRange = 'today' | 'last_7_days' | 'this_month' | 'cumulative';

export interface DashboardBatchMetric {
  id: number;
  houseId: number;
  houseCode: string;
  houseName: string;
  primarySupervisorName: string | null;
  batchCode: string;
  placementDate: string;
  startingAgeWeeks: number;
  initialFemales: number;
  initialMales: number;
  flockAgeLabel: string;
  openingLiveFemales: number;
  openingLiveMales: number;
  currentLiveFemales: number;
  currentLiveMales: number;
  periodFemaleDeaths: number;
  periodMaleDeaths: number;
  cumulativeFemaleDeaths: number;
  cumulativeMaleDeaths: number;
  hatchingEggs: number;
  commercialEggs: number;
  rejectEggs: number;
  feedBags: number;
  feedKg: number;
}

export interface DashboardData {
  range: DashboardRange;
  referenceDate: string;
  startDate: string | null;
  endDate: string;
  totalHouses: number;
  activeBatchesCount: number;
  attendance: {
    totalActiveStaff: number;
    present: number;
    halfDay: number;
    absent: number;
    leave: number;
  };
  batches: DashboardBatchMetric[];
}
