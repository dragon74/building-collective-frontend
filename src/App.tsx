import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackendUnavailableError, GOOGLE_CLIENT_ID, UnauthorizedError, clearSession,
  deleteJson, downloadFile, fetchCaseActivity, fetchWarranty,
  getStoredUser, getToken, loadAppData, loginWithGoogle, patchJson, postJson, putJson, warmUpBackend,
} from './api';
import type { WarrantyResult } from './api';
import { STRINGS, detectLang, fill, localeOf, persistLang } from './i18n';
import type { Dict, Lang } from './i18n';
import type { AppData, AuthUser, Building, CaseActivity, CollectiveCase, EnergyBill, Vote } from './types';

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

type Tab = 'dashboard' | 'buildings' | 'cases' | 'defects' | 'energy' | 'votes' | 'manage' | 'account';
const TAB_IDS: Tab[] = ['dashboard', 'buildings', 'cases', 'defects', 'energy', 'votes', 'manage', 'account'];

function isAdminRole(role: string | null | undefined): boolean {
  return role === 'ADMIN' || role === 'OWNER';
}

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
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const inviteTried = useRef(false);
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
    setNotice(key); setNoticeMsg(null);
    try { setData(await loadAppData(allowDemo)); }
    catch (e) { if (e instanceof UnauthorizedError) { setUser(null); setData(null); } }
  }, [allowDemo]);

  const refreshMsg = useCallback(async (msg: string) => {
    setNotice(null); setNoticeMsg(msg);
    try { setData(await loadAppData(allowDemo)); }
    catch (e) { if (e instanceof UnauthorizedError) { setUser(null); setData(null); } }
  }, [allowDemo]);

  // Accept an invite from a copyable link (?invite=TOKEN) after login.
  useEffect(() => {
    if (!user || inviteTried.current) return;
    const token = new URLSearchParams(window.location.search).get('invite');
    if (!token) return;
    inviteTried.current = true;
    postJson('/api/invites/accept', { token })
      .then(() => {
        window.history.replaceState({}, '', window.location.pathname);
        void refreshMsg(STRINGS[lang].onboarding.accepted);
      })
      .catch(() => {
        window.history.replaceState({}, '', window.location.pathname);
        setNoticeMsg(STRINGS[lang].onboarding.inviteFailed);
      });
  }, [user, lang, refreshMsg]);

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
      {noticeMsg && <div className="notice" role="status">{noticeMsg}</div>}

      <nav className="tabs" aria-label={t.mainNav}>
        {TAB_IDS.map((id) => (
          <button key={id} className={tab === id ? 'tab active' : 'tab'} onClick={() => setTab(id)}>
            {t.tabs[id]}
          </button>
        ))}
      </nav>

      {tab === 'dashboard' && <Dashboard t={t} lang={lang} data={data} go={setTab} refreshMsg={refreshMsg} />}
      {tab === 'buildings' && <Buildings t={t} lang={lang} data={data} user={user} refresh={refresh} refreshMsg={refreshMsg} />}
      {tab === 'cases' && <Cases t={t} lang={lang} data={data} buildingById={buildingById} refresh={refresh} refreshMsg={refreshMsg} />}
      {tab === 'defects' && <Defects t={t} lang={lang} data={data} refresh={refresh} />}
      {tab === 'energy' && <Energy t={t} lang={lang} data={data} buildingById={buildingById} refresh={refresh} />}
      {tab === 'votes' && <Votes t={t} lang={lang} data={data} refreshMsg={refreshMsg} />}
      {tab === 'manage' && <Manage t={t} lang={lang} data={data} refreshMsg={refreshMsg} />}
      {tab === 'account' && <Account t={t} lang={lang} data={data} user={user} onDeleted={logout} refreshMsg={refreshMsg} />}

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

  // Wake the sleeping free-tier backend while the visitor is still on
  // this screen, not after they click sign-in.
  useEffect(() => { warmUpBackend(); }, []);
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
        <ul className="login-benefits">
          {t.login.benefits.map((b) => <li key={b}>{b}</li>)}
        </ul>
        <p className="login-note">{t.login.pilot}</p>
        <p className="login-note">{t.login.privacyShort}</p>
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

