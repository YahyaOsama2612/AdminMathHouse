import { useState } from "react";
import { toast } from "react-hot-toast";
import useGet from "@/hooks/useGet";
import api from "@/api/api";
import { Modal, SkelRows } from "@/components/admin/kit";

/* Users → Teachers → Delete.
   GET    /api/admin/teacher/:id/delete-check → { lessons, questions, chapters, sessions }
   DELETE /api/admin/teacher/:id
   Deletes the teacher and everything of theirs: lessons (with questions and students' answers), chapters and
   live sessions (with attendance and ratings). Charges for their upcoming sessions go back to the students. */

const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

export default function DeleteTeacherModal({ teacher, onClose, onDeleted }) {
  const { data, loading, error } = useGet(`/api/admin/teacher/${teacher.id}/delete-check`);
  const c = data?.data || null;
  const [busy, setBusy] = useState(false);
  const parts = c
    ? [c.lessons && plural(c.lessons, "lesson"), c.questions && plural(c.questions, "question"),
      c.chapters && plural(c.chapters, "chapter"), c.sessions && plural(c.sessions, "live session")].filter(Boolean)
    : [];

  const confirm = async () => {
    setBusy(true);
    try {
      const res = await api.delete(`/api/admin/teacher/${teacher.id}`);
      toast.success(res?.data?.data?.message || "Teacher deleted");
      onDeleted();
    } catch (err) {
      toast.error(err?.response?.data?.error?.message || err?.response?.data?.message || "Could not delete the teacher");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Delete ${teacher.name}?`}
      onClose={busy ? () => {} : onClose}
      actions={
        <>
          <button type="button" onClick={onClose} disabled={busy} className="h-10 px-4 rounded-xl text-sm font-bold text-gray-600 hover:bg-gray-100">Cancel</button>
          <button type="button" onClick={confirm} disabled={busy || (loading && !c)}
            className="h-10 px-4 rounded-xl text-sm font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50">
            {busy ? "Deleting…" : "Delete everything"}
          </button>
        </>
      }
    >
      {loading && !c ? (
        <SkelRows n={2} />
      ) : (
        <div className="space-y-3">
          {error ? (
            <p>This deletes the teacher and all their lessons, questions, chapters and live sessions.</p>
          ) : parts.length ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-red-900">
              <p className="font-semibold">This also deletes {parts.join(", ")}.</p>
              <p className="text-xs mt-1">Students' answers, attendance and ratings on them go too. Students charged for an upcoming session of this teacher get the session back.</p>
            </div>
          ) : (
            <p>{teacher.name} has no lessons, chapters or sessions.</p>
          )}
          <p className="font-semibold text-gray-800">This can't be undone.</p>
        </div>
      )}
    </Modal>
  );
}
