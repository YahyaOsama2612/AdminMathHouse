// Student profile → Courses & packages → Live session balance (GET /api/admin/student/:id/live-balance).
// Where the student's live balance came from — packages the student paid for, 0 EGP packages, free sessions admin gave
// (with the reason and who gave them) — which sessions used each, and every session that cost the student nothing.
import { useState } from "react";
import { ChevronDown, ChevronUp, Gift, Package, RotateCcw } from "lucide-react";
import useGet from "@/hooks/useGet";
import { Card, Pill, SkelRows, Stat } from "@/components/admin/kit";
import { fmtDate } from "./shared";

const SOURCE = {
  purchase: { label: "Paid package", tone: "green", Icon: Package },
  gift_package: { label: "0 EGP package", tone: "purple", Icon: Gift },
  admin_gift: { label: "Free from admin", tone: "purple", Icon: Gift },
};
export const KIND = {
  bought: { label: "Paid package", tone: "gray" },
  gift: { label: "Free from balance", tone: "purple" },
  free: { label: "Free Re-Explanation", tone: "blue" },
  unpaid: { label: "Unpaid (0 balance)", tone: "amber" },
  uncharged: { label: "Not charged", tone: "amber" },
};
const day = (ymd) => (ymd ? fmtDate(`${ymd}T00:00:00`) : "");

const SourceRow = ({ s }) => {
  const [open, setOpen] = useState(false);
  const meta = SOURCE[s.type] || SOURCE.purchase;
  const left = Math.max(0, s.sessions - s.used);
  return (
    <div className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <span className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-100 text-one flex items-center justify-center shrink-0"><meta.Icon size={16} /></span>
        <div className="min-w-0 flex-1 basis-56">
          <div className="flex flex-wrap items-center gap-1.5">
            <Pill tone={meta.tone}>{meta.label}</Pill>
            <span className="text-xs text-gray-400">{fmtDate(s.date)}</span>
          </div>
          <p className="font-semibold text-gray-800 mt-0.5">
            {s.type === "admin_gift" ? s.reason : s.name}
            {s.type === "purchase" && <span className="text-gray-400 font-normal"> · {s.amount} EGP</span>}
          </p>
          {s.type === "admin_gift" && s.givenBy && <p className="text-xs text-gray-400">Given by {s.givenBy}</p>}
        </div>
        <div className="text-right">
          <p className="font-extrabold text-gray-900">+{s.sessions} session{s.sessions === 1 ? "" : "s"}</p>
          <p className="text-xs text-gray-500">{s.used} used · {left} left</p>
        </div>
        {s.usedBy?.length > 0 && (
          <button type="button" onClick={() => setOpen(!open)} className="text-xs font-bold text-one inline-flex items-center gap-1 hover:underline">
            {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />} Sessions
          </button>
        )}
      </div>
      {open && (
        <ul className="mt-2 ms-12 space-y-1 text-sm">
          {s.usedBy.map((u) => (
            <li key={u.sessionId} className="flex gap-3"><span className="text-gray-400 w-28 shrink-0">{day(u.date)}</span><span className="text-gray-700">{u.name}</span></li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const LiveBalanceSection = ({ studentId }) => {
  const { data: res, loading, error } = useGet(studentId ? `/api/admin/student/${studentId}/live-balance` : "");
  const d = res?.data || {};
  const t = d.totals || {};
  const sources = Array.isArray(d.sources) ? d.sources : [];
  const free = Array.isArray(d.free) ? d.free : [];
  const [showFree, setShowFree] = useState(false);
  const freeUsed = (t.usedFree || 0) + (t.freeReExplanation || 0) + (t.unpaid || 0) + (t.uncharged || 0);

  return (
    <Card title="Live session balance" sub="Where this student's live sessions came from: what was paid for and what was free, and which sessions used each.">
      {loading && !res ? (
        <SkelRows n={4} />
      ) : error ? (
        <p className="py-4 text-center text-sm text-red-600 bg-red-50 rounded-xl">Unable to load the live balance.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 mb-4">
            <Stat label="Balance now" value={t.liveBalance ?? 0} sub={`${t.remainingPaid ?? 0} paid · ${t.remainingFree ?? 0} free`} color={(t.liveBalance ?? 0) > 0 ? "#15803d" : "#b91c1c"} />
            <Stat label="Paid for" value={t.bought ?? 0} sub={`${t.usedPaid ?? 0} used`} />
            <Stat label="Free given" value={(t.givenByAdmin || 0) + (t.giftedByPackage || 0)}
              sub={`${t.givenByAdmin || 0} from admin · ${t.giftedByPackage || 0} from 0 EGP packages`} color="#7e22ce" />
            <Stat label="Free sessions attended" value={freeUsed}
              sub={[t.usedFree && `${t.usedFree} from free balance`, t.freeReExplanation && `${t.freeReExplanation} Re-Explanation`,
                t.unpaid && `${t.unpaid} with 0 balance`, t.uncharged && `${t.uncharged} not charged`].filter(Boolean).join(" · ") || "None"} />
          </div>

          <p className="text-[11px] font-extrabold uppercase tracking-wider text-gray-400 mb-1.5">Where the balance came from</p>
          {sources.length === 0 ? (
            <p className="text-sm text-gray-400 py-3">No live packages and no free sessions from admin yet.</p>
          ) : (
            <div className="border border-gray-100 rounded-xl divide-y divide-gray-50 mb-4">
              {sources.map((s) => <SourceRow key={`${s.type}-${s.id}`} s={s} />)}
            </div>
          )}
          {(t.usedFree || 0) > sources.filter((s) => s.type !== "purchase").reduce((n, s) => n + s.used, 0) && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-4">
              Some free sessions came from balance added by hand (no payment and no reason recorded). Use "Give free sessions" on the package page next time, so the reason is kept.
            </p>
          )}

          {free.length > 0 && (
            <>
              <button type="button" onClick={() => setShowFree(!showFree)} className="text-sm font-bold text-one inline-flex items-center gap-1.5 hover:underline">
                {showFree ? <ChevronUp size={15} /> : <ChevronDown size={15} />} Sessions that were free ({free.length})
              </button>
              {showFree && (
                <div className="mt-2 border border-gray-100 rounded-xl divide-y divide-gray-50">
                  {free.map((f) => (
                    <div key={f.sessionId} className="px-4 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="text-xs text-gray-400 w-28 shrink-0">{day(f.date)}</span>
                      <span className="font-semibold text-gray-800 flex-1 basis-48">{f.name}</span>
                      <Pill tone={KIND[f.kind]?.tone}>{f.kind === "free" ? <RotateCcw size={11} className="inline -mt-0.5 me-1" /> : null}{KIND[f.kind]?.label || f.kind}</Pill>
                      <span className="basis-full text-xs text-gray-500 sm:ms-32">{f.why}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </Card>
  );
};

export default LiveBalanceSection;
