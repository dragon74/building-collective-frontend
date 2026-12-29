import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackendUnavailableError, GOOGLE_CLIENT_ID, UnauthorizedError, clearSession,
  getStoredUser, getToken, loadAppData, loginWithGoogle, postJson,
} from './api';
import { STRINGS, detectLang, fill, localeOf, persistLang } from './i18n';
import type { Dict, Lang } from './i18n';
import type { AppData, AuthUser, Building, CollectiveCase, EnergyBill } from './types';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, options: Record<string, unknown>) => void;
          disableAutoSelect: () => void;
        };
      };
    };
  }
}

type Tab = 'dashboard' | 'buildings' | 'cases' | 'defects' | 'energy';
const TAB_IDS: Tab[] = ['dashboard', 'buildings', 'cases', 'defects', 'energy'];

type NoticeKey = 'buildingDemo' | 'buildingAdded' | 'caseDemo' | 'caseOpened'
  | 'defectDemo' | 'defectAdded' | 'energyDemo' | 'energyAdded';

function noticeText(t: Dict, key: NoticeKey): string {
  switch (key) {
    case 'buildingDemo': return t.buildings.demoNotSaved;
    case 'buildingAdded': return t.buildings.added;
    case 'caseDemo': return t.cases.demoNotSaved;
    case 'caseOpened': return t.cases.opened;
    case 'defectDemo': return t.defects.demoNotSaved;
    case 'defectAdded': return t.defects.added;
    case 'energyDemo': return t.energy.demoNotSaved;
    case 'energyAdded': return t.energy.added;
  }
}

function money(lang: Lang, amount: number | null, currency: string): string {
  if (amount == null) return '—';
  return new Intl.NumberFormat(localeOf(lang), { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
}
function num(lang: Lang, value: number): string {
  return new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: 2 }).format(value);
}
function fmtDate(lang: Lang, iso: string | null): string {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso
    : new Intl.DateTimeFormat(localeOf(lang), { dateStyle: 'medium' }).format(d);
}

