import type { Announcement, AppData, AuditEvent, AuthUser, Building, BuildingDocument, CaseActivity, CollectiveCase, Dashboard, DefectReport, EnergyBill, Invite, LoginResponse, MaintenanceTask, Member, Resident, SupplierContract, Unit, Vote } from './types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';
export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '';

const TOKEN_KEY = 'bc_token';
const USER_KEY = 'bc_user';

export function getToken(): string | null { return localStorage.getItem(TOKEN_KEY); }
export function getStoredUser(): AuthUser | null {
  try { const raw = localStorage.getItem(USER_KEY); return raw ? (JSON.parse(raw) as AuthUser) : null; }
  catch { return null; }
}
export function storeSession(token: string, user: AuthUser): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}
export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export class UnauthorizedError extends Error {}
export class BackendUnavailableError extends Error {}

function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function handle<T>(path: string, res: Response): Promise<T> {
  if (res.status === 401) {
    clearSession();
    window.dispatchEvent(new Event('bc-unauthorized'));
    throw new UnauthorizedError(`${path} -> 401`);
  }
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return res.json() as Promise<T>;
}

async function getJson<T>(path: string): Promise<T> {
  let res: Response;
  try { res = await fetch(`${API_BASE}${path}`, { headers: authHeaders() }); }
  catch { throw new BackendUnavailableError(path); }
  return handle<T>(path, res);
}

export async function postJson<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify(body),
    });
  } catch { throw new BackendUnavailableError(path); }
  return handle<T>(path, res);
}

export async function patchJson<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify(body),
    });
  } catch { throw new BackendUnavailableError(path); }
  return handle<T>(path, res);
}

export async function putJson<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify(body),
    });
  } catch { throw new BackendUnavailableError(path); }
  return handle<T>(path, res);
}

export async function deleteJson(path: string): Promise<void> {
  let res: Response;
  try { res = await fetch(`${API_BASE}${path}`, { method: 'DELETE', headers: authHeaders() }); }
  catch { throw new BackendUnavailableError(path); }
  if (res.status === 401) { clearSession(); window.dispatchEvent(new Event('bc-unauthorized')); throw new UnauthorizedError(path); }
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
}

export function getJsonPublic<T>(path: string): Promise<T> { return getJson<T>(path); }

/**
 * Start waking the free-tier backend as soon as the login screen opens,
 * so the cold start (measured ~3 minutes on 2026-12-30) overlaps with the
 * visitor reading the page and clicking Google sign-in, instead of
 * starting only after the click. Fire-and-forget: failures are ignored,
 * the real login/data calls report errors as before.
 */
export function warmUpBackend(): void {
  if (!API_BASE) return;
  fetch(`${API_BASE}/actuator/health`).catch(() => { /* waking only */ });
}

/** Download an authenticated file (CSV export / JSON export). */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const res = await fetch(`${API_BASE}${path}`, { headers: authHeaders() });
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export interface WarrantyResult {
  countryCode: string; category: string; handoverDate: string;
  defectYears: number; defectDeadline: string; liabilityDeadline: string;
  basis: string; disclaimer: string;
}
export function fetchWarranty(country: string, category: string, handover: string): Promise<WarrantyResult> {
  return getJson<WarrantyResult>(`/api/warranty?country=${country}&category=${category}&handover=${handover}`);
}
export function fetchCaseActivity(caseId: number): Promise<CaseActivity[]> {
  return getJson<CaseActivity[]>(`/api/cases/${caseId}/activity`);
}

/** Exchange a Google ID token (credential) for our JWT; stores the session. */
export async function loginWithGoogle(credential: string): Promise<AuthUser> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential }),
    });
  } catch { throw new BackendUnavailableError('/api/auth/google'); }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { reason?: string };
    throw new Error(body.reason ?? `login -> ${res.status}`);
  }
  const data = (await res.json()) as LoginResponse;
  storeSession(data.token, data.user);
  return data.user;
}

/**
 * Load everything from the backend (requires a stored JWT).
 * Demo data is only used when allowDemo is true — i.e. local/no-client-id
 * mode explicitly chosen by the user. A deployed site with Google login
 * configured never silently falls back to demo data.
 */
