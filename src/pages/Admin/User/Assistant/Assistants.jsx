import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-hot-toast";
import { ChevronRight, Eye, EyeOff, Plus, RefreshCw } from "lucide-react";
import api from "@/api/api";
import useGet from "@/hooks/useGet";
import { Modal, Pill, SkelRows, errText } from "@/components/admin/kit";
import { Avatar, LoadError, SearchInput, statusLabel, statusTone } from "../parts/people";
import { PRIORITY } from "./risk";

/* Users → Assistants. An assistant is an admin with the "Assistant" role: they log in to this admin site and see only
   the students linked to them (Add / Edit student → Assistant), their progress and the risk zone.
   GET  /api/admin/assistants  → { assistants: [{ id, name, email, phoneNumber, status, students, atRisk, high, medium, low }], unassignedStudents }
   POST /api/admin/assistants  { name, email, phoneNumber, password } → a new assistant account */

export default function Assistants() {
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useGet("/api/admin/assistants");
  const list = useMemo(() => data?.data?.assistants || [], [data]);
  const unassigned = data?.data?.unassignedStudents ?? 0;
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);

  const ql = q.trim().toLowerCase();
  const shown = list.filter((a) => !ql || `${a.name} ${a.email} ${a.phoneNumber}`.toLowerCase().includes(ql));
  const followed = list.reduce((n, a) => n + a.students, 0);
  const atRisk = list.reduce((n, a) => n + a.atRisk, 0);
  const high = list.reduce((n, a) => n + a.high, 0);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h1 className="font-bold text-xl text-gray-800">Assistants</h1>
          <p className="text-xs text-gray-400">Each assistant follows their own students: progress, and a risk zone sorted high → low. Link students in Add / Edit student.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={refetch} disabled={loading} className="a-btn"><RefreshCw className="w-4 h-4" /> Refresh</button>
          <button type="button" onClick={() => setAdding(true)} className="a-btn primary"><Plus className="w-4 h-4" /> Add assistant</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {[
          ["Assistants", list.length, `${list.filter((a) => a.status === "active").length} active`],
          ["Students followed", followed, "linked to an assistant"],
          ["Without an assistant", unassigned, "link them in Edit student", unassigned ? "#b45309" : undefined],
          ["Risk zone", atRisk, `${high} high priority`, high ? "#dc2626" : undefined],
        ].map(([label, value, sub, color]) => (
          <div key={label} className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 min-w-0">
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">{label}</p>
            <p className="text-2xl font-extrabold leading-tight mt-1" style={{ color: color || "#111827" }}>{value}</p>
            <p className="text-[11px] text-gray-400 truncate">{sub}</p>
          </div>
        ))}
      </div>

      <section className="bg-white rounded-2xl border border-gray-100 shadow-sm">
        <div className="px-5 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold text-gray-800">All assistants</h3>
          <SearchInput className="w-full sm:w-72" label="Search assistants" value={q} onChange={setQ} placeholder="Search name, email or phone…" />
        </div>
        {loading && !data ? <div className="p-5"><SkelRows n={4} /></div>
          : error && !data ? <div className="p-5"><LoadError text={error} onRetry={refetch} /></div>
          : !list.length ? (
            <div className="px-5 py-12 text-center">
              <p className="font-bold text-gray-700">No assistants yet</p>
              <p className="text-sm text-gray-400">Add the first one — they log in to this site with their email and password.</p>
            </div>
          ) : !shown.length ? <p className="px-5 py-10 text-center text-sm text-gray-400">No assistants match.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr>{["Assistant", "Phone", "Status", "Students", "Risk zone", ""].map((h) => <th key={h} className="a-th">{h}</th>)}</tr></thead>
                <tbody>
                  {shown.map((a) => (
                    <tr key={a.id} onClick={() => navigate(`/admin/users/assistants/${a.id}`)} className="a-tr cursor-pointer">
                      <td className="a-td min-w-[220px]">
                        <div className="flex items-center gap-3">
                          <Avatar name={a.name} size="w-9 h-9" shape="rounded-lg" text="text-xs" />
                          <div className="min-w-0"><p className="font-bold text-gray-900 truncate">{a.name}</p><p className="text-[11px] text-gray-400 truncate">{a.email}</p></div>
                        </div>
                      </td>
                      <td className="a-td text-xs text-gray-600 whitespace-nowrap">{a.phoneNumber || "—"}</td>
                      <td className="a-td"><Pill tone={statusTone(a.status)}>{statusLabel(a.status)}</Pill></td>
                      <td className="a-td font-extrabold">{a.students}</td>
                      <td className="a-td">
                        {a.atRisk ? (
                          <div className="flex flex-wrap gap-1">
                            {["high", "medium", "low"].filter((p) => a[p]).map((p) => <span key={p} className={`a-pill ${PRIORITY[p].cls}`}>{a[p]} {PRIORITY[p].label.toLowerCase()}</span>)}
                          </div>
                        ) : <span className="text-xs text-gray-400">None</span>}
                      </td>
                      <td className="a-td"><div className="flex justify-end"><ChevronRight size={16} className="text-gray-400" /></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </section>

      {adding && <AddAssistantModal onClose={() => setAdding(false)} onDone={() => { setAdding(false); refetch(); }} />}
    </div>
  );
}

function AddAssistantModal({ onClose, onDone }) {
  const [f, setF] = useState({ name: "", email: "", phoneNumber: "", password: "" });
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const valid = f.name.trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()) && f.phoneNumber.trim() && f.password.length >= 8;
  const save = async () => {
    setSaving(true);
    try {
      const r = await api.post("/api/admin/assistants", { ...f, name: f.name.trim(), email: f.email.trim(), phoneNumber: f.phoneNumber.trim() });
      toast.success(r?.data?.data?.message || "Assistant added");
      onDone();
    } catch (err) {
      toast.error(errText(err, "Could not add the assistant"));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      title="Add assistant"
      onClose={() => !saving && onClose()}
      actions={
        <>
          <button type="button" onClick={onClose} disabled={saving} className="a-btn">Cancel</button>
          <button type="button" onClick={save} disabled={saving || !valid} className="a-btn primary">{saving ? "Adding…" : "Add assistant"}</button>
        </>
      }
    >
      <form autoComplete="off" onSubmit={(e) => { e.preventDefault(); if (valid) save(); }} className="space-y-3">
        <p className="text-xs text-gray-500">They log in to this admin site with this email and password, and see only the students you link to them.</p>
        <label className="block"><span className="a-lbl-f">Name</span><input value={f.name} onChange={set("name")} className="a-inp" autoComplete="off" placeholder="e.g. Sara Ahmed" /></label>
        <label className="block"><span className="a-lbl-f">Email</span><input type="email" value={f.email} onChange={set("email")} className="a-inp" autoComplete="off" placeholder="e.g. sara@mathshouse.net" /></label>
        <label className="block"><span className="a-lbl-f">Phone</span><input value={f.phoneNumber} onChange={set("phoneNumber")} className="a-inp" autoComplete="off" placeholder="e.g. +201012345678" /></label>
        <label className="block">
          <span className="a-lbl-f">Password (8+ characters)</span>
          <div className="relative">
            <input type={show ? "text" : "password"} value={f.password} onChange={set("password")} className="a-inp !pr-11" autoComplete="new-password" placeholder="At least 8 characters" />
            <button type="button" onClick={() => setShow((v) => !v)} className="absolute inset-y-0 right-0 px-3 flex items-center text-gray-400 hover:text-one" aria-label={show ? "Hide password" : "Show password"}>
              {show ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </label>
      </form>
    </Modal>
  );
}