function LangToggle({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  return (
    <div className="lang-toggle" role="group" aria-label="Language / שפה">
      <button type="button" className={lang === 'he' ? 'lang-btn active' : 'lang-btn'}
        aria-pressed={lang === 'he'} onClick={() => setLang('he')}>עברית</button>
      <button type="button" className={lang === 'en' ? 'lang-btn active' : 'lang-btn'}
        aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button>
    </div>
  );
}

export default function App() {
  const [lang, setLangState] = useState<Lang>(() => detectLang());
  const t = STRINGS[lang];
  const setLang = useCallback((l: Lang) => { persistLang(l); setLangState(l); }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'he' ? 'he' : 'en';
    document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
    document.title = lang === 'he' ? 'כוח קולקטיבי לבניין | Building Collective' : 'Building Collective';
  }, [lang]);

  const [data, setData] = useState<AppData | null>(null);
  const [tab, setTab] = useState<Tab>('dashboard');
  const [notice, setNotice] = useState<NoticeKey | null>(null);
  const [user, setUser] = useState<AuthUser | null>(() => (getToken() ? getStoredUser() : null));
  const [demoChosen, setDemoChosen] = useState(false);
  const [loadError, setLoadError] = useState<'backend' | 'generic' | null>(null);
  const loginConfigured = GOOGLE_CLIENT_ID.trim() !== '';
  const allowDemo = !loginConfigured && demoChosen;

  useEffect(() => {
    const onUnauthorized = () => { setUser(null); setData(null); };
    window.addEventListener('bc-unauthorized', onUnauthorized);
    return () => window.removeEventListener('bc-unauthorized', onUnauthorized);
  }, []);

  useEffect(() => {
    if (!user && !allowDemo) return;
    setLoadError(null);
    loadAppData(allowDemo).then(setData).catch((e) => {
      if (e instanceof UnauthorizedError) { setUser(null); setData(null); }
      else if (e instanceof BackendUnavailableError) setLoadError('backend');
      else setLoadError('generic');
    });
  }, [user, allowDemo]);

  const buildingById = useMemo(() => {
    const map = new Map<number, Building>();
    data?.buildings.forEach((b) => map.set(b.id, b));
    return map;
  }, [data]);

  const refresh = useCallback(async (key: NoticeKey) => {
    setNotice(key);
    try { setData(await loadAppData(allowDemo)); }
    catch (e) { if (e instanceof UnauthorizedError) { setUser(null); setData(null); } }
  }, [allowDemo]);

  function logout() {
    clearSession();
    window.google?.accounts.id.disableAutoSelect();
    setUser(null);
    setData(null);
    setDemoChosen(false);
  }

  if (!user && !allowDemo) {
    return (
      <LoginScreen
        t={t} lang={lang} setLang={setLang}
        configured={loginConfigured}
        onLogin={(u) => { setUser(u); setData(null); }}
        onDemo={() => setDemoChosen(true)}
      />
    );
  }
  if (loadError) {
    return (
      <div className="login-wrap">
        <div className="login-card">
          <LangToggle lang={lang} setLang={setLang} />
          <h1>{t.title}</h1>
          <p className="login-error" role="alert">{loadError === 'backend' ? t.backendUnavailable : t.loadFailed}</p>
          <button className="primary" onClick={() => { setData(null); setLoadError(null); setUser(user ? { ...user } : null); }}>
            {t.retry}
          </button>
          <button className="link-button" onClick={logout}>{t.logout}</button>
        </div>
      </div>
    );
  }
  if (!data) return <div className="loading">{t.loading}</div>;

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>{t.title}</h1>
          <p>{t.tagline}</p>
        </div>
        <div className="header-side">
          <LangToggle lang={lang} setLang={setLang} />
          <span className={data.demoMode ? 'badge warn' : 'badge ok'}>
            {data.demoMode ? t.demoBadge : t.connectedBadge}
          </span>
          {user && (
            <span className="user-box">
              {user.picture && <img src={user.picture} alt="" className="avatar" referrerPolicy="no-referrer" />}
              <span>{user.name ?? user.email}<small>{user.email}</small></span>
              <button className="link-button" onClick={logout}>{t.logout}</button>
            </span>
          )}
          {!user && allowDemo && (
            <button className="link-button" onClick={logout}>{t.backToLogin}</button>
          )}
        </div>
      </header>

      {notice && <div className="notice" role="status">{noticeText(t, notice)}</div>}

      <nav className="tabs" aria-label={t.mainNav}>
        {TAB_IDS.map((id) => (
          <button key={id} className={tab === id ? 'tab active' : 'tab'} onClick={() => setTab(id)}>
            {t.tabs[id]}
          </button>
        ))}
      </nav>

      {tab === 'dashboard' && <Dashboard t={t} lang={lang} data={data} go={setTab} />}
      {tab === 'buildings' && <Buildings t={t} lang={lang} data={data} refresh={refresh} />}
      {tab === 'cases' && <Cases t={t} lang={lang} data={data} buildingById={buildingById} refresh={refresh} />}
      {tab === 'defects' && <Defects t={t} lang={lang} data={data} refresh={refresh} />}
      {tab === 'energy' && <Energy t={t} lang={lang} data={data} buildingById={buildingById} refresh={refresh} />}

      <footer>{t.footer}</footer>
    </div>
  );
}

