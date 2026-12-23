export type UserRole = 'owner' | 'manager';

export interface AuthUser {
  id: number;
  username: string;
  fullName: string;
  role: UserRole;
  defaultHouseId: number | null;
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
  batchName?: string;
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
  defaultHouseId: number | null;
  defaultHouseName?: string | null;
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
  jumboEggs: number;
  crackEggs: number;
  kachaEggs: number;
  rejectEggs: number;
  commercialDisplay: number;
  rejectTotal: number;
  totalEggs: number;
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface EggSaleRecord {
  id: number;
  saleDate: string;
  houseId: number | null;
  houseName: string | null;
  batchId: number | null;
  batchCode: string | null;
  quantity: number;
  vehicleNumber: string | null;
  buyerParty: string | null;
  notes: string | null;
  version: number;
  createdBy: number;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EggSalesSummary {
  totalHeProduced: number;
  totalHeDispatched: number;
  remainingHeStock: number;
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
  quantityKg: string;
  quantity: string;
  unit: 'bags' | 'kg';
  openingLiveBirds?: number;
  gramsPerBird?: number;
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
  quantityKg: string;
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
  hasInwardEntries?: boolean;
  isClosedBatch?: boolean;
  inwardBags: string;
  inwardKg: string;
  usedBags: string;
  usedKg: string;
  remainingBags: string;
  remainingKg: string | null;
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
  femaleMortality: number;
  maleMortality: number;
  femaleCulls: number;
  maleCulls: number;
  totalFemaleDepletion: number;
  totalMaleDepletion: number;
  reasonCategory: string;
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type DashboardRange = 'today' | 'last_7_days' | 'this_month' | 'cumulative';

export interface DashboardHouseEggBreakdown {
  houseId: number;
  houseCode: string;
  houseName: string;
  total: number;
  hatching: number;
  commercialDisplay: number;
  commercial: number;
  jumbo: number;
  rejectTotal: number;
  crack: number;
  kacha: number;
}

export interface DashboardFeedStockRow {
  houseId: number;
  houseCode: string;
  houseName: string;
  birdSex: BirdSex;
  hasInwardEntries?: boolean;
  inwardKg: number;
  usedKg: number;
  remainingKg: number;
}

export interface DashboardFlockSummary {
  openingLiveFemales: number;
  openingLiveMales: number;
  periodHenDays?: number;
  currentLiveFemales: number;
  currentLiveMales: number;
  periodFemaleMortality: number;
  periodMaleMortality: number;
  periodFemaleCulls: number;
  periodMaleCulls: number;
  cumulativeFemaleMortality: number;
  cumulativeMaleMortality: number;
  cumulativeFemaleCulls: number;
  cumulativeMaleCulls: number;
}

export interface DashboardBatchMetric {
  id: number;
  houseId: number;
  houseCode: string;
  houseName: string;
  primarySupervisorName: string | null;
  batchCode: string;
  batchName?: string;
  placementDate: string;
  startingAgeWeeks: number;
  initialFemales: number;
  initialMales: number;
  flockAgeLabel: string;
  openingLiveFemales: number;
  openingLiveMales: number;
  periodHenDays?: number;
  currentLiveFemales: number;
  currentLiveMales: number;
  periodFemaleDeaths: number;
  periodMaleDeaths: number;
  periodFemaleCulls: number;
  periodMaleCulls: number;
  cumulativeFemaleDeaths: number;
  cumulativeMaleDeaths: number;
  cumulativeFemaleCulls: number;
  cumulativeMaleCulls: number;
  hatchingEggs: number;
  commercialEggs: number;
  jumboEggs: number;
  crackEggs: number;
  kachaEggs: number;
  commercialDisplay: number;
  rejectEggs: number;
  rejectTotal: number;
  totalEggs: number;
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
  eggs: {
    total: number;
    hatching: number;
    commercialDisplay: number;
    commercial: number;
    jumbo: number;
    rejectTotal: number;
    crack: number;
    kacha: number;
    byHouse: DashboardHouseEggBreakdown[];
  };
  heStock: {
    totalProduced: number;
    totalDispatched: number;
    remainingHeStock: number;
  };
  feedStockByHouseSex: DashboardFeedStockRow[];
  flock: DashboardFlockSummary;
  attendance: {
    totalActiveStaff: number;
    present: number;
    halfDay: number;
    absent: number;
    leave: number;
  };
  batches: DashboardBatchMetric[];
}

export type NotificationType = 'daily_production' | 'feed_received' | 'he_dispatch';

export interface NotificationFeedItem {
  id: string;
  type: NotificationType;
  entityId: number;
  eventDate: string;
  houseId: number | null;
  houseName: string | null;
  batchCode: string | null;
  title: string;
  summary: string;
  actorName: string;
  createdAt: string;
  metadata: Record<string, unknown>;
}

export interface DailyProductionPayload {
  batchId: number;
  entryDate: string;
  allowDuplicate?: boolean;
  notes?: string;
  depletion?: {
    femaleMortality: number;
    femaleCulls: number;
    maleMortality: number;
    maleCulls: number;
    reasonCategory?: string;
  };
  eggs?: {
    hatchingEggs: number;
    commercialEggs: number;
    jumboEggs: number;
    crackEggs: number;
    kachaEggs: number;
  };
  feed?: {
    femaleKg?: number;
    maleKg?: number;
  };
}

export interface DailyProductionResponse {
  entryDate: string;
  batchId: number;
  houseName: string;
  batchCode: string;
  mortality: MortalityRecord | null;
  eggs: EggProductionRecord | null;
  femaleFeed: FeedConsumptionRecord | null;
  maleFeed: FeedConsumptionRecord | null;
}
