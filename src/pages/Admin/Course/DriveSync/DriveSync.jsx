import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { ChevronDown, ChevronRight, CloudDownload, FolderOpen, Loader2, RefreshCw } from "lucide-react";
import api from "@/api/api";
import useGet from "@/hooks/useGet";
import { Card, Modal, Pill, SkelRows, errText } from "@/components/admin/kit";
import PcFolderSync from "./PcFolderSync";
import { useBackgroundTasks } from "@/context/BackgroundTasks";

/* Courses → Sync from Drive.
   What's uploaded to the Drive (admin.mathshouse.net/drive) is added to the course in its own structure:
   Subjects / Camp → chapters → lessons → lesson PDF, answers PDF, ideas and questions.
   GET  /api/admin/courses/drive-sync            → Drive course folders (matched to courses), courses, categories
   POST /api/admin/courses/drive-sync/preview    { folderId, courseId }          → plan
   POST /api/admin/courses/drive-sync/apply      { folderId, courseId | newCourse, skipLessons }
   No teacher is needed: synced chapters and lessons have none. */

const NEW_COURSE = "__new__";
const KIND = { lessonPdf: "Lesson PDF", answersPdf: "Answers PDF", idea: "Idea", question: "Question" };
const plural = (n, w, ws) => `${n} ${n === 1 ? w : ws || `${w}s`}`;

/** what a lesson adds: "1 PDF · 3 ideas · 12 questions" */
const addsOf = (items) => {
  const repairs = (i) => i.status === "fix" || (i.status === "fill" && /was deleted/.test(i.note || ""));
  const fresh = items.filter((i) => i.status !== "exists" && !repairs(i));
  const pdf = fresh.filter((i) => i.kind === "lessonPdf" || i.kind === "answersPdf").length;
  const ideas = fresh.filter((i) => i.kind === "idea").length;
  const qs = fresh.filter((i) => i.kind === "question").length;
  // links to deleted files that the same file uploaded again replaces
  const fixes = items.filter(repairs).length;
  return {
    pdf, ideas, qs, fixes, any: pdf + ideas + qs + fixes > 0,
    text: [pdf && plural(pdf, "PDF"), ideas && plural(ideas, "idea"), qs && plural(qs, "question")].filter(Boolean).join(" · "),
  };
};

