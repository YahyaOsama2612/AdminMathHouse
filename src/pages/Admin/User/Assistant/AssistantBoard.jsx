import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { AlertTriangle, ArrowLeft, ClipboardList, Download, Plus, RefreshCw, Trash2, UserRound } from "lucide-react";
import api from "@/api/api";
import useGet from "@/hooks/useGet";
import { Modal, Pill, SkelRows, errText } from "@/components/admin/kit";
import { Avatar, LoadError, SearchInput } from "../parts/people";
import { PRIORITIES, PRIORITY, REASON } from "./risk";

/* One assistant's students: their progress and the risk zone.
   mode "me"    → My students (the signed-in assistant)   GET /api/admin/my-students/board,  risks /api/admin/my-students/risks
   mode "admin" → Users → Assistants → an assistant        GET /api/admin/assistants/:id/board, risks /api/admin/assistants/risks
   Risk zone: "parents" (talkative / aggressive parents) is added by hand with a priority; "low_balance" (3, 2, 1, 0 live
   sessions left) is added by the system — 0–1 high, 2 medium, 3 low — and leaves by itself at 4+. Sorted high → low. */

const fmtDay = (v) => {
  if (!v) return "";
  const d = new Date(String(v).length === 10 ? `${v}T00:00:00` : v);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
const pct = (v) => (v === null || v === undefined ? "—" : `${v}%`);
const PriorityPill = ({ p }) => (p ? <span className={`a-pill ${PRIORITY[p].cls}`}>{PRIORITY[p].label}</span> : <span className="text-gray-300">—</span>);

function Kpi({ label, value, sub, color }) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 min-w-0">
      <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">{label}</p>
      <p className="text-2xl font-extrabold leading-tight mt-1" style={{ color: color || "#111827" }}>{value}</p>
      {sub && <p className="text-[11px] text-gray-400 truncate">{sub}</p>}
    </div>
  );
}

