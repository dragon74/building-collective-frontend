export interface Building {
  id: number; name: string; addressLine: string; city: string;
  countryCode: string; currency: string; locale: string; governanceType: string;
  unitCount: number | null; occupiedFrom: string | null;
  developerName: string | null; managingAgentName: string | null;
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
}
export interface AppData {
  dashboard: Dashboard; buildings: Building[]; units: Unit[];
  residents: Resident[]; cases: CollectiveCase[]; defects: DefectReport[];
  energyBills: EnergyBill[]; demoMode: boolean;
}

export interface AuthUser {
  id: number; email: string; name: string | null; picture: string | null;
  createdAt: string; lastLoginAt: string | null; loginCount: number; admin: boolean;
}
export interface LoginResponse { token: string; user: AuthUser; }
