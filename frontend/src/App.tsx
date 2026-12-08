import { useEffect, useState, type ReactNode } from 'react';
import { Scale, ShieldCheck, CheckCircle2, Loader2, AlertTriangle, Lock } from 'lucide-react';
import { api, ApiError } from './api';
import Camera from './Camera';

type Cand = { id: string; position: 'president' | 'general_secretary'; candidate_name: string };
type Status = { votingOpen: boolean; registrationEnabled: boolean; candidates: Cand[] };
type Step = 'home' | 'register' | 'face' | 'thumb' | 'vote' | 'confirm' | 'done';
const RETENTION = import.meta.env.VITE_RETENTION_DAYS || '30';
const CONTACT = import.meta.env.VITE_ADMIN_CONTACT || 'the poll administrator';
const DISCLOSURE = 'Your submitted choices and personal information will be visible to the authorized Super Admin. This is an identifiable opinion poll, not a secret ballot.';
const json = (b: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="bg-navy text-white border-b-4 border-gold">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4">
          <Scale className="h-8 w-8 text-gold" />
          <div><div className="font-extrabold tracking-wide leading-tight">KASUR BAR ASSOCIATION</div>
            <div className="text-xs text-slate-300">Online Digital Opinion Poll</div></div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
    </div>
  );
}
const Err = ({ msg }: { msg: string }) => msg ? <p className="my-3 flex gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700"><AlertTriangle className="h-5 w-5 shrink-0" />{msg}</p> : null;

