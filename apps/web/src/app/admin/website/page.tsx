"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Globe, RotateCcw } from "lucide-react";
import { AdminShell } from "@/components/admin-shell";
import { api, ApiError } from "@/lib/api-client";
import { ErrorBox, PageHeader, Spinner, errMsg, ghostBtn, primaryBtn } from "@/components/campus-ui";
import { HomepageEditor, Node } from "@/components/site-content-editor";

interface Section { key: string; label: string; description: string; value: any; defaults: any; customized: boolean }

function collectIcons(v: any, out = new Set<string>()): string[] {
  if (Array.isArray(v)) v.forEach((x) => collectIcons(x, out));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { if (k === "icon" && typeof x === "string" && x) out.add(x); else collectIcons(x, out); }
  return [...out].sort();
}

export default function AdminWebsitePage() {
  const [sections, setSections] = useState<Section[] | null>(null);
  const [activeKey, setActiveKey] = useState<string>("hero");
  const [draft, setDraft] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<{ path: string; message: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    api.get<{ sections: Section[] }>("/site-content/admin")
      .then((r) => { setSections(r.sections); const first = r.sections.find((s) => s.key === "hero") ?? r.sections[0]; setActiveKey(first.key); setDraft(first.value); })
      .catch((e) => setError(errMsg(e)));
  }, []);

  const active = sections?.find((s) => s.key === activeKey);
  const dirty = !!active && JSON.stringify(draft) !== JSON.stringify(active.value);
  const icons = useMemo(() => (sections ? collectIcons(sections.map((s) => s.defaults)) : []), [sections]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function pick(key: string) {
    if (dirty && !confirm("You have unsaved changes in this section. Discard them?")) return;
    const s = sections!.find((x) => x.key === key)!;
    setActiveKey(key); setDraft(s.value); setError(null); setIssues([]); setDone(null);
  }

  function update(key: string, value: any, customized: boolean) {
    setSections((prev) => prev!.map((s) => (s.key === key ? { ...s, value, customized } : s)));
    setDraft(value);
  }

  async function save() {
    setBusy(true); setError(null); setIssues([]); setDone(null);
    try {
      const r = await api.put<{ value: any }>(`/site-content/${activeKey}`, { value: draft });
      update(activeKey, r.value, true);
      setDone("Saved. The public website updates within about 30 seconds.");
    } catch (e) {
      setError(errMsg(e));
      if (e instanceof ApiError && e.issues) setIssues(e.issues);
    } finally { setBusy(false); }
  }

  async function reset() {
    if (!confirm(`Reset "${active!.label}" to the original text? Your edits in this section will be lost.`)) return;
    setBusy(true); setError(null); setIssues([]); setDone(null);
    try {
      const r = await api.del<{ value: any }>(`/site-content/${activeKey}`);
      update(activeKey, r.value, false);
      setDone("Reset to the original content.");
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <AdminShell>
      <PageHeader title="Website Content" icon={Globe} />
      <div className="space-y-4 p-4 sm:p-6 md:p-8">
        <p className="max-w-2xl text-sm text-neutral-600">
          Edit everything visitors see on the public website — text, images, menus, colours and homepage layout. Pick a section, make your changes and press Save.
          Events, notices, faculty and results are still managed from their own admin pages.
        </p>
        {error && !sections && <ErrorBox message={error} />}
        {!sections && !error ? <Spinner /> : sections && active && (
          <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
            <div className="lg:hidden">
              <label htmlFor="section-pick" className="mb-1 block text-sm font-medium text-slate-700">Section to edit</label>
              <select id="section-pick" value={activeKey} onChange={(e) => pick(e.target.value)} className="min-h-[44px] w-full rounded-control border border-rule bg-white px-3 text-sm">
                {sections.map((s) => <option key={s.key} value={s.key}>{s.label}{s.customized ? " (edited)" : ""}</option>)}
              </select>
            </div>
            <nav aria-label="Website sections" className="hidden lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100vh-2rem)] lg:flex-col lg:gap-1 lg:self-start lg:overflow-y-auto">
              {sections.map((s) => (
                <button key={s.key} type="button" onClick={() => pick(s.key)} aria-current={s.key === activeKey ? "true" : undefined}
                  className={`flex items-center justify-between gap-2 rounded-control px-3 py-2 text-left text-sm ${s.key === activeKey ? "bg-navy font-medium text-white" : "border border-rule bg-white text-slate-700 hover:bg-neutral-100"}`}>
                  <span>{s.label}</span>
                  {s.customized && <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${s.key === activeKey ? "bg-white/20 text-white" : "bg-present-soft text-present"}`}>Edited</span>}
                </button>
              ))}
            </nav>

            <section className="min-w-0 rounded-surface border border-rule bg-white p-4 shadow-surface sm:p-5">
              <h2 className="font-display text-lg font-extrabold text-navy">{active.label}</h2>
              <p className="mb-4 text-sm text-neutral-600">{active.description}</p>
              <datalist id="site-icons">{icons.map((i) => <option key={i} value={i} />)}</datalist>
              {draft && (active.key === "homepage"
                ? <HomepageEditor value={draft} onChange={setDraft} />
                : <Node def={active.defaults} value={draft} onChange={setDraft} name={active.key} icons={icons} colour={active.key === "theme"} />)}

              {error && sections && <div className="mt-4"><ErrorBox message={error} /></div>}
              {issues.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-xs text-red-700">{issues.map((i, k) => <li key={k}><code>{i.path}</code>: {i.message}</li>)}</ul>
              )}
              <div className="sticky bottom-0 -mx-4 mt-5 flex flex-wrap items-center gap-3 border-t border-rule bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-5 sm:px-5">
                <button className={primaryBtn} disabled={!dirty || busy} onClick={save}>{busy ? "Saving…" : "Save changes"}</button>
                <button className={ghostBtn} disabled={!dirty || busy} onClick={() => { setDraft(active.value); setIssues([]); setError(null); }}>Discard</button>
                <button className={ghostBtn} disabled={!active.customized || busy} onClick={reset}><RotateCcw className="mr-1 inline h-4 w-4" />Reset to original</button>
                {dirty && !busy && <span role="status" className="text-sm font-medium text-late">You have unsaved changes</span>}
                {done && !dirty && <span role="status" className="inline-flex items-center gap-1 text-sm text-present"><Check className="h-4 w-4" /> {done}</span>}
              </div>
            </section>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