function Dashboard({ t, lang, data, go, refreshMsg }: { t: Dict; lang: Lang; data: AppData; go: (tab: Tab) => void; refreshMsg: (m: string) => void }) {
  const d = data.dashboard;
  const cards = [
    { label: t.dashboard.buildings, value: d.buildings, tab: 'buildings' as Tab },
    { label: t.dashboard.residents, value: d.residents, tab: 'buildings' as Tab },
    { label: t.dashboard.openCases, value: d.openCases, tab: 'cases' as Tab },
    { label: t.dashboard.defectReports, value: d.defectReports, tab: 'defects' as Tab },
    { label: t.dashboard.energyBills, value: d.energyBills, tab: 'energy' as Tab },
    { label: t.dashboard.energyAnomalies, value: d.energyAnomalies, tab: 'energy' as Tab },
    { label: t.dashboardExtra.openVotes, value: d.openVotes, tab: 'votes' as Tab },
    { label: t.dashboardExtra.documentsExpiring, value: d.documentsExpiringSoon, tab: 'manage' as Tab },
    { label: t.dashboardExtra.contractsRenewing, value: d.contractsRenewingSoon, tab: 'manage' as Tab },
    { label: t.dashboardExtra.tasksDue, value: d.tasksDueSoon, tab: 'manage' as Tab },
  ];
  return (
    <main>
      {!data.demoMode && data.buildings.length === 0 && (
        <section className="panel">
          <h2>{t.onboarding.heading}</h2>
          <p>{t.onboarding.body}</p>
          <button className="primary" onClick={() => go('buildings')}>{t.onboarding.createFirst}</button>
          {data.pendingInvites.length > 0 && (
            <>
              <h3>{t.onboarding.pendingInvites}</h3>
              {data.pendingInvites.map((inv) => (
                <article key={inv.id} className="row">
                  <div>{fill(t.onboarding.invitedTo, { building: inv.buildingName, role: t.memberRole[inv.role] ?? inv.role })}</div>
                  <button className="primary" onClick={async () => {
                    try { await postJson(`/api/invites/${inv.id}/accept`, {}); refreshMsg(t.onboarding.accepted); }
                    catch { refreshMsg(t.onboarding.inviteFailed); }
                  }}>{t.onboarding.accept}</button>
                </article>
              ))}
            </>
          )}
          <h3>{t.pricing.heading}</h3>
          <p>{t.pricing.il}<br />{t.pricing.gb}<br /><span className="muted">{t.pricing.note}</span></p>
        </section>
      )}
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

function Buildings({ t, lang, data, user, refresh, refreshMsg }: { t: Dict; lang: Lang; data: AppData; user: AuthUser | null; refresh: (k: NoticeKey) => void; refreshMsg: (m: string) => void }) {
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
              <div className="muted">
                {b.myRole && fill(t.members.myRole, { role: t.memberRole[b.myRole] ?? b.myRole })}
                {' · '}{fill(t.members.memberCount, { n: num(lang, b.memberCount) })}
              </div>
              {!data.demoMode && user?.admin && b.memberCount === 0 && (
                <button className="primary" onClick={async () => {
                  try { await postJson(`/api/buildings/${b.id}/claim`, {}); refreshMsg(t.members.claimed); }
                  catch { refreshMsg(t.genericError); }
                }}>{t.members.claim}</button>
              )}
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

function Cases({ t, lang, data, buildingById, refresh, refreshMsg }: { t: Dict; lang: Lang; data: AppData; buildingById: Map<number, Building>; refresh: (k: NoticeKey) => void; refreshMsg: (m: string) => void }) {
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
        {data.cases.map((c) => (
          <div key={c.id}>
            <CaseRow t={t} lang={lang} c={c} currency={buildingById.get(c.buildingId)?.currency ?? 'ILS'} />
            <CaseDetail t={t} lang={lang} data={data} c={c} refreshMsg={refreshMsg} />
          </div>
        ))}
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
      <WarrantyCalculator t={t} lang={lang} data={data} />
    </main>
  );
}

const IL_CATEGORIES = ['GENERAL', 'CARPENTRY', 'FLOORING', 'MACHINERY', 'YARD', 'INSULATION', 'PLUMBING', 'WATERPROOFING', 'CRACKS', 'EXTERIOR_CLADDING', 'STRUCTURAL'];
const GB_CATEGORIES = ['GENERAL', 'COMMON_PARTS', 'STRUCTURAL'];
const LOCAL_YEARS: Record<string, Record<string, number>> = {
  IL: { GENERAL: 1, CARPENTRY: 2, FLOORING: 2, MACHINERY: 3, YARD: 3, INSULATION: 3, PLUMBING: 4, WATERPROOFING: 4, CRACKS: 5, EXTERIOR_CLADDING: 7, STRUCTURAL: 20 },
  GB: { GENERAL: 2, COMMON_PARTS: 3, STRUCTURAL: 10 },
};

function WarrantyCalculator({ t, lang, data }: { t: Dict; lang: Lang; data: AppData }) {
  const [country, setCountry] = useState('IL');
  const [category, setCategory] = useState('WATERPROOFING');
  const [handover, setHandover] = useState('');
  const [result, setResult] = useState<WarrantyResult | null>(null);
  const categories = country === 'IL' ? IL_CATEGORIES : GB_CATEGORIES;

  async function calculate(e: React.FormEvent) {
    e.preventDefault();
    if (!handover) return;
    if (data.demoMode) {
      const years = LOCAL_YEARS[country][category] ?? 1;
      const d = new Date(`${handover}T00:00:00`);
      d.setFullYear(d.getFullYear() + years);
      const liability = country === 'IL' && years < 20
        ? new Date(d.getTime() + 3 * 365.25 * 24 * 3600 * 1000).toISOString().slice(0, 10) : '';
      setResult({ countryCode: country, category, handoverDate: handover, defectYears: years,
        defectDeadline: d.toISOString().slice(0, 10), liabilityDeadline: liability,
        basis: '', disclaimer: 'INDICATIVE_NOT_LEGAL_ADVICE' });
      return;
    }
    try { setResult(await fetchWarranty(country, category, handover)); }
    catch { setResult(null); }
  }

  return (
    <section className="panel">
      <h2>{t.warranty.heading}</h2>
      <form onSubmit={calculate} className="form">
        <label>{t.warranty.country}
          <select value={country} onChange={(e) => { setCountry(e.target.value); setCategory(e.target.value === 'IL' ? 'WATERPROOFING' : 'GENERAL'); }}>
            <option value="IL">{t.buildings.israel}</option>
            <option value="GB">{t.buildings.britain}</option>
          </select>
        </label>
        <label>{t.warranty.category}
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((c) => <option key={c} value={c}>{t.warranty.categories[c] ?? c} ({LOCAL_YEARS[country][c]})</option>)}
          </select>
        </label>
        <label>{t.warranty.handover}<input type="date" required value={handover} onChange={(e) => setHandover(e.target.value)} /></label>
        <button className="primary" type="submit">{t.warranty.calculate}</button>
      </form>
      {result && (
        <div className="notice" role="status">
          {fill(t.warranty.defectUntil, { date: fmtDate(lang, result.defectDeadline), years: num(lang, result.defectYears) })}
          {result.liabilityDeadline && <><br />{fill(t.warranty.liabilityUntil, { date: fmtDate(lang, result.liabilityDeadline) })}</>}
        </div>
      )}
      <p className="muted">{t.warranty.disclaimer}</p>
    </section>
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
        {!data.demoMode && (
          <button className="link-button" onClick={() => void downloadFile('/api/energy-bills/export.csv', 'energy-bills.csv')}>
            {t.energyExport}
          </button>
        )}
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

function CaseDetail({ t, lang, data, c, refreshMsg }: {
  t: Dict; lang: Lang; data: AppData; c: CollectiveCase; refreshMsg: (m: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [activity, setActivity] = useState<CaseActivity[] | null>(null);
  const [comment, setComment] = useState('');
  const [letter, setLetter] = useState<{ subject: string; body: string } | null>(null);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && activity === null) {
      if (data.demoMode) {
        setActivity([{ id: 1, caseId: c.id, kind: 'SYSTEM', body: 'Case opened', actorEmail: null, actorName: null, createdAt: '2026-12-20T00:00:00Z' }]);
      } else {
        try { setActivity(await fetchCaseActivity(c.id)); } catch { setActivity([]); }
      }
    }
  }

  return (
    <div className="case-detail">
      <button className="link-button" onClick={() => void toggle()}>
        {t.caseDetail.timeline} — {open ? t.caseDetail.close : t.caseDetail.open}
      </button>
      {open && (
        <div className="panel inner">
          {(activity ?? []).map((a) => (
            <article key={a.id} className="row">
              <div>
                <div>{a.body}</div>
                <div className="muted">
                  {a.actorName ?? a.actorEmail ?? ''} · {new Intl.DateTimeFormat(localeOf(lang), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(a.createdAt))}
                </div>
              </div>
              <span className="pill">{a.kind}</span>
            </article>
          ))}
          {!data.demoMode && (
            <>
              <form className="form" onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await postJson(`/api/cases/${c.id}/comments`, { body: comment });
                  setComment('');
                  setActivity(await fetchCaseActivity(c.id));
                } catch { refreshMsg(t.genericError); }
              }}>
                <label>{t.caseDetail.addComment}
                  <input required value={comment} onChange={(e) => setComment(e.target.value)}
                    placeholder={t.caseDetail.commentPlaceholder} />
                </label>
                <button className="primary" type="submit">{t.caseDetail.send}</button>
              </form>
              <label className="form-label">{t.caseDetail.changeStatus}
                <select value={c.status} onChange={async (e) => {
                  try {
                    await patchJson(`/api/cases/${c.id}/status`, { status: e.target.value });
                    refreshMsg(t.manage.saved);
                  } catch { refreshMsg(t.genericError); }
                }}>
                  {['OPEN', 'WAITING_COUNTERPARTY', 'ESCALATED', 'RESOLVED', 'REJECTED', 'CLOSED'].map((st) => (
                    <option key={st} value={st}>{t.status[st] ?? st}</option>
                  ))}
                </select>
              </label>
              <div>
                <button className="primary" onClick={async () => {
                  try { setLetter(await postJson(`/api/cases/${c.id}/letter-draft`, { lang })); }
                  catch { refreshMsg(t.genericError); }
                }}>{t.caseDetail.generateLetter}</button>
                <span className="muted"> {t.caseDetail.letterNote}</span>
              </div>
              {letter && (
                <div>
                  <strong>{letter.subject}</strong>
                  <pre className="letter">{letter.body}</pre>
                  <button className="link-button" onClick={() => void navigator.clipboard?.writeText(`${letter.subject}\n\n${letter.body}`)}>
                    {t.caseDetail.copyLetter}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Votes({ t, lang, data, refreshMsg }: {
  t: Dict; lang: Lang; data: AppData; refreshMsg: (m: string) => void;
}) {
  const [buildingId, setBuildingId] = useState('');
  const [form, setForm] = useState({ title: '', description: '', deadline: '', options: '' });
  const selected = Number(buildingId || data.buildings[0]?.id || 0);
  const building = data.buildings.find((b) => b.id === selected);
  const votes = data.votes.filter((v) => v.buildingId === selected);

  async function ballot(vote: Vote, optionId: number) {
    if (data.demoMode) { refreshMsg(t.votes.voteSaved); return; }
    try {
      await postJson(`/api/votes/${vote.id}/ballot`, { optionId });
      refreshMsg(t.votes.voteSaved);
    } catch { refreshMsg(t.genericError); }
  }

  return (
    <main className="grid-2">
      <section className="panel">
        <h2>{t.votes.heading}</h2>
        <label className="form-label">{t.votes.building}
          <select value={selected || ''} onChange={(e) => setBuildingId(e.target.value)}>
            {data.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        {votes.length === 0 && <p>{t.votes.noVotes}</p>}
        {votes.map((v) => (
          <article key={v.id} className="row">
            <div>
              <strong>{v.title}</strong>
              {v.description && <div>{v.description}</div>}
              <div className="muted">
                {fill(t.votes.totalBallots, { n: num(lang, v.totalBallots) })}
                {v.deadline && <> · {fill(t.caseRow.deadline, { date: fmtDate(lang, v.deadline) })}</>}
                {v.closed && <> · {t.votes.closed}</>}
              </div>
              <div className="flags">
                {v.options.map((o) => (
                  <button key={o.id} className={v.myOptionId === o.id ? 'tab active' : 'tab'}
                    disabled={v.closed} onClick={() => void ballot(v, o.id)}>
                    {o.label === 'YES' ? t.votes.yes : o.label === 'NO' ? t.votes.no : o.label}
                    {' — '}{fill(t.votes.ballots, { n: num(lang, o.ballots) })}
                    {v.myOptionId === o.id ? ` (${t.votes.myVote})` : ''}
                  </button>
                ))}
              </div>
            </div>
            {!v.closed && isAdminRole(building?.myRole) && !data.demoMode && (
              <button className="link-button" onClick={async () => {
                try { await postJson(`/api/votes/${v.id}/close`, {}); refreshMsg(t.manage.saved); }
                catch { refreshMsg(t.genericError); }
              }}>{t.votes.close}</button>
            )}
          </article>
        ))}
      </section>
      <section className="panel">
        <h2>{t.votes.createHeading}</h2>
        {!isAdminRole(building?.myRole) && <p className="muted">{t.votes.adminOnly}</p>}
        <form className="form" onSubmit={async (e) => {
          e.preventDefault();
          if (data.demoMode) { refreshMsg(t.votes.created); return; }
          try {
            await postJson(`/api/buildings/${selected}/votes`, {
              title: form.title, description: form.description || null,
              deadline: form.deadline || null,
              options: form.options ? form.options.split(',').map((x) => x.trim()).filter(Boolean) : [],
            });
            refreshMsg(t.votes.created);
          } catch { refreshMsg(t.genericError); }
        }}>
          <label>{t.votes.title}<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label>{t.votes.description}<input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          <label>{t.votes.deadline}<input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></label>
          <label>{t.votes.options}<input value={form.options} onChange={(e) => setForm({ ...form, options: e.target.value })} /></label>
          <button className="primary" type="submit">{t.votes.create}</button>
        </form>
      </section>
    </main>
  );
}

function Manage({ t, lang, data, refreshMsg }: {
  t: Dict; lang: Lang; data: AppData; refreshMsg: (m: string) => void;
}) {
  const [buildingId, setBuildingId] = useState('');
  const selected = Number(buildingId || data.buildings[0]?.id || 0);
  const building = data.buildings.find((b) => b.id === selected);
  const admin = isAdminRole(building?.myRole);
  const [inviteForm, setInviteForm] = useState({ email: '', role: 'MEMBER' });
  const [inviteLink, setInviteLink] = useState('');
  const [docForm, setDocForm] = useState({ title: '', type: 'INSURANCE', url: '', expiryDate: '' });
  const [contractForm, setContractForm] = useState({ supplierName: '', service: '', costAmount: '', costPeriod: 'MONTHLY', renewalDate: '', noticePeriodDays: '' });
  const [annForm, setAnnForm] = useState({ title: '', body: '', pinned: false });
  const [taskForm, setTaskForm] = useState({ title: '', dueDate: '', recurrence: 'NONE' });

  async function act(fn: () => Promise<unknown>, okMsg: string) {
    if (data.demoMode) { refreshMsg(okMsg); return; }
    try { await fn(); refreshMsg(okMsg); } catch { refreshMsg(t.genericError); }
  }

  if (data.buildings.length === 0) {
    return <main><section className="panel"><h2>{t.manage.chooseBuilding}</h2><p>{t.onboarding.body}</p></section></main>;
  }

  return (
    <main>
      <section className="panel">
        <label className="form-label">{t.manage.building}
          <select value={selected || ''} onChange={(e) => setBuildingId(e.target.value)}>
            {data.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        {building?.myRole && <p className="muted">{fill(t.members.myRole, { role: t.memberRole[building.myRole] ?? building.myRole })}</p>}
        {!admin && <p className="muted">{t.manage.adminOnly}</p>}
      </section>

      <div className="grid-2">
        <section className="panel">
          <h2>{t.members.heading}</h2>
          {data.members.filter((m) => m.buildingId === selected).map((m) => (
            <article key={m.id} className="row">
              <div>
                <strong>{m.name ?? m.email ?? m.userId}</strong>
                {m.email && <div className="muted">{m.email}</div>}
              </div>
              <div className="row-side">
                <span className="pill">{t.memberRole[m.role] ?? m.role}</span>
                {admin && !data.demoMode && (
                  <>
                    <select value={m.role} aria-label={t.members.roleLabel} onChange={(e) => void act(
                      () => putJson(`/api/buildings/${selected}/members/${m.id}`, { role: e.target.value }),
                      t.manage.saved)}>
                      {['OWNER', 'ADMIN', 'MEMBER', 'VIEWER'].map((r) => (
                        <option key={r} value={r}>{t.memberRole[r] ?? r}</option>
                      ))}
                    </select>
                    <button className="link-button" onClick={() => void act(
                      () => deleteJson(`/api/buildings/${selected}/members/${m.id}`), t.manage.deleted)}>
                      {t.members.remove}
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}
          <h3>{t.members.invitesHeading}</h3>
          {data.invites.filter((i) => i.buildingId === selected).map((i) => (
            <article key={i.id} className="row">
              <div>
                {i.email} · {t.memberRole[i.role] ?? i.role}
                <div className="muted">
                  {i.status === 'PENDING' ? t.members.pending : i.status === 'ACCEPTED' ? t.members.accepted
                    : i.status === 'REVOKED' ? t.members.revoked : t.members.expired}
                  {' · '}{fill(t.members.expires, { date: fmtDate(lang, i.expiresAt.slice(0, 10)) })}
                </div>
              </div>
              {admin && i.status === 'PENDING' && !data.demoMode && (
                <button className="link-button" onClick={() => void act(
                  () => deleteJson(`/api/buildings/${selected}/invites/${i.id}`), t.manage.saved)}>
                  {t.members.revoke}
                </button>
              )}
            </article>
          ))}
          {admin && (
            <form className="form" onSubmit={async (e) => {
              e.preventDefault();
              if (data.demoMode) { setInviteLink(`${window.location.origin}/?invite=demo-token`); return; }
              try {
                const inv = await postJson<{ token: string }>(`/api/buildings/${selected}/invites`, inviteForm);
                setInviteLink(`${window.location.origin}${window.location.pathname}?invite=${inv.token}`);
                refreshMsg(t.manage.saved);
              } catch { refreshMsg(t.genericError); }
            }}>
              <label>{t.members.inviteEmail}
                <input type="email" required value={inviteForm.email}
                  onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })} />
              </label>
              <label>{t.members.inviteRole}
                <select value={inviteForm.role} onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value })}>
                  {['ADMIN', 'MEMBER', 'VIEWER'].map((r) => <option key={r} value={r}>{t.memberRole[r] ?? r}</option>)}
                </select>
              </label>
              <button className="primary" type="submit">{t.members.createInvite}</button>
            </form>
          )}
          {inviteLink && (
            <div className="notice">
              <div>{t.members.inviteLink}</div>
              <code className="invite-link">{inviteLink}</code>
              <button className="link-button" onClick={() => {
                void navigator.clipboard?.writeText(inviteLink);
                refreshMsg(t.members.copied);
              }}>{t.members.copy}</button>
            </div>
          )}
          {admin && (
            <>
              <h3>{t.members.auditHeading}</h3>
              {data.audit.filter((a) => a.buildingId === selected).length === 0 && <p className="muted">{t.members.noAudit}</p>}
              <ul className="compact">
                {data.audit.filter((a) => a.buildingId === selected).slice(0, 30).map((a) => (
                  <li key={a.id}>{a.action} — {a.details ?? ''} ({a.actorEmail ?? ''})</li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="panel">
          <h2>{t.manage.announcements}</h2>
          {data.announcements.filter((a) => a.buildingId === selected).map((a) => (
            <article key={a.id} className="row">
              <div>
                <strong>{a.pinned ? '📌 ' : ''}{a.title}</strong>
                <div>{a.body}</div>
                <div className="muted">{a.authorName ?? a.authorEmail ?? ''}</div>
              </div>
              {admin && !data.demoMode && (
                <button className="link-button" onClick={() => void act(
                  () => deleteJson(`/api/buildings/${selected}/announcements/${a.id}`), t.manage.deleted)}>
                  {t.manage.delete}
                </button>
              )}
            </article>
          ))}
          {admin && (
            <form className="form" onSubmit={(e) => {
              e.preventDefault();
              void act(() => postJson(`/api/buildings/${selected}/announcements`, annForm), t.manage.saved);
            }}>
              <h3>{t.manage.addAnnouncement}</h3>
              <label>{t.manage.annTitle}<input required value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} /></label>
              <label>{t.manage.annBody}<input required value={annForm.body} onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })} /></label>
              <label className="check"><input type="checkbox" checked={annForm.pinned} onChange={(e) => setAnnForm({ ...annForm, pinned: e.target.checked })} /> {t.manage.pinned}</label>
              <button className="primary" type="submit">{t.manage.add}</button>
            </form>
          )}

          <h2>{t.manage.tasks}</h2>
          {data.tasks.filter((x) => x.buildingId === selected).map((x) => (
            <article key={x.id} className="row">
              <div>
                <strong>{x.title}</strong>
                <div className="muted">
                  {x.dueDate && fmtDate(lang, x.dueDate)}
                  {x.status === 'DONE' ? ` · ${t.manage.done}` : x.overdue ? ` · ${t.manage.overdue}` : x.dueSoon ? ` · ${t.manage.dueSoon}` : ''}
                </div>
              </div>
              {x.status === 'OPEN' && !data.demoMode && (
                <button className="link-button" onClick={() => void act(
                  () => postJson(`/api/buildings/${selected}/tasks/${x.id}/complete`, {}), t.manage.saved)}>
                  {t.manage.complete}
                </button>
              )}
            </article>
          ))}
          <form className="form" onSubmit={(e) => {
            e.preventDefault();
            void act(() => postJson(`/api/buildings/${selected}/tasks`, {
              title: taskForm.title, dueDate: taskForm.dueDate || null, recurrence: taskForm.recurrence,
            }), t.manage.saved);
          }}>
            <h3>{t.manage.addTask}</h3>
            <label>{t.manage.taskTitle}<input required value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} /></label>
            <label>{t.manage.dueDate}<input type="date" value={taskForm.dueDate} onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })} /></label>
            <label>{t.manage.recurrence}
              <select value={taskForm.recurrence} onChange={(e) => setTaskForm({ ...taskForm, recurrence: e.target.value })}>
                <option value="NONE">{t.manage.recurrenceNone}</option>
                <option value="MONTHLY">{t.manage.recurrenceMonthly}</option>
                <option value="QUARTERLY">{t.manage.recurrenceQuarterly}</option>
                <option value="ANNUAL">{t.manage.recurrenceAnnual}</option>
              </select>
            </label>
            <button className="primary" type="submit">{t.manage.add}</button>
          </form>
        </section>
      </div>

      <div className="grid-2">
        <section className="panel">
          <h2>{t.manage.documents}</h2>
          {data.documents.filter((d) => d.buildingId === selected).map((d) => (
            <article key={d.id} className="row">
              <div>
                <a href={d.url} target="_blank" rel="noreferrer"><strong>{d.title}</strong></a>
                <div className="muted">
                  {t.docType[d.type] ?? d.type}
                  {d.expiryDate && <> · {t.manage.expiry}: {fmtDate(lang, d.expiryDate)}</>}
                  {d.expired ? ` · ${t.manage.expired}` : d.expiringSoon ? ` · ${t.manage.expiringSoon}` : ''}
                </div>
              </div>
              {admin && !data.demoMode && (
                <button className="link-button" onClick={() => void act(
                  () => deleteJson(`/api/buildings/${selected}/documents/${d.id}`), t.manage.deleted)}>
                  {t.manage.delete}
                </button>
              )}
            </article>
          ))}
          {admin && (
            <form className="form" onSubmit={(e) => {
              e.preventDefault();
              void act(() => postJson(`/api/buildings/${selected}/documents`, {
                ...docForm, expiryDate: docForm.expiryDate || null,
              }), t.manage.saved);
            }}>
              <h3>{t.manage.addDocument}</h3>
              <label>{t.manage.docTitle}<input required value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} /></label>
              <label>{t.manage.docType}
                <select value={docForm.type} onChange={(e) => setDocForm({ ...docForm, type: e.target.value })}>
                  {Object.entries(t.docType).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
              <label>{t.manage.docUrl}<input type="url" required placeholder="https://…" value={docForm.url} onChange={(e) => setDocForm({ ...docForm, url: e.target.value })} /></label>
              <label>{t.manage.expiry}<input type="date" value={docForm.expiryDate} onChange={(e) => setDocForm({ ...docForm, expiryDate: e.target.value })} /></label>
              <button className="primary" type="submit">{t.manage.add}</button>
            </form>
          )}
        </section>

        <section className="panel">
          <h2>{t.manage.contracts}</h2>
          {data.contracts.filter((c) => c.buildingId === selected).map((c) => (
            <article key={c.id} className="row">
              <div>
                <strong>{c.supplierName}</strong> — {c.service}
                <div className="muted">
                  {c.annualCost != null && fill(t.manage.annualCost, { amount: money(lang, c.annualCost, building?.currency ?? 'ILS') })}
                  {c.renewalDate && <> · {fill(t.manage.renewal, { date: fmtDate(lang, c.renewalDate) })}</>}
                  {c.noticeByDate && <> · {fill(t.manage.noticeBy, { date: fmtDate(lang, c.noticeByDate) })}</>}
                  {c.renewingSoon && <> · {t.manage.renewingSoon}</>}
                </div>
              </div>
              {admin && !data.demoMode && (
                <button className="link-button" onClick={() => void act(
                  () => deleteJson(`/api/buildings/${selected}/contracts/${c.id}`), t.manage.deleted)}>
                  {t.manage.delete}
                </button>
              )}
            </article>
          ))}
          {admin && (
            <form className="form" onSubmit={(e) => {
              e.preventDefault();
              void act(() => postJson(`/api/buildings/${selected}/contracts`, {
                supplierName: contractForm.supplierName, service: contractForm.service,
                costAmount: contractForm.costAmount ? Number(contractForm.costAmount) : null,
                costPeriod: contractForm.costPeriod,
                renewalDate: contractForm.renewalDate || null,
                noticePeriodDays: contractForm.noticePeriodDays ? Number(contractForm.noticePeriodDays) : null,
              }), t.manage.saved);
            }}>
              <h3>{t.manage.addContract}</h3>
              <label>{t.manage.supplier}<input required value={contractForm.supplierName} onChange={(e) => setContractForm({ ...contractForm, supplierName: e.target.value })} /></label>
              <label>{t.manage.service}<input required value={contractForm.service} onChange={(e) => setContractForm({ ...contractForm, service: e.target.value })} /></label>
              <label>{t.manage.cost}<input type="number" min="0" step="0.01" value={contractForm.costAmount} onChange={(e) => setContractForm({ ...contractForm, costAmount: e.target.value })} /></label>
              <label>{t.manage.period}
                <select value={contractForm.costPeriod} onChange={(e) => setContractForm({ ...contractForm, costPeriod: e.target.value })}>
                  <option value="MONTHLY">{t.manage.monthly}</option>
                  <option value="ANNUAL">{t.manage.annual}</option>
                </select>
              </label>
              <label>{t.manage.renewal.replace(': {date}', '')}<input type="date" value={contractForm.renewalDate} onChange={(e) => setContractForm({ ...contractForm, renewalDate: e.target.value })} /></label>
              <label>{t.manage.noticeBy.replace(' {date}', '')} ({t.manage.dueDate})
                <input type="number" min="0" value={contractForm.noticePeriodDays} onChange={(e) => setContractForm({ ...contractForm, noticePeriodDays: e.target.value })} />
              </label>
              <button className="primary" type="submit">{t.manage.add}</button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}

function Account({ t, lang, data, user, onDeleted, refreshMsg }: {
  t: Dict; lang: Lang; data: AppData; user: AuthUser | null;
  onDeleted: () => void; refreshMsg: (m: string) => void;
}) {
  void lang;
  return (
    <main className="grid-2">
      <section className="panel">
        <h2>{t.account.heading}</h2>
        {user && <p>{user.name ?? user.email}<br /><span className="muted">{user.email}</span></p>}
        {!data.demoMode && (
          <>
            <p>
              <button className="primary" onClick={() => void downloadFile('/api/account/export', 'building-collective-export.json')}>
                {t.account.exportData}
              </button>
            </p>
            <p>
              <button className="link-button" onClick={async () => {
                if (!window.confirm(t.account.deleteConfirm)) return;
                try {
                  await deleteJson('/api/account');
                  refreshMsg(t.account.deleted);
                  onDeleted();
                } catch {
                  refreshMsg(t.account.deleteBlocked);
                }
              }}>{t.account.deleteAccount}</button>
            </p>
          </>
        )}
        <h3>{t.pricing.heading}</h3>
        <p>{t.pricing.il}<br />{t.pricing.gb}<br /><span className="muted">{t.pricing.note}</span></p>
      </section>
      <section className="panel">
        <h2>{t.legal.heading}</h2>
        <p>{t.legal.terms}</p>
        <p>{t.legal.privacy}</p>
      </section>
    </main>
  );
}
