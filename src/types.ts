export interface Building {
  id: number; name: string; addressLine: string; city: string;
  countryCode: string; currency: string; locale: string; governanceType: string;
  unitCount: number | null; occupiedFrom: string | null;
  developerName: string | null; managingAgentName: string | null;
  myRole: string | null; memberCount: number;
}
export interface Unit {
  id: number; buildingId: number; label: string; floor: number | null;
  entrance: string | null; areaSqm: number | null;
}
export interface Resident {
  id: number; buildingId: number; unitId: number | null; unitLabel: string | null;
  fullName: string; email: string | null; phone: string | null; role: string;
}
export interface CollectiveCase {
  id: number; buildingId: number; buildingName: string; type: string; title: string;
  description: string | null; counterparty: string; status: string;
  deadline: string | null; nextAction: string | null; affectedUnits: number;
  amountInDispute: number | null; amountRecovered: number | null;
  outcome: string | null; urgency: string;
}
export interface DefectReport {
  id: number; buildingId: number; unitId: number | null; unitLabel: string | null;
  caseId: number | null; title: string; description: string | null; systemArea: string;
  location: string | null; commonProperty: boolean; severity: string; status: string;
  discoveredOn: string; warrantyDeadline: string | null; alsoReportedBy: number;
}
export interface EnergyBill {
  id: number; buildingId: number; unitId: number | null; unitLabel: string | null;
  caseId: number | null; energyType: string; supplier: string;
  periodStart: string; periodEnd: string; unitRate: number;
  standingChargePerDay: number | null; consumptionKwh: number | null;
  totalAmount: number | null; estimatedReading: boolean;
  deviationPercent: number | null; anomaly: boolean; flags: string[];
}
export interface Dashboard {
  buildings: number; units: number; residents: number; openCases: number;
  defectReports: number; energyBills: number; energyAnomalies: number;
  urgentCases: CollectiveCase[];
  openVotes: number; documentsExpiringSoon: number; contractsRenewingSoon: number;
  tasksDueSoon: number; pendingInvites: number;
}
export interface Member {
  id: number; buildingId: number; userId: number; email: string | null;
  name: string | null; role: string; createdAt: string;
}
export interface Invite {
  id: number; buildingId: number; buildingName: string; email: string;
  role: string; status: string; expiresAt: string; createdByEmail: string | null;
  createdAt: string; token: string | null;
}
export interface CaseActivity {
  id: number; caseId: number; kind: string; body: string;
  actorEmail: string | null; actorName: string | null; createdAt: string;
}
export interface VoteOption { id: number; label: string; ballots: number; }
export interface Vote {
  id: number; buildingId: number; title: string; description: string | null;
  deadline: string | null; closed: boolean; createdByEmail: string | null;
  createdAt: string; options: VoteOption[]; totalBallots: number; myOptionId: number | null;
}
export interface BuildingDocument {
  id: number; buildingId: number; title: string; type: string; url: string;
  expiryDate: string | null; notes: string | null; expiringSoon: boolean; expired: boolean;
}
export interface SupplierContract {
  id: number; buildingId: number; supplierName: string; service: string;
  costAmount: number | null; costPeriod: string | null; annualCost: number | null;
  renewalDate: string | null; noticePeriodDays: number | null; noticeByDate: string | null;
  contact: string | null; notes: string | null; renewingSoon: boolean;
}
export interface Announcement {
  id: number; buildingId: number; title: string; body: string; pinned: boolean;
  authorEmail: string | null; authorName: string | null; createdAt: string;
}
export interface MaintenanceTask {
  id: number; buildingId: number; title: string; description: string | null;
  dueDate: string | null; recurrence: string; status: string;
  assignee: string | null; overdue: boolean; dueSoon: boolean;
}
export interface AuditEvent {
  id: number; buildingId: number | null; actorEmail: string | null;
  action: string; details: string | null; createdAt: string;
}
export interface AppData {
  dashboard: Dashboard; buildings: Building[]; units: Unit[];
  residents: Resident[]; cases: CollectiveCase[]; defects: DefectReport[];
  energyBills: EnergyBill[]; demoMode: boolean;
  members: Member[]; invites: Invite[]; pendingInvites: Invite[];
  votes: Vote[]; documents: BuildingDocument[]; contracts: SupplierContract[];
  announcements: Announcement[]; tasks: MaintenanceTask[]; audit: AuditEvent[];
}

export interface AuthUser {
  id: number; email: string; name: string | null; picture: string | null;
  createdAt: string; lastLoginAt: string | null; loginCount: number; admin: boolean;
}
export interface LoginResponse { token: string; user: AuthUser; }
