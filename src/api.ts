import type { AppData, Building, CollectiveCase, Dashboard, DefectReport, EnergyBill, Resident, Unit } from './types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return res.json() as Promise<T>;
}

export async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return res.json() as Promise<T>;
}

/** Load everything from the backend; fall back to demo data if it is down. */
export async function loadAppData(): Promise<AppData> {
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
    for (const b of buildings) {
      units.push(...(await getJson<Unit[]>(`/api/buildings/${b.id}/units`)));
      residents.push(...(await getJson<Resident[]>(`/api/buildings/${b.id}/residents`)));
    }
    return { dashboard, buildings, units, residents, cases, defects, energyBills, demoMode: false };
  } catch {
    return demoData();
  }
}

function demoData(): AppData {
  const buildings: Building[] = [
    { id: 1, name: 'מגדלי הים התיכון — בניין A', addressLine: 'הרצל 12', city: 'חיפה', countryCode: 'IL', currency: 'ILS', locale: 'he-IL', governanceType: 'VAAD_BAYIT', unitCount: 48, occupiedFrom: '2026-02-01', developerName: 'יזם לדוגמה בע"מ', managingAgentName: null },
    { id: 2, name: 'Riverside Court', addressLine: '10 Thames Path', city: 'London', countryCode: 'GB', currency: 'GBP', locale: 'en-GB', governanceType: 'RESIDENTS_ASSOCIATION', unitCount: 86, occupiedFrom: '2024-12-01', developerName: 'Example Developer Ltd', managingAgentName: 'Example Managing Agent' },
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
    dashboard: { buildings: 2, units: units.length, residents: residents.length, openCases: 2, defectReports: defects.length, energyBills: energyBills.length, energyAnomalies: 1, urgentCases: [cases[0]] },
    buildings, units, residents, cases, defects, energyBills, demoMode: true,
  };
}