export async function loadAppData(allowDemo = false): Promise<AppData> {
  if (allowDemo && !getToken()) return demoData();
  try {
    const [dashboard, buildings, cases, defects, energyBills] = await Promise.all([
      getJson<Dashboard>('/api/dashboard'),
      getJson<Building[]>('/api/buildings'),
      getJson<CollectiveCase[]>('/api/cases'),
      getJson<DefectReport[]>('/api/defects'),
      getJson<EnergyBill[]>('/api/energy-bills'),
    ]);
    const units: Unit[] = [];
    const residents: Resident[] = [];
    const members: Member[] = [];
    const invites: Invite[] = [];
    const votes: Vote[] = [];
    const documents: BuildingDocument[] = [];
    const contracts: SupplierContract[] = [];
    const announcements: Announcement[] = [];
    const tasks: MaintenanceTask[] = [];
    const audit: AuditEvent[] = [];
    const pendingInvites = await getJson<Invite[]>('/api/invites/pending').catch(() => []);
    for (const b of buildings) {
      units.push(...(await getJson<Unit[]>(`/api/buildings/${b.id}/units`)));
      residents.push(...(await getJson<Resident[]>(`/api/buildings/${b.id}/residents`)));
      const settled = await Promise.allSettled([
        getJson<Member[]>(`/api/buildings/${b.id}/members`),
        getJson<Invite[]>(`/api/buildings/${b.id}/invites`),
        getJson<Vote[]>(`/api/buildings/${b.id}/votes`),
        getJson<BuildingDocument[]>(`/api/buildings/${b.id}/documents`),
        getJson<SupplierContract[]>(`/api/buildings/${b.id}/contracts`),
        getJson<Announcement[]>(`/api/buildings/${b.id}/announcements`),
        getJson<MaintenanceTask[]>(`/api/buildings/${b.id}/tasks`),
        getJson<AuditEvent[]>(`/api/buildings/${b.id}/audit`),
      ]);
      const val = <T,>(i: number): T[] =>
        settled[i].status === 'fulfilled' ? (settled[i] as PromiseFulfilledResult<T[]>).value : [];
      members.push(...val<Member>(0).map((m) => ({ ...m, buildingId: b.id })));
      invites.push(...val<Invite>(1));
      votes.push(...val<Vote>(2));
      documents.push(...val<BuildingDocument>(3));
      contracts.push(...val<SupplierContract>(4));
      announcements.push(...val<Announcement>(5));
      tasks.push(...val<MaintenanceTask>(6));
      audit.push(...val<AuditEvent>(7).map((a) => ({ ...a, buildingId: b.id })));
    }
    return { dashboard, buildings, units, residents, cases, defects, energyBills, demoMode: false,
      members, invites, pendingInvites, votes, documents, contracts, announcements, tasks, audit };
  } catch (e) {
    if (allowDemo && e instanceof BackendUnavailableError) return demoData();
    throw e;
  }
}

