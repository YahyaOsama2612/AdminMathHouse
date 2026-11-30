import { useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import { Check, X, Save, RotateCcw, Download } from "lucide-react";
import useGet from "@/hooks/useGet";
import axios from "@/api/api";
import { Empty, Pill, SkelRows, Stat } from "@/components/admin/kit";
import { SearchBox } from "./shared";

/* Students → Content & attendance → Attendance sheet (the student's score sheet).
   GET /api/admin/student/:id/lesson-attendance → { student, summary, courses: [course → chapters → lessons], exams, homework }
   PUT /api/admin/student/:id/lesson-attendance  { entries: [{ lessonId, status: "present" | "absent" | null }] }
   Every lesson the student owns, marked Attended / Absent, with its live sessions and H.W quiz scores;
   then the student's exams and extra homework. "Download CSV" exports all of it. */

const MARK = {
  present: { label: "Attended", Icon: Check, on: "bg-green-600 text-white border-green-600", hover: "hover:border-green-600 hover:text-green-700" },
  absent: { label: "Absent", Icon: X, on: "bg-red-600 text-white border-red-600", hover: "hover:border-red-600 hover:text-red-700" },
};

const fmtDate = (d) => {
  if (!d) return "";
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? "" : x.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
const isoDay = (d) => {
  if (!d) return "";
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? "" : x.toISOString().slice(0, 10);
};
const pct = (v) => (v == null ? "—" : `${v}%`);

/** "8/10 · 80%" for a finished quiz / exam. */
const scoreText = (x) => `${x.score}/${x.total}${x.percent != null ? ` · ${x.percent}%` : ""}`;
const resultText = (x) => (x.status === "done" ? (x.isPassed ? "Passed" : "Failed") : x.status === "in_progress" ? "In progress" : "Not solved");
const resultTone = (x) => (x.status === "done" ? (x.isPassed ? "green" : "red") : x.status === "in_progress" ? "amber" : "gray");
const triesText = (x) => (x.attempts > 1 ? `${x.attempts} tries${x.latestScore != null ? ` · latest ${x.latestScore}/${x.total}` : ""}` : "");

const HW_STATUS = { assigned: "Not submitted", submitted: "Submitted", reviewed: "Reviewed", graded: "Graded" };
const hwTone = (h) => (h.missed ? "red" : h.status === "assigned" ? "gray" : h.score != null ? "green" : "blue");
const hwStatus = (h) => (h.missed ? "Missed" : HW_STATUS[h.status] || h.status);

/** A lesson's H.W quiz: name + result, coloured by pass / fail. */
const QuizChip = ({ q }) => {
  const tone = {
    green: "bg-green-50 text-green-700 border-green-100", red: "bg-red-50 text-red-700 border-red-100",
    amber: "bg-amber-50 text-amber-700 border-amber-100", gray: "bg-gray-50 text-gray-500 border-gray-100",
  }[resultTone(q)];
  const tries = triesText(q);
  return (
    <span title={`H.W quiz · pass mark ${q.pass}/${q.total}${q.date ? ` · ${fmtDate(q.date)}` : ""}${tries ? ` · ${tries}` : ""}`}
      className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${tone}`}>
      Quiz: {q.title} · {q.status === "done" ? scoreText(q) : resultText(q)}{q.timedOut ? " · time up" : ""}{q.attempts > 1 ? ` · ${q.attempts} tries` : ""}
    </span>
  );
};

const Th = ({ children, right }) => <th className={`px-4 py-2.5 text-[11px] font-extrabold uppercase tracking-wider text-gray-400 ${right ? "text-right" : "text-left"}`}>{children}</th>;
const Td = ({ children, right, className = "" }) => <td className={`px-4 py-2.5 ${right ? "text-right" : ""} ${className}`}>{children}</td>;

const ExamsTable = ({ title, sub, exams }) => (
  <section className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden mb-4">
    <div className="px-4 sm:px-5 py-3 border-b border-gray-100 bg-gray-50/40">
      <p className="text-[11px] font-extrabold uppercase tracking-wider text-one">Exams</p>
      <h3 className="font-bold text-gray-900">{title}</h3>
      {sub && <p className="text-xs text-gray-400">{sub}</p>}
    </div>
    {exams.length === 0 ? (
      <p className="px-5 py-4 text-sm text-gray-400">No exams taken in this course yet.</p>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-gray-100"><Th>Exam</Th><Th right>Score</Th><Th right>%</Th><Th>Result</Th><Th>Date</Th><Th>Tries</Th></tr></thead>
          <tbody className="divide-y divide-gray-50">
            {exams.map((e) => (
              <tr key={e.id}>
                <Td className="font-semibold text-gray-800">{e.title}{e.courseName && title !== e.courseName ? <span className="block text-xs font-normal text-gray-400">{e.courseName}</span> : null}</Td>
                <Td right className="font-bold tabular-nums">{e.status === "done" ? `${e.score}/${e.total}` : "—"}</Td>
                <Td right className="tabular-nums">{pct(e.percent)}</Td>
                <Td><Pill tone={resultTone(e)}>{resultText(e)}</Pill>{e.timedOut && <span className="ml-1.5 text-[11px] text-gray-400">time up</span>}</Td>
                <Td className="text-gray-500 whitespace-nowrap">{fmtDate(e.date) || "—"}</Td>
                <Td className="text-xs text-gray-500">{triesText(e) || (e.attempts === 1 ? "1" : "—")}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </section>
);

const HomeworkTable = ({ homework }) => (
  <section className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden mb-4">
    <div className="px-4 sm:px-5 py-3 border-b border-gray-100 bg-gray-50/40">
      <p className="text-[11px] font-extrabold uppercase tracking-wider text-one">Extra H.W</p>
      <h3 className="font-bold text-gray-900">Extra homework</h3>
      <p className="text-xs text-gray-400">Homework PDFs assigned to this student, all courses</p>
    </div>
    {homework.length === 0 ? (
      <p className="px-5 py-4 text-sm text-gray-400">No extra homework assigned to this student yet.</p>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-gray-100"><Th>Homework</Th><Th>Due</Th><Th>Status</Th><Th>Submitted</Th><Th right>Score</Th><Th>Feedback</Th></tr></thead>
          <tbody className="divide-y divide-gray-50">
            {homework.map((h) => (
              <tr key={h.id}>
                <Td className="font-semibold text-gray-800">{h.title}</Td>
                <Td className="text-gray-500 whitespace-nowrap">{fmtDate(h.dueDate) || "—"}</Td>
                <Td><Pill tone={hwTone(h)}>{hwStatus(h)}</Pill>{h.late && <span className="ml-1.5 text-[11px] font-bold text-amber-700">late</span>}</Td>
                <Td className="text-gray-500 whitespace-nowrap">{fmtDate(h.submittedAt) || "—"}</Td>
                <Td right className="font-bold tabular-nums">{h.score ?? "—"}</Td>
                <Td className="text-xs text-gray-500 max-w-xs">{h.feedback || "—"}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </section>
);

export default function AttendanceSheet({ studentId }) {
  const { data, error, refetch } = useGet(`/api/admin/student/${studentId}/lesson-attendance`);
  const payload = data?.data; // useGet gives the response body: { success, data: { student, summary, courses, exams, homework, emptyEnrollments } }
  const courses = useMemo(() => (Array.isArray(payload?.courses) ? payload.courses : []), [payload]);
  const exams = useMemo(() => (Array.isArray(payload?.exams) ? payload.exams : []), [payload]);
  const homework = useMemo(() => (Array.isArray(payload?.homework) ? payload.homework : []), [payload]);
  const sum = payload?.summary || {};
  // enrolled courses / chapters that don't have any lessons yet
  const emptyEnrollments = Array.isArray(payload?.emptyEnrollments) ? payload.emptyEnrollments : [];

  // Each lesson: the admin's own mark (saved), and what its live sessions say (auto: attended a session →
  // Attended, absent from a session that ended → Absent). The admin's mark wins; with none, the session decides.
  const { saved, auto } = useMemo(() => {
    const s = {}, a = {};
    courses.forEach((c) => c.chapters.forEach((ch) => ch.lessons.forEach((l) => {
      s[l.id] = l.source === "manual" ? l.status : null;
      a[l.id] = l.sessionStatus || null;
    })));
    return { saved: s, auto: a };
  }, [courses]);
  const [draft, setDraft] = useState({}); // unsaved manual marks (null = clear the admin's mark)
  const [courseId, setCourseId] = useState(null);
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => setDraft({}), [saved]);

  const manualOf = (id) => (id in draft ? draft[id] : saved[id]);
  const valueOf = (id) => manualOf(id) ?? auto[id] ?? null;
  const isAuto = (id) => manualOf(id) == null && auto[id] != null;
  const set = (id, k) => setDraft((d) => {
    const cur = id in d ? d[id] : saved[id];
    if (cur == null && auto[id] === k) return d; // already that from the live session
    const v = cur === k ? null : k;
    const next = { ...d };
    if (v === saved[id]) delete next[id];
    else next[id] = v;
    return next;
  });
  const changes = Object.keys(draft);

  const course = courses.find((c) => c.id === courseId) || courses[0] || null;
  const courseLessons = useMemo(() => (course ? course.chapters.flatMap((ch) => ch.lessons) : []), [course]);
  const markAll = (k) => setDraft((d) => {
    const next = { ...d };
    courseLessons.forEach((l) => {
      if (saved[l.id] === k || (saved[l.id] == null && auto[l.id] === k)) delete next[l.id];
      else next[l.id] = k;
    });
    return next;
  });

  const visibleChapters = useMemo(() => {
    const term = q.trim().toLowerCase();
    const chs = course?.chapters || [];
    if (!term) return chs;
    return chs
      .map((ch) => (ch.name?.toLowerCase().includes(term) ? ch : { ...ch, lessons: ch.lessons.filter((l) => l.name?.toLowerCase().includes(term)) }))
      .filter((ch) => ch.lessons.length > 0);
  }, [course, q]);

  const counts = useMemo(() => {
    const all = courses.flatMap((c) => c.chapters.flatMap((ch) => ch.lessons));
    const v = all.map((l) => valueOf(l.id));
    return { lessons: all.length, present: v.filter((x) => x === "present").length, absent: v.filter((x) => x === "absent").length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courses, draft, saved, auto]);

  const courseExams = course ? exams.filter((e) => e.courseId === course.id) : [];
  const otherExams = exams.filter((e) => !courses.some((c) => c.id === e.courseId));

  const save = async () => {
    if (!changes.length) return;
    setSaving(true);
    try {
      const entries = changes.map((lessonId) => ({ lessonId, status: draft[lessonId] }));
      await axios.put(`/api/admin/student/${studentId}/lesson-attendance`, { entries });
      toast.success(`Attendance saved for ${entries.length} lesson${entries.length === 1 ? "" : "s"}`);
      await refetch();
    } catch (err) {
      toast.error(err?.response?.data?.error?.message || err?.response?.data?.message || "Could not save attendance");
    } finally {
      setSaving(false);
    }
  };

  // one CSV with everything on this sheet, for every course (what's on screen, unsaved marks included)
  const downloadCsv = () => {
    const head = ["Type", "Course", "Chapter", "Lesson", "Item", "Status", "Score", "Out of", "Percent", "Result", "Date", "Tries", "Latest score", "Notes"];
    const rows = [];
    courses.forEach((c) => c.chapters.forEach((ch) => ch.lessons.forEach((l) => {
      const v = valueOf(l.id);
      rows.push(["Lesson attendance", c.name, ch.name, l.name, "", v === "present" ? "Attended" : v === "absent" ? "Absent" : "Not marked",
        "", "", "", "", isAuto(l.id) ? "" : isoDay(l.markedAt), "", "",
        [isAuto(l.id) ? "From live session attendance" : "", l.access === "expired" ? "Access expired" : "", l.id in draft ? "Unsaved change" : ""].filter(Boolean).join("; ")]);
      l.sessions.forEach((s) => rows.push(["Live session", c.name, ch.name, l.name, s.name || "", s.status === "present" ? "Attended" : "Absent",
        "", "", "", "", isoDay(s.date), "", "", ""]));
      (l.quizzes || []).forEach((x) => rows.push(["H.W quiz", c.name, ch.name, l.name, x.title, x.status === "done" ? "Solved" : resultText(x),
        x.score ?? "", x.total, x.percent ?? "", x.status === "done" ? resultText(x) : "", isoDay(x.date), x.attempts || "",
        x.latestScore ?? "", [x.timedOut ? "Time ran out" : "", `Pass mark ${x.pass}`].filter(Boolean).join("; ")]));
    })));
    exams.forEach((e) => rows.push(["Exam", e.courseName, "", "", e.title, e.status === "done" ? "Taken" : resultText(e),
      e.score ?? "", e.total, e.percent ?? "", e.status === "done" ? resultText(e) : "", isoDay(e.date), e.attempts || "",
      e.latestScore ?? "", [e.timedOut ? "Time ran out" : "", `Pass mark ${e.pass}`].filter(Boolean).join("; ")]));
    homework.forEach((h) => rows.push(["Extra H.W", "", "", "", h.title, hwStatus(h), h.score ?? "", "", "", "", isoDay(h.submittedAt), "", "",
      [h.dueDate ? `Due ${isoDay(h.dueDate)}` : "", h.late ? "Submitted late" : "", h.feedback ? `Feedback: ${h.feedback}` : ""].filter(Boolean).join("; ")]));
    if (!rows.length) { toast("Nothing to export yet", { icon: "ℹ️" }); return; }
    const esc = (v) => (/[",\n\r]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));
    const name = (payload?.student?.name || "student").replace(/[\\/:*?"<>|]+/g, " ").trim();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + [head, ...rows].map((r) => r.map(esc).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    a.download = `${name} - score sheet - ${isoDay(new Date())}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  if (!data && !error) return <SkelRows n={6} />;
  if (error) return <Empty title="Could not load the attendance sheet" text="Please try again." />;
  const emptyNote = emptyEnrollments.length > 0 && (
    <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-4 text-sm text-amber-900">
      <p className="font-bold mb-1">Enrolled, but no lessons added yet</p>
      <ul className="list-disc ms-5 space-y-0.5">
        {emptyEnrollments.map((e) => (
          <li key={`${e.type}-${e.id}`}>
            {e.type === "course" ? "Course" : "Chapter"} <b>{e.name}</b>{e.courseName ? ` (${e.courseName})` : ""}
          </li>
        ))}
      </ul>
      <p className="text-xs mt-1.5 text-amber-800">Add lessons to {emptyEnrollments.length === 1 ? "it" : "them"} under Courses, and they'll appear here to mark Attended / Absent.</p>
    </div>
  );

  const qz = sum.quizzes || {}, ex = sum.exams || {}, hw = sum.homework || {};

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h2 className="font-bold text-gray-900">Attendance & scores</h2>
          <p className="text-xs text-gray-400">Attendance, live sessions, H.W quizzes, exams and extra homework for this student. Quizzes and exams show the first finished try.</p>
        </div>
        <button type="button" onClick={downloadCsv}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-one text-white text-sm font-bold hover:opacity-90">
          <Download size={15} /> Download CSV
        </button>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 mb-4">
        <Stat label="Attendance" value={`${counts.present}/${counts.lessons}`}
          sub={`${counts.absent} absent · ${counts.lessons - counts.present - counts.absent} not marked`} color={counts.present ? "#15803d" : undefined} />
        <Stat label="H.W quizzes" value={`${qz.done ?? 0}/${qz.total ?? 0}`}
          sub={`Avg ${pct(qz.avgPercent)} · ${qz.passed ?? 0} passed`} color={qz.done ? "#15803d" : undefined} />
        <Stat label="Exams" value={ex.taken ?? 0}
          sub={`Avg ${pct(ex.avgPercent)} · ${ex.passed ?? 0} passed${ex.inProgress ? ` · ${ex.inProgress} in progress` : ""}`} />
        <Stat label="Extra H.W" value={`${hw.submitted ?? 0}/${hw.assigned ?? 0}`}
          sub={`Avg score ${hw.avgScore ?? "—"}${hw.missed ? ` · ${hw.missed} missed` : ""}`} color={hw.missed ? "#b91c1c" : undefined} />
      </div>

      {emptyNote}

      {courses.length === 0 ? (
        !emptyNote && <div className="mb-4"><Empty title="Not enrolled in anything yet" text="Enroll this student in a course, chapter or lesson from the Enrollment tab, and the lessons will appear here." /></div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5 mb-4">
            {courses.map((c) => (
              <button key={c.id} type="button" onClick={() => setCourseId(c.id)} className={`a-chip ${c.id === course?.id ? "on" : ""}`}>
                {c.name}
              </button>
            ))}
          </div>

          <section className="bg-white rounded-xl border border-gray-100 shadow-sm mb-4 px-4 sm:px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-one">Attendance sheet</p>
              <h2 className="font-bold text-gray-900">{course?.name}</h2>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-gray-500">
              Mark all:
              <button type="button" onClick={() => markAll("present")} className={`px-2.5 py-1 rounded-lg border border-gray-200 ${MARK.present.hover}`}>Attended</button>
              <button type="button" onClick={() => markAll("absent")} className={`px-2.5 py-1 rounded-lg border border-gray-200 ${MARK.absent.hover}`}>Absent</button>
            </div>
            <SearchBox value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chapters or lessons..." className="w-full md:w-64" />
          </section>

          {visibleChapters.length === 0 ? (
            <div className="mb-4"><Empty title="Nothing matches your search" /></div>
          ) : (
            <div className="space-y-4 mb-4">
              {visibleChapters.map((ch) => (
                <section key={ch.id} className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                  <div className="px-4 sm:px-5 py-3 border-b border-gray-100 bg-gray-50/40">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-one">Chapter</p>
                    <h3 className="font-bold text-gray-900">{ch.name}</h3>
                  </div>
                  <div className="divide-y divide-gray-50">
                    {ch.lessons.map((l) => {
                      const v = valueOf(l.id);
                      const changed = l.id in draft;
                      return (
                        <div key={l.id} className={`px-4 sm:px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-2 ${changed ? "bg-amber-50/40" : ""}`}>
                          <div className="min-w-0 flex-1 basis-56">
                            <p className="font-semibold text-gray-800">{l.name}</p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              {l.access === "expired" && <Pill tone="gray">Access expired</Pill>}
                              {l.sessions.map((s) => (
                                <span key={s.id} title={`Live session${s.date ? ` on ${fmtDate(s.date)}` : ""}`}
                                  className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${s.status === "present" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                                  {s.status === "present" ? "Session: attended" : "Session: absent"}{s.date ? ` · ${fmtDate(s.date)}` : ""}
                                </span>
                              ))}
                              {(l.quizzes || []).map((x) => <QuizChip key={x.id} q={x} />)}
                              {(l.quizzes || []).length === 0 && <span className="text-[11px] text-gray-300">No H.W quiz</span>}
                              {!changed && !isAuto(l.id) && l.markedAt && <span className="text-[11px] text-gray-400">Marked {fmtDate(l.markedAt)}</span>}
                              {changed && <span className="text-[11px] font-bold text-amber-700">Unsaved</span>}
                            </div>
                          </div>
                          <div className="flex gap-1.5" role="group" aria-label={`Attendance for ${l.name}`}>
                            {Object.entries(MARK).map(([k, m]) => (
                              <button key={k} type="button" onClick={() => set(l.id, k)} aria-pressed={v === k}
                                title={v === k && isAuto(l.id) ? `${m.label} — from the live session attendance` : undefined}
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors inline-flex items-center gap-1.5 ${v === k ? m.on : `bg-white text-gray-500 border-gray-200 ${m.hover}`}`}>
                                <m.Icon size={13} /> {m.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}

          <ExamsTable title={course?.name} exams={courseExams} />
        </>
      )}

      {otherExams.length > 0 && <ExamsTable title="Other courses" sub="Exams in courses this student isn't enrolled in now" exams={otherExams} />}
      <HomeworkTable homework={homework} />
      <div className="pb-16" />

      {changes.length > 0 && (
        <div className="sticky bottom-3 z-10 flex justify-end">
          <div className="bg-white border border-gray-200 shadow-lg rounded-xl px-4 py-2.5 flex items-center gap-3">
            <span className="text-sm font-semibold text-gray-700">{changes.length} unsaved change{changes.length === 1 ? "" : "s"}</span>
            <button type="button" onClick={() => setDraft({})} disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50">
              <RotateCcw size={14} /> Undo
            </button>
            <button type="button" onClick={save} disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-one text-white text-sm font-bold disabled:opacity-60">
              <Save size={14} /> {saving ? "Saving…" : "Save attendance"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
