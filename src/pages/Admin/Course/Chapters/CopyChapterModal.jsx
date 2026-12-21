import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-hot-toast";
import api from "@/api/api";
import useGet from "@/hooks/useGet";
import { Modal, errText } from "@/components/admin/kit";

/* Copy a chapter into any course (and semester): POST /api/admin/chapters/:id/copy.
   The copy takes its lessons, PDFs, ideas, questions, quizzes and price plans; nothing students did. */
export default function CopyChapterModal({ row, currentCourseId, currentSemesterId, currentSemesterName, onClose, onCopied }) {
  const navigate = useNavigate();
  const { data: coursesRes, loading: coursesLoading } = useGet("/api/admin/courses");
  const courses = useMemo(
    () => (coursesRes?.data?.courses || []).slice().sort((a, b) => `${a.category} ${a.name}`.localeCompare(`${b.category} ${b.name}`)),
    [coursesRes],
  );

  const [courseId, setCourseId] = useState(currentCourseId || "");
  const [semesters, setSemesters] = useState([]);
  const [semLoading, setSemLoading] = useState(false);
  const [semesterId, setSemesterId] = useState(currentSemesterId || "");
  const [name, setName] = useState(row?.name || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // the semesters of the chosen course
  useEffect(() => {
    let cancelled = false;
    setSemesters([]);
    if (!courseId) return undefined;
    setSemLoading(true);
    api.get(`/api/admin/chapters/selectionSemester/${courseId}`)
      .then((res) => {
        if (cancelled) return;
        const raw = res.data?.data?.data || res.data?.data || [];
        const list = Array.isArray(raw) ? raw : [];
        setSemesters(list);
        // no semesters → the chapter goes in without one; otherwise pick one: the current one (same course),
        // else the semester with the same name as the chapter's current one (GPA 8 → GPA 8), else the first
        const same = (s) => currentSemesterName && String(s.name).trim().toLowerCase() === String(currentSemesterName).trim().toLowerCase();
        setSemesterId((prev) => {
          if (!list.length) return "";
          if (list.some((s) => s.id === prev)) return prev;
          return (list.find(same) || list[0]).id;
        });
      })
      .catch(() => !cancelled && setSemesters([]))
      .finally(() => !cancelled && setSemLoading(false));
    return () => { cancelled = true; };
  }, [courseId]);

  // copying next to the original: suggest a different name
  useEffect(() => {
    if (!row) return;
    const same = courseId === currentCourseId && (semesterId || "") === (currentSemesterId || "");
    setName((n) => (same && n === row.name ? `${row.name} (copy)` : !same && n === `${row.name} (copy)` ? row.name : n));
  }, [courseId, semesterId, row, currentCourseId, currentSemesterId]);

  const submit = async () => {
    if (!courseId) return setErr("Choose the course to copy into.");
    if (semesters.length && !semesterId) return setErr("Choose the semester to copy into.");
    if (!name.trim()) return setErr("Give the copy a name.");
    setBusy(true);
    setErr("");
    try {
      const res = await api.post(`/api/admin/chapters/${row.id}/copy`, { courseId, semesterId: semesterId || null, name: name.trim() });
      const d = res.data?.data || res.data || {};
      const target = courses.find((c) => c.id === courseId);
      toast.success(`${d.message || "Chapter copied"}${target ? ` → ${target.name}` : ""}`);
      onCopied?.({ courseId, semesterId: semesterId || null });
      onClose();
      if (courseId !== currentCourseId || (semesterId || "") !== (currentSemesterId || "")) {
        navigate(semesterId ? `/admin/courses/chapters/semester/${semesterId}` : `/admin/courses/chapters/${courseId}`,
          { state: { courseId, semesterId: semesterId || undefined } });
      }
    } catch (e) {
      setErr(errText(e) || "Could not copy the chapter.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Copy chapter"
      onClose={() => !busy && onClose()}
      actions={
        <>
          <button type="button" className="a-btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="a-btn primary" onClick={submit} disabled={busy || !courseId || semLoading || !name.trim()}>
            {busy ? "Copying…" : "Copy chapter"}
          </button>
        </>
      }
    >
      <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 mb-4">
        <p className="font-bold text-gray-800">{row?.name}</p>
        <p className="text-xs text-gray-500">The copy gets its lessons, PDFs, lesson ideas, questions, quizzes and price plans. Students' progress and purchases are not copied.</p>
      </div>

      <label className="a-lbl-f" htmlFor="copy-course">Copy into course <span className="text-red-500">*</span></label>
      <select id="copy-course" className="a-inp mb-3" value={courseId} onChange={(e) => setCourseId(e.target.value)} disabled={busy || coursesLoading}>
        <option value="" disabled>{coursesLoading ? "Loading courses…" : "Choose a course"}</option>
        {courses.map((c) => (
          <option key={c.id} value={c.id}>{c.category ? `${c.category} — ` : ""}{c.name}{c.id === currentCourseId ? " (this course)" : ""}</option>
        ))}
      </select>

      {courseId && (semLoading ? (
        <p className="text-xs text-gray-400 mb-3">Loading the course's semesters…</p>
      ) : semesters.length ? (
        <>
          <label className="a-lbl-f" htmlFor="copy-semester">Semester <span className="text-red-500">*</span></label>
          <select id="copy-semester" className="a-inp mb-3" value={semesterId} onChange={(e) => setSemesterId(e.target.value)} disabled={busy}>
            {semesters.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </>
      ) : (
        <p className="text-xs text-gray-600 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 mb-3">
          This course has no semesters — the chapter will be added without a semester.
        </p>
      ))}

      <label className="a-lbl-f" htmlFor="copy-name">Name of the copy <span className="text-red-500">*</span></label>
      <input id="copy-name" className="a-inp" value={name} onChange={(e) => { setName(e.target.value); setErr(""); }} maxLength={255} placeholder="Chapter name" disabled={busy} />
      <p className="text-[11px] text-gray-400 mt-1">The same name is fine in another course; inside one course and semester each name is used once.</p>
      {err && <p className="text-xs font-semibold text-red-600 mt-3" role="alert">{err}</p>}
    </Modal>
  );
}
