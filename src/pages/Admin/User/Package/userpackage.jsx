import { useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { ArrowLeft, BookOpen, Check, Gift, Package } from "lucide-react";
import useGet from "@/hooks/useGet";
import axios from "@/api/api";
import { Card, Empty, Modal, PageHead, Pill, SkelRows, Stat, errText } from "@/components/admin/kit";
import { CurrencyButtons, PriceTag, UsdHint, moneyText } from "../Student/parts/money";

/* Student → Packages: the packages of the student's category, which ones they bought,
   and enrolling them in one with a manual payment method.
   GET  /api/admin/student/:id/packages
   POST /api/admin/student/:id/packages { packageId, paymentMethodId, amount?, note? } — amount = any price the admin
   types (0 allowed; the package's price when left out), recorded as a completed payment "Sold by admin …" */

const TYPE_TONE = { live: "blue", exam: "amber", question: "purple" };
const REASONS = ["Compensation", "Free trial", "Sibling discount", "Teacher's mistake", "Gift"];
const fmtDate = (v) => (v ? new Date(String(v).replace(" ", "T")).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—");

/* Free live sessions with a reason: POST/GET /api/admin/student/:id/free-sessions.
   They go into the live balance; the reports show sessions used from them as free — given by admin. */
function FreeSessions({ studentId, studentName, onGiven }) {
  const { data, refetch } = useGet(`/api/admin/student/${studentId}/free-sessions`);
  // flat response { success, data: { grants, total } }; useGet keeps res.data
  const grants = data?.data?.grants || [];
  const total = data?.data?.total || 0;
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(1);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const valid = Number.isInteger(Number(n)) && Number(n) >= 1 && Number(n) <= 50 && reason.trim().length >= 3;

  const give = async () => {
    if (!valid) return;
    setSaving(true);
    try {
      const r = await axios.post(`/api/admin/student/${studentId}/free-sessions`, { sessions: Number(n), reason: reason.trim() });
      toast.success(`${n} free session${Number(n) === 1 ? "" : "s"} added — live balance is now ${r.data?.data?.liveBalance ?? "updated"}`);
      setOpen(false); setN(1); setReason("");
      refetch(); onGiven?.();
    } catch (err) {
      toast.error(errText(err, "Could not add the free sessions"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Card className="mb-4" title={<span className="inline-flex items-center gap-2"><Gift size={16} className="text-amber-600" /> Free live sessions</span>}
        sub={total ? `${total} given free so far — they count as free (0 EGP) in the reports` : "Give sessions without a payment: compensation, a trial, a discount…"}
        right={<button onClick={() => setOpen(true)} className="a-btn primary !py-1.5"><Gift size={15} /> Give free sessions</button>}>
        {grants.length ? (
          <ul className="divide-y divide-gray-50 -my-2">
            {grants.map((g) => (
              <li key={g.id} className="py-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm">
                <b className="text-amber-700 w-16 shrink-0">+{g.sessions}</b>
                <span className="text-gray-800 flex-1 min-w-[140px]">{g.reason}</span>
                <span className="text-xs text-gray-400">{fmtDate(g.createdAt)}{g.givenBy ? ` · by ${g.givenBy}` : ""}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-gray-400">No free sessions given yet.</p>}
      </Card>

      {open && (
        <Modal title="Give free live sessions" onClose={() => !saving && setOpen(false)}
          actions={<>
            <button onClick={() => setOpen(false)} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-bold text-gray-500 hover:bg-gray-50">Cancel</button>
            <button onClick={give} disabled={saving || !valid} className="a-btn primary !py-2">{saving ? "Adding…" : `Add ${Number(n) || 0} free session${Number(n) === 1 ? "" : "s"}`}</button>
          </>}>
          <p className="mb-3">Adds sessions to <b>{studentName}</b>&apos;s live balance with no payment. Sessions they use from it earn 0 EGP in the reports.</p>
          <label className="a-lbl-f" htmlFor="free-n">How many sessions</label>
          <input id="free-n" type="number" min={1} max={50} value={n} onChange={(e) => setN(e.target.value)} className="a-inp !w-32 mb-3" />
          <label className="a-lbl-f" htmlFor="free-reason">Reason <span className="text-red-500">*</span></label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {REASONS.map((r) => <button key={r} type="button" onClick={() => setReason(r)} className={`a-chip ${reason === r ? "on" : ""}`}>{r}</button>)}
          </div>
          <input id="free-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} placeholder="Or write the reason…" className="a-inp" />
        </Modal>
      )}
    </>
  );
}

/* A package of a course the student is enrolled in, free, with a reason: GET/POST /api/admin/student/:id/free-packages.
   Recorded as a 0 EGP payment (the reports count it as free) and added to the student's balance. */
const TYPE_UNIT = { live: "live sessions", exam: "exams", question: "questions" };
function FreePackage({ studentId, studentName, onGiven }) {
  const { data, refetch } = useGet(`/api/admin/student/${studentId}/free-packages`);
  const all = useMemo(() => data?.data?.packages || [], [data]);
  const given = data?.data?.given || [];
  const enrolledCourses = data?.data?.enrolledCourses ?? null;
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState([]); // package ids
  const [type, setType] = useState("all");
  const [q, setQ] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const sending = useRef(false); // a fast double click mustn't give the packages twice
  const ql = q.trim().toLowerCase();
  const shown = all.filter((p) => (type === "all" || p.type === type) && (!ql || `${p.name} ${p.courseName || ""} ${p.categoryName || ""}`.toLowerCase().includes(ql)));
  const valid = picked.length > 0 && reason.trim().length >= 3;
  const toggle = (id) => setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const allShown = shown.length > 0 && shown.every((p) => picked.includes(p.id));
  const toggleAll = () => setPicked((ids) => (allShown ? ids.filter((id) => !shown.some((p) => p.id === id)) : [...new Set([...ids, ...shown.map((p) => p.id)])]));
  // what the selected packages add, per balance: "+20 live sessions · +5 exams"
  const adds = all.filter((p) => picked.includes(p.id)).reduce((m, p) => ({ ...m, [p.type]: (m[p.type] || 0) + Number(p.number || 0) }), {});
  const addsText = Object.entries(adds).map(([t, n]) => `+${n} ${TYPE_UNIT[t] || t}`).join(" · ");

  const close = () => { if (!saving) { setOpen(false); setPicked([]); setReason(""); setQ(""); } };
  const give = async () => {
    if (!valid || sending.current) return;
    sending.current = true;
    setSaving(true);
    try {
      const r = await axios.post(`/api/admin/student/${studentId}/free-packages`, { packageIds: picked, reason: reason.trim() });
      toast.success(r.data?.data?.message || `${picked.length} package${picked.length === 1 ? "" : "s"} given for free`);
      close();
      setSaving(false);
      refetch(); onGiven?.();
    } catch (err) {
      toast.error(errText(err, "Could not give the package"));
      setSaving(false);
    } finally {
      sending.current = false;
    }
  };

  return (
    <>
      <Card className="mb-4" title={<span className="inline-flex items-center gap-2"><Package size={16} className="text-amber-600" /> Free packages</span>}
        sub={given.length ? `${given.length} given free so far — 0 EGP in the reports` : "Give a package of the student's courses for free: live, exam or question."}
        right={<button onClick={() => setOpen(true)} className="a-btn primary !py-1.5"><Gift size={15} /> Give a free package</button>}>
        {given.length ? (
          <ul className="divide-y divide-gray-50 -my-2">
            {given.map((g) => (
              <li key={g.id} className="py-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm">
                <b className="text-amber-700 shrink-0">+{g.number} {TYPE_UNIT[g.type] || ""}</b>
                <span className="text-gray-800 flex-1 min-w-[140px]"><b>{g.name}</b>{g.reason ? <span className="text-gray-500"> · {g.reason.replace(/^Free package from admin\s*(\([^)]*\))?\s*:?\s*/i, "")}{g.givenBy ? ` · by ${g.givenBy}` : ""}</span> : null}</span>
                <span className="text-xs text-gray-400">{fmtDate(g.createdAt)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-gray-400">No free packages given yet.</p>}
      </Card>

      {open && (
        <Modal wide title="Give a free package" onClose={close}
          actions={<>
            <button onClick={close} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-bold text-gray-500 hover:bg-gray-50">Cancel</button>
            <button onClick={give} disabled={saving || !valid} className="a-btn primary !py-2">{saving ? "Giving…" : picked.length ? `Give ${picked.length} package${picked.length === 1 ? "" : "s"} free` : "Choose packages"}</button>
          </>}>
          <p className="mb-3">Packages of the courses <b>{studentName}</b> is enrolled in. The ones you tick are given with no payment (each recorded as 0 EGP) and added to the balance.</p>
          <div className="flex flex-wrap gap-2 mb-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search package, course or category…" className="a-inp flex-1 min-w-[200px]" />
            <select value={type} onChange={(e) => setType(e.target.value)} className="a-inp !w-auto">
              <option value="all">All types</option><option value="live">Live</option><option value="exam">Exam</option><option value="question">Question</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5 text-xs">
            <label className="inline-flex items-center gap-2 font-bold text-gray-700 cursor-pointer">
              <input type="checkbox" checked={allShown} onChange={toggleAll} disabled={!shown.length} className="w-4 h-4 accent-one" />
              Select all{ql || type !== "all" ? " shown" : ""} ({shown.length})
            </label>
            <span className="text-gray-500">{picked.length ? <><b className="text-gray-800">{picked.length} selected</b> · {addsText}</> : "None selected"}</span>
          </div>
          <div className="max-h-72 overflow-y-auto border border-gray-100 rounded-xl divide-y divide-gray-50 mb-3" aria-label="Packages">
            {shown.map((p) => (
              <label key={p.id} className={`flex items-center gap-3 px-3 py-2 cursor-pointer ${picked.includes(p.id) ? "bg-red-50/60" : "hover:bg-gray-50"}`}>
                <input type="checkbox" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} className="w-4 h-4 accent-one" />
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold text-gray-800 truncate">{p.name}</span>
                  <span className="block text-[11px] text-gray-400 truncate">{[p.courseName, p.duration ? `${p.duration} days` : ""].filter(Boolean).join(" · ")}</span>
                </span>
                <Pill tone={TYPE_TONE[p.type] || "gray"}>{String(p.type || "—").toUpperCase()}</Pill>
                <span className="text-xs font-bold text-gray-700 whitespace-nowrap w-24 text-right">+{p.number} {TYPE_UNIT[p.type] || ""}</span>
                <span className="text-xs whitespace-nowrap w-20 text-right"><s className="text-gray-400">{p.price} EGP</s> <b className="text-green-700">Free</b></span>
              </label>
            ))}
            {!shown.length && <p className="px-3 py-6 text-center text-sm text-gray-400">{all.length ? "No packages match." : enrolledCourses === 0 ? "The student isn't enrolled in any course yet — enroll them first (Content & attendance → Enrollment)." : "The student's courses have no packages yet."}</p>}
          </div>
          <label className="a-lbl-f" htmlFor="free-pkg-reason">Reason <span className="text-red-500">*</span></label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {REASONS.map((r) => <button key={r} type="button" onClick={() => setReason(r)} className={`a-chip ${reason === r ? "on" : ""}`}>{r}</button>)}
          </div>
          <input id="free-pkg-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Or write the reason…" className="a-inp" />
        </Modal>
      )}
    </>
  );
}

const UserPackage = () => {
  const navigate = useNavigate();
  const { id: studentId } = useParams();
  const [actionLoading, setActionLoading] = useState(false);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState("");
  const [confirmPkg, setConfirmPkg] = useState(null);
  const [price, setPrice] = useState(""); // what the student pays for confirmPkg (starts at the package price)
  const [note, setNote] = useState("");
  const [currency, setCurrency] = useState("EGP"); // what the student pays in (the Sell window's EGP / USD buttons)
  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const [course, setCourse] = useState("all");

  const { data, loading, error, refetch } = useGet(`/api/admin/student/${studentId}/packages`);
  const rootData = data?.data?.data;
  const student = rootData?.student;
  const paymentMethods = rootData?.manualPaymentMethods || [];
  const rate = rootData?.egpPerUsd || null; // EGP for 1 USD
  const all = useMemo(() => (Array.isArray(rootData?.packages) ? rootData.packages : []), [rootData]);
  const ql = q.trim().toLowerCase();
  // the courses the packages belong to (for the Course filter), A→Z
  const courseOptions = useMemo(() => {
    const m = new Map();
    for (const p of all) m.set(p.courseId || "none", p.courseName || "No course");
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [all]);
  const list = all.filter((p) => (type === "all" || p.type === type)
    && (course === "all" || (p.courseId || "none") === course)
    && (!ql || `${p.name || ""} ${p.courseName || ""} ${p.categoryName || ""}`.toLowerCase().includes(ql)));

  // the payment method is chosen in the Sell window (one method → picked for you)
  const askEnroll = (pkg) => {
    setSelectedPaymentMethod(paymentMethods.length === 1 ? String(paymentMethods[0].id) : "");
    setCurrency("EGP");
    setPrice(String(Number(pkg.price ?? 0)));
    setNote("");
    setConfirmPkg(pkg);
  };
  const normalOf = (pkg, cur) => Number((cur === "USD" ? pkg?.priceUsd : pkg?.price) ?? 0);
  const pickCurrency = (cur) => {
    setCurrency(cur);
    const n = normalOf(confirmPkg, cur);
    setPrice(cur === "USD" && !n ? "" : String(n)); // no USD price set → the admin types it
  };

  const enroll = async () => {
    const row = confirmPkg;
    if (!row?.id) return;
    const amount = price === "" ? NaN : Number(price);
    if (!Number.isFinite(amount) || amount < 0) { toast.error("Write the price (0 or more)"); return; }
    if (!selectedPaymentMethod) { toast.error("Choose the payment method"); return; }
    if (currency === "USD" && !rate) { toast.error("The USD → EGP rate is missing — set it in Settings → Currencies"); return; }
    setActionLoading(true);
    try {
      await axios.post(`/api/admin/student/${studentId}/packages`, { packageId: row.id, paymentMethodId: selectedPaymentMethod, amount, currency, note: note.trim() });
      toast.success(`${row.name} sold to ${student?.name || "the student"} for ${moneyText(amount, currency)}`);
      setConfirmPkg(null);
      await refetch();
    } catch (err) {
      console.error("Failed to enroll package:", err);
      toast.error(errText(err, "Could not enroll the package"));
    } finally {
      setActionLoading(false);
    }
  };

  const sel = "border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white min-w-0";

  return (
    <div>
      <button onClick={() => navigate(-1)} className="text-sm font-semibold text-gray-500 hover:text-one mb-3 inline-flex items-center gap-1"><ArrowLeft size={15} /> Back</button>
      <PageHead title={student ? `${student.name} · Packages` : "Student packages"} sub="Packages for the student's category. Enrolling records a manual payment and adds the package." />

      {loading && !data ? <SkelRows n={6} /> : error ? <Empty title="Could not load the packages" text={String(error)} /> : (
        <>
          {student && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
              <Stat label="Live balance" value={student.balances?.live || 0} />
              <Stat label="Exam balance" value={student.balances?.exam || 0} />
              <Stat label="Question balance" value={student.balances?.question || 0} />
              <Stat label="Packages bought" value={all.filter((p) => p.isPurchasedBefore).length} sub={`of ${all.length} available`} />
            </div>
          )}

          {student && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-x-4">
              <FreeSessions studentId={studentId} studentName={student.name} onGiven={refetch} />
              <FreePackage studentId={studentId} studentName={student.name} onGiven={refetch} />
            </div>
          )}

          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-3 mb-4 grid grid-cols-2 md:flex md:flex-wrap md:items-center gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search package or course…" className={`${sel} col-span-2 md:flex-1 md:min-w-[200px]`} />
            <select value={type} onChange={(e) => setType(e.target.value)} className={sel}>
              <option value="all">All types</option>
              <option value="live">Live</option>
              <option value="exam">Exam</option>
              <option value="question">Question</option>
            </select>
            <select value={course} onChange={(e) => setCourse(e.target.value)} className={sel} aria-label="Course">
              <option value="all">All courses</option>
              {courseOptions.map(([cid, name]) => <option key={cid} value={cid}>{name}</option>)}
            </select>
            <span className="text-xs text-gray-400 col-span-2 md:ml-auto">{list.length} of {all.length}</span>
          </div>

          <Card bodyClass="">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr>{["Package", "Course", "Type", "Count", "Price", "Duration", "Purchases", ""].map((h, i) => <th key={i} className="a-th">{h}</th>)}</tr></thead>
                <tbody>
                  {list.map((p) => (
                    <tr key={p.id} className="a-tr">
                      <td className="a-td font-bold text-gray-800">{p.name}</td>
                      <td className="a-td">
                        {p.courseName ? <span className="inline-flex items-center gap-1.5 font-semibold text-gray-800"><BookOpen size={14} className="text-one shrink-0" />{p.courseName}</span> : <span className="text-gray-400">No course</span>}
                        {p.categoryName && <span className="block text-[11px] text-gray-400">{p.categoryName}</span>}
                      </td>
                      <td className="a-td"><Pill tone={TYPE_TONE[p.type] || "gray"}>{String(p.type || "—").toUpperCase()}</Pill></td>
                      <td className="a-td font-semibold text-gray-800">{p.number ?? "—"}</td>
                      <td className="a-td"><PriceTag egp={p.price} usd={p.priceUsd} /></td>
                      <td className="a-td whitespace-nowrap">{p.duration} Days</td>
                      <td className="a-td">{p.purchaseCount || 0}</td>
                      <td className="a-td text-right">
                        {p.isPurchasedBefore ? (
                          <span className="inline-flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-green-700" title="Cancelling an enrolment is done from finance / payments."><Check size={14} /> Enrolled</span>
                            <button onClick={() => askEnroll(p)} disabled={actionLoading} className="a-btn !py-1.5 !px-3" title="Sell it again (e.g. more live sessions)">Sell again</button>
                          </span>
                        ) : (
                          <button onClick={() => askEnroll(p)} disabled={actionLoading} className="a-btn !py-1.5 !px-3">Sell</button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!list.length && <tr><td colSpan={8} className="py-12 text-center text-sm text-gray-400">{all.length ? "No packages match." : "No packages for this student's category."}</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>
          {!paymentMethods.length && <p className="text-xs text-amber-700 mt-3">No active manual payment method — add one in Payment Methods to enroll packages.</p>}
        </>
      )}

      {confirmPkg && (
        <Modal
          title="Sell this package"
          onClose={() => !actionLoading && setConfirmPkg(null)}
          actions={<>
            <button onClick={() => setConfirmPkg(null)} disabled={actionLoading} className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-bold text-gray-500 hover:bg-gray-50">Cancel</button>
            <button onClick={enroll} disabled={actionLoading} className="a-btn primary !py-2">{actionLoading ? "Selling…" : price !== "" && Number.isFinite(Number(price)) ? `Sell for ${moneyText(price, currency)}` : "Sell"}</button>
          </>}
        >
          <p className="mb-3"><b>{confirmPkg.name}</b>{confirmPkg.courseName ? <> (course <b>{confirmPkg.courseName}</b>)</> : null} for <b>{student?.name}</b> — adds {confirmPkg.number} {confirmPkg.type} to the balance.</p>
          <div className="mb-3">
            <label className="a-lbl-f">Payment method</label>
            <select value={selectedPaymentMethod} onChange={(e) => setSelectedPaymentMethod(e.target.value)} className={`a-inp ${selectedPaymentMethod ? "" : "!border-amber-300"}`} aria-label="Payment method">
              <option value="">Choose how the student paid…</option>
              {paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            {!paymentMethods.length && <p className="text-[11px] text-amber-700 mt-1">No active manual payment method — add one in Payment Methods first.</p>}
          </div>
          <div className="mb-3">
            <label className="a-lbl-f">The student pays in</label>
            <CurrencyButtons value={currency} onChange={pickCurrency} disabled={actionLoading} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="a-lbl-f">Price the student pays ({currency})</label>
              <input type="number" min="0" step={currency === "USD" ? "0.01" : "1"} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={currency === "USD" ? "e.g. 50" : "e.g. 500"} className="a-inp" />
              {(() => {
                const normal = normalOf(confirmPkg, currency);
                const d = price === "" ? 0 : Number(price) - normal;
                return (
                  <p className="text-[11px] mt-1 text-gray-400">
                    {currency === "USD" && !normal ? "No USD price set for this package — type it" : `Normal price ${moneyText(normal, currency)}`}
                    {normal > 0 && price !== "" && d !== 0 ? (d < 0 ? ` — ${moneyText(-d, currency)} less` : ` — ${moneyText(d, currency)} more`) : ""}
                  </p>
                );
              })()}
              {currency === "USD" && <UsdHint amount={price === "" ? NaN : price} rate={rate} />}
            </div>
            <div>
              <label className="a-lbl-f">Note (optional)</label>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="e.g. sibling discount" className="a-inp" />
            </div>
          </div>
          <p className="text-[11px] text-gray-400 mt-3">A completed payment for this price is recorded (Payments, Finance and Reports show it as “Sold by admin”).</p>
        </Modal>
      )}
    </div>
  );
};

export default UserPackage;
