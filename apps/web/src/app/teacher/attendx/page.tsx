"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { TeacherShell } from "@/components/teacher-shell";
import { TEACHER_NAV } from "@/lib/teacher-nav";
import { useAuth } from "@/lib/auth-context";
import { api, ApiError } from "@/lib/api-client";
import { Clock, Loader2, Maximize2, Radio, ShieldQuestion, Square, X } from "lucide-react";

interface Assignment { id: string; classId: string; sectionId: string; subject: string; academicYearId: string }
interface ClassRow { id: string; name: string }
interface SectionRow { id: string; name: string; classId: string }
interface Display { mode: "CODE" | "QR"; code: string | null; token: string | null; intervalSec: number; expiresInMs: number; firstCheckClosesAt: string | null; firstCheckOpen: boolean }
interface PairRow { follower: { id: string; name: string; rollNumber: string }; leader: { id: string; name: string; rollNumber: string }; sessions: number }
interface ActiveSession { sessionId?: string; classId?: string; sectionId?: string; mode?: "CODE" | "QR" }
interface Live { status: string; pingsPending: number; checks: { id: string; kind: string; closesAt: string }[]; students: { studentId: string; name: string; rollNumber: string; checksPassed: number; checksTotal: number }[] }
interface ResultRow { studentId: string; name: string; rollNumber: string; proposedStatus: "PRESENT" | "ABSENT" | "REVIEW"; score: number; flags: string[]; finalStatus: string | null; finalReason: string | null }

const card = "rounded-surface border border-slate-200 bg-white p-4 shadow-sm";
const field = "w-full rounded-surface border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 outline-none focus:border-portal";
const btn = "inline-flex items-center justify-center gap-2 rounded-surface bg-portal px-4 py-3 text-base font-semibold text-white transition hover:bg-blue-600 disabled:opacity-50";
const btnGhost = "inline-flex items-center justify-center gap-2 rounded-surface border border-slate-300 bg-white px-4 py-3 text-base font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50";

const FLAG_TEXT: Record<string, string> = {
  FAST_SCAN: "Bahut tez scan (bot jaisa)",
  LATE_NETWORK: "Slow network se late bheja",
  MANY_WRONG_CODES: "Galat code kai baar",
  SHARED_CLUSTER: "Kai accounts ek jaise",
  FOLLOWS_PEER: "Aksar kisi ek student ke turant baad bhejta hai",
  SHARED_BROWSER: "Ek hi phone/browser se do accounts",
};
const PROPOSED_STYLE: Record<string, string> = {
  PRESENT: "bg-emerald-50 text-emerald-700",
  ABSENT: "bg-red-50 text-red-700",
  REVIEW: "bg-amber-50 text-amber-800",
};

const msg = (e: unknown, fallback = "Kuch galat hua") => (e instanceof ApiError ? e.message : fallback);

/** What the class sees: a big rotating code (students type it from their seats) or a rotating QR (projector).
 * The "Projector view" button makes it fullscreen so the back bench can read it. Nobody has to come to the teacher. */
