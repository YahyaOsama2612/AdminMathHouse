// Student profile → Live sessions (GET /api/admin/student/:id/live-sessions).
// Every live session the student is in: when it was, the teacher, whether they entered (pressed Join on the
// student site), when, how late, how many times, the time they attended, the charge and the teacher's rating.
// Sessions run on the teacher's own link (Zoom, Meet, …), so "time attended" is from joining to the session's end.
import { Fragment, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Download, LogIn, Star } from "lucide-react";
import useGet from "@/hooks/useGet";
import { Card, Empty, Pill, SkelRows, Stat } from "@/components/admin/kit";
import { SearchBox } from "./shared";
import { KIND } from "./LiveBalance";

/** "19:05" → "7:05 PM" */
const t12 = (hm) => {
  if (!hm) return "";
  const [h, m] = hm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
/** "2026-11-30" → "Mon 30 Nov 2026" */
const day = (ymd) => {
  if (!ymd) return "";
  const d = new Date(`${ymd}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? ymd : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};
const stampTime = (s) => (s ? t12(s.slice(11, 16)) : "");
const stampDay = (s) => (s ? s.slice(0, 10) : "");
const mins = (n) => {
  if (n == null) return "—";
  const h = Math.floor(n / 60), m = n % 60;
  return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m}m`;
};

const ATT = {
  attended: { label: "Attended", tone: "green" },
  absent: { label: "Absent", tone: "red" },
  not_yet: { label: "Not yet", tone: "gray" },
  cancelled: { label: "Cancelled", tone: "gray" },
};
const CHARGE = { paid: "Paid (1 session)", free: "Free", unpaid: "Unpaid (0 balance)" };
/** How a session was covered: "Paid package", "Free from balance" (admin gift / 0 EGP package / by hand), "Free Re-Explanation"… */
const chargeLabel = (s) => KIND[s.chargeKind]?.label || CHARGE[s.chargeStatus] || "";
const FILTERS = [["all", "All"], ["attended", "Attended"], ["absent", "Absent"], ["free", "Free"], ["entered", "Entered from site"], ["upcoming", "Upcoming"], ["cancelled", "Cancelled"]];

const lateText = (s) => (s.minutesLate == null ? "—" : s.minutesLate === 0 ? "On time" : `${mins(s.minutesLate)} late`);
const howText = (s) => (s.how === "joined" ? "Joined from the site" : s.how === "marked" ? "Marked present by teacher / admin" : "");

const Th = ({ children, right }) => <th className={`px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wider text-gray-400 whitespace-nowrap ${right ? "text-right" : "text-left"}`}>{children}</th>;
const Detail = ({ label, children }) => (
  <div className="min-w-0">
    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{label}</p>
    <p className="text-sm text-gray-800 break-words">{children || "—"}</p>
  </div>
);

export const LiveSessionsSection = ({ studentId, studentName }) => {
  const { data: res, loading, error } = useGet(studentId ? `/api/admin/student/${studentId}/live-sessions` : "");
  const payload = res?.data || {};
  const list = useMemo(() => (Array.isArray(payload.sessions) ? payload.sessions : []), [payload]);
  const sum = payload.summary || {};
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return list.filter((s) => {
      if (filter === "attended" && s.attendance !== "attended") return false;
      if (filter === "absent" && s.attendance !== "absent") return false;
      if (filter === "free" && !(s.chargeKind && s.chargeKind !== "bought")) return false;
      if (filter === "entered" && !s.entered) return false;
      if (filter === "upcoming" && !(s.state === "upcoming" || s.state === "live")) return false;
      if (filter === "cancelled" && s.state !== "cancelled") return false;
      return !term || `${s.name} ${s.teacherName} ${s.type} ${s.date}`.toLowerCase().includes(term);
    });
  }, [list, filter, q]);

  const covered = useMemo(() => {
    const c = { total: 0, bought: 0, gift: 0, free: 0, unpaid: 0, uncharged: 0 };
    list.forEach((s) => { if (s.chargeKind && s.state !== "cancelled") { c.total++; c[s.chargeKind]++; } });
    return c;
  }, [list]);

  const downloadCsv = () => {
    const head = ["Date", "From", "To", "Length (min)", "Session", "Type", "Teacher", "Attendance", "How", "Entered from site",
      "First join", "Last join", "Times joined", "Minutes late", "Time attended (min, est.)", "Attended %", "Charge", "How it was covered", "Teacher's rating of the student (1–5)", "Teacher's comment", "Student's rating of the session (1–10)", "Student's comment"];
    const rows = list.map((s) => [s.date, s.timeFrom, s.timeTo, s.lengthMinutes, s.name, s.type || "", s.teacherName,
      ATT[s.attendance]?.label || s.attendance, howText(s), s.entered ? "Yes" : "No", s.joinedAt || "", s.lastJoinedAt || "", s.joinCount || 0,
      s.minutesLate ?? "", s.attendedMinutes ?? "", s.attendedPercent ?? "", chargeLabel(s), s.chargeWhy || "", s.teacherStars ?? "", s.teacherComment || "", s.studentRating ?? "", s.studentComment || ""]);
    const esc = (v) => (/[",\n\r]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + [head, ...rows].map((r) => r.map(esc).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    a.download = `${(studentName || "student").replace(/[\\/:*?"<>|]+/g, " ").trim()} - live sessions - ${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <Card
      title="Live sessions"
      sub="Every session this student is in. Time attended runs from when they joined to the end of the session, since the meeting itself (Zoom, Meet…) is outside the site."
      right={list.length > 0 && (
        <button type="button" onClick={downloadCsv} className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-one text-white text-sm font-bold hover:opacity-90">
          <Download size={15} /> Download CSV
        </button>
      )}
    >
      {loading && !res ? (
        <SkelRows n={5} />
      ) : error ? (
        <p className="py-4 text-center text-sm text-red-600 bg-red-50 rounded-xl">Unable to load this student's sessions.</p>
      ) : list.length === 0 ? (
        <Empty title="No live sessions yet" text="Sessions this student is added to (directly or through a group) will appear here." />
      ) : (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 mb-4">
            <Stat label="Sessions entered" value={`${sum.entered ?? 0}/${sum.sessions ?? 0}`}
              sub={`Pressed Join on the site${sum.upcoming ? ` · ${sum.upcoming} upcoming` : ""}`} />
            <Stat label="Attended" value={`${sum.attended ?? 0}/${sum.ended ?? 0}`}
              sub={`${sum.attendanceRate ?? "—"}% of ended sessions · ${sum.absent ?? 0} absent`} color={sum.attended ? "#15803d" : undefined} />
            <Stat label="Punctuality" value={sum.avgMinutesLate == null ? "—" : `${sum.avgMinutesLate}m`}
              sub={`Avg late · ${sum.onTime ?? 0} on time · ${sum.late ?? 0} late`} />
            <Stat label="Time attended" value={mins(sum.attendedMinutes || 0)}
              sub={`Avg ${sum.avgAttendedPercent ?? "—"}% of each session (est.)`} />
          </div>

          {covered.total > 0 && (
            <p className="text-xs text-gray-600 bg-gray-50 border border-gray-100 rounded-lg px-3 py-2 mb-3">
              <b>How the attended sessions were covered:</b>{" "}
              {[covered.bought && `${covered.bought} from paid packages`, covered.gift && `${covered.gift} free from balance (admin gifts / 0 EGP packages)`,
                covered.free && `${covered.free} free Re-Explanation`, covered.unpaid && `${covered.unpaid} with 0 balance`,
                covered.uncharged && `${covered.uncharged} not charged`].filter(Boolean).join(" · ")}
              {" "}— filter "Free" to see each one and why. The full balance story is under Courses & packages.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-1.5 mb-3">
            {FILTERS.map(([k, label]) => (
              <button key={k} type="button" onClick={() => setFilter(k)} className={`a-chip ${filter === k ? "on" : ""}`}>{label}</button>
            ))}
            <SearchBox value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search session or teacher..." className="w-full md:w-64 md:ml-auto" />
          </div>

          {shown.length === 0 ? (
            <Empty title="No sessions match" />
          ) : (
            <div className="overflow-x-auto border border-gray-100 rounded-xl">
              <table className="w-full text-sm">
                <thead className="bg-gray-50/60">
                  <tr className="border-b border-gray-100">
                    <Th>Session</Th><Th>Date & time</Th><Th>Attendance</Th><Th>Joined at</Th><Th>Late</Th><Th>Time attended</Th><Th>Charge</Th><Th right>Teacher rating</Th><Th />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {shown.map((s) => {
                    const isOpen = open === s.id;
                    const att = ATT[s.attendance] || ATT.not_yet;
                    return (
                      <Fragment key={s.id}>
                        <tr className={`cursor-pointer hover:bg-gray-50/60 ${isOpen ? "bg-gray-50/60" : ""}`} onClick={() => setOpen(isOpen ? null : s.id)}>
                          <td className="px-3 py-2.5 min-w-[12rem]">
                            <p className="font-semibold text-gray-800">{s.name}</p>
                            <p className="text-xs text-gray-400">{[s.type, s.teacherName].filter(Boolean).join(" · ")}</p>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <p className="text-gray-800">{day(s.date)}</p>
                            <p className="text-xs text-gray-400">{t12(s.timeFrom)} – {t12(s.timeTo)} · {mins(s.lengthMinutes)}</p>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <Pill tone={att.tone}>{s.state === "live" && s.attendance === "not_yet" ? "Live now" : att.label}</Pill>
                            {s.how === "marked" && <p className="text-[11px] text-gray-400 mt-0.5">Marked by teacher</p>}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {s.joinedAt ? (
                              <>
                                <p className="font-semibold text-gray-800 inline-flex items-center gap-1"><LogIn size={13} className="text-green-600" /> {stampTime(s.joinedAt)}</p>
                                {s.joinCount > 1 && <p className="text-[11px] text-gray-400">{s.joinCount} times · last {stampTime(s.lastJoinedAt)}</p>}
                              </>
                            ) : <span className="text-gray-300">—</span>}
                          </td>
                          <td className={`px-3 py-2.5 whitespace-nowrap ${s.minutesLate > 0 ? "text-amber-700 font-semibold" : "text-gray-600"}`}>{lateText(s)}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {s.attendedMinutes != null ? (
                              <>
                                <p className="font-semibold text-gray-800">{mins(s.attendedMinutes)}</p>
                                <p className="text-[11px] text-gray-400">{s.attendedPercent}% of session</p>
                              </>
                            ) : <span className="text-gray-300">—</span>}
                          </td>
                          <td className="px-3 py-2.5 text-xs max-w-[14rem]" title={s.chargeWhy || undefined}>
                            {s.chargeKind ? <Pill tone={KIND[s.chargeKind]?.tone}>{chargeLabel(s)}</Pill> : <span className="text-gray-300">—</span>}
                            {s.chargeKind && s.chargeKind !== "bought" && s.chargeWhy && <p className="text-[11px] text-gray-500 mt-0.5 line-clamp-2">{s.chargeWhy}</p>}
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            {/* the teacher's rating of the student (1–5 stars) */}
                            {s.teacherStars != null ? <span className="inline-flex items-center gap-1 font-bold text-gray-800" title={s.teacherComment || undefined}><Star size={13} className="text-amber-500 fill-amber-400" /> {s.teacherStars}/5</span> : <span className="text-gray-300">—</span>}
                          </td>
                          <td className="px-2 py-2.5 text-gray-400">{isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}</td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-gray-50/40">
                            <td colSpan={9} className="px-4 py-3">
                              <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3">
                                <Detail label="Session">{s.name}{s.type ? ` (${s.type})` : ""}</Detail>
                                <Detail label="Teacher">{s.teacherName}</Detail>
                                <Detail label="Scheduled">{day(s.date)}, {t12(s.timeFrom)} – {t12(s.timeTo)} ({mins(s.lengthMinutes)})</Detail>
                                <Detail label="Attendance">{s.state === "cancelled" ? `Cancelled${s.cancelledBy ? ` by ${s.cancelledBy}` : ""}` : att.label}{howText(s) ? ` — ${howText(s)}` : ""}</Detail>
                                <Detail label="First join">{s.joinedAt ? `${stampTime(s.joinedAt)} (${day(stampDay(s.joinedAt))})` : "Didn't press Join on the site"}</Detail>
                                <Detail label="Last join">{s.lastJoinedAt ? `${stampTime(s.lastJoinedAt)} · ${s.joinCount} time${s.joinCount === 1 ? "" : "s"}` : ""}</Detail>
                                <Detail label="Late">{lateText(s)}</Detail>
                                <Detail label="Time attended (estimate)">{s.attendedMinutes != null ? `${mins(s.attendedMinutes)} of ${mins(s.lengthMinutes)} (${s.attendedPercent}%)` : ""}</Detail>
                                {s.how === "marked" && <Detail label="Marked present at">{s.markedAt ? `${stampTime(s.markedAt)} (${day(stampDay(s.markedAt))})` : ""}</Detail>}
                                <Detail label="How it was covered">{s.chargeWhy || chargeLabel(s) || "No charge"}</Detail>
                                <Detail label="Teacher's rating of the student">{s.teacherStars != null ? `${"★".repeat(s.teacherStars)}${"☆".repeat(5 - s.teacherStars)} (${s.teacherStars}/5)` : "Not rated yet"}</Detail>
                                <Detail label="Teacher's comment">{s.teacherComment}</Detail>
                                <Detail label="Student's rating of the session">{s.studentRating != null ? `${s.studentRating}/10` : ""}</Detail>
                                <Detail label="Student's comment">{s.studentComment}</Detail>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Card>
  );
};

export default LiveSessionsSection;
