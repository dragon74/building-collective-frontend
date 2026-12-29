export type Lang = 'he' | 'en';

const STORAGE_KEY = 'bc_lang';

export function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'he' || saved === 'en') return saved;
  } catch { /* storage unavailable */ }
  const locales = navigator.languages?.length ? navigator.languages : [navigator.language];
  return locales.some((l) => l?.toLowerCase().startsWith('he')) ? 'he' : 'en';
}

export function persistLang(lang: Lang): void {
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* ignore */ }
}

export function localeOf(lang: Lang): string {
  return lang === 'he' ? 'he-IL' : 'en-GB';
}

const he = {
  title: 'כוח קולקטיבי לבניין',
  tagline: 'Building Collective — ראיות, מועדים, צד שכנגד, פעולה משותפת, תוצאה',
  loginTagline: 'Building Collective — ליקויי בנייה, חשבונות חימום, ופעולה משותפת של דיירים מול צד חזק יותר.',
  mainNav: 'ניווט ראשי',
  tabs: {
    dashboard: 'לוח בקרה', buildings: 'בניינים ודיירים', cases: 'תיקים קולקטיביים',
    defects: 'ליקויי בנייה', energy: 'חשבונות חימום/אנרגיה',
  },
  demoBadge: 'מצב הדגמה — נתונים לדוגמה בלבד',
  connectedBadge: 'מחובר ל־backend',
  logout: 'יציאה',
  backToLogin: 'חזרה למסך הכניסה',
  retry: 'ניסיון נוסף',
  loading: 'טוען… (בגרסה החינמית ההתעוררות הראשונה יכולה לקחת כדקה)',
  backendUnavailable: 'השרת לא מגיב כרגע. בגרסה החינמית הוא נרדם אחרי חוסר פעילות וההתעוררות לוקחת כדקה — נסו שוב בעוד רגע.',
  loadFailed: 'שגיאה בטעינת הנתונים. נסו שוב.',
  footer: 'לא ייעוץ משפטי/הנדסי. מכתבים הם טיוטות לאישור הוועד/האגודה. המערכת לא מחזיקה כספי דיירים.',
  login: {
    needGoogle: 'כדי להיכנס צריך חשבון Google. כל כניסה נרשמת ביומן הכניסות של המערכת.',
    connecting: 'מתחבר…',
    notConfigured: 'כניסת Google עדיין לא הוגדרה (חסר VITE_GOOGLE_CLIENT_ID). אפשר לצפות במצב הדגמה עם נתונים לדוגמה בלבד.',
    enterDemo: 'כניסה למצב הדגמה',
    serverWaking: 'השרת מתעורר (גרסה חינמית) — המתינו כדקה ונסו שוב.',
    failed: 'הכניסה נכשלה. נסו שוב.',
    scriptFailed: 'לא הצלחנו לטעון את כניסת Google. בדקו חיבור ונסו שוב.',
  },
  dashboard: {
    buildings: 'בניינים', residents: 'דיירים רשומים', openCases: 'תיקים פתוחים',
    defectReports: 'דיווחי ליקויים', energyBills: 'חשבונות אנרגיה', energyAnomalies: 'חריגות אנרגיה',
    urgentDeadlines: 'מועדים דחופים', noUrgent: 'אין תיקים במועד קרוב.',
    howItWorks: 'איך זה עובד',
    steps: [
      'דיירים מדווחים ליקוי או מעלים חשבון.',
      'המערכת מקבצת דיווחים לתיק אחד עם ראיות ומועד אחרון.',
      'הבניין פועל יחד מול הקבלן / הספק / חברת הניהול.',
      'התוצאה מתועדת ומצטברת לידע לבניינים הבאים.',
    ],
  },
  caseType: {
    DEFECT: 'ליקויי בנייה', ENERGY: 'אנרגיה/חימום', CONTRACT: 'חוזה',
    INSURANCE: 'ביטוח', MAINTENANCE: 'תחזוקה', OTHER: 'אחר',
  } as Record<string, string>,
  status: {
    OPEN: 'פתוח', WAITING_COUNTERPARTY: 'ממתין לצד שכנגד', ESCALATED: 'הוסלם',
    RESOLVED: 'נפתר', REJECTED: 'נדחה', CLOSED: 'סגור',
    REPORTED: 'דווח', GROUPED: 'קובץ לתיק', SENT_TO_COUNTERPARTY: 'נשלח לקבלן',
    REPAIR_SCHEDULED: 'תיקון נקבע', FIXED: 'תוקן',
  } as Record<string, string>,
  urgency: {
    OVERDUE: 'באיחור!', DUE_SOON: 'מועד קרוב', ON_TRACK: 'במסלול', NO_DEADLINE: 'בלי מועד', CLOSED: 'סגור',
  } as Record<string, string>,
  flag: {
    UNIT_RATE_ABOVE_MEDIAN: 'תעריף גבוה מהחציון',
    ESTIMATED_READING: 'קריאה משוערת',
    CHARGED_WITH_ZERO_CONSUMPTION: 'חויב בלי צריכה',
  } as Record<string, string>,
  severity: { LOW: 'נמוכה', MEDIUM: 'בינונית', HIGH: 'גבוהה', CRITICAL: 'קריטית' } as Record<string, string>,
  role: { COMMITTEE: 'ועד', OWNER: 'בעל דירה', TENANT: 'שוכר', DIRECTOR: 'דירקטור', RESIDENT: 'דייר' } as Record<string, string>,
  governance: { VAAD_BAYIT: 'ועד בית', RESIDENTS_ASSOCIATION: 'אגודת דיירים', RMC: 'חברת ניהול דיירים', RTM: 'ניהול עצמי (RTM)' } as Record<string, string>,
  caseRow: {
    against: 'מול {counterparty}', nextAction: 'הצעד הבא: {action}',
    deadline: 'מועד: {date}', affectedUnits: '{n} דירות מושפעות', inDispute: 'במחלוקת: {amount}',
  },
  buildings: {
    heading: 'בניינים', addHeading: 'הוספת בניין',
    unitsInSystem: 'יחידות במערכת: {n}', ofTotal: ' מתוך {n}', residents: 'דיירים: {n}',
    unit: 'יחידה {label}',
    name: 'שם הבניין', address: 'כתובת', city: 'עיר', country: 'מדינה',
    israel: 'ישראל (IL)', britain: 'בריטניה / לונדון (GB)',
    unitCount: 'מספר דירות', add: 'הוספה',
    demoNotSaved: 'במצב הדגמה הבניין לא נשמר. הפעילו את ה־backend כדי לשמור.',
    added: 'הבניין נוסף.',
  },
  cases: {
    heading: 'תיקים קולקטיביים', openHeading: 'פתיחת תיק',
    building: 'בניין', choose: 'בחירה…', type: 'סוג', title: 'כותרת',
    counterparty: 'צד שכנגד', counterpartyPlaceholder: 'קבלן / ספק חימום / חברת ניהול',
    deadline: 'מועד אחרון', affectedUnits: 'דירות מושפעות', open: 'פתיחת תיק',
    demoNotSaved: 'במצב הדגמה התיק לא נשמר. הפעילו את ה־backend כדי לשמור.',
    opened: 'התיק נפתח.',
  },
  defects: {
    heading: 'דיווחי ליקויים', reportHeading: 'דיווח ליקוי',
    unit: 'יחידה {label}', commonProperty: 'רכוש משותף',
    alsoReported: 'עוד {n} דירות מדווחות אותו דבר — זה דפוס, לא מקרה בודד.',
    warrantyUntil: 'אחריות עד {date}',
    building: 'בניין', choose: 'בחירה…', title: 'כותרת',
    systemArea: 'מערכת/אזור', systemAreaPlaceholder: 'איטום / אינסטלציה / מעלית / רכוש משותף',
    severityLabel: 'חומרה', submit: 'שליחת דיווח',
    demoNotSaved: 'במצב הדגמה הדיווח לא נשמר. הפעילו את ה־backend כדי לשמור.',
    added: 'הדיווח נוסף.',
  },
  energy: {
    heading: 'השוואת חשבונות', addHeading: 'הוספת חשבון להשוואה',
    intro: 'אי אפשר להחליף ספק חימום משותף — לכן ההשוואה היא ראיה לערעור ולתלונה קולקטיבית, לא קנייה במקום אחר.',
    median: 'חציון תעריף יחידה בחשבונות המוצגים:',
    unitRate: 'תעריף יחידה: {rate}', deviation: 'סטייה מהחציון: {pct}%',
    total: 'סה״כ {amount}', anomaly: 'חריגה',
    building: 'בניין', choose: 'בחירה…', supplier: 'ספק',
    unitRateLabel: 'תעריף יחידה (למשל p/kWh)', totalAmount: 'סכום כולל',
    estimatedReading: 'קריאה משוערת', add: 'הוספה להשוואה',
    demoNotSaved: 'במצב הדגמה החשבון לא נשמר. הפעילו את ה־backend כדי לשמור.',
    added: 'החשבון נוסף להשוואה.',
  },
};

