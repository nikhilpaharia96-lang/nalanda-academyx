"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { StudentShell } from "@/components/student-shell";
import { STUDENT_NAV } from "@/lib/student-nav";
import { useAuth } from "@/lib/auth-context";
import { api, ApiError } from "@/lib/api-client";
import { deviceSupported, getBrowserId, getOrCreateDeviceKey, markBound, sign, signaturePayload } from "@/lib/attendx-device";
import { CheckCircle2, Loader2, ScanLine, Smartphone, X } from "lucide-react";

interface MyResult { sessionId: string; date: string; status: string | null; reason: string | null; awaitingTeacher: boolean }
interface OpenCheck { sessionId: string; checkId: string; kind: "INITIAL" | "CODE" | "PING"; closesAt: string; needsQr: boolean; needsCode: boolean }

const card = "rounded-surface border border-slate-200 bg-white p-4 shadow-sm";
const field = "w-full rounded-surface border border-slate-300 bg-white px-3 py-3 text-lg text-slate-900 outline-none focus:border-portal";
const btn = "inline-flex w-full items-center justify-center gap-2 rounded-surface bg-portal px-4 py-3 text-base font-semibold text-white transition hover:bg-blue-600 disabled:opacity-50";
const msg = (e: unknown, fallback = "Something went wrong") => (e instanceof ApiError ? e.message : fallback);

/** Opens the rear camera and reports the first QR it can read. */
function Scanner({ onToken, onClose }: { onToken: (t: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let done = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        const v = videoRef.current;
        if (!v) return;
        v.srcObject = stream;
        await v.play();
        const loop = () => {
          if (done) return;
          if (v.readyState === v.HAVE_ENOUGH_DATA && ctx) {
            canvas.width = v.videoWidth; canvas.height = v.videoHeight;
            ctx.drawImage(v, 0, 0);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const hit = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
            if (hit?.data) { done = true; onToken(hit.data); return; }
          }
          raf = requestAnimationFrame(loop);
        };
        loop();
      } catch {
        setError("Could not open the camera. Allow camera access in your browser (https or localhost is required).");
      }
    }
    start();
    return () => { done = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      <button onClick={onClose} className="absolute right-4 top-4 z-10 rounded-full bg-white/20 p-2 text-white"><X className="h-6 w-6" /></button>
      <video ref={videoRef} className="h-full w-full object-cover" playsInline muted />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><div className="h-64 w-64 rounded-surface border-4 border-white/80" /></div>
      <p className="absolute bottom-10 w-full px-6 text-center text-white">{error || "Place the QR on the teacher's screen inside this square"}</p>
    </div>
  );
}