function downloadCsv(name, rows) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const blob = new Blob(["﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

export default function AssistantBoard({ mode = "me" }) {
  const navigate = useNavigate();
  const { id } = useParams();
  const url = mode === "me" ? "/api/admin/my-students/board" : `/api/admin/assistants/${id}/board`;
  const riskApi = mode === "me" ? "/api/admin/my-students/risks" : "/api/admin/assistants/risks";
  const { data, loading, error, refetch } = useGet(url);
  const b = data?.data;
  const students = useMemo(() => b?.students || [], [b]);
  const risks = useMemo(() => b?.risks || [], [b]);
  const s = b?.summary || {};

  const [tab, setTab] = useState("risk");
  const [riskFilter, setRiskFilter] = useState("");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);

  const shownRisks = risks.filter((r) => !riskFilter || r.priority === riskFilter);
  const ql = q.trim().toLowerCase();
  const shownStudents = students.filter((x) => !ql || `${x.name} ${x.nickname || ""} ${x.phone || ""} ${x.parentPhone || ""}`.toLowerCase().includes(ql));
  const profile = (studentId) => navigate(`/admin/users/student-information/${studentId}`);
  const attendance = (studentId) => navigate(`/admin/users/students/attend/${studentId}`);

  const changePriority = async (r, priority) => {
    try {
      await api.put(`${riskApi}/${r.id}`, { priority });
      toast.success(`Priority set to ${PRIORITY[priority].label}`);
      refetch();
    } catch (err) {
      toast.error(errText(err, "Could not change the priority"));
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`${riskApi}/${removing.id}`);
      toast.success(`${removing.studentName} is out of the risk zone`);
      setRemoving(null);
      refetch();
    } catch (err) {
      toast.error(errText(err, "Could not remove it"));
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    const head = ["Student", "Nickname", "Grade", "Phone", "Parent phone", "Risk", "Live sessions left", "Attendance %", "Attended", "Absent",
      "Last attended", "Quiz average %", "Quizzes done", "Quizzes passed", "Homework sent", "Homework assigned", "Homework missed", "Homework average %"];
    const rows = students.map((x) => [x.name, x.nickname, x.grade, x.phone, x.parentPhone, x.risk ? PRIORITY[x.risk].label : "", x.liveBalance,
      x.attendanceRate ?? "", x.present, x.absent, x.lastAttended || "", x.quizAverage ?? "", x.quizzesDone, x.quizzesPassed,
      x.homeworkSent, x.homeworkAssigned, x.homeworkMissed, x.homeworkAverage ?? ""]);
    const riskRows = risks.map((r) => [r.studentName, "", "", "", "", `${PRIORITY[r.priority].label} — ${REASON[r.reason]}${r.note ? `: ${r.note}` : ""}`, r.liveBalance]);
    downloadCsv(`${(b?.assistant?.name || "assistant").replace(/[\\/:*?"<>|]/g, " ")} - students - ${new Date().toISOString().slice(0, 10)}.csv`,
      [head, ...rows, [], ["Risk zone (high → low)"], ["Student", "", "", "", "", "Priority — reason", "Live sessions left"], ...riskRows]);
  };

  const title = mode === "me" ? "My students" : b?.assistant?.name || "Assistant";
  return (
    <div>
      {mode === "admin" && (
        <button type="button" onClick={() => navigate("/admin/users/assistants")} className="text-xs font-bold text-gray-500 hover:text-one mb-2 inline-flex items-center gap-1">
          <ArrowLeft size={13} /> Assistants
        </button>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h1 className="font-bold text-xl text-gray-800">{title}</h1>
          <p className="text-xs text-gray-400">
            {mode === "me" ? "The students you follow: their progress and the risk zone." : [b?.assistant?.email, b?.assistant?.phoneNumber].filter(Boolean).join(" · ") || "The students this assistant follows."}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={refetch} disabled={loading} className="a-btn"><RefreshCw className="w-4 h-4" /> Refresh</button>
          <button type="button" onClick={exportCsv} disabled={!students.length} className="a-btn"><Download className="w-4 h-4" /> CSV</button>
        </div>
      </div>

      {loading && !b ? <SkelRows n={6} /> : error && !b ? <LoadError text={error} onRetry={refetch} /> : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
            <Kpi label="Students" value={s.students ?? 0} sub={mode === "me" ? "you follow" : "followed"} />
            <Kpi label="Risk zone" value={s.atRisk ?? 0} sub={`${s.high ?? 0} high · ${s.medium ?? 0} medium · ${s.low ?? 0} low`} color={s.high ? "#dc2626" : s.atRisk ? "#b45309" : "#15803d"} />
            <Kpi label="Attendance" value={pct(s.attendanceRate)} sub="live sessions, average" color={s.attendanceRate == null ? undefined : s.attendanceRate >= 70 ? "#15803d" : "#b45309"} />
            <Kpi label="Quiz average" value={pct(s.quizAverage)} sub="first try of each quiz" />
            <Kpi label="Homework missed" value={s.homeworkMissed ?? 0} sub="past the due date, not sent" color={s.homeworkMissed ? "#dc2626" : undefined} />
          </div>

          <div className="flex flex-wrap gap-1 bg-gray-100 rounded-xl p-1 mb-4 w-fit max-w-full">
            {[["risk", `Risk zone (${risks.length})`], ["progress", `Students progress (${students.length})`]].map(([k, label]) => (
              <button key={k} type="button" onClick={() => setTab(k)} className={`px-4 py-2 rounded-lg text-sm font-bold whitespace-nowrap ${tab === k ? "bg-white text-one shadow-sm" : "text-gray-500 hover:text-gray-800"}`}>{label}</button>
            ))}
          </div>

          {tab === "risk" ? (
            <section className="bg-white rounded-2xl border border-gray-100 shadow-sm">
              <div className="px-5 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-bold text-gray-800 flex items-center gap-2"><AlertTriangle size={16} className="text-red-600" /> Risk zone</h3>
                  <p className="text-xs text-gray-400">High → low. Live sessions running out (3, 2, 1, 0 left) are added by the system and leave at 4+; parents are added by hand.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {["", ...PRIORITIES].map((p) => (
                    <button key={p || "all"} type="button" onClick={() => setRiskFilter(p)} className={`a-chip ${riskFilter === p ? "on" : ""}`}>
                      {p ? `${PRIORITY[p].label} (${risks.filter((r) => r.priority === p).length})` : `All (${risks.length})`}
                    </button>
                  ))}
                  <button type="button" onClick={() => setAdding(true)} disabled={!students.length} className="a-btn primary !py-2"><Plus className="w-4 h-4" /> Add to risk zone</button>
                </div>
              </div>
              {!shownRisks.length ? (
                <p className="px-5 py-10 text-center text-sm text-gray-400">{risks.length ? "No students with this priority." : "No students in the risk zone."}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr>{["Priority", "Student", "Why", "Live left", "Added", ""].map((h) => <th key={h} className="a-th">{h}</th>)}</tr></thead>
                    <tbody>
                      {shownRisks.map((r) => (
                        <tr key={r.id} className="a-tr">
                          <td className="a-td">
                            {r.automatic ? <PriorityPill p={r.priority} /> : (
                              <select aria-label={`Priority for ${r.studentName}`} value={r.priority} onChange={(e) => changePriority(r, e.target.value)}
                                className={`a-pill border-0 cursor-pointer ${PRIORITY[r.priority].cls}`}>
                                {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY[p].label}</option>)}
                              </select>
                            )}
                          </td>
                          <td className="a-td min-w-[180px]">
                            <button type="button" onClick={() => profile(r.studentId)} className="font-bold text-gray-900 hover:text-one text-left">{r.studentName}</button>
                          </td>
                          <td className="a-td min-w-[220px]">
                            <p className="font-semibold text-gray-700">{REASON[r.reason]}</p>
                            {r.note && <p className="text-xs text-gray-500">{r.note}</p>}
                            {r.automatic && <p className="text-[11px] text-gray-400">Added by the system</p>}
                          </td>
                          <td className="a-td font-extrabold">{r.liveBalance}</td>
                          <td className="a-td text-xs text-gray-500 whitespace-nowrap">{r.automatic ? "Automatic" : [fmtDay(r.since), r.addedBy && `by ${r.addedBy}`].filter(Boolean).join(" · ")}</td>
                          <td className="a-td">
                            {!r.automatic && (
                              <div className="flex justify-end">
                                <button type="button" onClick={() => setRemoving(r)} className="a-act del" title="Take out of the risk zone" aria-label={`Take ${r.studentName} out of the risk zone`}><Trash2 size={15} /></button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : (
            <section className="bg-white rounded-2xl border border-gray-100 shadow-sm">
              <div className="px-5 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-bold text-gray-800">Students progress</h3>
                  <p className="text-xs text-gray-400">Attendance of live sessions, quizzes (first try), extra homework and sessions left. Students at risk come first.</p>
                </div>
                <SearchInput className="w-full sm:w-72" label="Search students" value={q} onChange={setQ} placeholder="Search name or phone…" />
              </div>
              {!students.length ? (
                <p className="px-5 py-10 text-center text-sm text-gray-400">{mode === "me" ? "No students are linked to you yet — an admin links them in Add / Edit student." : "No students are linked to this assistant yet. Link them in Add / Edit student."}</p>
              ) : !shownStudents.length ? (
                <p className="px-5 py-10 text-center text-sm text-gray-400">No students match.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr>{["Student", "Risk", "Attendance", "Last attended", "Quizzes", "Homework", "Live left", ""].map((h) => <th key={h} className="a-th">{h}</th>)}</tr></thead>
                    <tbody>
                      {shownStudents.map((x) => (
                        <tr key={x.id} className="a-tr">
                          <td className="a-td min-w-[200px]">
                            <div className="flex items-center gap-3">
                              <Avatar name={x.name} size="w-9 h-9" shape="rounded-lg" text="text-xs" />
                              <div className="min-w-0">
                                <button type="button" onClick={() => profile(x.id)} className="font-bold text-gray-900 hover:text-one text-left truncate block max-w-[220px]">{x.name}</button>
                                <p className="text-[11px] text-gray-400 truncate">{[x.nickname, x.grade, x.phone].filter(Boolean).join(" · ")}</p>
                              </div>
                            </div>
                          </td>
                          <td className="a-td"><PriorityPill p={x.risk} /></td>
                          <td className="a-td whitespace-nowrap">
                            <b className={x.attendanceRate == null ? "text-gray-300" : x.attendanceRate >= 70 ? "text-green-700" : "text-amber-700"}>{pct(x.attendanceRate)}</b>
                            <span className="block text-[11px] text-gray-400">{x.present} attended · {x.absent} absent</span>
                          </td>
                          <td className="a-td text-xs text-gray-600 whitespace-nowrap">{fmtDay(x.lastAttended) || "—"}</td>
                          <td className="a-td whitespace-nowrap">
                            <b className={x.quizAverage == null ? "text-gray-300" : x.quizAverage >= 50 ? "text-green-700" : "text-red-700"}>{pct(x.quizAverage)}</b>
                            <span className="block text-[11px] text-gray-400">{x.quizzesDone} done · {x.quizzesPassed} passed</span>
                          </td>
                          <td className="a-td whitespace-nowrap">
                            <b className="text-gray-800">{x.homeworkSent}/{x.homeworkAssigned}</b> <span className="text-[11px] text-gray-400">sent</span>
                            <span className={`block text-[11px] ${x.homeworkMissed ? "text-red-600 font-bold" : "text-gray-400"}`}>{x.homeworkMissed} missed{x.homeworkAverage != null ? ` · avg ${x.homeworkAverage}%` : ""}</span>
                          </td>
                          <td className={`a-td font-extrabold ${x.liveBalance <= 1 ? "text-red-600" : x.liveBalance <= 3 ? "text-amber-700" : ""}`}>{x.liveBalance}</td>
                          <td className="a-td">
                            <div className="flex justify-end gap-1.5">
                              <button type="button" onClick={() => profile(x.id)} className="a-act" title="Open profile" aria-label={`Open ${x.name}'s profile`}><UserRound size={15} /></button>
                              <button type="button" onClick={() => attendance(x.id)} className="a-act" title="Content & attendance" aria-label={`${x.name}: content and attendance`}><ClipboardList size={15} /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {adding && <AddRiskModal students={students} risks={risks} riskApi={riskApi} onClose={() => setAdding(false)} onDone={() => { setAdding(false); setTab("risk"); refetch(); }} />}

      {removing && (
        <Modal
          title="Take out of the risk zone?"
          onClose={() => !busy && setRemoving(null)}
          actions={
            <>
              <button type="button" onClick={() => setRemoving(null)} disabled={busy} className="a-btn">Cancel</button>
              <button type="button" onClick={remove} disabled={busy} className="a-btn danger">{busy ? "Removing…" : "Take out"}</button>
            </>
          }
        >
          <p><b className="text-gray-800">{removing.studentName}</b> — {REASON[removing.reason]}{removing.note ? `: ${removing.note}` : ""}.</p>
        </Modal>
      )}
    </div>
  );
}

/** Add a student to the risk zone: talkative / aggressive parents, with a priority and a note. */
function AddRiskModal({ students, risks, riskApi, onClose, onDone }) {
  const [studentId, setStudentId] = useState("");
  const [priority, setPriority] = useState("high");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const already = new Set(risks.filter((r) => r.reason === "parents").map((r) => r.studentId));
  const options = [...students].sort((a, b) => a.name.localeCompare(b.name));
  const save = async () => {
    if (!studentId) return toast.error("Choose the student");
    setSaving(true);
    try {
      const r = await api.post(riskApi, { studentId, priority, note: note.trim() });
      toast.success(r?.data?.data?.message || "Added to the risk zone");
      onDone();
    } catch (err) {
      toast.error(errText(err, "Could not add to the risk zone"));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      title="Add to the risk zone"
      onClose={() => !saving && onClose()}
      actions={
        <>
          <button type="button" onClick={onClose} disabled={saving} className="a-btn">Cancel</button>
          <button type="button" onClick={save} disabled={saving || !studentId} className="a-btn primary">{saving ? "Adding…" : "Add"}</button>
        </>
      }
    >
      <div className="space-y-4">
        <label className="block">
          <span className="a-lbl-f">Student</span>
          <select value={studentId} onChange={(e) => setStudentId(e.target.value)} className="a-inp">
            <option value="">Choose the student…</option>
            {options.map((x) => <option key={x.id} value={x.id}>{x.name}{already.has(x.id) ? " (already in — updates it)" : ""}</option>)}
          </select>
        </label>
        <div>
          <span className="a-lbl-f">Reason</span>
          <p className="text-sm font-semibold text-gray-800">{REASON.parents}</p>
          <p className="text-[11px] text-gray-400">Live sessions running out is added by the system by itself.</p>
        </div>
        <div>
          <span className="a-lbl-f">Priority</span>
          <div className="flex gap-2" role="radiogroup" aria-label="Priority">
            {PRIORITIES.map((p) => (
              <button key={p} type="button" role="radio" aria-checked={priority === p} onClick={() => setPriority(p)}
                className={`flex-1 h-10 rounded-xl text-sm font-bold border ${priority === p ? `${PRIORITY[p].cls} border-transparent ring-2 ring-offset-1 ring-current` : "bg-white border-gray-200 text-gray-500"}`}>
                {PRIORITY[p].label}
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="a-lbl-f">Note (optional)</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} className="a-inp !h-auto py-2" placeholder="e.g. The father calls angry every week about the schedule" />
        </label>
      </div>
    </Modal>
  );
}