function LoginScreen({ t, lang, setLang, configured, onLogin, onDemo }: {
  t: Dict; lang: Lang; setLang: (l: Lang) => void;
  configured: boolean;
  onLogin: (u: AuthUser) => void;
  onDemo: () => void;
}) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const [errorKey, setErrorKey] = useState<'waking' | 'failed' | 'script' | null>(null);
  const [busy, setBusy] = useState(false);
  const onLoginRef = useRef(onLogin);
  onLoginRef.current = onLogin;

  useEffect(() => {
    if (!configured) return;
    let cancelled = false;
    const render = () => {
      if (cancelled || !window.google || !buttonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (response) => {
          setBusy(true); setErrorKey(null);
          try { onLoginRef.current(await loginWithGoogle(response.credential)); }
          catch (e) {
            setErrorKey(e instanceof BackendUnavailableError ? 'waking' : 'failed');
          } finally { setBusy(false); }
        },
      });
      buttonRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: 'outline', size: 'large', text: 'signin_with', locale: lang, width: 280,
      });
    };
    if (window.google) { render(); return () => { cancelled = true; }; }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = render;
    script.onerror = () => { if (!cancelled) setErrorKey('script'); };
    document.head.appendChild(script);
    return () => { cancelled = true; script.remove(); };
  }, [configured, lang]);

  return (
    <div className="login-wrap">
      <div className="login-card">
        <LangToggle lang={lang} setLang={setLang} />
        <h1>{t.title}</h1>
        <p>{t.loginTagline}</p>
        {configured ? (
          <>
            <p>{t.login.needGoogle}</p>
            <div ref={buttonRef} className="google-button" />
            {busy && <p className="muted">{t.login.connecting}</p>}
          </>
        ) : (
          <>
            <p className="login-error" role="alert">{t.login.notConfigured}</p>
            <button className="primary" onClick={onDemo}>{t.login.enterDemo}</button>
          </>
        )}
        {errorKey && (
          <p className="login-error" role="alert">
            {errorKey === 'waking' ? t.login.serverWaking : errorKey === 'script' ? t.login.scriptFailed : t.login.failed}
          </p>
        )}
      </div>
    </div>
  );
}

function Dashboard({ t, lang, data, go }: { t: Dict; lang: Lang; data: AppData; go: (tab: Tab) => void }) {
  const d = data.dashboard;
  const cards = [
    { label: t.dashboard.buildings, value: d.buildings, tab: 'buildings' as Tab },
    { label: t.dashboard.residents, value: d.residents, tab: 'buildings' as Tab },
    { label: t.dashboard.openCases, value: d.openCases, tab: 'cases' as Tab },
    { label: t.dashboard.defectReports, value: d.defectReports, tab: 'defects' as Tab },
    { label: t.dashboard.energyBills, value: d.energyBills, tab: 'energy' as Tab },
    { label: t.dashboard.energyAnomalies, value: d.energyAnomalies, tab: 'energy' as Tab },
  ];
  return (
    <main>
      <section className="cards">
        {cards.map((c) => (
          <button key={c.label} className="card stat" onClick={() => go(c.tab)}>
            <strong>{num(lang, c.value)}</strong><span>{c.label}</span>
          </button>
        ))}
      </section>
      <section className="panel">
        <h2>{t.dashboard.urgentDeadlines}</h2>
        {d.urgentCases.length === 0 && <p>{t.dashboard.noUrgent}</p>}
        {d.urgentCases.map((c) => <CaseRow key={c.id} t={t} lang={lang} c={c} currency="ILS" />)}
      </section>
      <section className="panel">
        <h2>{t.dashboard.howItWorks}</h2>
        <ol className="steps">
          {t.dashboard.steps.map((s) => <li key={s}>{s}</li>)}
        </ol>
      </section>
    </main>
  );
}

function CaseRow({ t, lang, c, currency }: { t: Dict; lang: Lang; c: CollectiveCase; currency: string }) {
  return (
    <article className="row">
      <div>
        <strong>{c.title}</strong>
        <div className="muted">{c.buildingName} · {t.caseType[c.type] ?? c.type} · {fill(t.caseRow.against, { counterparty: c.counterparty })}</div>
        {c.nextAction && <div>{fill(t.caseRow.nextAction, { action: c.nextAction })}</div>}
      </div>
      <div className="row-side">
        <span className={`pill urgency-${c.urgency}`}>{t.urgency[c.urgency] ?? c.urgency}</span>
        <span>{t.status[c.status] ?? c.status}</span>
        {c.deadline && <span>{fill(t.caseRow.deadline, { date: fmtDate(lang, c.deadline) })}</span>}
        <span>{fill(t.caseRow.affectedUnits, { n: num(lang, c.affectedUnits) })}</span>
        {c.amountInDispute != null && <span>{fill(t.caseRow.inDispute, { amount: money(lang, c.amountInDispute, currency) })}</span>}
      </div>
    </article>
  );
}