function DisplayPanel({ sessionId }: { sessionId: string }) {
  const [d, setD] = useState<Display | null>(null);
  const [img, setImg] = useState("");
  const [error, setError] = useState("");
  const [full, setFull] = useState(false);
  const [left, setLeft] = useState(0);
  const expiresAt = useRef(0);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      try {
        const r = await api.get<Display>(`/attendx/sessions/${sessionId}/display`);
        if (stop) return;
        setD(r);
        setError("");
        expiresAt.current = Date.now() + r.expiresInMs;
        if (r.token) setImg(await QRCode.toDataURL(r.token, { margin: 1, width: 640, errorCorrectionLevel: "M" }));
        timer = setTimeout(tick, Math.max(500, r.expiresInMs - 300));
      } catch (e) {
        if (!stop) { setError(msg(e, "Display load nahi hua")); timer = setTimeout(tick, 3000); }
      }
    }
    tick();
    return () => { stop = true; clearTimeout(timer); };
  }, [sessionId]);

  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, Math.ceil((expiresAt.current - Date.now()) / 1000))), 250);
    return () => clearInterval(t);
  }, []);

  const isCode = d?.mode === "CODE";
  const hint = isCode
    ? `Ye code har ${d?.intervalSec ?? 30} second mein badalta hai. Board/projector par dikhaiye. Students apni seat se type karenge, kisi ko paas aane ki zaroorat nahi.`
    : `Ye QR har ${d?.intervalSec ?? 10} second mein badalta hai. Projector par dikhaiye taaki piche se bhi scan ho sake.`;

  return (
    <>
      <div className={`${card} text-center`}>
        {!d ? <Loader2 className="mx-auto h-8 w-8 animate-spin text-portal" /> : !d.firstCheckOpen ? (
          <p className="py-6 text-base text-slate-700">Pehla check-in band ho chuka hai, isliye code chhupa diya gaya hai. Late students ke liye &quot;Late +5 min&quot; dabaiye, ya beech mein Re-ping chalaiye.</p>
        ) : isCode ? (
          <p className="select-all font-mono text-6xl font-bold tracking-[0.25em] text-slate-900 sm:text-7xl">{d.code}</p>
        ) : (
          img && <img src={img} alt="Attendance QR" className="mx-auto w-full max-w-sm rounded-surface" />
        )}
        <div className="mx-auto mt-3 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-slate-100">
          <div className="h-full bg-portal transition-all duration-300" style={{ width: `${Math.min(100, (left / (d?.intervalSec ?? 30)) * 100)}%` }} />
        </div>
        <p className="mt-2 text-sm text-slate-600">{hint}</p>
        {d?.firstCheckClosesAt && <p className="mt-1 text-xs text-slate-500">Pehla check-in band hoga: <Countdown until={d.firstCheckClosesAt} /></p>}
        {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
        <button className={`${btnGhost} mt-3`} onClick={() => setFull(true)} disabled={!d || !d.firstCheckOpen}><Maximize2 className="h-4 w-4" /> Projector view</button>
        {d?.token && <details className="mt-2 text-left text-xs text-slate-500"><summary className="cursor-pointer">Testing: token text</summary><code className="break-all select-all">{d.token}</code></details>}
      </div>
      {full && d && d.firstCheckOpen && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-white p-4">
          <button className="absolute right-4 top-4 rounded-full bg-slate-100 p-3" onClick={() => setFull(false)} aria-label="Close"><X className="h-6 w-6" /></button>
          {isCode ? <p className="select-none font-mono text-[20vw] font-bold leading-none tracking-[0.12em] text-slate-900">{d.code}</p>
            : img && <img src={img} alt="Attendance QR" className="max-h-[75vmin] max-w-[75vmin]" />}
          <div className="mt-6 h-2 w-3/4 max-w-xl overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-portal transition-all duration-300" style={{ width: `${Math.min(100, (left / d.intervalSec) * 100)}%` }} /></div>
          <p className="mt-3 text-lg text-slate-600">{isCode ? "Apne phone mein ye code daaliye" : "Apne phone se QR scan kijiye"}</p>
        </div>
      )}
    </>
  );
}

function Countdown({ until }: { until: string }) {
  const [left, setLeft] = useState(() => Math.max(0, Math.ceil((Date.parse(until) - Date.now()) / 1000)));
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, Math.ceil((Date.parse(until) - Date.now()) / 1000))), 500);
    return () => clearInterval(t);
  }, [until]);
  return <span>{left}s</span>;
}

