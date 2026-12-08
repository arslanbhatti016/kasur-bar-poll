import { useEffect, useRef, useState } from 'react';
import { Camera as CamIcon, RotateCcw, Check, AlertTriangle } from 'lucide-react';

type Props = { title: string; instruction: string; facing: 'user' | 'environment'; confirmLabel: string; onConfirm: (b: Blob) => void };

export default function Camera({ title, instruction, facing, confirmLabel, onConfirm }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [err, setErr] = useState('');
  const [live, setLive] = useState(false);
  const [shot, setShot] = useState<{ blob: Blob; url: string } | null>(null);

  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setLive(false); };
  const start = async () => {
    setErr('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 } }, audio: false });
      stream.current = s;
      if (video.current) { video.current.srcObject = s; await video.current.play(); }
      setLive(true);
    } catch (e) {
      const n = (e as { name?: string })?.name;
      setErr(n === 'NotAllowedError'
        ? 'Camera permission was denied. Please allow camera access in your browser settings and tap Try Again.'
        : 'The camera could not be opened. Please use a phone or computer with a camera, over a secure (HTTPS) link.');
    }
  };
  useEffect(() => { start(); return stop; }, []); // eslint-disable-line

  const capture = () => {
    const v = video.current; if (!v || !v.videoWidth) return;
    const w = Math.min(v.videoWidth, 960), h = Math.round((v.videoHeight * w) / v.videoWidth);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d')!.drawImage(v, 0, 0, w, h);
    c.toBlob((b) => { if (b) { stop(); setShot({ blob: b, url: URL.createObjectURL(b) }); } }, 'image/jpeg', 0.85);
  };
  const retake = () => { if (shot) URL.revokeObjectURL(shot.url); setShot(null); start(); };

  return (
    <div>
      <h2 className="text-xl font-extrabold text-navy tracking-wide">{title}</h2>
      <p className="mt-1 mb-4 text-slate-600">{instruction}</p>
      <div className="relative overflow-hidden rounded-xl bg-black aspect-[4/3]">
        <video ref={video} playsInline muted className={`h-full w-full object-cover ${shot ? 'hidden' : ''} ${facing === 'user' ? '-scale-x-100' : ''}`} />
        {shot && <img src={shot.url} alt="Captured preview" className="h-full w-full object-cover" />}
      </div>
      {err && <p className="mt-3 flex gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700"><AlertTriangle className="h-5 w-5 shrink-0" />{err}</p>}
      <div className="mt-4 flex flex-wrap gap-3">
        {!shot && live && <button onClick={capture} className="btn"><CamIcon className="h-5 w-5" /> Capture Photo</button>}
        {!shot && err && <button onClick={start} className="btn">Try Again</button>}
        {shot && <>
          <button onClick={retake} className="btn-outline"><RotateCcw className="h-5 w-5" /> Retake Photo</button>
          <button onClick={() => onConfirm(shot.blob)} className="btn"><Check className="h-5 w-5" /> {confirmLabel}</button>
        </>}
      </div>
    </div>
  );
}