export default function StudentAttendxPage() {
  const { user } = useAuth();
  const studentId = user?.profileId ?? "";
  const [supported, setSupported] = useState(true);
  const [bound, setBound] = useState<boolean | null>(null);
  const [bindCode, setBindCode] = useState("");
  const [checks, setChecks] = useState<OpenCheck[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [scanFor, setScanFor] = useState<OpenCheck | null>(null);
  const [manualToken, setManualToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<string[]>([]);
  const [mine, setMine] = useState<MyResult[]>([]);

  useEffect(() => {
    if (!studentId) return;
    if (!deviceSupported()) { setSupported(false); return; }
    getOrCreateDeviceKey(studentId).then((k) => setBound(k.bound)).catch(() => setSupported(false));
  }, [studentId]);

  const loadChecks = useCallback(async () => {
    try { setChecks(await api.get<OpenCheck[]>("/attendx/checks/open")); } catch { /* keep last */ }
  }, []);
  const loadMine = useCallback(async () => {
    try { setMine(await api.get<MyResult[]>("/attendx/me/results")); } catch { /* optional */ }
  }, []);

  // Poll gently: random jitter so a whole class does not hit the server in the same second, and only while this tab is visible.
  useEffect(() => {
    if (!bound) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      if (!document.hidden) await loadChecks();
      if (!stop) timer = setTimeout(loop, 4000 + Math.random() * 2500);
    };
    loop();
    loadMine();
    const onVisible = () => { if (!document.hidden) { loadChecks(); loadMine(); } };
    document.addEventListener("visibilitychange", onVisible);
    return () => { stop = true; clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [bound, loadChecks, loadMine]);

  async function bind() {
    setBusy(true); setError("");
    try {
      const k = await getOrCreateDeviceKey(studentId);
      await api.post("/attendx/bind", { code: bindCode.trim().toUpperCase(), publicKey: k.publicKeyB64, browserId: getBrowserId() });
      await markBound(studentId, true);
      setBound(true); setBindCode("");
    } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  }

  /** nonce -> sign -> submit. The student id is never sent: the server takes it from the login. */
  async function submit(check: OpenCheck, input: { qrToken?: string; answer?: string }) {
    setBusy(true); setError("");
    try {
      const { nonce } = await api.post<{ nonce: string }>(`/attendx/checks/${check.checkId}/nonce`);
      const signature = await sign(studentId, signaturePayload({ checkId: check.checkId, nonce, ...input }));
      const r = await api.post<{ status: string }>(`/attendx/checks/${check.checkId}/submit`, { nonce, signature, ...input });
      setDone((d) => [...d, check.checkId]);
      if (r.status === "ALREADY_RECORDED") setError("This is already recorded.");
      setAnswers((a) => ({ ...a, [check.checkId]: "" }));
      loadChecks();
      loadMine();
    } catch (e) {
      const m = msg(e);
      if (e instanceof ApiError && e.status === 403 && /bound device/i.test(m)) { await markBound(studentId, false); setBound(false); }
      setError(m);
    } finally { setBusy(false); setScanFor(null); }
  }

  const pending = checks.filter((c) => !done.includes(c.checkId));

  return (
    <StudentShell navItems={STUDENT_NAV} loginPath="/student/login" allowedRoles={["STUDENT"]} portalLabel="Student Portal">
      <div className="mx-auto max-w-md space-y-4 p-4">
        <h1 className="text-xl font-bold text-slate-900">Smart Attendance</h1>
        {error && <div className="rounded-surface bg-red-50 p-3 text-sm text-red-700">{error}</div>}

        {!supported && (
          <div className={card}><p className="text-slate-700">This browser cannot create a secure device key. Open the site on <b>https</b> or <b>localhost</b>, and do not use a private or incognito window.</p></div>
        )}

        {supported && bound === null && <Loader2 className="h-6 w-6 animate-spin text-portal" />}

        {supported && bound === false && (
          <div className={card}>
            <div className="mb-2 flex items-center gap-2 font-semibold text-slate-900"><Smartphone className="h-5 w-5 text-portal" /> Link this phone</div>
            <p className="mb-3 text-sm text-slate-600">Get an 8-character code from the office or admin and enter it here. You do this once, on your own phone only.</p>
            <input className={`${field} text-center font-mono uppercase tracking-widest`} value={bindCode} maxLength={16} placeholder="CODE" onChange={(e) => setBindCode(e.target.value)} />
            <button className={`${btn} mt-3`} disabled={busy || bindCode.trim().length < 6} onClick={bind}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Link phone</button>
          </div>
        )}

        {supported && bound && (
          <>
            {pending.length === 0 && (
              <div className={`${card} text-center text-slate-600`}>
                <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                {done.length > 0 ? "Your attendance is recorded. The next check will appear here when the teacher starts it." : "No attendance check is open right now. It will appear here automatically when the teacher starts one."}
              </div>
            )}

            {pending.map((c) => (
              <div key={c.checkId} className={card}>
                <p className="mb-2 font-semibold text-slate-900">{c.needsQr ? "Attendance: scan the QR" : c.kind === "INITIAL" ? "Attendance: enter the class code" : c.kind === "CODE" ? "Enter the room code" : "Re-ping: enter the code"}</p>
                {c.needsQr ? (
                  <>
                    <button className={btn} disabled={busy} onClick={() => setScanFor(c)}><ScanLine className="h-5 w-5" /> Scan QR</button>
                    <details className="mt-3 text-sm text-slate-500">
                      <summary className="cursor-pointer">Camera not working? (testing)</summary>
                      <input className={`${field} mt-2 text-sm`} placeholder="Paste the QR token" value={manualToken} onChange={(e) => setManualToken(e.target.value)} />
                      <button className={`${btn} mt-2`} disabled={busy || !manualToken.trim()} onClick={() => submit(c, { qrToken: manualToken.trim() })}>Submit token</button>
                    </details>
                  </>
                ) : (
                  <>
                    <p className="mb-2 text-sm text-slate-600">Type the code shown on the board or projector from your own seat. You do not need to go to the teacher. If the code changes, enter the new one.</p>
                    <input className={`${field} text-center font-mono uppercase tracking-[0.4em]`} maxLength={8} value={answers[c.checkId] ?? ""} onChange={(e) => setAnswers((a) => ({ ...a, [c.checkId]: e.target.value }))} />
                    <button className={`${btn} mt-3`} disabled={busy || (answers[c.checkId] ?? "").trim().length < 3} onClick={() => submit(c, { answer: answers[c.checkId] })}>
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Submit
                    </button>
                  </>
                )}
              </div>
            ))}
            {mine.length > 0 && (
              <div className={card}>
                <p className="mb-2 text-sm font-semibold text-slate-700">Aapke pichle attendance</p>
                <ul className="divide-y divide-slate-100 text-sm">
                  {mine.map((m) => (
                    <li key={m.sessionId} className="flex items-center justify-between py-2">
                      <span className="text-slate-600">{new Date(m.date).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</span>
                      {m.awaitingTeacher ? <span className="text-amber-700">Teacher is reviewing</span> : <span className={m.status === "ABSENT" ? "font-semibold text-red-600" : "font-semibold text-emerald-600"}>{m.status}</span>}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-slate-400">If something looks wrong, talk to your teacher. The teacher makes the final decision.</p>
              </div>
            )}
            <p className="text-center text-xs text-slate-400">This phone is linked to your account. If you change phones, get a new code from the office.</p>
          </>
        )}
      </div>
      {scanFor && <Scanner onClose={() => setScanFor(null)} onToken={(t) => submit(scanFor, { qrToken: t })} />}
    </StudentShell>
  );
}
