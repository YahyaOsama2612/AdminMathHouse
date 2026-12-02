// Students → Content & attendance → Subjects: the student dashboard's "Subjects" report (same design), plus
// attendance admin can mark on every lesson the student owns.
//   GET /api/admin/student/:id/lesson-attendance  → owned lessons (course → chapter → lesson) + marks + live sessions,
//                                                    exams, extra homework
//   GET /api/admin/student/:id/report/quizzes     → the student's quiz report (same data the student sees)
//   PUT /api/admin/student/:id/lesson-attendance  { entries: [{ lessonId, status }] }
import { Fragment, useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import { Check, RotateCcw, Save, X } from "lucide-react";
import useGet from "@/hooks/useGet";
import axios from "@/api/api";
import { Modal } from "@/components/admin/kit";
import {
  ErrorCard, Kpi, Legend, MistakeItem, PageHead, PdfModal, RecCard, RecSection, ReportSkeleton, SearchBox, TabChip, VideoModal,
  downloadCsv, extractList, fmtShort, plural, validDate,
} from "./reportParts";

const percentOf = (q) => (typeof q.score === "number" && q.totalScore ? Math.round((q.score / q.totalScore) * 100) : null);
const passPercentOf = (q) => (q.totalScore && typeof q.passScore === "number" ? Math.round((q.passScore / q.totalScore) * 100) : null);
const isDone = (q) => q.status === "attend" && typeof q.score === "number";
const isPassed = (q) => isDone(q) && (typeof q.passScore !== "number" || q.score >= q.passScore);
const mistakesOf = (q) => q.mistakesCount ?? (q.mistakes || []).length ?? 0;
const isoDay = (d) => (validDate(d) ? new Date(d).toISOString().slice(0, 10) : "");
const byName = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });

// extra homework (PDF, graded 0–100 by admin / teacher): passed at 50 like a quiz's default pass mark
const HW_PASS = 50;
const hwState = (h) => (h.score != null ? (h.score >= HW_PASS ? "pass" : "fail") : h.missed ? "missed" : h.status === "assigned" ? "todo" : "submitted");
const HwChip = ({ hw, onClick }) => {
  const st = hwState(hw);
  const label = st === "pass" || st === "fail" ? `${hw.score}%` : st === "missed" ? "Missed" : st === "submitted" ? "To grade" : "To do";
  const cls = st === "pass" ? "pass" : st === "fail" ? "fail" : st === "missed" ? "todo text-red-400 bg-red-50/40" : st === "submitted" ? "todo text-blue-700 bg-blue-50" : "todo";
  return (
    <>
      <button type="button" onClick={onClick} className={`q-chip ${cls}`} title={`Extra homework: ${hw.title} — click for details`}>{label}</button>
      <span className="q-when">{st === "todo" || st === "missed" ? (hw.dueDate ? `due ${fmtShort(hw.dueDate)}` : "H.W") : `H.W · ${fmtShort(hw.submittedAt) || ""}`}</span>
    </>
  );
};

const QuizChip = ({ quiz, onClick }) => {
  const pct = percentOf(quiz);
  let label = "To do";
  let cls = "todo";
  if (quiz.status === "absent") { label = "Missed"; cls = "todo text-slate-400 bg-slate-50"; }
  else if (isDone(quiz)) { label = pct !== null ? `${pct}%` : `${quiz.score}`; cls = isPassed(quiz) ? "pass" : "fail"; }
  return (
    <>
      <button type="button" onClick={onClick} className={`q-chip ${cls}`} title={`${quiz.quizName || "Quiz"} — click for details and mistakes`}>{label}</button>
      {isDone(quiz) && fmtShort(quiz.date) && <span className="q-when">{fmtShort(quiz.date)}</span>}
    </>
  );
};