export default function DriveSync() {
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useGet("/api/admin/courses/drive-sync");
  const opts = data?.data;
  const folders = useMemo(() => opts?.folders || [], [opts]);
  const courses = opts?.courses || [];
  const categories = opts?.categories || [];

  const [courseFor, setCourseFor] = useState({}); // folderId → courseId | NEW_COURSE
  const [active, setActive] = useState(null); // folder being previewed
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [off, setOff] = useState(() => new Set()); // lesson keys left out
  const [open, setOpen] = useState(() => new Set()); // lessons with details shown
  const [confirm, setConfirm] = useState(false);
  const [applying, setApplying] = useState(false);

  // the course each Drive folder goes to: the matched one by default
  useEffect(() => {
    setCourseFor((m) => {
      const next = { ...m };
      folders.forEach((f) => { if (!(f.id in next)) next[f.id] = f.courseId || NEW_COURSE; });
      return next;
    });
  }, [folders]);

  const target = active ? courseFor[active.id] : null;
  const isNew = target === NEW_COURSE;
  const courseName = isNew ? newName.trim() || active?.name?.split(" / ").pop() : courses.find((c) => c.id === target)?.name;

  const runPreview = async (folder, courseId = courseFor[folder.id]) => {
    setActive(folder);
    setPreviewing(true);
    setOff(new Set());
    setOpen(new Set());
    if (courseId === NEW_COURSE) setNewName((n) => (active?.id === folder.id && n ? n : folder.name));
    try {
      const r = await api.post("/api/admin/courses/drive-sync/preview", { folderId: folder.id, courseId: courseId === NEW_COURSE ? null : courseId });
      setPreview(r.data?.data || null);
    } catch (err) {
      setPreview(null);
      toast.error(errText(err, "Could not read the Drive folder"));
    } finally {
      setPreviewing(false);
    }
  };

  const plan = useMemo(() => preview?.plan || [], [preview]);
  const lessonsAll = useMemo(() => plan.flatMap((s) => s.chapters.flatMap((c) => c.lessons)), [plan]);
  const chosen = useMemo(() => lessonsAll.filter((l) => !off.has(l.key)), [lessonsAll, off]);
  const totals = useMemo(() => {
    const items = chosen.flatMap((l) => l.items);
    const a = addsOf(items);
    const chapterKeys = new Set();
    plan.forEach((s) => s.chapters.forEach((c) => { if (!c.id && c.lessons.some((l) => !off.has(l.key))) chapterKeys.add(c.key); }));
    return {
      chapters: chapterKeys.size,
      lessons: chosen.filter((l) => !l.id).length,
      ...a,
      nothing: !chosen.some((l) => !l.id || addsOf(l.items).any),
    };
  }, [chosen, plan, off]);
  const skippedCount = (preview?.skipped?.length || 0) + lessonsAll.reduce((n, l) => n + l.skipped.length, 0);

  const toggle = (set, key) => set((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const canApply = !!preview && !totals.nothing && (!isNew || (newName.trim() && newCategory));

  // "Add" runs on the server as a background job (no time-out on big folders); the top bar follows it on every page
  const bg = useBackgroundTasks();
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const apply = async () => {
    setApplying(true);
    setConfirm(false);
    const folder = active;
    try {
      const res = await bg.startSyncJob({
        folder,
        courseName: courseName || "the course",
        body: {
          folderId: folder.id,
          courseId: isNew ? null : target,
          newCourse: isNew ? { name: newName.trim(), categoryId: newCategory } : undefined,
          skipLessons: [...off],
        },
      });
      if (!alive.current) return; // left the page: the top bar shows the result
      // a new course now exists: link this folder to it and show what's left
      if (res?.createdCourse) {
        await refetch();
        setCourseFor((m) => ({ ...m, [folder.id]: res.courseId }));
        await runPreview(folder, res.courseId);
      } else {
        await runPreview(folder);
      }
    } catch {
      /* the top bar and a toast say what went wrong */
    } finally {
      if (alive.current) setApplying(false);
    }
  };

  // opened from the top bar after a PC folder upload: ?folder=<drive folder id>&course=<course id | __new__ | "">
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const fid = params.get("folder");
    if (!fid || !folders.length) return;
    const f = folders.find((x) => x.id === fid);
    if (!f) return;
    const c = params.get("course") || f.courseId || NEW_COURSE;
    setCourseFor((m) => ({ ...m, [f.id]: c }));
    runPreview(f, c);
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, folders]);

  return (
    <div>
      <button type="button" onClick={() => navigate("/admin/courses/categories")} className="text-xs font-bold text-gray-500 hover:text-one mb-2">← Courses &amp; content</button>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h1 className="font-bold text-xl text-gray-800">Sync from Drive</h1>
          <p className="text-xs text-gray-400 max-w-3xl">
            What you upload to the Drive goes into the course the same way: Subjects / Camp → chapters → lessons → lesson PDF, answers PDF, ideas and questions.
            Preview first — only what isn&apos;t in the course yet is added; nothing is changed or deleted.
          </p>
        </div>
        <button type="button" onClick={refetch} className="a-btn" disabled={loading}><RefreshCw className="w-4 h-4" /> Refresh</button>
      </div>

      {/* a course folder on the PC: uploaded into the Drive, then previewed below */}
      <div className="mb-4">
        <PcFolderSync
          courses={courses}
          onUploaded={(folder, courseId) => {
            refetch();
            setCourseFor((m) => ({ ...m, [folder.id]: courseId }));
            runPreview(folder, courseId);
            setTimeout(() => document.getElementById("drive-sync-preview")?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
          }}
        />
      </div>

      {/* Drive course folders */}
      <Card title="Course folders in the Drive" sub="Each top folder of the Drive is a course. Pick the course it goes to, then preview." bodyClass="p-0">
        {loading && !opts ? (
          <div className="p-5"><SkelRows n={4} /></div>
        ) : error && !opts ? (
          <div className="p-5 text-sm text-red-600">{error} <button type="button" onClick={refetch} className="font-bold underline ml-1">Try again</button></div>
        ) : !folders.length ? (
          <p className="p-5 text-sm text-gray-500">The Drive has no folders yet. Upload a course folder at admin.mathshouse.net/drive.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr><th className="a-th">Drive folder</th><th className="a-th">Goes to course</th><th className="a-th text-right">Preview</th></tr>
              </thead>
              <tbody>
                {folders.map((f) => (
                  <tr key={f.id} className={`a-tr ${active?.id === f.id ? "bg-indigo-50/40" : ""}`}>
                    <td className="a-td">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0"><FolderOpen size={16} /></span>
                        <div className="min-w-0">
                          <p className="font-semibold text-gray-800 truncate">{f.name}</p>
                          <p className="text-[11px] text-gray-400">{plural(f.folders, "folder")} · {plural(f.files, "file")}</p>
                        </div>
                      </div>
                    </td>
                    <td className="a-td">
                      <select
                        aria-label={`Course for ${f.name}`}
                        value={courseFor[f.id] || NEW_COURSE}
                        onChange={(e) => {
                          const v = e.target.value;
                          setCourseFor((m) => ({ ...m, [f.id]: v }));
                          if (active?.id === f.id) runPreview(f, v);
                        }}
                        className="a-inp !h-9 !py-0 text-sm max-w-xs"
                      >
                        {courses.map((c) => <option key={c.id} value={c.id}>{c.name}{c.id === f.courseId ? " (same name)" : ""}</option>)}
                        <option value={NEW_COURSE}>+ New course…</option>
                      </select>
                    </td>
                    <td className="a-td text-right">
                      <button type="button" onClick={() => runPreview(f)} disabled={previewing && active?.id === f.id} className="a-btn !py-1.5 !px-3">
                        {previewing && active?.id === f.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudDownload className="w-4 h-4" />} Preview
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Preview */}
      <div id="drive-sync-preview" />
      {active && (
        <Card
          className="mt-4"
          title={`${active.name} → ${courseName || "…"}`}
          sub={isNew ? "A new course is created with this name." : "Lessons already in the course are matched by name or number; only what's missing is added."}
          bodyClass="p-0"
        >
          {isNew && (
            <div className="px-5 py-4 border-b border-gray-100 grid gap-3 md:grid-cols-2">
              <label className="block">
                <span className="a-lbl-f">New course name</span>
                <input value={newName} onChange={(e) => setNewName(e.target.value)} className="a-inp" placeholder={active.name.split(" / ").pop()} />
              </label>
              <label className="block">
                <span className="a-lbl-f">Category</span>
                <select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className="a-inp">
                  <option value="">Choose the category…</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            </div>
          )}

          {previewing && !preview ? (
            <div className="p-5"><SkelRows n={5} /></div>
          ) : !preview ? (
            <p className="p-5 text-sm text-gray-500">Couldn&apos;t read this folder.</p>
          ) : (
            <div className={previewing ? "opacity-60 transition-opacity" : ""}>
              <div className="px-5 py-3 flex flex-wrap gap-2 border-b border-gray-100 text-xs">
                {totals.nothing ? <Pill tone="green">Everything in the Drive is already in the course</Pill> : (
                  <>
                    {totals.chapters > 0 && <Pill tone="blue">+{plural(totals.chapters, "chapter")}</Pill>}
                    {totals.lessons > 0 && <Pill tone="blue">+{plural(totals.lessons, "lesson")}</Pill>}
                    {totals.pdf > 0 && <Pill tone="purple">+{plural(totals.pdf, "PDF")}</Pill>}
                    {totals.ideas > 0 && <Pill tone="purple">+{plural(totals.ideas, "idea")}</Pill>}
                    {totals.qs > 0 && <Pill tone="purple">+{plural(totals.qs, "question")}</Pill>}
                  </>
                )}
                {preview.summary.repaired > 0 && <Pill tone="green">{plural(preview.summary.repaired, "deleted file")} replaced</Pill>}
                {preview.summary.alreadyThere > 0 && <Pill>{preview.summary.alreadyThere} already in the course</Pill>}
                {preview.summary.brokenLeft > 0 && <Pill tone="amber">{plural(preview.summary.brokenLeft, "link")} in the course still point to deleted files</Pill>}
                {skippedCount > 0 && <Pill tone="amber">{skippedCount} skipped</Pill>}
              </div>

              {lessonsAll.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr><th className="a-th w-10"><span className="sr-only">Add</span></th><th className="a-th">Lesson</th><th className="a-th">Adds</th><th className="a-th w-10"><span className="sr-only">Details</span></th></tr>
                    </thead>
                    <tbody>
                      {plan.map((s) => (
                        <Fragment key={s.key}>
                          {s.name && (
                            <tr><td colSpan={4} className="px-5 pt-4 pb-1 text-[11px] font-extrabold uppercase tracking-wider text-gray-400">{s.name}{!s.id && " · new semester"}</td></tr>
                          )}
                          {s.chapters.map((c) => (
                            <Fragment key={c.key}>
                              <tr className="bg-gray-50/70">
                                <td colSpan={4} className="px-5 py-2 font-bold text-gray-700">
                                  {c.name} {!c.id && <Pill tone="blue">new chapter</Pill>}
                                </td>
                              </tr>
                              {c.lessons.map((l) => {
                                const a = addsOf(l.items);
                                const shown = open.has(l.key);
                                const left = off.has(l.key);
                                const details = l.items.filter((i) => i.status !== "exists");
                                return (
                                  <Fragment key={l.key}>
                                    <tr className={`a-tr ${left ? "opacity-50" : ""}`}>
                                      <td className="a-td">
                                        <input type="checkbox" checked={!left} onChange={() => toggle(setOff, l.key)} disabled={!l.id ? false : !a.any}
                                          aria-label={`Add ${l.name}`} className="w-4 h-4 accent-one" />
                                      </td>
                                      <td className="a-td">
                                        <p className="font-semibold text-gray-800">{l.name}</p>
                                        <p className="text-[11px] text-gray-400">{l.id ? `In the course already (matched by ${l.matchedTo})` : "New lesson"}</p>
                                      </td>
                                      <td className="a-td text-xs">
                                        {a.text && <span className="font-semibold text-gray-700">+ {a.text}</span>}
                                        {a.fixes > 0 && <span className="block font-semibold text-green-700">{plural(a.fixes, "deleted file")} replaced</span>}
                                        {!a.any && <span className="text-gray-400">Nothing new</span>}
                                        {l.skipped.length > 0 && <span className="block text-amber-700">{plural(l.skipped.length, "file")} skipped</span>}
                                      </td>
                                      <td className="a-td">
                                        {(details.length > 0 || l.skipped.length > 0) && (
                                          <button type="button" onClick={() => toggle(setOpen, l.key)} className="a-act" aria-expanded={shown} aria-label={`Details of ${l.name}`}>
                                            {shown ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                                          </button>
                                        )}
                                      </td>
                                    </tr>
                                    {shown && (
                                      <tr>
                                        <td />
                                        <td colSpan={3} className="pb-3 pr-5">
                                          <ul className="text-xs text-gray-600 space-y-1">
                                            {details.map((i, n) => (
                                              <li key={`i${n}`}>
                                                <span className="font-bold text-gray-700">{KIND[i.kind]}:</span> {i.name}
                                                {i.note && <span className="text-gray-400"> — {i.note}</span>}
                                                {i.status === "fill" && !/was deleted/.test(i.note || "") && <span className="text-gray-400"> (the lesson has none yet)</span>}
                                                {i.status === "fix" && <span className="text-green-700 font-semibold"> · repair</span>}
                                              </li>
                                            ))}
                                            {l.skipped.map((x, n) => (
                                              <li key={`s${n}`} className="text-amber-700">Skipped: {x.name} — {x.why}</li>
                                            ))}
                                          </ul>
                                        </td>
                                      </tr>
                                    )}
                                  </Fragment>
                                );
                              })}
                            </Fragment>
                          ))}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {preview.skipped.length > 0 && (
                <details className="px-5 py-3 border-t border-gray-100 text-xs text-gray-600">
                  <summary className="cursor-pointer font-bold text-amber-700">{plural(preview.skipped.length, "folder or file", "folders or files")} not added</summary>
                  <ul className="mt-2 space-y-1">
                    {preview.skipped.map((x, n) => <li key={n}>{x.name} — {x.why}</li>)}
                  </ul>
                </details>
              )}

              <div className="px-5 py-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-gray-400 max-w-2xl">
                  Questions come with their image, solution image and video; the correct answer isn&apos;t in the Drive, so set it in each lesson&apos;s questions.
                  New chapters and lessons get their prices in Store.
                </p>
                <button type="button" onClick={() => setConfirm(true)} disabled={!canApply || applying || previewing} className="a-btn primary">
                  <CloudDownload className="w-4 h-4" /> {totals.nothing ? "Nothing to add" : `Add to ${courseName || "the course"}`}
                </button>
              </div>
              {isNew && !newCategory && !totals.nothing && <p className="px-5 pb-4 -mt-2 text-xs text-amber-700 text-right">Choose the new course&apos;s category.</p>}
            </div>
          )}
        </Card>
      )}

      {confirm && (
        <Modal
          title={`Add to ${courseName}?`}
          onClose={() => !applying && setConfirm(false)}
          actions={
            <>
              <button type="button" onClick={() => setConfirm(false)} disabled={applying} className="a-btn">Cancel</button>
              <button type="button" onClick={apply} disabled={applying} className="a-btn primary">
                {applying ? <><Loader2 className="w-4 h-4 animate-spin" /> Adding…</> : "Add"}
              </button>
            </>
          }
        >
          <p className="text-sm text-gray-700">
            {[isNew && "a new course", totals.chapters && plural(totals.chapters, "chapter"), totals.lessons && plural(totals.lessons, "new lesson"),
              totals.pdf && plural(totals.pdf, "PDF"), totals.ideas && plural(totals.ideas, "idea"), totals.qs && plural(totals.qs, "question")].filter(Boolean).join(", ")} will be added.
          </p>
          <p className="text-xs text-gray-500 mt-2">Nothing already in the course is changed or deleted.{off.size ? ` ${plural(off.size, "lesson")} you unticked ${off.size === 1 ? "is" : "are"} left out.` : ""}</p>
        </Modal>
      )}
    </div>
  );
}
