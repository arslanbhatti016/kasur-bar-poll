import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Scale, LogOut, FileDown, Eye, Trash2, RefreshCw } from 'lucide-react';
import { api, ApiError } from './api';

type Cand = { id: string; name: string; votes: number; pct: number };
type Pos = { total: number; candidates: Cand[]; result: string | null };
type Stats = { voters: number; votes: number; incomplete: number; positions: { president: Pos; general_secretary: Pos };
  settings: { votingOpen: boolean; paused: boolean; registrationEnabled: boolean; closed: boolean } };
type Row = { id: string; full_name: string; father_name: string; registration_number: string; mobile_number: string; email: string | null;
  has_photos: boolean; president: string | null; general_secretary: string | null; submitted_at: string | null; created_at: string; status: string };
type Me = { username: string; mustChangePassword: boolean };
const post = (b: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
const when = (s: string | null) => (s ? new Date(s).toLocaleString('en-PK', { timeZone: 'Asia/Karachi' }) : '—');
const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong.');

function Page({ children, onLogout }: { children: ReactNode; onLogout?: () => void }) {
  return (<div className="min-h-screen"><header className="border-b-4 border-gold bg-navy text-white"><div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4">
    <Scale className="h-7 w-7 text-gold" /><div className="flex-1 font-extrabold tracking-wide">KASUR BAR POLL – ADMIN</div>
    {onLogout && <button onClick={onLogout} className="flex items-center gap-1 text-sm"><LogOut className="h-4 w-4" /> Logout</button>}</div></header>
    <main className="mx-auto max-w-6xl px-4 py-6">{children}</main></div>);
}
const Card = ({ label, value }: { label: string; value: number }) => <div className="rounded-xl bg-white p-4 shadow"><div className="text-sm text-slate-500">{label}</div><div className="text-3xl font-extrabold text-navy">{value}</div></div>;
const Results = ({ title, p }: { title: string; p: Pos }) => (
  <div className="mb-4 rounded-xl bg-white p-4 shadow"><h3 className="mb-3 font-extrabold text-navy">{title}</h3>
    {p.candidates.map((c) => (<div key={c.id} className="mb-3"><div className="flex justify-between text-sm font-semibold"><span>{c.name}</span><span>{c.votes} ({c.pct}%)</span></div>
      <div className="h-3 rounded bg-slate-200"><div className="h-3 rounded bg-gold" style={{ width: `${c.pct}%` }} /></div></div>))}
    {p.result && <p className="font-bold text-green-700">{p.result === 'Tie' ? 'Tie' : `Winner: ${p.result}`}</p>}</div>);

function Login({ onDone }: { onDone: () => void }) {
  const [u, setU] = useState(''); const [p, setP] = useState(''); const [err, setErr] = useState('');
  const go = async (e: FormEvent) => { e.preventDefault(); try { await api('/api/admin/login', post({ username: u, password: p })); onDone(); } catch (x) { setErr(msg(x)); } };
  return (<Page><form onSubmit={go} className="mx-auto max-w-sm rounded-xl bg-white p-6 shadow"><h1 className="mb-4 text-lg font-extrabold text-navy">KASUR BAR POLL – ADMIN LOGIN</h1>
    <input className="input mb-3" placeholder="Username" autoComplete="username" value={u} onChange={(e) => setU(e.target.value)} />
    <input className="input mb-3" type="password" placeholder="Password" autoComplete="current-password" value={p} onChange={(e) => setP(e.target.value)} />
    {err && <p className="mb-3 text-sm text-red-600">{err}</p>}<button className="btn w-full">LOGIN TO ADMIN PANEL</button></form></Page>);
}

function ChangePw({ onDone, onLogout }: { onDone: () => void; onLogout: () => void }) {
  const [c, setC] = useState(''); const [n, setN] = useState(''); const [err, setErr] = useState('');
  const go = async (e: FormEvent) => { e.preventDefault(); try { await api('/api/admin/change-password', post({ currentPassword: c, newPassword: n })); onDone(); } catch (x) { setErr(msg(x)); } };
  return (<Page onLogout={onLogout}><form onSubmit={go} className="mx-auto max-w-sm rounded-xl bg-white p-6 shadow"><h1 className="mb-1 text-lg font-extrabold text-navy">Change your password</h1>
    <p className="mb-4 text-sm text-slate-600">You must set a new password (at least 12 characters) before continuing.</p>
    <input className="input mb-3" type="password" placeholder="Current password" autoComplete="current-password" value={c} onChange={(e) => setC(e.target.value)} />
    <input className="input mb-3" type="password" placeholder="New password" autoComplete="new-password" value={n} onChange={(e) => setN(e.target.value)} />
    {err && <p className="mb-3 text-sm text-red-600">{err}</p>}<button className="btn w-full">Change Password</button></form></Page>);
}

function Voters({ stats }: { stats: Stats }) {
  const [f, setF] = useState({ q: '', president: '', gs: '', status: '', from: '', to: '', sort: 'date', order: 'desc' });
  const [page, setPage] = useState(1); const [data, setData] = useState<{ total: number; rows: Row[] } | null>(null);
  const [img, setImg] = useState(''); const [err, setErr] = useState('');
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const load = useCallback(() => api<{ total: number; rows: Row[] }>(`/api/admin/voters?${qs}&page=${page}`).then(setData).catch((e) => setErr(msg(e))), [qs, page]);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);
  const set = (k: string, v: string) => { setF({ ...f, [k]: v }); setPage(1); };
  const photo = async (id: string, kind: string) => { try { setImg((await api<{ url: string }>(`/api/admin/voters/${id}/photo/${kind}`)).url); } catch (e) { setErr(msg(e)); } };
  const del = async (r: Row) => { if (!window.confirm(`Remove incomplete registration of ${r.full_name}?`)) return;
    try { await api(`/api/admin/voters/${r.id}`, { method: 'DELETE' }); load(); } catch (e) { setErr(msg(e)); } };
  const sel = 'input !w-auto';
  return (<div>
    <div className="mb-3 flex flex-wrap gap-2">
      <input className={sel} placeholder="Search name / reg no / mobile" value={f.q} onChange={(e) => set('q', e.target.value)} />
      <select className={sel} value={f.president} onChange={(e) => set('president', e.target.value)}><option value="">All Presidents</option>{stats.positions.president.candidates.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <select className={sel} value={f.gs} onChange={(e) => set('gs', e.target.value)}><option value="">All Gen. Secretaries</option>{stats.positions.general_secretary.candidates.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <select className={sel} value={f.status} onChange={(e) => set('status', e.target.value)}><option value="">All statuses</option><option value="submitted">Submitted</option><option value="incomplete">Incomplete</option></select>
      <input className={sel} type="date" value={f.from} onChange={(e) => set('from', e.target.value)} /><input className={sel} type="date" value={f.to} onChange={(e) => set('to', e.target.value)} />
      <select className={sel} value={f.sort + ':' + f.order} onChange={(e) => { const [s, o] = e.target.value.split(':'); setF({ ...f, sort: s, order: o }); }}>
        <option value="date:desc">Newest first</option><option value="date:asc">Oldest first</option><option value="name:asc">Name A–Z</option><option value="regno:asc">Reg. no.</option></select>
      <a className="btn-outline !py-2" href={`/api/admin/voters/export?format=csv&${qs}`}><FileDown className="h-4 w-4" /> CSV</a>
      <a className="btn-outline !py-2" href={`/api/admin/voters/export?format=xlsx&${qs}`}><FileDown className="h-4 w-4" /> Excel</a></div>
    {err && <p className="mb-2 text-sm text-red-600">{err}</p>}
    <div className="overflow-x-auto rounded-xl bg-white shadow"><table className="w-full whitespace-nowrap text-left text-sm">
      <thead className="bg-navy text-white"><tr>{['ID', 'Name', 'Father', 'Reg. No.', 'Mobile', 'Email', 'Photos', 'President', 'Gen. Secretary', 'Submitted', 'Status', ''].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead>
      <tbody>{data?.rows.map((r) => (<tr key={r.id} className="border-t"><td className="p-2 text-xs text-slate-400">{r.id.slice(0, 8)}</td><td className="p-2 font-semibold">{r.full_name}</td><td className="p-2">{r.father_name}</td>
        <td className="p-2">{r.registration_number}</td><td className="p-2">{r.mobile_number}</td><td className="p-2">{r.email || '—'}</td>
        <td className="p-2">{r.has_photos ? <span className="flex gap-2"><button className="text-navy underline" onClick={() => photo(r.id, 'face')}>Face</button><button className="text-navy underline" onClick={() => photo(r.id, 'thumb')}>Thumb</button></span> : '—'}</td>
        <td className="p-2">{r.president || '—'}</td><td className="p-2">{r.general_secretary || '—'}</td><td className="p-2">{when(r.submitted_at)}</td>
        <td className="p-2"><span className={`rounded px-2 py-0.5 text-xs font-bold ${r.status === 'submitted' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>{r.status}</span></td>
        <td className="p-2">{r.status === 'incomplete' && <button title="Remove incomplete registration" onClick={() => del(r)}><Trash2 className="h-4 w-4 text-red-600" /></button>}</td></tr>))}</tbody></table></div>
    <div className="mt-3 flex items-center gap-3 text-sm"><button className="btn-outline !py-1" disabled={page < 2} onClick={() => setPage(page - 1)}>Prev</button>
      <span>Page {page} · {data?.total ?? 0} records</span><button className="btn-outline !py-1" disabled={!data || page * 25 >= data.total} onClick={() => setPage(page + 1)}>Next</button></div>
    {img && <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/70 p-4" onClick={() => setImg('')}><img src={img} alt="Voter" className="max-h-full max-w-full rounded-lg" /></div>}</div>);
}

function Dashboard({ me, onLogout }: { me: Me; onLogout: () => void }) {
  const [tab, setTab] = useState<'overview' | 'voters' | 'settings' | 'audit'>('overview');
  const [stats, setStats] = useState<Stats | null>(null); const [audit, setAudit] = useState<{ id: number; action: string; username: string | null; ip: string | null; created_at: string }[]>([]);
  const refresh = useCallback(() => { api<Stats>('/api/admin/stats').then(setStats); }, []);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { if (tab === 'audit') api<typeof audit>('/api/admin/audit').then(setAudit); }, [tab]);
  const act = async (action: string) => { await api('/api/admin/settings', post({ action })); refresh(); };
  const s = stats?.settings;
  return (<Page onLogout={onLogout}>
    <div className="mb-4 flex flex-wrap items-center gap-2">{(['overview', 'voters', 'settings', 'audit'] as const).map((t) =>
      <button key={t} onClick={() => setTab(t)} className={tab === t ? 'btn !py-2 capitalize' : 'btn-outline !py-2 capitalize'}>{t === 'settings' ? 'Poll Settings' : t === 'audit' ? 'Audit Logs' : t}</button>)}
      <button className="ml-auto" onClick={refresh} title="Refresh"><RefreshCw className="h-5 w-5 text-navy" /></button><span className="text-sm text-slate-500">{me.username}</span></div>
    {!stats ? <p>Loading…</p> : <>
      {tab === 'overview' && <><div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5"><Card label="Registered Voters" value={stats.voters} /><Card label="Submitted Votes" value={stats.votes} />
        <Card label="President Votes" value={stats.positions.president.total} /><Card label="Gen. Secretary Votes" value={stats.positions.general_secretary.total} /><Card label="Incomplete Registrations" value={stats.incomplete} /></div>
        <Results title="PRESIDENT" p={stats.positions.president} /><Results title="GENERAL SECRETARY" p={stats.positions.general_secretary} />
        {!s!.closed && <p className="text-sm text-slate-500">A winner is shown only after voting is closed.</p>}</>}
      {tab === 'voters' && <Voters stats={stats} />}
      {tab === 'settings' && <div className="rounded-xl bg-white p-5 shadow"><p className="mb-1">Voting: <b>{s!.votingOpen ? (s!.paused ? 'Paused' : 'Open') : 'Closed'}</b></p><p className="mb-4">Registration: <b>{s!.registrationEnabled ? 'Enabled' : 'Disabled'}</b></p>
        <div className="flex flex-wrap gap-3"><button className="btn" onClick={() => act('open')}>Open Voting</button><button className="btn-outline" onClick={() => act('pause')}>Pause</button><button className="btn-outline" onClick={() => act('resume')}>Resume</button>
          <button className="btn-outline" onClick={() => window.confirm('Close voting? Results will be finalised.') && act('close')}>Close Voting</button>
          <button className="btn-outline" onClick={() => act('enable_registration')}>Enable Registration</button><button className="btn-outline" onClick={() => act('disable_registration')}>Disable Registration</button></div></div>}
      {tab === 'audit' && <div className="overflow-x-auto rounded-xl bg-white shadow"><table className="w-full text-left text-sm"><thead className="bg-navy text-white"><tr><th className="p-2">Time</th><th className="p-2">Admin</th><th className="p-2">Action</th><th className="p-2">IP</th></tr></thead>
        <tbody>{audit.map((a) => <tr key={a.id} className="border-t"><td className="p-2">{when(a.created_at)}</td><td className="p-2">{a.username || '—'}</td><td className="p-2">{a.action}</td><td className="p-2">{a.ip || '—'}</td></tr>)}</tbody></table></div>}</>}
  </Page>);
}

export default function Admin() {
  const [me, setMe] = useState<Me | null | false>(null);
  const load = () => api<Me>('/api/admin/me').then(setMe).catch(() => setMe(false));
  useEffect(() => { load(); }, []);
  const logout = async () => { await api('/api/admin/logout', { method: 'POST' }).catch(() => {}); setMe(false); };
  if (me === null) return <Page><p>Loading…</p></Page>;
  if (me === false) return <Login onDone={load} />;
  if (me.mustChangePassword) return <ChangePw onDone={load} onLogout={logout} />;
  return <Dashboard me={me} onLogout={logout} />;
}