export default function SubjectsReport({ studentId }) {
  const sheetRes = useGet(`/api/admin/student/${studentId}/lesson-attendance`);
  const reportRes = useGet(`/api/admin/student/${studentId}/report/quizzes`);
  const sheet = sheetRes.data?.data;
  const courses = useMemo(() => (Array.isArray(sheet?.courses) ? sheet.courses : []), [sheet]);
  const quizzes = useMemo(() => extractList(reportRes.data), [reportRes.data]);
  const homework = useMemo(() => (Array.isArray(sheet?.homework) ? sheet.homework : []), [sheet]);
  const exams = useMemo(() => (Array.isArray(sheet?.exams) ? sheet.exams : []), [sheet]);
  // enrolled courses / chapters with no lessons added yet
  const emptyEnrollments = useMemo(() => (Array.isArray(sheet?.emptyEnrollments) ? sheet.emptyEnrollments : []), [sheet]);
  const studentName = sheet?.student?.name || "student";

  const [courseId, setCourseId] = useState("");
  const [search, setSearch] = useState("");
  const [openQuiz, setOpenQuiz] = useState(null);
  const [openHw, setOpenHw] = useState(null);
  const [pdfModal, setPdfModal] = useState(null);
  const [videoModal, setVideoModal] = useState(null);
  const [saving, setSaving] = useState(false);

  /* ---------- attendance: admin's mark wins, otherwise the live session decides ---------- */
  const { saved, auto, lessonById } = useMemo(() => {
    const s = {}, a = {}, m = new Map();
    courses.forEach((c) => c.chapters.forEach((ch) => ch.lessons.forEach((l) => {
      s[l.id] = l.source === "manual" ? l.status : null;
      a[l.id] = l.sessionStatus || null;
      m.set(l.id, { ...l, course: c, chapter: ch });
    })));
    return { saved: s, auto: a, lessonById: m };
  }, [courses]);
  const [draft, setDraft] = useState({});
  useEffect(() => setDraft({}), [saved]);
  const manualOf = (id) => (id in draft ? draft[id] : saved[id]);
  const valueOf = (id) => manualOf(id) ?? auto[id] ?? null;
  const isAuto = (id) => manualOf(id) == null && auto[id] != null;
  const mark = (id, k) => setDraft((d) => {
    const cur = id in d ? d[id] : saved[id];
    if (cur == null && auto[id] === k) return d;
    const v = cur === k ? null : k;
    const next = { ...d };
    if (v === saved[id]) delete next[id]; else next[id] = v;
    return next;
  });
  const changes = Object.keys(draft);

  /* ---------- quizzes by lesson ---------- */
  const quizzesOf = useMemo(() => {
    const m = new Map();
    quizzes.forEach((q) => {
      const k = q.lesson?.id || "__none__";
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(q);
    });
    m.forEach((list) => list.sort((a, b) => (validDate(a.date) ? new Date(a.date) : Infinity) - (validDate(b.date) ? new Date(b.date) : Infinity) || byName(a.quizName, b.quizName)));
    return m;
  }, [quizzes]);

  /* ---------- extra homework linked to a lesson (shown after its quizzes) ---------- */
  const hwOf = useMemo(() => {
    const m = new Map();
    homework.filter((h) => h.lessonId).forEach((h) => { if (!m.has(h.lessonId)) m.set(h.lessonId, []); m.get(h.lessonId).push(h); });
    m.forEach((list) => list.sort((a, b) => (validDate(a.dueDate) ? new Date(a.dueDate) : Infinity) - (validDate(b.dueDate) ? new Date(b.dueDate) : Infinity) || byName(a.title, b.title)));
    return m;
  }, [homework]);

  /* ---------- rows: every owned lesson (course → chapter), then quizzes of lessons the student doesn't own ---------- */
  const term = search.trim().toLowerCase();
  const groups = useMemo(() => {
    const out = [];
    courses.filter((c) => !courseId || c.id === courseId).forEach((c) => c.chapters.forEach((ch) => {
      const lessons = ch.lessons.filter((l) => !term || l.name?.toLowerCase().includes(term) || ch.name?.toLowerCase().includes(term)
        || (quizzesOf.get(l.id) || []).some((q) => q.quizName?.toLowerCase().includes(term))
        || (hwOf.get(l.id) || []).some((h) => h.title?.toLowerCase().includes(term)));
      if (lessons.length) out.push({ key: ch.id, title: `${c.name} · ${ch.name}`, rows: lessons.map((l) => ({ key: l.id, lesson: l, owned: true, quizzes: quizzesOf.get(l.id) || [], hw: hwOf.get(l.id) || [] })) });
    }));
    if (!courseId) {
      const otherKeys = [...new Set([...quizzesOf.keys(), ...hwOf.keys()])].filter((k) => !lessonById.has(k));
      const other = otherKeys
        .map((k) => {
          const list = quizzesOf.get(k) || [], hw = hwOf.get(k) || [];
          return { key: k, lesson: list[0]?.lesson || (hw[0] ? { id: k, name: hw[0].lessonName || "(deleted lesson)" } : null), owned: false, quizzes: list, hw };
        })
        .filter((r) => !term || r.lesson?.name?.toLowerCase().includes(term) || r.quizzes.some((q) => q.quizName?.toLowerCase().includes(term)) || r.hw.some((h) => h.title?.toLowerCase().includes(term)))
        .sort((a, b) => (a.lesson ? 0 : 1) - (b.lesson ? 0 : 1) || byName(a.lesson?.name, b.lesson?.name));
      if (other.length) out.push({ key: "__other__", title: "Quizzes of lessons outside the student's courses", rows: other });
    }
    return out;
  }, [courses, courseId, term, quizzesOf, hwOf, lessonById]);
  const allRows = groups.flatMap((g) => g.rows);
  // a lesson's quizzes first, then its extra homework: Quiz 1, Quiz 2 (quizzes) · Quiz 3, Quiz 4 (extra homework)
  // Always Quiz 1–2 for the lesson's quizzes and Quiz 3–4 for its extra homework (more columns if a lesson has more),
  // so every lesson shows all four, done or not.
  const quizSlots = Math.max(2, ...allRows.map((r) => r.quizzes.length));
  const hwSlots = Math.max(2, ...allRows.map((r) => r.hw.length));
  const quizColumns = quizSlots + hwSlots;

  /* ---------- KPIs (all lessons and quizzes, like the student's page) ---------- */
  const stats = useMemo(() => {
    const ids = [...lessonById.keys()];
    const present = ids.filter((id) => valueOf(id) === "present").length;
    const absent = ids.filter((id) => valueOf(id) === "absent").length;
    const done = quizzes.filter(isDone);
    const pcts = done.map(percentOf).filter((v) => v !== null);
    return {
      lessons: ids.length, present, absent,
      total: quizzes.length, done: done.length, missed: quizzes.filter((q) => q.status === "absent").length,
      avg: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null,
      below: done.filter((q) => !isPassed(q)).length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonById, quizzes, draft, saved, auto]);

  const recommendations = useMemo(() => {
    const map = new Map();
    quizzes.filter((q) => isDone(q) && !isPassed(q) && q.lesson?.id).sort((a, b) => (percentOf(a) ?? 0) - (percentOf(b) ?? 0)).forEach((q) => {
      const cur = map.get(q.lesson.id);
      if (cur) { cur.mistakes += mistakesOf(q); cur.quizzes.push(q.quizName); }
      else map.set(q.lesson.id, { lesson: q.lesson, mistakes: mistakesOf(q), quizzes: [q.quizName], pct: percentOf(q) });
    });
    return [...map.values()].slice(0, 4);
  }, [quizzes]);

  /* ---------- save attendance ---------- */
  const markAll = (k) => setDraft((d) => {
    const next = { ...d };
    allRows.filter((r) => r.owned).forEach(({ key: id }) => {
      if (saved[id] === k || (saved[id] == null && auto[id] === k)) delete next[id]; else next[id] = k;
    });
    return next;
  });
  const save = async () => {
    if (!changes.length) return;
    setSaving(true);
    try {
      await axios.put(`/api/admin/student/${studentId}/lesson-attendance`, { entries: changes.map((lessonId) => ({ lessonId, status: draft[lessonId] })) });
      toast.success(`Attendance saved for ${plural(changes.length, "lesson")}`);
      await sheetRes.refetch();
    } catch (err) {
      toast.error(err?.response?.data?.error?.message || err?.response?.data?.message || "Could not save attendance");
    } finally {
      setSaving(false);
    }
  };
  const refresh = () => {
    // refreshing reloads the saved marks, so unsaved ones would be lost
    if (changes.length && !window.confirm(`You have ${plural(changes.length, "unsaved attendance change")}. Refresh and lose ${changes.length === 1 ? "it" : "them"}?`)) return;
    sheetRes.refetch(); reportRes.refetch();
  };

  /* ---------- one CSV with everything about this student ---------- */
  const exportCSV = () => {
    const head = ["Type", "Course", "Chapter", "Lesson", "Item", "Status", "Score", "Out of", "Percent", "Result", "Date", "Mistakes", "Notes"];
    const rows = [];
    courses.forEach((c) => c.chapters.forEach((ch) => ch.lessons.forEach((l) => {
      const v = valueOf(l.id);
      rows.push(["Lesson attendance", c.name, ch.name, l.name, "", v === "present" ? "Attended" : v === "absent" ? "Absent" : "Not marked", "", "", "", "",
        isAuto(l.id) ? "" : isoDay(l.markedAt), "", [isAuto(l.id) ? "From live session attendance" : "", l.access === "expired" ? "Access expired" : "", l.id in draft ? "Unsaved change" : ""].filter(Boolean).join("; ")]);
      l.sessions.forEach((s) => rows.push(["Live session", c.name, ch.name, l.name, s.name || "", s.status === "present" ? "Attended" : "Absent", "", "", "", "", isoDay(s.date), "", ""]));
    })));
    quizzes.forEach((q) => {
      const l = lessonById.get(q.lesson?.id);
      rows.push(["Quiz", l?.course.name || "", l?.chapter.name || "", q.lesson?.name || "", q.quizName || "",
        q.status === "attend" ? "Done" : q.status === "absent" ? "Missed" : "To do", q.score ?? "", q.totalScore ?? "", percentOf(q) ?? "",
        isDone(q) ? (isPassed(q) ? "Passed" : "Below pass") : "", isoDay(q.date), isDone(q) ? mistakesOf(q) : "", `Pass mark ${q.passScore ?? "—"}`]);
    });
    exams.forEach((e) => rows.push(["Exam", e.courseName, "", "", e.title, e.status === "done" ? "Taken" : e.status === "in_progress" ? "In progress" : "Not taken",
      e.score ?? "", e.total, e.percent ?? "", e.status === "done" ? (e.isPassed ? "Passed" : "Failed") : "", isoDay(e.date), "", `Pass mark ${e.pass}${e.attempts > 1 ? `; ${e.attempts} tries` : ""}`]));
    homework.forEach((h) => rows.push(["Extra H.W", lessonById.get(h.lessonId)?.course.name || "", lessonById.get(h.lessonId)?.chapter.name || "", h.lessonName || "", h.title, h.missed ? "Missed" : h.status, h.score ?? "", "", "", "", isoDay(h.submittedAt), "",
      [h.dueDate ? `Due ${isoDay(h.dueDate)}` : "", h.late ? "Submitted late" : "", h.feedback ? `Feedback: ${h.feedback}` : ""].filter(Boolean).join("; ")]));
    if (!rows.length) { toast("Nothing to export yet", { icon: "ℹ️" }); return; }
    downloadCsv(`${studentName} - report - ${new Date().toISOString().slice(0, 10)}.csv`, [head, ...rows]);
  };

  /* ---------- render ---------- */
  const loading = sheetRes.loading || reportRes.loading;
  const error = sheetRes.error || reportRes.error;
  const ready = sheetRes.data && reportRes.data;
  const attPct = stats.lessons ? Math.round((stats.present / stats.lessons) * 100) : null;
  const colSpan = quizColumns + 3;

  const attCell = (row) => {
    if (!row.owned) return <span className="att">—</span>;
    const id = row.key, v = valueOf(id);
    const l = row.lesson;
    return (
      <div className="flex flex-col items-center gap-1">
        <div className="flex gap-1" role="group" aria-label={`Attendance for ${l.name}`}>
          <button type="button" onClick={() => mark(id, "present")} aria-pressed={v === "present"} className={`att-btn yes ${v === "present" ? "on" : ""}`}
            title={v === "present" && isAuto(id) ? "Attended — from the live session" : "Mark attended"}>
            <Check size={12} /><span className="hidden sm:inline">Attended</span>
          </button>
          <button type="button" onClick={() => mark(id, "absent")} aria-pressed={v === "absent"} className={`att-btn no ${v === "absent" ? "on" : ""}`}
            title={v === "absent" && isAuto(id) ? "Absent — from the live session" : "Mark absent"}>
            <X size={12} /><span className="hidden sm:inline">Absent</span>
          </button>
        </div>
        {l.sessions.map((s) => (
          <span key={s.id} className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${s.status === "present" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}
            title={`Live session${s.date ? ` on ${fmtShort(s.date)}` : ""}`}>
            Session: {s.status === "present" ? "attended" : "absent"}{s.date ? ` · ${fmtShort(s.date)}` : ""}
          </span>
        ))}
        {id in draft && <span className="text-[10px] font-bold text-amber-700">Unsaved</span>}
      </div>
    );
  };

  const lessonRow = (row) => {
    const mistakes = row.quizzes.reduce((sum, q) => sum + mistakesOf(q), 0);
    return (
      <tr key={row.key} className={row.key in draft ? "changed" : ""}>
        <td>
          {row.lesson ? (
            <>
              <p className="font-semibold text-slate-800">{row.lesson.name}</p>
              {row.owned && row.lesson.access === "expired" && <p className="text-[11px] text-slate-400">Access expired</p>}
              {!row.owned && <p className="text-[11px] text-slate-400">Not in the student's courses now</p>}
            </>
          ) : <p className="font-semibold text-slate-500">Quizzes without a lesson</p>}
        </td>
        <td className="text-center">{attCell(row)}</td>
        {Array.from({ length: quizColumns }, (_, i) => {
          const isHw = i >= quizSlots;
          const q = !isHw ? row.quizzes[i] : null;
          const h = isHw ? row.hw[i - quizSlots] : null;
          return (
            <td key={i} className={`text-center ${i === quizSlots ? "border-l border-slate-100" : ""}`}>
              {q ? <QuizChip quiz={q} onClick={() => setOpenQuiz(q)} />
                : h ? <HwChip hw={h} onClick={() => setOpenHw(h)} />
                : <span className="text-slate-300" title={isHw ? "No extra homework for this lesson" : "No quiz in this slot"}>—</span>}
            </td>
          );
        })}
        <td className="text-center"><span className={`text-sm font-bold ${mistakes ? "text-red-700" : "text-slate-300"}`}>{mistakes || "—"}</span></td>
      </tr>
    );
  };

  let body;
  if (!ready && error) body = <ErrorCard error={error} onRetry={refresh} />;
  else if (!ready) body = <ReportSkeleton />;
  else body = (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <Kpi label="Lessons" value={stats.lessons} sub={`${plural(stats.total, "quiz", "quizzes")} in total`} />
        <Kpi label="Attendance" value={attPct === null ? "—" : `${attPct}%`}
          sub={`${stats.present} attended · ${stats.absent} absent · ${stats.lessons - stats.present - stats.absent} not marked`}
          tone={stats.lessons && stats.present / stats.lessons >= 0.7 ? "green" : "amber"} />
        <Kpi label="Quizzes done" value={`${stats.done}/${stats.total}`} sub={`${stats.total - stats.done} still to do${stats.missed ? ` · ${stats.missed} missed` : ""}`} />
        <Kpi label="Average quiz score" value={stats.avg === null ? "—" : `${stats.avg}%`} sub={`${stats.below} below the pass mark`}
          tone={stats.avg === null ? "" : stats.below ? "red" : "green"} />
      </div>

      {recommendations.length > 0 && (
        <RecSection title="Lessons to review" sub="Quizzes the student didn't pass yet — the lessons to review.">
          {recommendations.map((rec) => (
            <RecCard key={rec.lesson.id} badge={rec.pct !== null ? `${rec.pct}%` : "BELOW PASS"} count={rec.mistakes} title={rec.lesson.name} sub={rec.quizzes.filter(Boolean).join(" · ")} />
          ))}
        </RecSection>
      )}

      <div className="flex flex-col gap-3 mb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          <TabChip active={!courseId} onClick={() => setCourseId("")}>All subjects</TabChip>
          {courses.map((c) => <TabChip key={c.id} active={courseId === c.id} onClick={() => setCourseId(c.id)}>{c.name}</TabChip>)}
        </div>
        <SearchBox value={search} onChange={setSearch} placeholder="Search quiz or lesson" className="lg:w-72" />
      </div>

      {emptyEnrollments.length > 0 && !term && (
        <div className="rp-card mb-4 py-3 text-sm text-slate-600">
          <span className="font-bold text-slate-800">Enrolled, no lessons added yet:</span>{" "}
          {emptyEnrollments.map((e) => (e.type === "chapter" && e.courseName ? `${e.courseName} · ${e.name}` : e.name)).join(", ")}
        </div>
      )}

      {allRows.length ? (
        <>
          <div className="flex flex-wrap items-center justify-end gap-2 mb-2 text-xs font-bold text-slate-500">
            Mark all shown:
            <button type="button" className="att-btn yes" onClick={() => markAll("present")}><Check size={12} /> Attended</button>
            <button type="button" className="att-btn no" onClick={() => markAll("absent")}><X size={12} /> Absent</button>
          </div>
          <section className={`rp-card p-0 overflow-hidden transition-opacity ${loading ? "opacity-60" : ""}`}>
            <div className="overflow-x-auto">
              <table className="rp-table">
                <thead>
                  <tr>
                    <th className="sm:min-w-[260px]">Lesson</th>
                    <th className="text-center">Attendance</th>
                    {Array.from({ length: quizColumns }, (_, i) => (
                      <th key={i} className={`text-center ${i === quizSlots ? "border-l border-slate-200" : ""}`} title={i < quizSlots ? "The lesson's quiz" : "Extra homework on this lesson"}>
                        <span className="sm:hidden">Q{i + 1}</span><span className="hidden sm:inline">Quiz {i + 1}</span>
                        {i >= quizSlots && <span className="block text-[9px] font-bold text-slate-400 normal-case tracking-normal">Extra H.W</span>}
                      </th>
                    ))}
                    <th className="text-center"><span className="sm:hidden">Miss.</span><span className="hidden sm:inline">Mistakes</span></th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => (
                    <Fragment key={g.key}>
                      <tr className="grp"><td colSpan={colSpan}>{g.title} · {plural(g.rows.length, "lesson")}</td></tr>
                      {g.rows.map(lessonRow)}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <Legend>Attendance: green / red = marked · a lesson whose live session the student attended is marked Attended by itself; admin's mark wins. Quizzes: green = passed · red = below the pass mark · dashed = still to do · click a quiz for its score and mistakes. After a lesson's quizzes come its extra homework (marked H.W), linked to the lesson when the homework was added.</Legend>
        </>
      ) : (
        <section className="rp-card text-center py-10">
          <p className="text-lg font-extrabold text-gray-900 mb-1">{courses.length || quizzes.length ? "Nothing matches" : emptyEnrollments.length ? "No lessons yet" : "Not enrolled in anything yet"}</p>
          <p className="text-sm text-slate-500">{courses.length || quizzes.length ? "No lessons or quizzes match this subject or search."
            : emptyEnrollments.length ? "The student is enrolled, but no lessons were added to those courses or chapters yet."
            : "Enroll the student in a course, chapter or lesson from the Enrollment tab."}</p>
        </section>
      )}

      {homework.length > 0 && (
        <section className="rp-card p-0 overflow-hidden mt-5">
          <div className="px-5 pt-4 pb-3"><h3 className="font-bold text-slate-900">Extra homework</h3><p className="text-xs text-slate-500">Homework PDFs assigned to this student, all courses.</p></div>
          <div className="overflow-x-auto">
            <table className="rp-table">
              <thead><tr><th>Homework</th><th>Lesson</th><th>Due</th><th>Status</th><th>Submitted</th><th className="text-center">Score</th><th>Feedback</th></tr></thead>
              <tbody>
                {homework.map((h) => (
                  <tr key={h.id}>
                    <td className="font-semibold text-slate-800"><button type="button" onClick={() => setOpenHw(h)} className="text-left hover:text-one">{h.title}</button></td>
                    <td className="text-xs text-slate-500">{h.lessonName || (h.lessonId ? "(deleted lesson)" : "—")}</td>
                    <td className="text-slate-500 whitespace-nowrap">{fmtShort(h.dueDate) || "—"}</td>
                    <td><span className={`att ${h.missed ? "no" : h.status !== "assigned" ? "yes" : ""}`}>{h.missed ? "Missed" : h.status === "assigned" ? "Not submitted" : h.status[0].toUpperCase() + h.status.slice(1)}</span>{h.late && <span className="ms-1.5 text-[11px] font-bold text-amber-700">late</span>}</td>
                    <td className="text-slate-500 whitespace-nowrap">{fmtShort(h.submittedAt) || "—"}</td>
                    <td className="text-center font-bold">{h.score ?? "—"}</td>
                    <td className="text-xs text-slate-500 max-w-xs">{h.feedback || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <div className="pb-16" />
    </>
  );

  return (
    <>
      <PageHead title="Subjects" text="Attendance on every lesson and every quiz — when it was taken, the score and the mistakes.">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="pl-btn" onClick={refresh} disabled={loading}>Refresh</button>
          <button type="button" className="pl-btn primary" onClick={exportCSV} disabled={!ready}>Export CSV</button>
        </div>
      </PageHead>

      {body}

      {openQuiz && (
        <QuizModal quiz={openQuiz} attended={valueOf(openQuiz.lesson?.id) === "present"} onClose={() => setOpenQuiz(null)}
          onOpenPdf={(url, title) => setPdfModal({ url, title })} onOpenVideo={(url, title) => setVideoModal({ url, title })} />
      )}
      {openHw && <HwModal hw={openHw} onClose={() => setOpenHw(null)} onOpenPdf={(url, title) => setPdfModal({ url, title })} />}
      <PdfModal modal={pdfModal} onClose={() => setPdfModal(null)} />
      <VideoModal modal={videoModal} onClose={() => setVideoModal(null)} />

      {changes.length > 0 && (
        <div className="sticky bottom-3 z-10 flex justify-end">
          <div className="bg-white border border-gray-200 shadow-lg rounded-xl px-4 py-2.5 flex items-center gap-3">
            <span className="text-sm font-semibold text-gray-700">{plural(changes.length, "unsaved change")}</span>
            <button type="button" onClick={() => setDraft({})} disabled={saving} className="pl-btn"><RotateCcw size={14} /> Undo</button>
            <button type="button" onClick={save} disabled={saving} className="pl-btn primary"><Save size={14} /> {saving ? "Saving…" : "Save attendance"}</button>
          </div>
        </div>
      )}
    </>
  );
}

/* Quiz details (same as the student's, read-only for admin). */
const QuizModal = ({ quiz, attended, onClose, onOpenPdf, onOpenVideo }) => {
  const pct = percentOf(quiz);
  const passPct = passPercentOf(quiz);
  const done = isDone(quiz);
  const passed = isPassed(quiz);
  const mistakes = quiz.mistakes || [];
  const statusText = quiz.status === "absent" ? "Missed" : quiz.status === "waiting" ? "Not attempted yet" : passed ? "Passed" : "Below pass mark";
  return (
    <Modal wide title={<>{quiz.quizName || "Quiz"}{quiz.lesson?.name && <span className="font-semibold text-slate-400"> · {quiz.lesson.name}</span>}</>} onClose={onClose}
      actions={<button type="button" className="h-10 px-4 rounded-xl text-sm font-bold text-gray-600 hover:bg-gray-100" onClick={onClose}>Close</button>}>
      <div className="sr">
        {quiz.lesson && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 mb-3 text-xs">
            <span className="text-slate-500">Lesson: <b className="text-slate-700">{quiz.lesson.name}</b></span>
            <span className={`font-bold ${attended ? "text-green-700" : "text-red-600"}`}>{attended ? "✓ Attended" : "✕ Not attended"}</span>
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
          <Kpi label="Result" value={done ? (pct !== null ? `${pct}%` : quiz.score) : "—"} sub={statusText} tone={!done ? "" : passed ? "green" : "red"} />
          <Kpi label="Score" value={done ? `${quiz.score}/${quiz.totalScore ?? "—"}` : "—"} sub={done ? "points" : ""} />
          <Kpi label="Taken on" value={done && validDate(quiz.date) ? fmtShort(quiz.date) : "—"}
            sub={done && validDate(quiz.date) ? new Date(quiz.date).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }) : "Not taken yet"} />
          <Kpi label="Pass mark" value={passPct !== null ? `${passPct}%` : (quiz.passScore ?? "—")} sub={`${quiz.passScore ?? "—"} of ${quiz.totalScore ?? "—"}`} />
          <Kpi label="Mistakes" value={mistakesOf(quiz)} sub={mistakes.length ? "listed below" : ""} tone={mistakesOf(quiz) ? "red" : ""} />
          <Kpi label="Status" value={quiz.status === "attend" ? "Done" : quiz.status === "absent" ? "Missed" : "To do"} sub={quiz.isActive === false ? "Quiz closed" : "Quiz open"} />
        </div>
        {mistakes.length ? (
          <>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Mistakes</p>
            <div className="flex flex-col gap-2">
              {mistakes.map((m, i) => <MistakeItem key={m.questionId || i} mistake={m} index={i + 1} onOpenPdf={onOpenPdf} onOpenVideo={onOpenVideo} />)}
            </div>
          </>
        ) : (
          <p>{!done ? (quiz.status === "absent" ? "The student missed this quiz." : "Not attempted yet.") : "No mistakes — full marks."}</p>
        )}
      </div>
    </Modal>
  );
};

/* Extra homework details (read-only; grade it from Extra Homework → the homework → Submissions). */
const HwModal = ({ hw, onClose, onOpenPdf }) => {
  const st = hwState(hw);
  const status = hw.missed ? "Missed" : hw.status === "assigned" ? "Not submitted yet" : hw.score != null ? (hw.score >= HW_PASS ? "Passed" : "Below 50%") : "Submitted — waiting for a grade";
  return (
    <Modal wide title={<>{hw.title}{hw.lessonName && <span className="font-semibold text-slate-400"> · {hw.lessonName}</span>}</>} onClose={onClose}
      actions={<button type="button" className="h-10 px-4 rounded-xl text-sm font-bold text-gray-600 hover:bg-gray-100" onClick={onClose}>Close</button>}>
      <div className="sr">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
          <Kpi label="Score" value={hw.score != null ? `${hw.score}%` : "—"} sub={status} tone={st === "pass" ? "green" : st === "fail" || st === "missed" ? "red" : ""} />
          <Kpi label="Due" value={fmtShort(hw.dueDate) || "—"} sub={validDate(hw.dueDate) ? new Date(hw.dueDate).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "No due date"} />
          <Kpi label="Submitted" value={fmtShort(hw.submittedAt) || "—"} sub={hw.late ? "Late" : hw.submittedAt ? "On time" : ""} tone={hw.late ? "amber" : ""} />
        </div>
        {hw.feedback && (<><p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Feedback</p><p className="text-sm text-slate-700 whitespace-pre-wrap mb-3">{hw.feedback}</p></>)}
        <div className="flex flex-wrap gap-2">
          {hw.pdfUrl && <button type="button" className="pl-btn" onClick={() => onOpenPdf(hw.pdfUrl, `${hw.title} — homework`)}>Homework PDF</button>}
          {hw.submittedPdf && <button type="button" className="pl-btn primary" onClick={() => onOpenPdf(hw.submittedPdf, `${hw.title} — student's answer`)}>Student's answer</button>}
          {hw.link && <a className="pl-btn" href={hw.link} target="_blank" rel="noreferrer">Homework link</a>}
        </div>
      </div>
    </Modal>
  );
};