export default function TeacherAttendxPage() {
  const { user } = useAuth();
  const [assignments, setAssignments] = useState<Assignment[] | null>(null);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [asgId, setAsgId] = useState("");
  const [mode, setMode] = useState<"CODE" | "QR">("CODE");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [challenge, setChallenge] = useState<{ code: string; closesAt: string; kind: string } | null>(null);
  const [results, setResults] = useState<ResultRow[] | null>(null);
  const [pairs, setPairs] = useState<PairRow[]>([]);
  const [pingsRun, setPingsRun] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const closed = results !== null;

  useEffect(() => {
    if (!user?.profileId) return;
    Promise.all([api.get<Assignment[]>(`/teachers/${user.profileId}/assignments`), api.get<ClassRow[]>("/classes"), api.get<SectionRow[]>("/sections")])
      .then(async ([a, c, s]) => {
        setAssignments(a); setClasses(c); setSections(s); setAsgId(a[0]?.id ?? "");
        // Page was refreshed or reopened mid-class: pick the open session back up instead of getting stuck.
        const act = await api.get<ActiveSession>("/attendx/sessions/active").catch(() => null);
        if (act?.sessionId) {
          setSessionId(act.sessionId);
          if (act.mode) setMode(act.mode);
          const match = a.find((x) => x.classId === act.classId && x.sectionId === act.sectionId);
          if (match) setAsgId(match.id);
        }
      })
      .catch(() => setAssignments([]));
  }, [user?.profileId]);

  const asg = assignments?.find((a) => a.id === asgId);
  const label = (a: Assignment) => `${classes.find((c) => c.id === a.classId)?.name ?? "Class"} ${sections.find((s) => s.id === a.sectionId)?.name ?? ""} · ${a.subject}`;

  // Live attendance counter while the session is open.
  const refreshLive = useCallback(async () => {
    if (!sessionId || closed) return;
    try { setLive(await api.get<Live>(`/attendx/sessions/${sessionId}/live`)); } catch { /* keep the last good view */ }
  }, [sessionId, closed]);
  useEffect(() => {
    if (!sessionId || closed) return;
    refreshLive();
    const t = setInterval(refreshLive, 3000);
    return () => clearInterval(t);
  }, [sessionId, closed, refreshLive]);

  // Buzz the teacher's phone once when a re-ping becomes due.
  const due = live?.pingsPending ?? 0;
  useEffect(() => { if (due > 0 && typeof navigator !== "undefined") navigator.vibrate?.([200, 100, 200]); }, [due]);

  // Hide the room code when its window is over.
  useEffect(() => {
    if (!challenge) return;
    const ms = Date.parse(challenge.closesAt) - Date.now();
    const t = setTimeout(() => setChallenge(null), Math.max(0, ms));
    return () => clearTimeout(t);
  }, [challenge]);

  async function start() {
    if (!asg) return;
    setBusy(true); setError("");
    try {
      const r = await api.post<{ sessionId: string }>("/attendx/sessions", { classId: asg.classId, sectionId: asg.sectionId, academicYearId: asg.academicYearId, mode });
      setSessionId(r.sessionId); setResults(null); setLive(null); setChallenge(null);
    } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  }

  async function launch(kind: "CODE" | "PING") {
    if (!sessionId) return;
    setBusy(true); setError("");
    try {
      const r = await api.post<{ code: string; closesAt: string }>(`/attendx/sessions/${sessionId}/checks`, { kind, durationSec: 30 });
      setChallenge({ ...r, kind });
    } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  }

  async function close() {
    if (!sessionId) return;
    if (!window.confirm("Attendance band karein? Iske baad naye scan nahi liye jayenge.")) return;
    setBusy(true); setError("");
    try {
      setPingsRun(live?.checks.filter((c) => c.kind === "PING").length ?? 0);
      await api.post(`/attendx/sessions/${sessionId}/close`);
      setResults(await api.get<ResultRow[]>(`/attendx/sessions/${sessionId}/results`));
      if (asg) setPairs(await api.get<PairRow[]>(`/attendx/analytics/follow-pairs?classId=${asg.classId}&sectionId=${asg.sectionId}`).catch(() => []));
      setChallenge(null);
    } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  }

  async function extend() {
    if (!sessionId) return;
    setError(""); setNotice("");
    try {
      await api.post(`/attendx/sessions/${sessionId}/extend`, { minutes: 5 });
      setNotice("Late aane wale students ke liye 5 minute aur khule hain.");
    } catch (e) { setError(msg(e)); }
  }

  async function confirmAll() {
    if (!sessionId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const r = await api.post<{ confirmed: number; stillInReview: number }>(`/attendx/sessions/${sessionId}/confirm`);
      setNotice(`${r.confirmed} confirm hue. ${r.stillInReview} abhi aapke review mein hain.`);
      setResults(await api.get<ResultRow[]>(`/attendx/sessions/${sessionId}/results`));
    } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  }

  async function decide(studentId: string, status: "PRESENT" | "ABSENT" | "LATE" | "LEAVE") {
    if (!sessionId) return;
    const reason = window.prompt("Kaaran likhiye (zaroori hai, audit log mein jata hai):", status === "PRESENT" ? "Teacher ne class mein dekha" : "");
    if (!reason || reason.trim().length < 3) return;
    setError("");
    try {
      await api.put(`/attendx/sessions/${sessionId}/students/${studentId}/decision`, { status, reason: reason.trim() });
      setResults(await api.get<ResultRow[]>(`/attendx/sessions/${sessionId}/results`));
    } catch (e) { setError(msg(e)); }
  }

  const counts = useMemo(() => {
    const total = live?.students.length ?? 0;
    const checkedIn = live?.students.filter((s) => s.checksPassed > 0).length ?? 0;
    return { total, checkedIn };
  }, [live]);
  const reviewLeft = results?.filter((r) => !r.finalStatus && r.proposedStatus === "REVIEW").length ?? 0;

  return (
    <TeacherShell navItems={TEACHER_NAV} loginPath="/teacher/login" allowedRoles={["TEACHER"]} portalLabel="Teacher Portal" title="Smart Attendance">
      <div className="mx-auto max-w-3xl space-y-4 p-4">
        {error && <div className="rounded-surface bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        {notice && <div className="rounded-surface bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

        {/* 1. Choose class and start */}
        {!sessionId && (
          <div className={card}>
            {assignments === null ? <Loader2 className="h-5 w-5 animate-spin text-portal" /> : assignments.length === 0 ? (
              <p className="text-slate-600">Aapko koi class assign nahi hui hai. Admin se assign karwaiye.</p>
            ) : (
              <>
                <label className="mb-1 block text-sm font-medium text-slate-700">Class aur subject</label>
                <select className={field} value={asgId} onChange={(e) => setAsgId(e.target.value)}>
                  {assignments.map((a) => <option key={a.id} value={a.id}>{label(a)}</option>)}
                </select>
                <label className="mb-1 mt-4 block text-sm font-medium text-slate-700">Check-in ka tareeka</label>
                <div className="grid grid-cols-2 gap-2">
                  {([["CODE", "Code (seat se)"], ["QR", "QR (projector)"]] as const).map(([m, l]) => (
                    <button key={m} type="button" onClick={() => setMode(m)} className={`rounded-surface border px-3 py-2.5 text-sm font-semibold ${mode === m ? "border-portal bg-blue-50 text-portal" : "border-slate-300 text-slate-700"}`}>{l}</button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-slate-500">{mode === "CODE" ? "Recommended: students apni seat se board/projector ka code type karte hain. Teacher ke paas bheed nahi lagti." : "Sirf tab chuniye jab bada projector/TV ho. Chhote phone screen par sab paas aayenge."}</p>
                <button className={`${btn} mt-4 w-full`} disabled={busy || !asg} onClick={start}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radio className="h-5 w-5" />} START ATTENDANCE
                </button>
                <p className="mt-3 text-xs text-slate-500">Sirf wahi students gine jayenge jinka phone office mein link ho chuka hai.</p>
              </>
            )}
          </div>
        )}

        {/* 2. Live session */}
        {sessionId && !closed && (
          <>
            <DisplayPanel sessionId={sessionId} />
            {(live?.pingsPending ?? 0) > 0 && (
              <button onClick={() => launch("PING")} disabled={busy} className="w-full animate-pulse rounded-surface border-2 border-amber-400 bg-amber-50 p-4 text-left">
                <p className="font-semibold text-amber-900">Ab Re-ping chalane ka waqt hai</p>
                <p className="text-sm text-amber-800">Beech mein nikal jaane wale students isi se pakde jaate hain. Yahan dabaiye, code board par dikhaiye.</p>
              </button>
            )}
            <div className={`${card} flex items-center justify-between`}>
              <div><p className="text-sm text-slate-500">Check-in ho chuke</p><p className="text-3xl font-bold text-slate-900">{counts.checkedIn}<span className="text-lg font-medium text-slate-400"> / {counts.total}</span></p></div>
              <div className="flex gap-2">
                <button className={btnGhost} onClick={extend}><Clock className="h-4 w-4" /> Late +5 min</button>
                <button className={btnGhost} onClick={refreshLive}>Refresh</button>
              </div>
            </div>
            {challenge && (
              <div className="rounded-surface border-2 border-portal bg-blue-50 p-5 text-center">
                <p className="text-sm font-medium text-blue-900">{challenge.kind === "CODE" ? "Room code" : "Re-ping code"}: class ko ye dikhaiye (board ya projector)</p>
                <p className="my-2 select-all font-mono text-6xl font-bold tracking-[0.3em] text-blue-900">{challenge.code}</p>
                <p className="text-sm text-blue-800">Bacha hua time: <Countdown until={challenge.closesAt} /></p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <button className={btn} disabled={busy} onClick={() => launch("CODE")}><ShieldQuestion className="h-5 w-5" /> Room code</button>
              <button className={btnGhost} disabled={busy} onClick={() => launch("PING")}>Re-ping</button>
            </div>
            <p className="text-xs text-slate-500">Class ke beech mein 2-3 baar re-ping chalaiye. Jo student scan ke baad nikal gaya, wo review mein aayega.</p>
            <button className={`${btn} w-full bg-red-600 hover:bg-red-700`} disabled={busy} onClick={close}><Square className="h-4 w-4" /> Close attendance</button>
            {live && (
              <div className={card}>
                <p className="mb-2 text-sm font-semibold text-slate-700">Students</p>
                <ul className="divide-y divide-slate-100">
                  {live.students.map((s) => (
                    <li key={s.studentId} className="flex items-center justify-between py-2 text-sm">
                      <span>{s.rollNumber}. {s.name}</span>
                      <span className={s.checksPassed > 0 ? "text-emerald-600" : "text-slate-400"}>{s.checksPassed}/{s.checksTotal}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        {/* 3. Results: the teacher decides */}
        {sessionId && closed && results && (
          <>
            <div className={card}>
              <p className="font-semibold text-slate-900">Result: aapka faisla final hai</p>
              <p className="mt-1 text-sm text-slate-600">System sirf suggest karta hai. REVIEW wale students ko khud dekhkar Present ya Absent chuniye.</p>
              <button className={`${btn} mt-3 w-full`} disabled={busy} onClick={confirmAll}>Present/Absent suggestions confirm karein</button>
              {reviewLeft > 0 && <p className="mt-2 text-sm text-amber-700">{reviewLeft} student(s) ka review baaki hai.</p>}
            </div>
            {pingsRun === 0 && (
              <div className="rounded-surface border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Is session mein ek bhi re-ping nahi hua, isliye jo student scan ke baad beech mein nikal gaye wo system se pakde nahi gaye. Agli baar 2 re-ping chalaiye.</div>
            )}
            {pairs.length > 0 && (
              <div className={card}>
                <p className="font-semibold text-slate-900">Spot-check ke liye (sirf andaza)</p>
                <p className="mb-2 text-xs text-slate-500">Ye students pichhli classes mein aksar ek ke turant baad attendance lagate hain. Paas baithne wale dost bhi aisa karte hain, isliye ise saboot na maaniye. Bas class mein naam bolkar dekh lijiye.</p>
                <ul className="space-y-1 text-sm text-slate-800">
                  {pairs.slice(0, 6).map((p) => <li key={p.follower.id + p.leader.id}>{p.follower.name} aksar {p.leader.name} ke baad ({p.sessions} baar)</li>)}
                </ul>
              </div>
            )}
            <div className={card}>
              <ul className="divide-y divide-slate-100">
                {results.map((r) => (
                  <li key={r.studentId} className="py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900">{r.rollNumber}. {r.name}</span>
                      {r.finalStatus ? (
                        <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">{r.finalStatus}</span>
                      ) : (
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${PROPOSED_STYLE[r.proposedStatus]}`}>{r.proposedStatus} (suggestion)</span>
                      )}
                    </div>
                    {r.flags.length > 0 && <p className="mt-1 text-xs text-amber-700">{r.flags.map((f) => FLAG_TEXT[f] ?? f).join(" · ")}</p>}
                    <div className="mt-2 flex gap-2">
                      {(["PRESENT", "ABSENT", "LATE", "LEAVE"] as const).map((s) => (
                        <button key={s} onClick={() => decide(r.studentId, s)} className={`rounded-control border px-2.5 py-1 text-xs font-medium ${r.finalStatus === s ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 text-slate-700"}`}>{s[0] + s.slice(1).toLowerCase()}</button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <button className={btnGhost} onClick={() => { setSessionId(null); setResults(null); setPairs([]); setNotice(""); }}>Nayi attendance shuru karein</button>
          </>
        )}
      </div>
    </TeacherShell>
  );
}