function Group({ title, cands, value, onChange }: { title: string; cands: Cand[]; value: string; onChange: (id: string) => void }) {
  return (
    <section className="mb-6">
      <h2 className="mb-3 text-lg font-extrabold text-navy">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {cands.map((c) => (
          <label key={c.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 bg-white p-4 transition ${value === c.id ? 'border-gold shadow-md' : 'border-slate-200'}`}>
            <input type="radio" name={title} className="h-5 w-5 accent-[#0b1f4d]" checked={value === c.id} onChange={() => onChange(c.id)} />
            <span className="font-semibold">{c.candidate_name}</span>
          </label>))}
      </div>
    </section>
  );
}

export default function App() {
  const [status, setStatus] = useState<Status | null>(null);
  const [step, setStep] = useState<Step>('home');
  const [form, setForm] = useState({ fullName: '', fatherName: '', registrationNumber: '', mobile: '', email: '' });
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const [face, setFace] = useState<Blob | null>(null);
  const [pres, setPres] = useState(''); const [gs, setGs] = useState('');
  const [consent2, setConsent2] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [ref, setRef] = useState('');

  useEffect(() => { api<Status>('/api/public/status').then(setStatus).catch(() => setErr('Unable to reach the server. Please try again later.')); }, []);
  const run = async (fn: () => Promise<void>) => { if (busy) return; setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(e instanceof ApiError ? e.message : 'Something went wrong.'); if (e instanceof ApiError && e.fields) setFieldErr(Object.fromEntries(Object.entries(e.fields).map(([k, v]) => [k, v[0]]))); } finally { setBusy(false); } };

  const cands = (p: Cand['position']) => status?.candidates.filter((c) => c.position === p) ?? [];
  const name = (id: string) => status?.candidates.find((c) => c.id === id)?.candidate_name ?? '';
  const open = !!status?.votingOpen && !!status?.registrationEnabled;

  const validate = () => {
    const e: Record<string, string> = {};
    if (form.fullName.trim().length < 2) e.fullName = 'Full name is required.';
    if (form.fatherName.trim().length < 2) e.fatherName = 'Father name is required.';
    if (!form.registrationNumber.trim()) e.registrationNumber = 'Registration number is required.';
    if (!/^(\+92|0)3\d{9}$/.test(form.mobile.replace(/[\s-]/g, ''))) e.mobile = 'Enter a valid mobile number, e.g. 0300 1234567.';
    if (form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) e.email = 'Enter a valid email or leave it empty.';
    setFieldErr(e); return !Object.keys(e).length;
  };
  const register = () => { if (validate()) run(async () => { await api('/api/public/register', json({ ...form, consent: true })); setStep('face'); }); };
  const upload = (thumb: Blob) => run(async () => {
    const fd = new FormData(); fd.append('face', face!, 'face.jpg'); fd.append('thumb', thumb, 'thumb.jpg');
    await api('/api/public/photos', { method: 'POST', body: fd }); setStep('vote');
  });
  const submit = () => run(async () => {
    const r = await api<{ referenceNo: string }>('/api/public/vote', json({ presidentId: pres, generalSecretaryId: gs, consent: true }));
    setRef(r.referenceNo); setStep('done');
  });

  if (!status) return <Shell>{err ? <Err msg={err} /> : <Loader2 className="mx-auto mt-16 h-8 w-8 animate-spin text-navy" />}</Shell>;
  const field = (k: keyof typeof form, label: string, extra = '', req = true) => (
    <div className="mb-4"><label className="mb-1 block text-sm font-semibold">{label}{req ? ' *' : ' (optional)'}</label>
      <input className="input" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} {...(extra ? { inputMode: extra as 'tel' | 'email' } : {})} />
      {fieldErr[k] && <p className="mt-1 text-sm text-red-600">{fieldErr[k]}</p>}</div>);

  return (
    <Shell>
      {step === 'home' && (
        <div className="text-center">
          <h1 className="mt-6 text-3xl font-extrabold tracking-wide text-navy">KASUR BAR ASSOCIATION</h1>
          <h2 className="mt-1 font-bold tracking-widest text-gold">ONLINE DIGITAL OPINION POLL</h2>
          <p className="mx-auto mt-4 max-w-md text-slate-600">Your opinion matters. Participate in the Kasur Bar Association online opinion poll.</p>
          <p className={`mx-auto mt-5 inline-block rounded-full px-4 py-1 text-sm font-bold ${status.votingOpen ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
            Voting is {status.votingOpen ? 'Open' : 'Closed'}</p>
          <ol className="mx-auto mt-6 max-w-md list-decimal space-y-1 pl-6 text-left text-slate-700">
            <li>Register with your Bar membership details</li><li>Capture your face photo and thumb photo</li>
            <li>Select one candidate for each position</li><li>Review and submit</li></ol>
          <div className="mt-8">{open ? <button className="btn" onClick={() => setStep('register')}>Start Voting</button>
            : <p className="font-semibold text-slate-600">Voting is currently closed.</p>}</div>
        </div>)}

      {step === 'register' && (
        <div><h2 className="mb-4 text-xl font-extrabold text-navy">Voter Registration</h2>
          {field('fullName', 'Full Name')}{field('fatherName', 'Father Name')}
          {field('registrationNumber', 'Bar Registration / Membership Number')}
          {field('mobile', 'Mobile Number', 'tel')}{field('email', 'Email Address', 'email', false)}
          <div className="mb-4 rounded-xl border border-gold bg-amber-50 p-4 text-sm">
            <div className="mb-2 flex items-center gap-2 font-bold text-navy"><ShieldCheck className="h-5 w-5" /> Privacy &amp; Consent Notice</div>
            <ul className="list-disc space-y-1 pl-5">
              <li><b>What we collect:</b> your name, father name, registration number, mobile number, optional email, a face photo, a thumb photo and your choices.</li>
              <li><b>Why:</b> to record one opinion per member and let the administrator review submissions.</li>
              <li><b>Photos:</b> requested so the administrator can review who submitted. A thumb photo is only a photograph, not a fingerprint scan, and does not prove legal identity.</li>
              <li><b>Who can see it:</b> only the authorized Super Admin, including your individual choices. {DISCLOSURE}</li>
              <li><b>Retention:</b> photos are deleted {RETENTION} days after the poll closes. Other poll records are kept until the administrator removes them.</li>
              <li><b>Contact:</b> {CONTACT}.</li></ul>
            <label className="mt-3 flex items-start gap-2 font-semibold"><input type="checkbox" className="mt-1 h-5 w-5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              I have read this notice and consent to the collection and use of my information, photos and choices.</label></div>
          <Err msg={err} />
          <button className="btn w-full" disabled={!consent || busy} onClick={register}>{busy ? 'Please wait…' : 'Continue'}</button></div>)}

      {step === 'face' && <Camera key="face" title="CAPTURE YOUR FACE PHOTO" instruction="Look at the camera in good light, then capture your photo." facing="user" confirmLabel="Use This Photo" onConfirm={(b) => { setFace(b); setStep('thumb'); }} />}
      {step === 'thumb' && <>
        <Camera key="thumb" title="CAPTURE YOUR THUMB PHOTO" instruction="Please place your thumb clearly in front of the camera and capture its photograph." facing="environment" confirmLabel={busy ? 'Uploading…' : 'Confirm & Upload'} onConfirm={upload} />
        <Err msg={err} /></>}

      {step === 'vote' && (
        <div><Group title="PRESIDENT" cands={cands('president')} value={pres} onChange={setPres} />
          <Group title="GENERAL SECRETARY" cands={cands('general_secretary')} value={gs} onChange={setGs} />
          <button className="btn w-full" disabled={!pres || !gs} onClick={() => setStep('confirm')}>Review My Choices</button></div>)}

      {step === 'confirm' && (
        <div><h2 className="mb-4 text-xl font-extrabold text-navy">Confirm Your Vote</h2>
          <dl className="mb-4 divide-y rounded-xl border bg-white">
            {[['Voter Name', form.fullName], ['Registration Number', form.registrationNumber], ['President', name(pres)], ['General Secretary', name(gs)]].map(([k, v]) =>
              <div key={k} className="flex justify-between gap-4 p-3"><dt className="text-slate-500">{k}</dt><dd className="text-right font-bold">{v}</dd></div>)}</dl>
          <p className="mb-3 flex gap-2 rounded-lg bg-amber-50 p-3 text-sm"><Lock className="h-5 w-5 shrink-0 text-gold" />{DISCLOSURE}</p>
          <label className="mb-4 flex items-start gap-2 font-semibold"><input type="checkbox" className="mt-1 h-5 w-5" checked={consent2} onChange={(e) => setConsent2(e.target.checked)} />
            I confirm my information and selections are correct and I accept the disclosure above.</label>
          <Err msg={err} />
          <div className="flex gap-3"><button className="btn-outline" onClick={() => setStep('vote')}>Back</button>
            <button className="btn flex-1" disabled={!consent2 || busy} onClick={submit}>{busy ? 'Submitting…' : 'SUBMIT MY VOTE'}</button></div></div>)}

      {step === 'done' && (
        <div className="mt-10 text-center"><CheckCircle2 className="mx-auto h-16 w-16 text-green-600" />
          <h2 className="mt-4 text-2xl font-extrabold text-navy">Thank you!</h2>
          <p className="mt-2">Your opinion has been recorded successfully.</p>
          <p className="mt-4 text-sm text-slate-500">Your reference number</p>
          <p className="text-2xl font-extrabold tracking-widest text-gold">{ref}</p></div>)}
    </Shell>
  );
}