function Buildings({ t, lang, data, refresh }: { t: Dict; lang: Lang; data: AppData; refresh: (k: NoticeKey) => void }) {
  const [form, setForm] = useState({ name: '', addressLine: '', city: '', countryCode: 'IL', currency: 'ILS', governanceType: 'VAAD_BAYIT', unitCount: '' });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const payload = { ...form, locale: form.countryCode === 'GB' ? 'en-GB' : 'he-IL', unitCount: form.unitCount ? Number(form.unitCount) : null };
    if (data.demoMode) { refresh('buildingDemo'); return; }
    await postJson('/api/buildings', payload);
    refresh('buildingAdded');
  }

  return (
    <main className="grid-2">
      <section className="panel">
        <h2>{t.buildings.heading}</h2>
        {data.buildings.map((b) => (
          <article key={b.id} className="row">
            <div>
              <strong>{b.name}</strong>
              <div className="muted">{b.addressLine}, {b.city} · {b.countryCode} · {t.governance[b.governanceType] ?? b.governanceType}</div>
              <div className="muted">
                {fill(t.buildings.unitsInSystem, { n: num(lang, data.units.filter((u) => u.buildingId === b.id).length) })}
                {b.unitCount ? fill(t.buildings.ofTotal, { n: num(lang, b.unitCount) }) : ''} ·{' '}
                {fill(t.buildings.residents, { n: num(lang, data.residents.filter((r) => r.buildingId === b.id).length) })}
              </div>
              <ul className="compact">
                {data.residents.filter((r) => r.buildingId === b.id).map((r) => (
                  <li key={r.id}>{r.fullName} — {t.role[r.role] ?? r.role}{r.unitLabel ? ` · ${fill(t.buildings.unit, { label: r.unitLabel })}` : ''}</li>
                ))}
              </ul>
            </div>
            <span className="pill">{b.currency}</span>
          </article>
        ))}
      </section>
      <section className="panel">
        <h2>{t.buildings.addHeading}</h2>
        <form onSubmit={submit} className="form">
          <label>{t.buildings.name}<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label>{t.buildings.address}<input required value={form.addressLine} onChange={(e) => setForm({ ...form, addressLine: e.target.value })} /></label>
          <label>{t.buildings.city}<input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></label>
          <label>{t.buildings.country}
            <select value={form.countryCode} onChange={(e) => setForm({ ...form, countryCode: e.target.value, currency: e.target.value === 'GB' ? 'GBP' : 'ILS', governanceType: e.target.value === 'GB' ? 'RESIDENTS_ASSOCIATION' : 'VAAD_BAYIT' })}>
              <option value="IL">{t.buildings.israel}</option>
              <option value="GB">{t.buildings.britain}</option>
            </select>
          </label>
          <label>{t.buildings.unitCount}<input type="number" min="1" value={form.unitCount} onChange={(e) => setForm({ ...form, unitCount: e.target.value })} /></label>
          <button className="primary" type="submit">{t.buildings.add}</button>
        </form>
      </section>
    </main>
  );
}