function demoData(): AppData {
  const buildings: Building[] = [
    { id: 1, name: 'מגדלי הים התיכון — בניין A', addressLine: 'הרצל 12', city: 'חיפה', countryCode: 'IL', currency: 'ILS', locale: 'he-IL', governanceType: 'VAAD_BAYIT', unitCount: 48, occupiedFrom: '2026-02-01', developerName: 'יזם לדוגמה בע"מ', managingAgentName: null, myRole: 'OWNER', memberCount: 2 },
    { id: 2, name: 'Riverside Court', addressLine: '10 Thames Path', city: 'London', countryCode: 'GB', currency: 'GBP', locale: 'en-GB', governanceType: 'RESIDENTS_ASSOCIATION', unitCount: 86, occupiedFrom: '2024-12-01', developerName: 'Example Developer Ltd', managingAgentName: 'Example Managing Agent', myRole: 'ADMIN', memberCount: 3 },
  ];
  const units: Unit[] = [
    { id: 1, buildingId: 1, label: '12', floor: 4, entrance: 'A', areaSqm: 104 },
    { id: 2, buildingId: 1, label: '18', floor: 6, entrance: 'A', areaSqm: 98 },
    { id: 3, buildingId: 2, label: 'Flat 14', floor: 3, entrance: null, areaSqm: 72 },
    { id: 4, buildingId: 2, label: 'Flat 31', floor: 7, entrance: null, areaSqm: 68 },
    { id: 5, buildingId: 2, label: 'Flat 52', floor: 11, entrance: null, areaSqm: 80 },
  ];
  const residents: Resident[] = [
    { id: 1, buildingId: 1, unitId: 1, unitLabel: '12', fullName: 'דנה כהן', email: 'dana@example.com', phone: null, role: 'COMMITTEE' },
    { id: 2, buildingId: 1, unitId: 2, unitLabel: '18', fullName: 'אבי לוי', email: 'avi@example.com', phone: null, role: 'OWNER' },
    { id: 3, buildingId: 2, unitId: 3, unitLabel: 'Flat 14', fullName: 'Sarah Smith', email: 'sarah@example.com', phone: null, role: 'DIRECTOR' },
  ];
  const cases: CollectiveCase[] = [
    { id: 1, buildingId: 1, buildingName: buildings[0].name, type: 'DEFECT', title: 'רטיבות חוזרת בקירות חיצוניים — אגף מערבי', description: '12 דירות מדווחות על רטיבות אחרי גשם.', counterparty: 'קבלן לדוגמה בע"מ', status: 'WAITING_COUNTERPARTY', deadline: '2027-01-18', nextAction: 'לקבל תשובה כתובה מהקבלן או להסלים למהנדס', affectedUnits: 12, amountInDispute: 180000, amountRecovered: null, outcome: null, urgency: 'DUE_SOON' },
    { id: 2, buildingId: 2, buildingName: buildings[1].name, type: 'ENERGY', title: 'Communal heating unit rate challenge', description: 'Residents cannot switch heat supplier; bills collected as evidence.', counterparty: 'Example Heat Supplier', status: 'OPEN', deadline: '2027-02-11', nextAction: 'Collect 30 usable bills, then send collective complaint', affectedUnits: 34, amountInDispute: 9200, amountRecovered: null, outcome: null, urgency: 'ON_TRACK' },
  ];
  const defects: DefectReport[] = [
    { id: 1, buildingId: 1, unitId: 1, unitLabel: '12', caseId: 1, title: 'רטיבות בקיר סלון', description: 'כתם רטיבות גדל אחרי גשם', systemArea: 'איטום', location: 'קיר מערבי', commonProperty: false, severity: 'HIGH', status: 'GROUPED', discoveredOn: '2026-11-18', warrantyDeadline: '2028-12-28', alsoReportedBy: 11 },
    { id: 2, buildingId: 1, unitId: null, unitLabel: null, caseId: 1, title: 'סדקים בחניון תת-קרקעי', description: 'סדקים וחדירת מים', systemArea: 'רכוש משותף', location: 'חניון -1', commonProperty: true, severity: 'MEDIUM', status: 'SENT_TO_COUNTERPARTY', discoveredOn: '2026-12-03', warrantyDeadline: '2029-12-28', alsoReportedBy: 0 },
  ];
  const energyBills: EnergyBill[] = [
    { id: 1, buildingId: 2, unitId: 3, unitLabel: 'Flat 14', caseId: 2, energyType: 'HEAT', supplier: 'Example Heat Supplier', periodStart: '2026-09-28', periodEnd: '2026-10-28', unitRate: 14.2, standingChargePerDay: 0.85, consumptionKwh: 620, totalAmount: 113.54, estimatedReading: false, deviationPercent: 0, anomaly: false, flags: [] },
    { id: 2, buildingId: 2, unitId: 4, unitLabel: 'Flat 31', caseId: 2, energyType: 'HEAT', supplier: 'Example Heat Supplier', periodStart: '2026-09-28', periodEnd: '2026-10-28', unitRate: 14.2, standingChargePerDay: 0.85, consumptionKwh: 540, totalAmount: 102.18, estimatedReading: false, deviationPercent: 0, anomaly: false, flags: [] },
    { id: 3, buildingId: 2, unitId: 5, unitLabel: 'Flat 52', caseId: 2, energyType: 'HEAT', supplier: 'Example Heat Supplier', periodStart: '2026-09-28', periodEnd: '2026-10-28', unitRate: 21.9, standingChargePerDay: 1.4, consumptionKwh: 410, totalAmount: 131.79, estimatedReading: true, deviationPercent: 54.2, anomaly: true, flags: ['UNIT_RATE_ABOVE_MEDIAN', 'ESTIMATED_READING'] },
  ];
  return {
    dashboard: { buildings: 2, units: units.length, residents: residents.length, openCases: 2, defectReports: defects.length, energyBills: energyBills.length, energyAnomalies: 1, urgentCases: [cases[0]], openVotes: 1, documentsExpiringSoon: 1, contractsRenewingSoon: 1, tasksDueSoon: 1, pendingInvites: 0 },
    buildings, units, residents, cases, defects, energyBills, demoMode: true,
    members: [
      { id: 1, buildingId: 1, userId: 1, email: 'dana@example.com', name: 'דנה כהן', role: 'OWNER', createdAt: '2026-12-01T00:00:00Z' },
    ],
    invites: [], pendingInvites: [],
    votes: [
      { id: 1, buildingId: 1, title: 'האם לאשר מינוי מהנדס בדק משותף?', description: null, deadline: '2027-01-15', closed: false, createdByEmail: 'dana@example.com', createdAt: '2026-12-20T00:00:00Z', options: [{ id: 1, label: 'YES', ballots: 9 }, { id: 2, label: 'NO', ballots: 2 }], totalBallots: 11, myOptionId: null },
    ],
    documents: [
      { id: 1, buildingId: 1, title: 'פוליסת ביטוח מבנה', type: 'INSURANCE', url: 'https://example.com/policy.pdf', expiryDate: '2027-02-01', notes: null, expiringSoon: true, expired: false },
    ],
    contracts: [
      { id: 1, buildingId: 1, supplierName: 'CleanCo', service: 'ניקיון', costAmount: 4200, costPeriod: 'MONTHLY', annualCost: 50400, renewalDate: '2027-03-01', noticePeriodDays: 30, noticeByDate: '2027-01-30', contact: null, notes: null, renewingSoon: true },
    ],
    announcements: [
      { id: 1, buildingId: 1, title: 'אסיפת דיירים', body: 'האסיפה תתקיים בלובי ביום שלישי ב-20:00.', pinned: true, authorEmail: 'dana@example.com', authorName: 'דנה כהן', createdAt: '2026-12-28T00:00:00Z' },
    ],
    tasks: [
      { id: 1, buildingId: 1, title: 'בדיקת מעלית שנתית', description: null, dueDate: '2027-01-20', recurrence: 'ANNUAL', status: 'OPEN', assignee: null, overdue: false, dueSoon: true },
    ],
    audit: [],
  };
}
