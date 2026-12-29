import { useEffect, useMemo, useState } from 'react';
import { loadAppData, postJson } from './api';
import type { AppData, Building, CollectiveCase, EnergyBill } from './types';

type Tab = 'dashboard' | 'buildings' | 'cases' | 'defects' | 'energy';

const TABS: { id: Tab; label: string }[] = [
  { id: 'dashboard', label: 'לוח בקרה' },
  { id: 'buildings', label: 'בניינים ודיירים' },
  { id: 'cases', label: 'תיקים קולקטיביים' },
  { id: 'defects', label: 'ליקויי בנייה' },
  { id: 'energy', label: 'חשבונות חימום/אנרגיה' },
];

const CASE_TYPE: Record<string, string> = {
  DEFECT: 'ליקויי בנייה', ENERGY: 'אנרגיה/חימום', CONTRACT: 'חוזה',
  INSURANCE: 'ביטוח', MAINTENANCE: 'תחזוקה', OTHER: 'אחר',
};
const STATUS: Record<string, string> = {
  OPEN: 'פתוח', WAITING_COUNTERPARTY: 'ממתין לצד שכנגד', ESCALATED: 'הוסלם',
  RESOLVED: 'נפתר', REJECTED: 'נדחה', CLOSED: 'סגור',
  REPORTED: 'דווח', GROUPED: 'קובץ לתיק', SENT_TO_COUNTERPARTY: 'נשלח לקבלן',
  REPAIR_SCHEDULED: 'תיקון נקבע', FIXED: 'תוקן',
};
const URGENCY: Record<string, string> = {
  OVERDUE: 'באיחור!', DUE_SOON: 'מועד קרוב', ON_TRACK: 'במסלול', NO_DEADLINE: 'בלי מועד', CLOSED: 'סגור',
};
const FLAG: Record<string, string> = {
  UNIT_RATE_ABOVE_MEDIAN: 'תעריף גבוה מהחציון',
  ESTIMATED_READING: 'קריאה משוערת',
  CHARGED_WITH_ZERO_CONSUMPTION: 'חויב בלי צריכה',
};

function money(amount: number | null, currency: string): string {
  if (amount == null) return '—';
  return new Intl.NumberFormat('he-IL', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
}

export default function App() {
  const [data, setData] = useState<AppData | null>(null);
  const [tab, setTab] = useState<Tab>('dashboard');
  const [notice, setNotice] = useState<string>('');

  useEffect(() => { loadAppData().then(setData); }, []);

  const buildingById = useMemo(() => {
    const map = new Map<number, Building>();
    data?.buildings.forEach((b) => map.set(b.id, b));
    return map;
  }, [data]);

  if (!data) return <div className="loading">טוען…</div>;

  async function refresh(message: string) {
    setNotice(message);
    setData(await loadAppData());
  }

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>כוח קולקטיבי לבניין</h1>
          <p>Building Collective — ראיות, מועדים, צד שכנגד, פעולה משותפת, תוצאה</p>
        </div>
        <span className={data.demoMode ? 'badge warn' : 'badge ok'}>
          {data.demoMode ? 'מצב הדגמה — ה־backend לא מחובר' : 'מחובר ל־backend'}
        </span>
      </header>

      {notice && <div className="notice" role="status">{notice}</div>}

      <nav className="tabs" aria-label="ניווט ראשי">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'tab active' : 'tab'} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'dashboard' && <Dashboard data={data} go={setTab} />}
      {tab === 'buildings' && <Buildings data={data} refresh={refresh} />}
      {tab === 'cases' && <Cases data={data} buildingById={buildingById} refresh={refresh} />}
      {tab === 'defects' && <Defects data={data} refresh={refresh} />}
      {tab === 'energy' && <Energy data={data} buildingById={buildingById} refresh={refresh} />}

      <footer>
        לא ייעוץ משפטי/הנדסי. מכתבים הם טיוטות לאישור הוועד/האגודה. המערכת לא מחזיקה כספי דיירים.
      </footer>
    </div>
  );
}