export type Dict = typeof he;

const en: Dict = {
  title: 'Building Collective',
  tagline: 'Evidence, deadlines, counterparty, collective action, outcome',
  loginTagline: 'Construction defects, heating bills, and residents acting together against a stronger counterparty.',
  mainNav: 'Main navigation',
  tabs: {
    dashboard: 'Dashboard', buildings: 'Buildings & residents', cases: 'Collective cases',
    defects: 'Construction defects', energy: 'Heating / energy bills',
  },
  demoBadge: 'Demo mode — sample data only',
  connectedBadge: 'Connected to backend',
  logout: 'Log out',
  backToLogin: 'Back to login screen',
  retry: 'Try again',
  loading: 'Loading… (on the free tier the first wake-up can take about a minute)',
  backendUnavailable: 'The server is not responding right now. On the free tier it sleeps after inactivity and waking takes about a minute — try again shortly.',
  loadFailed: 'Error loading data. Please try again.',
  footer: 'Not legal/engineering advice. Letters are drafts for committee/association approval. The system does not hold residents’ money.',
  login: {
    needGoogle: 'Sign in with a Google account. Every login is recorded in the system login log.',
    connecting: 'Connecting…',
    notConfigured: 'Google sign-in is not configured yet (missing VITE_GOOGLE_CLIENT_ID). You can view demo mode with sample data only.',
    enterDemo: 'Enter demo mode',
    serverWaking: 'The server is waking up (free tier) — wait about a minute and try again.',
    failed: 'Login failed. Please try again.',
    scriptFailed: 'Could not load Google sign-in. Check your connection and try again.',
  },
  dashboard: {
    buildings: 'Buildings', residents: 'Registered residents', openCases: 'Open cases',
    defectReports: 'Defect reports', energyBills: 'Energy bills', energyAnomalies: 'Energy anomalies',
    urgentDeadlines: 'Urgent deadlines', noUrgent: 'No cases with a near deadline.',
    howItWorks: 'How it works',
    steps: [
      'Residents report a defect or upload a bill.',
      'The system groups reports into one case with evidence and a deadline.',
      'The building acts together against the contractor / supplier / managing agent.',
      'The outcome is documented and builds knowledge for the next buildings.',
    ],
  },
  caseType: {
    DEFECT: 'Construction defects', ENERGY: 'Energy/heating', CONTRACT: 'Contract',
    INSURANCE: 'Insurance', MAINTENANCE: 'Maintenance', OTHER: 'Other',
  },
  status: {
    OPEN: 'Open', WAITING_COUNTERPARTY: 'Waiting for counterparty', ESCALATED: 'Escalated',
    RESOLVED: 'Resolved', REJECTED: 'Rejected', CLOSED: 'Closed',
    REPORTED: 'Reported', GROUPED: 'Grouped into case', SENT_TO_COUNTERPARTY: 'Sent to contractor',
    REPAIR_SCHEDULED: 'Repair scheduled', FIXED: 'Fixed',
  },
  urgency: {
    OVERDUE: 'Overdue!', DUE_SOON: 'Due soon', ON_TRACK: 'On track', NO_DEADLINE: 'No deadline', CLOSED: 'Closed',
  },
  flag: {
    UNIT_RATE_ABOVE_MEDIAN: 'Unit rate above median',
    ESTIMATED_READING: 'Estimated reading',
    CHARGED_WITH_ZERO_CONSUMPTION: 'Charged with zero consumption',
  },
  severity: { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High', CRITICAL: 'Critical' },
  role: { COMMITTEE: 'Committee', OWNER: 'Owner', TENANT: 'Tenant', DIRECTOR: 'Director', RESIDENT: 'Resident' },
  governance: { VAAD_BAYIT: 'Vaad bayit (building committee)', RESIDENTS_ASSOCIATION: 'Residents’ association', RMC: 'Residents’ management company', RTM: 'Right to manage (RTM)' },
  caseRow: {
    against: 'vs {counterparty}', nextAction: 'Next step: {action}',
    deadline: 'Deadline: {date}', affectedUnits: '{n} units affected', inDispute: 'In dispute: {amount}',
  },
  buildings: {
    heading: 'Buildings', addHeading: 'Add a building',
    unitsInSystem: 'Units in system: {n}', ofTotal: ' of {n}', residents: 'Residents: {n}',
    unit: 'Unit {label}',
    name: 'Building name', address: 'Address', city: 'City', country: 'Country',
    israel: 'Israel (IL)', britain: 'UK / London (GB)',
    unitCount: 'Number of units', add: 'Add',
    demoNotSaved: 'In demo mode the building is not saved. Run the backend to save.',
    added: 'Building added.',
  },
  cases: {
    heading: 'Collective cases', openHeading: 'Open a case',
    building: 'Building', choose: 'Choose…', type: 'Type', title: 'Title',
    counterparty: 'Counterparty', counterpartyPlaceholder: 'Contractor / heat supplier / managing agent',
    deadline: 'Deadline', affectedUnits: 'Units affected', open: 'Open case',
    demoNotSaved: 'In demo mode the case is not saved. Run the backend to save.',
    opened: 'Case opened.',
  },
  defects: {
    heading: 'Defect reports', reportHeading: 'Report a defect',
    unit: 'Unit {label}', commonProperty: 'Common property',
    alsoReported: '{n} more units report the same thing — that is a pattern, not an isolated case.',
    warrantyUntil: 'Warranty until {date}',
    building: 'Building', choose: 'Choose…', title: 'Title',
    systemArea: 'System/area', systemAreaPlaceholder: 'Waterproofing / plumbing / lift / common property',
    severityLabel: 'Severity', submit: 'Submit report',
    demoNotSaved: 'In demo mode the report is not saved. Run the backend to save.',
    added: 'Report added.',
  },
  energy: {
    heading: 'Bill comparison', addHeading: 'Add a bill to compare',
    intro: 'You cannot switch a communal heat supplier — so comparison is evidence for a challenge and collective complaint, not shopping elsewhere.',
    median: 'Median unit rate in the bills shown:',
    unitRate: 'Unit rate: {rate}', deviation: 'Deviation from median: {pct}%',
    total: 'Total {amount}', anomaly: 'Anomaly',
    building: 'Building', choose: 'Choose…', supplier: 'Supplier',
    unitRateLabel: 'Unit rate (e.g. p/kWh)', totalAmount: 'Total amount',
    estimatedReading: 'Estimated reading', add: 'Add to comparison',
    demoNotSaved: 'In demo mode the bill is not saved. Run the backend to save.',
    added: 'Bill added to comparison.',
  },
};

export const STRINGS: Record<Lang, Dict> = { he, en };

export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}
