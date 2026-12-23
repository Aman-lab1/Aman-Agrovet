import type {
  AppUser,
  AttendanceRosterItem,
  AttendanceStatus,
  AuditLogEntry,
  AuthUser,
  BirdSex,
  DailyProductionPayload,
  DailyProductionResponse,
  DashboardData,
  DashboardRange,
  EggProductionRecord,
  EggSaleRecord,
  EggSalesSummary,
  Employee,
  FeedConsumptionRecord,
  FeedStockEntry,
  FeedStockSummaryRow,
  FlockBatch,
  HealthCheckResponse,
  House,
  LoginResponse,
  MortalityRecord,
  NotificationFeedItem,
  UserRole,
} from '../types';
import { frontendEnv } from '../utils/env';

const AUTH_TOKEN_KEY = 'aman_agrovet_auth_token';
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_GET_RETRIES = 2;
const GET_RETRY_DELAYS_MS = [400, 900];
const HOUSES_CACHE_TTL_MS = 5 * 60_000;

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

let housesCache: { data: House[]; expiresAt: number } | null = null;
let housesInFlight: Promise<House[]> | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export function invalidateHousesCache(): void {
  housesCache = null;
  housesInFlight = null;
}

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getStoredAuthToken(): string | null {
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setStoredAuthToken(token: string): void {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
}

export function clearStoredAuthToken(): void {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  invalidateHousesCache();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiError(
        408,
        'Connection timed out on slow network. Please check your signal and try again.',
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const isSafeGet = method === 'GET';
  const maxAttempts = isSafeGet ? MAX_GET_RETRIES + 1 : 1;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const token = getStoredAuthToken();
    const headers = new Headers(options.headers);
    headers.set('Accept', 'application/json');

    if (options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    let response: Response;
    try {
      response = await fetchWithTimeout(`${frontendEnv.apiBaseUrl}${path}`, {
        ...options,
        headers,
      });
    } catch (err) {
      const canRetry = isSafeGet && attempt < maxAttempts - 1;
      if (canRetry) {
        await sleep(GET_RETRY_DELAYS_MS[attempt] ?? 800);
        continue;
      }
      if (err instanceof ApiError) throw err;
      throw new ApiError(
        0,
        typeof navigator !== 'undefined' && !navigator.onLine
          ? 'You are offline. Reconnect to the internet and try again.'
          : 'Network error — could not reach the server. Please try again.',
      );
    }

    if (!response.ok) {
      if (isSafeGet && isRetryableStatus(response.status) && attempt < maxAttempts - 1) {
        await sleep(GET_RETRY_DELAYS_MS[attempt] ?? 800);
        continue;
      }

      let message = `Request failed with status ${response.status}`;
      try {
        const body = (await response.json()) as { message?: string };
        if (body?.message) {
          message = body.message;
        }
      } catch {
        // Ignore non-JSON error body
      }

      if (response.status === 401 && !path.startsWith('/auth/login')) {
        clearStoredAuthToken();
        if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
          window.history.replaceState(null, '', '/login');
        }
        unauthorizedHandler?.();
        throw new ApiError(401, 'Your session expired. Please sign in again.');
      }

      throw new ApiError(response.status, message);
    }

    return (await response.json()) as T;
  }

  throw new ApiError(0, 'Network request failed after retries.');
}

// Health & Auth
export function fetchHealthCheck(): Promise<HealthCheckResponse> {
  return apiRequest<HealthCheckResponse>('/health');
}

export function loginWithPasscode(username: string, passcode: string): Promise<LoginResponse> {
  return apiRequest<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, passcode }),
  });
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const data = await apiRequest<{ user: AuthUser }>('/auth/me');
  return data.user;
}