function Cases({ t, lang, data, buildingById, refresh }: { t: Dict; lang: Lang; data: AppData; buildingById: Map<number, Building>; refresh: (k: NoticeKey) => void }) {
  const [form, setForm] = useState({ buildingId: '', type: 'DEFECT', title: '', counterparty: '', deadline: '', affectedUnits: '' });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (data.demoMode) { refresh('caseDemo'); return; }
    await postJson('/api/cases', {
      buildingId: Number(form.buildingId || data.buildings[0]?.id), type: form.type,
      title: form.title, counterparty: form.counterparty,
      deadline: form.deadline || null,
      affectedUnits: form.affectedUnits ? Number(form.affectedUnits) : 0,
    });
    refresh('caseOpened');
  }
  return (
    <main className="grid-2">
      <section className="panel">
        <h2>{t.cases.heading}</h2>
        {data.cases.map((c) => <CaseRow key={c.id} t={t} lang={lang} c={c} currency={buildingById.get(c.buildingId)?.currency ?? 'ILS'} />)}
      </section>
      <section className="panel">
        <h2>{t.cases.openHeading}</h2>
        <form onSubmit={submit} className="form">
          <label>{t.cases.building}
            <select value={form.buildingId} onChange={(e) => setForm({ ...form, buildingId: e.target.value })}>
              <option value="">{t.cases.choose}</option>
              {data.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label>{t.cases.type}
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {Object.entries(t.caseType).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label>{t.cases.title}<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label>{t.cases.counterparty}<input required value={form.counterparty} onChange={(e) => setForm({ ...form, counterparty: e.target.value })} placeholder={t.cases.counterpartyPlaceholder} /></label>
          <label>{t.cases.deadline}<input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></label>
          <label>{t.cases.affectedUnits}<input type="number" min="0" value={form.affectedUnits} onChange={(e) => setForm({ ...form, affectedUnits: e.target.value })} /></label>
          <button className="primary" type="submit">{t.cases.open}</button>
        </form>
      </section>
    </main>
  );
}

function Defects({ t, lang, data, refresh }: { t: Dict; lang: Lang; data: AppData; refresh: (k: NoticeKey) => void }) {
  const [form, setForm] = useState({ buildingId: '', title: '', systemArea: '', commonProperty: false, severity: 'MEDIUM' });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (data.demoMode) { refresh('defectDemo'); return; }
    await postJson('/api/defects', {
      buildingId: Number(form.buildingId || data.buildings[0]?.id),
      title: form.title, systemArea: form.systemArea,
      commonProperty: form.commonProperty, severity: form.severity,
    });
    refresh('defectAdded');
  }
  return (
    <main className="grid-2">
      <section className="panel">
        <h2>{t.defects.heading}</h2>
        {data.defects.map((d) => (
          <article key={d.id} className="row">
            <div>
              <strong>{d.title}</strong>
              <div className="muted">{d.systemArea}{d.location ? ` · ${d.location}` : ''}{d.unitLabel ? ` · ${fill(t.defects.unit, { label: d.unitLabel })}` : ''}{d.commonProperty ? ` · ${t.defects.commonProperty}` : ''}</div>
              {d.description && <div>{d.description}</div>}
              {d.alsoReportedBy > 0 && <div className="muted">{fill(t.defects.alsoReported, { n: num(lang, d.alsoReportedBy) })}</div>}
            </div>
            <div className="row-side">
              <span className={`pill sev-${d.severity}`}>{t.severity[d.severity] ?? d.severity}</span>
              <span>{t.status[d.status] ?? d.status}</span>
              {d.warrantyDeadline && <span>{fill(t.defects.warrantyUntil, { date: fmtDate(lang, d.warrantyDeadline) })}</span>}
            </div>
          </article>
        ))}
      </section>
      <section className="panel">
        <h2>{t.defects.reportHeading}</h2>
        <form onSubmit={submit} className="form">
          <label>{t.defects.building}
            <select value={form.buildingId} onChange={(e) => setForm({ ...form, buildingId: e.target.value })}>
              <option value="">{t.defects.choose}</option>
              {data.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label>{t.defects.title}<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label>{t.defects.systemArea}<input required value={form.systemArea} onChange={(e) => setForm({ ...form, systemArea: e.target.value })} placeholder={t.defects.systemAreaPlaceholder} /></label>
          <label>{t.defects.severityLabel}
            <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
              {Object.entries(t.severity).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={form.commonProperty} onChange={(e) => setForm({ ...form, commonProperty: e.target.checked })} /> {t.defects.commonProperty}</label>
          <button className="primary" type="submit">{t.defects.submit}</button>
        </form>
      </section>
    </main>
  );
}

function Energy({ t, lang, data, buildingById, refresh }: { t: Dict; lang: Lang; data: AppData; buildingById: Map<number, Building>; refresh: (k: NoticeKey) => void }) {
  const [form, setForm] = useState({ buildingId: '', supplier: '', unitRate: '', totalAmount: '', estimatedReading: false });
  const median = useMemo(() => {
    const rates = data.energyBills.map((b) => b.unitRate).sort((a, b) => a - b);
    return rates.length ? rates[Math.floor(rates.length / 2)] : null;
  }, [data.energyBills]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (data.demoMode) { refresh('energyDemo'); return; }
    const today = new Date().toISOString().slice(0, 10);
    await postJson('/api/energy-bills', {
      buildingId: Number(form.buildingId || data.buildings[0]?.id),
      energyType: 'HEAT', supplier: form.supplier,
      periodStart: today, periodEnd: today,
      unitRate: Number(form.unitRate),
      totalAmount: form.totalAmount ? Number(form.totalAmount) : null,
      estimatedReading: form.estimatedReading,
    });
    refresh('energyAdded');
  }

  return (
    <main className="grid-2">
      <section className="panel">
        <h2>{t.energy.heading}</h2>
        <p className="muted">
          {t.energy.intro}
          {median != null && <> {t.energy.median} <strong>{num(lang, median)}</strong>.</>}
        </p>
        {data.energyBills.map((b: EnergyBill) => (
          <article key={b.id} className={b.anomaly ? 'row anomaly' : 'row'}>
            <div>
              <strong>{b.supplier}</strong>
              <div className="muted">
                {buildingById.get(b.buildingId)?.name}{b.unitLabel ? ` · ${b.unitLabel}` : ''} · {fmtDate(lang, b.periodStart)} – {fmtDate(lang, b.periodEnd)}
              </div>
              <div>
                {fill(t.energy.unitRate, { rate: num(lang, b.unitRate) })}
                {b.deviationPercent != null && <> · {fill(t.energy.deviation, { pct: num(lang, b.deviationPercent) })}</>}
                {b.totalAmount != null && <> · {fill(t.energy.total, { amount: money(lang, b.totalAmount, buildingById.get(b.buildingId)?.currency ?? 'GBP') })}</>}
              </div>
              {b.flags.length > 0 && (
                <div className="flags">{b.flags.map((f) => <span key={f} className="pill warn-pill">{t.flag[f] ?? f}</span>)}</div>
              )}
            </div>
            {b.anomaly && <span className="pill urgency-OVERDUE">{t.energy.anomaly}</span>}
          </article>
        ))}
      </section>
      <section className="panel">
        <h2>{t.energy.addHeading}</h2>
        <form onSubmit={submit} className="form">
          <label>{t.energy.building}
            <select value={form.buildingId} onChange={(e) => setForm({ ...form, buildingId: e.target.value })}>
              <option value="">{t.energy.choose}</option>
              {data.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label>{t.energy.supplier}<input required value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} /></label>
          <label>{t.energy.unitRateLabel}<input required type="number" step="0.01" min="0" value={form.unitRate} onChange={(e) => setForm({ ...form, unitRate: e.target.value })} /></label>
          <label>{t.energy.totalAmount}<input type="number" step="0.01" min="0" value={form.totalAmount} onChange={(e) => setForm({ ...form, totalAmount: e.target.value })} /></label>
          <label className="check"><input type="checkbox" checked={form.estimatedReading} onChange={(e) => setForm({ ...form, estimatedReading: e.target.checked })} /> {t.energy.estimatedReading}</label>
          <button className="primary" type="submit">{t.energy.add}</button>
        </form>
      </section>
    </main>
  );
}