function Dashboard({ data, go }: { data: AppData; go: (t: Tab) => void }) {
  const d = data.dashboard;
  const cards = [
    { label: 'בניינים', value: d.buildings, tab: 'buildings' as Tab },
    { label: 'דיירים רשומים', value: d.residents, tab: 'buildings' as Tab },
    { label: 'תיקים פתוחים', value: d.openCases, tab: 'cases' as Tab },
    { label: 'דיווחי ליקויים', value: d.defectReports, tab: 'defects' as Tab },
    { label: 'חשבונות אנרגיה', value: d.energyBills, tab: 'energy' as Tab },
    { label: 'חריגות אנרגיה', value: d.energyAnomalies, tab: 'energy' as Tab },
  ];
  return (
    <main>
      <section className="cards">
        {cards.map((c) => (
          <button key={c.label} className="card stat" onClick={() => go(c.tab)}>
            <strong>{c.value}</strong><span>{c.label}</span>
          </button>
        ))}
      </section>
      <section className="panel">
        <h2>מועדים דחופים</h2>
        {d.urgentCases.length === 0 && <p>אין תיקים במועד קרוב.</p>}
        {d.urgentCases.map((c) => <CaseRow key={c.id} c={c} currency="ILS" />)}
      </section>
      <section className="panel">
        <h2>איך זה עובד</h2>
        <ol className="steps">
          <li>דיירים מדווחים ליקוי או מעלים חשבון.</li>
          <li>המערכת מקבצת דיווחים לתיק אחד עם ראיות ומועד אחרון.</li>
          <li>הבניין פועל יחד מול הקבלן / הספק / חברת הניהול.</li>
          <li>התוצאה מתועדת ומצטברת לידע לבניינים הבאים.</li>
        </ol>
      </section>
    </main>
  );
}

function CaseRow({ c, currency }: { c: CollectiveCase; currency: string }) {
  return (
    <article className="row">
      <div>
        <strong>{c.title}</strong>
        <div className="muted">{c.buildingName} · {CASE_TYPE[c.type] ?? c.type} · מול {c.counterparty}</div>
        {c.nextAction && <div>הצעד הבא: {c.nextAction}</div>}
      </div>
      <div className="row-side">
        <span className={`pill urgency-${c.urgency}`}>{URGENCY[c.urgency] ?? c.urgency}</span>
        <span>{STATUS[c.status] ?? c.status}</span>
        {c.deadline && <span>מועד: {c.deadline}</span>}
        <span>{c.affectedUnits} דירות מושפעות</span>
        {c.amountInDispute != null && <span>במחלוקת: {money(c.amountInDispute, currency)}</span>}
      </div>
    </article>
  );
}

function Buildings({ data, refresh }: { data: AppData; refresh: (m: string) => void }) {
  const [form, setForm] = useState({ name: '', addressLine: '', city: '', countryCode: 'IL', currency: 'ILS', governanceType: 'VAAD_BAYIT', unitCount: '' });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const payload = { ...form, locale: form.countryCode === 'GB' ? 'en-GB' : 'he-IL', unitCount: form.unitCount ? Number(form.unitCount) : null };
    if (data.demoMode) { refresh('במצב הדגמה הבניין לא נשמר. הפעילו את ה־backend כדי לשמור.'); return; }
    await postJson('/api/buildings', payload);
    refresh('הבניין נוסף.');
  }

  return (
    <main className="grid-2">
      <section className="panel">
        <h2>בניינים</h2>
        {data.buildings.map((b) => (
          <article key={b.id} className="row">
            <div>
              <strong>{b.name}</strong>
              <div className="muted">{b.addressLine}, {b.city} · {b.countryCode} · {b.governanceType}</div>
              <div className="muted">
                יחידות במערכת: {data.units.filter((u) => u.buildingId === b.id).length}
                {b.unitCount ? ` מתוך ${b.unitCount}` : ''} ·
                דיירים: {data.residents.filter((r) => r.buildingId === b.id).length}
              </div>
              <ul className="compact">
                {data.residents.filter((r) => r.buildingId === b.id).map((r) => (
                  <li key={r.id}>{r.fullName} — {r.role}{r.unitLabel ? ` · יחידה ${r.unitLabel}` : ''}</li>
                ))}
              </ul>
            </div>
            <span className="pill">{b.currency}</span>
          </article>
        ))}
      </section>
      <section className="panel">
        <h2>הוספת בניין</h2>
        <form onSubmit={submit} className="form">
          <label>שם הבניין<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label>כתובת<input required value={form.addressLine} onChange={(e) => setForm({ ...form, addressLine: e.target.value })} /></label>
          <label>עיר<input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></label>
          <label>מדינה
            <select value={form.countryCode} onChange={(e) => setForm({ ...form, countryCode: e.target.value, currency: e.target.value === 'GB' ? 'GBP' : 'ILS', governanceType: e.target.value === 'GB' ? 'RESIDENTS_ASSOCIATION' : 'VAAD_BAYIT' })}>
              <option value="IL">ישראל (IL)</option>
              <option value="GB">בריטניה / לונדון (GB)</option>
            </select>
          </label>
          <label>מספר דירות<input type="number" min="1" value={form.unitCount} onChange={(e) => setForm({ ...form, unitCount: e.target.value })} /></label>
          <button className="primary" type="submit">הוספה</button>
        </form>
      </section>
    </main>
  );
}

