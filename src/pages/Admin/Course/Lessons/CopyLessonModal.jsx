import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-hot-toast";
import api from "@/api/api";
import useGet from "@/hooks/useGet";
import { Modal, errText } from "@/components/admin/kit";

/* Copy one lesson into any chapter of any course: POST /api/admin/lessons/:id/copy.
   Pick the course → its semester (only when the course has semesters) → the chapter.
   The copy takes its PDFs, ideas, questions, its quizzes and price plans; nothing students did. */
export default function CopyLessonModal({ row, currentCourseId, currentSemesterId, currentChapterId, onClose, onCopied }) {
  const navigate = useNavigate();
  const { data: coursesRes, loading: coursesLoading } = useGet("/api/admin/courses");
  const courses = useMemo(
    () => (coursesRes?.data?.courses || []).slice().sort((a, b) => `${a.category} ${a.name}`.localeCompare(`${b.category} ${b.name}`)),
    [coursesRes],
  );

  const [courseId, setCourseId] = useState(currentCourseId || "");
  const [chapters, setChapters] = useState([]); // [{ id, name, semesterId, semesterName }]
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [semesterId, setSemesterId] = useState(currentSemesterId || "");
  const [chapterId, setChapterId] = useState(currentChapterId || "");
  const [name, setName] = useState(row?.name || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // the chapters of the chosen course (each knows its semester)
  useEffect(() => {
    let cancelled = false;
    setChapters([]);
    if (!courseId) return undefined;
    setLoadingChapters(true);
    api.get(`/api/admin/chapters/course/${courseId}`)
      .then((res) => {
        if (cancelled) return;
        const list = (res.data?.data?.chapters || []).map((c) => ({
          id: c.chapter?.id, name: c.chapter?.name, order: c.chapter?.order ?? 0,
          semesterId: c.semester?.id || "", semesterName: c.semester?.name || "",
        })).filter((c) => c.id).sort((a, b) => a.order - b.order);
        setChapters(list);
      })
      .catch(() => !cancelled && setChapters([]))
      .finally(() => !cancelled && setLoadingChapters(false));
    return () => { cancelled = true; };
  }, [courseId]);

  // semesters = the ones that hold chapters in this course
  const semesters = useMemo(() => {
    const m = new Map();
    chapters.forEach((c) => c.semesterId && !m.has(c.semesterId) && m.set(c.semesterId, c.semesterName));
    return [...m].map(([id, n]) => ({ id, name: n }));
  }, [chapters]);
  const hasSemesters = semesters.length > 0;
  const shownChapters = useMemo(
    () => (hasSemesters ? chapters.filter((c) => c.semesterId === semesterId) : chapters),
    [chapters, hasSemesters, semesterId],
  );

  // keep the picks valid when the course / semester changes
  useEffect(() => {
    if (!chapters.length) { setSemesterId(""); setChapterId(""); return; }
    setSemesterId((prev) => (hasSemesters ? (semesters.some((s) => s.id === prev) ? prev : semesters[0].id) : ""));
  }, [chapters, hasSemesters, semesters]);
  useEffect(() => {
    setChapterId((prev) => (shownChapters.some((c) => c.id === prev) ? prev : shownChapters[0]?.id || ""));
  }, [shownChapters]);

  // copying into the same chapter: suggest a different name
  useEffect(() => {
    if (!row) return;
    const same = chapterId === currentChapterId;
    setName((n) => (same && n === row.name ? `${row.name} (copy)` : !same && n === `${row.name} (copy)` ? row.name : n));
  }, [chapterId, row, currentChapterId]);

  const submit = async () => {
    if (!chapterId) return setErr("Choose the chapter to copy into.");
    if (!name.trim()) return setErr("Give the copy a name.");
    setBusy(true);
    setErr("");
    try {
      const res = await api.post(`/api/admin/lessons/${row.id}/copy`, { chapterId, name: name.trim() });
      const d = res.data?.data || res.data || {};
      const target = chapters.find((c) => c.id === chapterId);
      toast.success(`${d.message || "Lesson copied"}${target ? ` → ${target.name}` : ""}`);
      onCopied?.({ chapterId });
      onClose();
      if (chapterId !== currentChapterId) navigate(`/admin/courses/lessons/${chapterId}`);
    } catch (e) {
      setErr(errText(e) || "Could not copy the lesson.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Copy lesson"
      onClose={() => !busy && onClose()}
      actions={
        <>
          <button type="button" className="a-btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="a-btn primary" onClick={submit} disabled={busy || loadingChapters || !chapterId || !name.trim()}>
            {busy ? "Copying…" : "Copy lesson"}
          </button>
        </>
      }
    >
      <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 mb-4">
        <p className="font-bold text-gray-800">{row?.name}</p>
        <p className="text-xs text-gray-500">The copy gets its PDFs, lesson ideas, questions, quizzes and price plans. Students' progress and purchases are not copied.</p>
      </div>

      <label className="a-lbl-f" htmlFor="copyl-course">Course <span className="text-red-500">*</span></label>
      <select id="copyl-course" className="a-inp mb-3" value={courseId} onChange={(e) => setCourseId(e.target.value)} disabled={busy || coursesLoading}>
        <option value="" disabled>{coursesLoading ? "Loading courses…" : "Choose a course"}</option>
        {courses.map((c) => (
          <option key={c.id} value={c.id}>{c.category ? `${c.category} — ` : ""}{c.name}{c.id === currentCourseId ? " (this course)" : ""}</option>
        ))}
      </select>

      {courseId && (loadingChapters ? (
        <p className="text-xs text-gray-400 mb-3">Loading the course's chapters…</p>
      ) : !chapters.length ? (
        <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-3">
          This course has no chapters yet — add a chapter to it first.
        </p>
      ) : (
        <>
          {hasSemesters && (
            <>
              <label className="a-lbl-f" htmlFor="copyl-sem">Semester <span className="text-red-500">*</span></label>
              <select id="copyl-sem" className="a-inp mb-3" value={semesterId} onChange={(e) => setSemesterId(e.target.value)} disabled={busy}>
                {semesters.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </>
          )}
          <label className="a-lbl-f" htmlFor="copyl-ch">Chapter <span className="text-red-500">*</span></label>
          <select id="copyl-ch" className="a-inp mb-3" value={chapterId} onChange={(e) => setChapterId(e.target.value)} disabled={busy}>
            {shownChapters.map((c) => <option key={c.id} value={c.id}>{c.name}{c.id === currentChapterId ? " (this chapter)" : ""}</option>)}
          </select>
        </>
      ))}

      <label className="a-lbl-f" htmlFor="copyl-name">Name of the copy <span className="text-red-500">*</span></label>
      <input id="copyl-name" className="a-inp" value={name} onChange={(e) => { setName(e.target.value); setErr(""); }} maxLength={255} placeholder="Lesson name" disabled={busy} />
      <p className="text-[11px] text-gray-400 mt-1">It is added as the last lesson of that chapter. Inside one chapter each lesson name is used once.</p>
      {err && <p className="text-xs font-semibold text-red-600 mt-3" role="alert">{err}</p>}
    </Modal>
  );
}