// Houses & Batches
export async function fetchHouses(options?: { forceRefresh?: boolean }): Promise<House[]> {
  const now = Date.now();
  if (!options?.forceRefresh && housesCache && housesCache.expiresAt > now) {
    return housesCache.data;
  }
  if (!options?.forceRefresh && housesInFlight) {
    return housesInFlight;
  }

  const req = apiRequest<{ houses: House[] }>('/houses')
    .then((data) => {
      housesCache = { data: data.houses, expiresAt: Date.now() + HOUSES_CACHE_TTL_MS };
      return data.houses;
    })
    .finally(() => {
      housesInFlight = null;
    });

  housesInFlight = req;
  return req;
}

export async function createHouse(payload: {
  houseCode: string;
  houseName: string;
  primarySupervisorName?: string;
  notes?: string;
}): Promise<House> {
  const data = await apiRequest<{ house: House }>('/houses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  invalidateHousesCache();
  return data.house;
}

export async function updateHouse(
  id: number,
  payload: {
    houseCode: string;
    houseName: string;
    primarySupervisorName?: string;
    notes?: string;
    isActive?: boolean;
    version: number;
    reason?: string;
  },
): Promise<House> {
  const data = await apiRequest<{ house: House }>(`/houses/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  invalidateHousesCache();
  return data.house;
}

export async function deactivateHouse(
  id: number,
  payload: { version: number; reason?: string },
): Promise<House> {
  const data = await apiRequest<{ house: House }>(`/houses/${id}/deactivate`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  invalidateHousesCache();
  return data.house;
}

export async function reactivateHouse(
  id: number,
  payload: { version: number; reason?: string },
): Promise<House> {
  const data = await apiRequest<{ house: House }>(`/houses/${id}/reactivate`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  invalidateHousesCache();
  return data.house;
}

export async function fetchBatches(): Promise<FlockBatch[]> {
  const data = await apiRequest<{ batches: FlockBatch[] }>('/batches');
  return data.batches;
}

export async function createBatch(payload: {
  houseId: number;
  batchCode: string;
  placementDate: string;
  startingAgeWeeks: number;
  initialFemales: number;
  initialMales: number;
  notes?: string;
}): Promise<FlockBatch> {
  const data = await apiRequest<{ batch: FlockBatch }>('/batches', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.batch;
}

export async function closeBatch(
  id: number,
  payload: { version: number; closedDate?: string; reason?: string },
): Promise<FlockBatch> {
  const data = await apiRequest<{ batch: FlockBatch }>(`/batches/${id}/close`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.batch;
}

// Employees & Users (Owner-Only)
export async function fetchEmployees(): Promise<Employee[]> {
  const data = await apiRequest<{ employees: Employee[] }>('/employees');
  return data.employees;
}

export async function createEmployee(payload: {
  employeeCode: string;
  fullName: string;
  phone?: string;
  designation: string;
  assignedHouseId: number | null;
  joiningDate: string;
  monthlySalary: number;
}): Promise<Employee> {
  const data = await apiRequest<{ employee: Employee }>('/employees', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.employee;
}

export async function updateEmployee(
  id: number,
  payload: {
    employeeCode: string;
    fullName: string;
    phone?: string;
    designation: string;
    assignedHouseId: number | null;
    joiningDate: string;
    monthlySalary: number;
    version: number;
    reason?: string;
  },
): Promise<Employee> {
  const data = await apiRequest<{ employee: Employee }>(`/employees/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.employee;
}

export async function deactivateEmployee(
  id: number,
  payload: { version: number; reason?: string },
): Promise<Employee> {
  const data = await apiRequest<{ employee: Employee }>(`/employees/${id}/deactivate`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.employee;
}

export async function fetchUsers(): Promise<AppUser[]> {
  const data = await apiRequest<{ users: AppUser[] }>('/users');
  return data.users;
}

export async function createUser(payload: {
  username: string;
  fullName: string;
  passcode: string;
  role: UserRole;
  defaultHouseId?: number | null;
  addToEmployeeRoster?: boolean;
  designation?: string;
  monthlySalary?: number;
}): Promise<AppUser> {
  const data = await apiRequest<{ user: AppUser }>('/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.user;
}

export async function updateUser(
  id: number,
  payload: {
    fullName?: string;
    role?: UserRole;
    defaultHouseId?: number | null;
    isActive?: boolean;
    passcode?: string;
    reason?: string;
  },
): Promise<AppUser> {
  const data = await apiRequest<{ user: AppUser }>(`/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.user;
}

// Audit Logs (Owner-Only)
export async function fetchAuditLogs(params?: {
  entityType?: string;
  action?: string;
}): Promise<AuditLogEntry[]> {
  const query = new URLSearchParams();
  if (params?.entityType) query.set('entityType', params.entityType);
  if (params?.action) query.set('action', params.action);
  const qs = query.toString();
  const data = await apiRequest<{ auditLogs: AuditLogEntry[] }>(
    `/audit-logs${qs ? `?${qs}` : ''}`,
  );
  return data.auditLogs;
}

// Phase 5: Attendance
export async function fetchAttendanceRoster(params: {
  date: string;
  houseId?: number;
}): Promise<{ recordDate: string; roster: AttendanceRosterItem[] }> {
  const query = new URLSearchParams({ date: params.date });
  if (params.houseId) query.set('houseId', String(params.houseId));
  return apiRequest<{ recordDate: string; roster: AttendanceRosterItem[] }>(
    `/attendance/roster?${query.toString()}`,
  );
}

export async function createAttendance(payload: {
  employeeId: number;
  houseId?: number | null;
  recordDate: string;
  status: AttendanceStatus;
  notes?: string;
}): Promise<void> {
  await apiRequest('/attendance', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAttendance(
  id: number,
  payload: {
    status: AttendanceStatus;
    houseId?: number | null;
    notes?: string;
    version: number;
    reason: string;
  },
): Promise<void> {
  await apiRequest(`/attendance/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

// Phase 5: Egg Production
export async function fetchEggProduction(params?: {
  houseId?: number;
  batchId?: number;
  startDate?: string;
  endDate?: string;
}): Promise<EggProductionRecord[]> {
  const query = new URLSearchParams();
  if (params?.houseId) query.set('houseId', String(params.houseId));
  if (params?.batchId) query.set('batchId', String(params.batchId));
  if (params?.startDate) query.set('startDate', params.startDate);
  if (params?.endDate) query.set('endDate', params.endDate);
  const qs = query.toString();
  const data = await apiRequest<{ records: EggProductionRecord[] }>(
    `/egg-production${qs ? `?${qs}` : ''}`,
  );
  return data.records;
}

export async function createEggProduction(payload: {
  batchId: number;
  collectionDate: string;
  hatchingEggs: number;
  commercialEggs: number;
  jumboEggs?: number;
  crackEggs?: number;
  kachaEggs?: number;
  rejectEggs?: number;
  notes?: string;
}): Promise<EggProductionRecord> {
  const data = await apiRequest<{ record: EggProductionRecord }>('/egg-production', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.record;
}

export async function createDailyProduction(
  payload: DailyProductionPayload,
): Promise<DailyProductionResponse> {
  return apiRequest<DailyProductionResponse>('/daily-production', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateEggProduction(
  id: number,
  payload: {
    hatchingEggs: number;
    commercialEggs: number;
    jumboEggs?: number;
    crackEggs?: number;
    kachaEggs?: number;
    rejectEggs?: number;
    notes?: string;
    version: number;
    reason: string;
  },
): Promise<EggProductionRecord> {
  const data = await apiRequest<{ record: EggProductionRecord }>(`/egg-production/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.record;
}

export async function voidEggProduction(
  id: number,
  payload: { version: number; reason: string },
): Promise<void> {
  await apiRequest(`/egg-production/${id}/void`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

// Phase 5: Feed Consumption
export async function fetchFeedConsumption(params?: {
  houseId?: number;
  batchId?: number;
  birdSex?: BirdSex;
  startDate?: string;
  endDate?: string;
}): Promise<{
  records: FeedConsumptionRecord[];
  totals: { bags: string; kg: string };
}> {
  const query = new URLSearchParams();
  if (params?.houseId) query.set('houseId', String(params.houseId));
  if (params?.batchId) query.set('batchId', String(params.batchId));
  if (params?.birdSex) query.set('birdSex', params.birdSex);
  if (params?.startDate) query.set('startDate', params.startDate);
  if (params?.endDate) query.set('endDate', params.endDate);
  const qs = query.toString();
  return apiRequest(`/feed-consumption${qs ? `?${qs}` : ''}`);
}

export async function createFeedConsumption(payload: {
  batchId: number;
  feedDate: string;
  birdSex: BirdSex;
  feedType?: string;
  quantityKg?: number;
  quantity?: number;
  unit?: 'bags' | 'kg';
  notes?: string;
}): Promise<FeedConsumptionRecord> {
  const data = await apiRequest<{ record: FeedConsumptionRecord }>('/feed-consumption', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.record;
}

export async function updateFeedConsumption(
  id: number,
  payload: {
    birdSex: BirdSex;
    feedType?: string;
    quantityKg?: number;
    quantity?: number;
    unit?: 'bags' | 'kg';
    notes?: string;
    version: number;
    reason: string;
  },
): Promise<FeedConsumptionRecord> {
  const data = await apiRequest<{ record: FeedConsumptionRecord }>(`/feed-consumption/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.record;
}

// Feed Stock (Inward + Remaining Summary)
export async function fetchFeedStock(params?: {
  houseId?: number;
  batchId?: number;
  birdSex?: BirdSex;
  startDate?: string;
  endDate?: string;
}): Promise<{
  records: FeedStockEntry[];
  totals: { bags: string; kg: string };
}> {
  const query = new URLSearchParams();
  if (params?.houseId) query.set('houseId', String(params.houseId));
  if (params?.batchId) query.set('batchId', String(params.batchId));
  if (params?.birdSex) query.set('birdSex', params.birdSex);
  if (params?.startDate) query.set('startDate', params.startDate);
  if (params?.endDate) query.set('endDate', params.endDate);
  const qs = query.toString();
  return apiRequest(`/feed-stock${qs ? `?${qs}` : ''}`);
}

export async function createFeedStock(payload: {
  houseId: number;
  entryDate: string;
  birdSex: BirdSex;
  feedType?: string;
  quantityKg?: number;
  quantity?: number;
  unit?: 'bags' | 'kg';
  notes?: string;
}): Promise<FeedStockEntry> {
  const data = await apiRequest<{ record: FeedStockEntry }>('/feed-stock', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.record;
}

export async function updateFeedStock(
  id: number,
  payload: {
    birdSex: BirdSex;
    feedType?: string;
    quantityKg?: number;
    quantity?: number;
    unit?: 'bags' | 'kg';
    notes?: string;
    version: number;
    reason: string;
  },
): Promise<FeedStockEntry> {
  const data = await apiRequest<{ record: FeedStockEntry }>(`/feed-stock/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.record;
}

export async function fetchFeedStockSummary(params?: {
  houseId?: number;
  batchId?: number;
}): Promise<FeedStockSummaryRow[]> {
  const query = new URLSearchParams();
  if (params?.houseId) query.set('houseId', String(params.houseId));
  if (params?.batchId) query.set('batchId', String(params.batchId));
  const qs = query.toString();
  const data = await apiRequest<{ summary: FeedStockSummaryRow[] }>(
    `/feed-stock/summary${qs ? `?${qs}` : ''}`,
  );
  return data.summary;
}

// Phase 5: Mortality
export async function fetchMortality(params?: {
  houseId?: number;
  batchId?: number;
  startDate?: string;
  endDate?: string;
}): Promise<MortalityRecord[]> {
  const query = new URLSearchParams();
  if (params?.houseId) query.set('houseId', String(params.houseId));
  if (params?.batchId) query.set('batchId', String(params.batchId));
  if (params?.startDate) query.set('startDate', params.startDate);
  if (params?.endDate) query.set('endDate', params.endDate);
  const qs = query.toString();
  const data = await apiRequest<{ records: MortalityRecord[] }>(
    `/mortality${qs ? `?${qs}` : ''}`,
  );
  return data.records;
}

export async function createMortality(payload: {
  batchId: number;
  mortalityDate: string;
  femaleMortality?: number;
  maleMortality?: number;
  femaleCulls?: number;
  maleCulls?: number;
  femalesCount?: number;
  malesCount?: number;
  reasonCategory?: string;
  notes?: string;
}): Promise<MortalityRecord> {
  const data = await apiRequest<{ record: MortalityRecord }>('/mortality', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.record;
}

export async function updateMortality(
  id: number,
  payload: {
    femaleMortality?: number;
    maleMortality?: number;
    femaleCulls?: number;
    maleCulls?: number;
    femalesCount?: number;
    malesCount?: number;
    reasonCategory?: string;
    notes?: string;
    version: number;
    reason: string;
  },
): Promise<MortalityRecord> {
  const data = await apiRequest<{ record: MortalityRecord }>(`/mortality/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.record;
}

// Egg Sales (Hatching Egg Dispatches)
export async function fetchEggSales(params?: {
  houseId?: number;
  batchId?: number;
  startDate?: string;
  endDate?: string;
}): Promise<{ records: EggSaleRecord[]; totalDispatched: number }> {
  const query = new URLSearchParams();
  if (params?.houseId) query.set('houseId', String(params.houseId));
  if (params?.batchId) query.set('batchId', String(params.batchId));
  if (params?.startDate) query.set('startDate', params.startDate);
  if (params?.endDate) query.set('endDate', params.endDate);
  const qs = query.toString();
  return apiRequest(`/egg-sales${qs ? `?${qs}` : ''}`);
}

export async function fetchEggSalesSummary(params?: {
  houseId?: number;
  batchId?: number;
  includeClosed?: boolean;
}): Promise<EggSalesSummary> {
  const query = new URLSearchParams();
  if (params?.houseId) query.set('houseId', String(params.houseId));
  if (params?.batchId) query.set('batchId', String(params.batchId));
  if (params?.includeClosed) query.set('includeClosed', 'true');
  const qs = query.toString();
  return apiRequest<EggSalesSummary>(`/egg-sales/summary${qs ? `?${qs}` : ''}`);
}

export async function createEggSale(payload: {
  saleDate: string;
  houseId?: number | null;
  batchId?: number | null;
  quantity: number;
  vehicleNumber?: string;
  buyerParty?: string;
  notes?: string;
}): Promise<EggSaleRecord> {
  const data = await apiRequest<{ record: EggSaleRecord }>('/egg-sales', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.record;
}

export async function updateEggSale(
  id: number,
  payload: {
    saleDate?: string;
    houseId?: number | null;
    batchId?: number | null;
    quantity?: number;
    vehicleNumber?: string;
    buyerParty?: string;
    notes?: string;
    version: number;
    reason?: string;
  },
): Promise<EggSaleRecord> {
  const data = await apiRequest<{ record: EggSaleRecord }>(`/egg-sales/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.record;
}

// Phase 5: Live Dashboard
export async function fetchDashboard(params: {
  range: DashboardRange;
  houseId?: number;
  date?: string;
}): Promise<DashboardData> {
  const query = new URLSearchParams({ range: params.range });
  if (params.houseId) query.set('houseId', String(params.houseId));
  if (params.date) query.set('date', params.date);
  return apiRequest<DashboardData>(`/dashboard?${query.toString()}`);
}

// Notifications Feed
export async function fetchNotifications(params?: {
  limit?: number;
}): Promise<NotificationFeedItem[]> {
  const query = new URLSearchParams();
  if (params?.limit) query.set('limit', String(params.limit));
  const qs = query.toString();
  const data = await apiRequest<{ notifications: NotificationFeedItem[] }>(
    `/notifications${qs ? `?${qs}` : ''}`,
  );
  return data.notifications;
}