function Cases({ data, buildingById, refresh }: { data: AppData; buildingById: Map<number, Building>; refresh: (m: string) => void }) {
  const [form, setForm] = useState({ buildingId: '', type: 'DEFECT', title: '', counterparty: '', deadline: '', affectedUnits: '' });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (data.demoMode) { refresh('במצב הדגמה התיק לא נשמר. הפעילו את ה־backend כדי לשמור.'); return; }
    await postJson('/api/cases', {
      buildingId: Number(form.buildingId || data.buildings[0]?.id), type: form.type,
      title: form.title, counterparty: form.counterparty,
      deadline: form.deadline || null,
      affectedUnits: form.affectedUnits ? Number(form.affectedUnits) : 0,
    });
    refresh('התיק נפתח.');
  }
  return (
    <main className="grid-2">
      <section className="panel">
        <h2>תיקים קולקטיביים</h2>
        {data.cases.map((c) => <CaseRow key={c.id} c={c} currency={buildingById.get(c.buildingId)?.currency ?? 'ILS'} />)}
      </section>
      <section className="panel">
        <h2>פתיחת תיק</h2>
        <form onSubmit={submit} className="form">
          <label>בניין
            <select value={form.buildingId} onChange={(e) => setForm({ ...form, buildingId: e.target.value })}>
              <option value="">בחירה…</option>
              {data.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label>סוג
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {Object.entries(CASE_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label>כותרת<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label>צד שכנגד<input required value={form.counterparty} onChange={(e) => setForm({ ...form, counterparty: e.target.value })} placeholder="קבלן / ספק חימום / חברת ניהול" /></label>
          <label>מועד אחרון<input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></label>
          <label>דירות מושפעות<input type="number" min="0" value={form.affectedUnits} onChange={(e) => setForm({ ...form, affectedUnits: e.target.value })} /></label>
          <button className="primary" type="submit">פתיחת תיק</button>
        </form>
      </section>
    </main>
  );
}

function Defects({ data, refresh }: { data: AppData; refresh: (m: string) => void }) {
  const [form, setForm] = useState({ buildingId: '', title: '', systemArea: '', commonProperty: false, severity: 'MEDIUM' });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (data.demoMode) { refresh('במצב הדגמה הדיווח לא נשמר. הפעילו את ה־backend כדי לשמור.'); return; }
    await postJson('/api/defects', {
      buildingId: Number(form.buildingId || data.buildings[0]?.id),
      title: form.title, systemArea: form.systemArea,
      commonProperty: form.commonProperty, severity: form.severity,
    });
    refresh('הדיווח נוסף.');
  }
  return (
    <main className="grid-2">
      <section className="panel">
        <h2>דיווחי ליקויים</h2>
        {data.defects.map((d) => (
          <article key={d.id} className="row">
            <div>
              <strong>{d.title}</strong>
              <div className="muted">{d.systemArea}{d.location ? ` · ${d.location}` : ''}{d.unitLabel ? ` · יחידה ${d.unitLabel}` : ''}{d.commonProperty ? ' · רכוש משותף' : ''}</div>
              {d.description && <div>{d.description}</div>}
              {d.alsoReportedBy > 0 && <div className="muted">עוד {d.alsoReportedBy} דירות מדווחות אותו דבר — זה דפוס, לא מקרה בודד.</div>}
            </div>
            <div className="row-side">
              <span className={`pill sev-${d.severity}`}>{d.severity}</span>
              <span>{STATUS[d.status] ?? d.status}</span>
              {d.warrantyDeadline && <span>אחריות עד {d.warrantyDeadline}</span>}
            </div>
          </article>
        ))}
      </section>
      <section className="panel">
        <h2>דיווח ליקוי</h2>
        <form onSubmit={submit} className="form">
          <label>בניין
            <select value={form.buildingId} onChange={(e) => setForm({ ...form, buildingId: e.target.value })}>
              <option value="">בחירה…</option>
              {data.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label>כותרת<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label>מערכת/אזור<input required value={form.systemArea} onChange={(e) => setForm({ ...form, systemArea: e.target.value })} placeholder="איטום / אינסטלציה / מעלית / רכוש משותף" /></label>
          <label>חומרה
            <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
              <option value="LOW">נמוכה</option><option value="MEDIUM">בינונית</option>
              <option value="HIGH">גבוהה</option><option value="CRITICAL">קריטית</option>
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={form.commonProperty} onChange={(e) => setForm({ ...form, commonProperty: e.target.checked })} /> רכוש משותף</label>
          <button className="primary" type="submit">שליחת דיווח</button>
        </form>
      </section>
    </main>
  );
}

function Energy({ data, buildingById, refresh }: { data: AppData; buildingById: Map<number, Building>; refresh: (m: string) => void }) {
  const [form, setForm] = useState({ buildingId: '', supplier: '', unitRate: '', totalAmount: '', estimatedReading: false });
  const median = useMemo(() => {
    const rates = data.energyBills.map((b) => b.unitRate).sort((a, b) => a - b);
    return rates.length ? rates[Math.floor(rates.length / 2)] : null;
  }, [data.energyBills]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (data.demoMode) { refresh('במצב הדגמה החשבון לא נשמר. הפעילו את ה־backend כדי לשמור.'); return; }
    const today = new Date().toISOString().slice(0, 10);
    await postJson('/api/energy-bills', {
      buildingId: Number(form.buildingId || data.buildings[0]?.id),
      energyType: 'HEAT', supplier: form.supplier,
      periodStart: today, periodEnd: today,
      unitRate: Number(form.unitRate),
      totalAmount: form.totalAmount ? Number(form.totalAmount) : null,
      estimatedReading: form.estimatedReading,
    });
    refresh('החשבון נוסף להשוואה.');
  }

  return (
    <main className="grid-2">
      <section className="panel">
        <h2>השוואת חשבונות</h2>
        <p className="muted">
          אי אפשר להחליף ספק חימום משותף — לכן ההשוואה היא ראיה לערעור ולתלונה קולקטיבית, לא קנייה במקום אחר.
          {median != null && <> חציון תעריף יחידה בחשבונות המוצגים: <strong>{median}</strong>.</>}
        </p>
        {data.energyBills.map((b: EnergyBill) => (
          <article key={b.id} className={b.anomaly ? 'row anomaly' : 'row'}>
            <div>
              <strong>{b.supplier}</strong>
              <div className="muted">
                {buildingById.get(b.buildingId)?.name}{b.unitLabel ? ` · ${b.unitLabel}` : ''} · {b.periodStart} – {b.periodEnd}
              </div>
              <div>
                תעריף יחידה: {b.unitRate}
                {b.deviationPercent != null && <> · סטייה מהחציון: {b.deviationPercent}%</>}
                {b.totalAmount != null && <> · סה״כ {money(b.totalAmount, buildingById.get(b.buildingId)?.currency ?? 'GBP')}</>}
              </div>
              {b.flags.length > 0 && (
                <div className="flags">{b.flags.map((f) => <span key={f} className="pill warn-pill">{FLAG[f] ?? f}</span>)}</div>
              )}
            </div>
            {b.anomaly && <span className="pill urgency-OVERDUE">חריגה</span>}
          </article>
        ))}
      </section>
      <section className="panel">
        <h2>הוספת חשבון להשוואה</h2>
        <form onSubmit={submit} className="form">
          <label>בניין
            <select value={form.buildingId} onChange={(e) => setForm({ ...form, buildingId: e.target.value })}>
              <option value="">בחירה…</option>
              {data.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label>ספק<input required value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} /></label>
          <label>תעריף יחידה (למשל p/kWh)<input required type="number" step="0.01" min="0" value={form.unitRate} onChange={(e) => setForm({ ...form, unitRate: e.target.value })} /></label>
          <label>סכום כולל<input type="number" step="0.01" min="0" value={form.totalAmount} onChange={(e) => setForm({ ...form, totalAmount: e.target.value })} /></label>
          <label className="check"><input type="checkbox" checked={form.estimatedReading} onChange={(e) => setForm({ ...form, estimatedReading: e.target.checked })} /> קריאה משוערת</label>
          <button className="primary" type="submit">הוספה להשוואה</button>
        </form>
      </section>
    </main>
  );
}
