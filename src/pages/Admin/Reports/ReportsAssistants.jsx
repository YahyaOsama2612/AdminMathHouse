import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, BookOpenCheck, ClipboardList, UserCheck, Users } from "lucide-react";
import { PageHead } from "@/components/admin/kit";
import {
  CsvButton, Drawer, Kpi, RTable, RangePicker, ReportNav, ReportState, SearchBox, Th, dayStr, downloadCsv, presetRange, useReport, useSort,
} from "./parts";
import { PRIORITY, REASON } from "../User/Assistant/risk";

/* Reports → Assistants.
   GET /api/admin/reports/assistants?from&to — every assistant with each of their students: attendance of live sessions,
   quizzes (first try) and extra homework in the period, live sessions left, and the risk zone now (high → low).
   Admins with Reports see every assistant; assistant accounts don't have Reports, so they never see the others. */

const pctTxt = (v) => (v == null ? "—" : `${v}%`);
const attTone = (v) => (v == null ? "text-gray-300" : v >= 70 ? "text-green-700" : "text-amber-700");
const quizTone = (v) => (v == null ? "text-gray-300" : v >= 50 ? "text-green-700" : "text-red-700");
const RiskPill = ({ p }) => (p ? <span className={`a-pill ${PRIORITY[p].cls}`}>{PRIORITY[p].label}</span> : <span className="text-gray-300">—</span>);
const riskRank = (p) => (p ? PRIORITY[p].rank : 9);
const periodText = (range) => (range ? `${dayStr(range.from)} – ${dayStr(range.to)}` : "All time");

const studentCsvRows = (assistantName, students) => students.map((x) => [
  assistantName, x.name, x.nickname, x.grade, x.phone, x.parentPhone, x.risk ? PRIORITY[x.risk].label : "",
  x.attendanceRate ?? "", x.present, x.absent, x.lastAttended || "", x.quizAverage ?? "", x.quizzesDone, x.quizzesPassed,
  x.homeworkSent, x.homeworkAssigned, x.homeworkMissed, x.homeworkAverage ?? "", x.liveBalance,
]);
const CSV_HEAD = ["Assistant", "Student", "Nickname", "Grade", "Phone", "Parent phone", "Risk", "Attendance %", "Attended", "Absent", "Last attended",
  "Quiz average %", "Quizzes done", "Quizzes passed", "Homework sent", "Homework given", "Homework missed", "Homework average %", "Live sessions left"];

/** One assistant: every student's progress + the risk zone. */
function AssistantDrawer({ a, range, onClose }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const ql = q.trim().toLowerCase();
  const list = useMemo(() => a.students.filter((x) => !ql || `${x.name} ${x.nickname || ""} ${x.phone || ""}`.toLowerCase().includes(ql)), [a, ql]);
  const s = useSort(list, { key: "risk", dir: "asc", get: (x) => riskRank(x.risk) });
  const sm = a.summary;
  return (
    <Drawer
      title={a.name}
      sub={`${a.students.length} student${a.students.length === 1 ? "" : "s"} · ${periodText(range)} · ${[a.email, a.phoneNumber].filter(Boolean).join(" · ")}`}
      onClose={onClose}
      actions={<CsvButton onClick={() => downloadCsv(`${a.name} - students.csv`, [CSV_HEAD, ...studentCsvRows(a.name, s.sorted)])} />}
    >
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Kpi label="Students" value={sm.students} sub={`${sm.atRisk} in the risk zone`} icon={Users} bg="#eff6ff" fg="#1d4ed8" />
        <Kpi label="Attendance" value={pctTxt(sm.attendanceRate)} sub="live sessions, average" icon={UserCheck} bg="#f0fdf4" fg="#15803d" />
        <Kpi label="Quiz average" value={pctTxt(sm.quizAverage)} sub="first try of each quiz" icon={BookOpenCheck} bg="#faf5ff" fg="#7e22ce" />
        <Kpi label="Homework missed" value={sm.homeworkMissed} sub="past the due date, not sent" icon={ClipboardList} bg="#fef3c7" fg="#b45309" />
      </div>

      {a.risks.length > 0 && (
        <section className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 mb-4">
          <h3 className="font-bold text-gray-800 text-[15px] flex items-center gap-2 mb-2"><AlertTriangle size={15} className="text-red-600" /> Risk zone now <span className="text-xs font-semibold text-gray-400">high → low</span></h3>
          <ul className="divide-y divide-gray-100">
            {a.risks.map((r) => (
              <li key={r.id} className="py-2 flex flex-wrap items-center gap-2 text-sm">
                <RiskPill p={r.priority} />
                <button type="button" onClick={() => navigate(`/admin/users/student-information/${r.studentId}`)} className="font-bold text-gray-800 hover:text-one">{r.studentName}</button>
                <span className="text-gray-500">— {REASON[r.reason]}{r.note ? `: ${r.note}` : ""}</span>
                {r.automatic && <span className="text-[11px] text-gray-400">(by the system)</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="font-bold text-gray-800 text-[15px]">Progress with each student</h3>
        <SearchBox value={q} onChange={setQ} placeholder="Search student…" className="w-56" />
      </div>
      {!a.students.length ? (
        <div className="bg-white rounded-xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-400">No students are linked to this assistant yet (Add / Edit student → Assistant).</div>
      ) : (
        <RTable>
          <thead><tr>
            <Th k="name" s={s} first="asc">Student</Th>
            <Th k="risk" get={(x) => riskRank(x.risk)} s={s} first="asc">Risk</Th>
            <Th k="attendanceRate" s={s}>Attendance</Th>
            <Th k="quizAverage" s={s}>Quizzes</Th>
            <Th k="homeworkMissed" s={s}>Homework</Th>
            <Th k="liveBalance" s={s} first="asc">Live left</Th>
          </tr></thead>
          <tbody>
            {s.sorted.map((x) => (
              <tr key={x.id} className="a-tr cursor-pointer bg-white" onClick={() => navigate(`/admin/users/student-information/${x.id}`)} title="Open the student's profile">
                <td className="a-td">
                  <p className="font-bold text-gray-800">{x.name}</p>
                  <p className="text-[11px] text-gray-400">{[x.nickname, x.grade, x.phone].filter(Boolean).join(" · ") || "—"}</p>
                </td>
                <td className="a-td"><RiskPill p={x.risk} /></td>
                <td className="a-td whitespace-nowrap">
                  <b className={attTone(x.attendanceRate)}>{pctTxt(x.attendanceRate)}</b>
                  <p className="text-[11px] text-gray-400">{x.present} attended · {x.absent} absent{x.lastAttended ? ` · last ${dayStr(x.lastAttended)}` : ""}</p>
                </td>
                <td className="a-td whitespace-nowrap">
                  <b className={quizTone(x.quizAverage)}>{pctTxt(x.quizAverage)}</b>
                  <p className="text-[11px] text-gray-400">{x.quizzesDone} done · {x.quizzesPassed} passed</p>
                </td>
                <td className="a-td whitespace-nowrap">
                  <b className="text-gray-800">{x.homeworkSent}/{x.homeworkAssigned}</b> <span className="text-[11px] text-gray-400">sent</span>
                  <p className={`text-[11px] ${x.homeworkMissed ? "text-red-600 font-bold" : "text-gray-400"}`}>{x.homeworkMissed} missed{x.homeworkAverage != null ? ` · avg ${x.homeworkAverage}%` : ""}</p>
                </td>
                <td className={`a-td font-extrabold ${x.liveBalance <= 1 ? "text-red-600" : x.liveBalance <= 3 ? "text-amber-700" : ""}`}>{x.liveBalance}</td>
              </tr>
            ))}
          </tbody>
        </RTable>
      )}
    </Drawer>
  );
}

export default function ReportsAssistants() {
  const [range, setRange] = useState({ key: "this_month", ...presetRange("this_month") });
  const allTime = range.key === "all";
  const { data, loading, error, reload } = useReport(`/api/admin/reports/assistants${allTime ? "" : `?from=${range.from}&to=${range.to}`}`);
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState(null);
  const list = useMemo(() => data?.assistants || [], [data]);
  const t = data?.totals || {};
  const ql = q.trim().toLowerCase();
  const shown = useMemo(() => list.filter((a) => !ql || `${a.name} ${a.email || ""}`.toLowerCase().includes(ql)), [list, ql]);
  const s = useSort(shown, { key: "atRisk", dir: "desc", get: (a) => a.summary.atRisk });
  const open = list.find((a) => a.id === openId);

  const exportAll = () => downloadCsv(`assistants report - ${allTime ? "all time" : `${range.from} to ${range.to}`}.csv`,
    [CSV_HEAD, ...list.flatMap((a) => studentCsvRows(a.name, a.students))]);

  return (
    <div>
      <ReportNav />
      <PageHead title="Assistants report" sub="Each assistant's progress with every student they follow: attendance, quizzes, homework in the period, and the risk zone now. Click an assistant for each student.">
        <CsvButton onClick={exportAll} />
      </PageHead>
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-3 mb-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setRange((r) => ({ ...r, key: "all" }))} className={`a-chip ${allTime ? "on" : ""}`}>All time</button>
        <RangePicker value={range} onChange={setRange} />
      </div>

      <ReportState loading={loading && !data} error={error && !data ? error : null} onRetry={reload}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <Kpi label="Assistants" value={t.assistants ?? 0} sub={`${t.students ?? 0} students followed · ${t.unassigned ?? 0} without one`} icon={Users} bg="#eff6ff" fg="#1d4ed8" />
          <Kpi label="Risk zone now" value={t.atRisk ?? 0} sub={`${t.high ?? 0} high priority`} icon={AlertTriangle} />
          <Kpi label="Attendance" value={pctTxt(t.attendanceRate)} sub={`live sessions · ${periodText(data?.range)}`} icon={UserCheck} bg="#f0fdf4" fg="#15803d" />
          <Kpi label="Quiz average" value={pctTxt(t.quizAverage)} sub={`${t.homeworkMissed ?? 0} homework missed`} icon={BookOpenCheck} bg="#faf5ff" fg="#7e22ce" />
        </div>

        <section className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h3 className="font-bold text-gray-800 text-[15px]">Assistants</h3>
              <p className="text-xs text-gray-400">Averages over each assistant&apos;s students. Most students at risk first.</p>
            </div>
            <SearchBox value={q} onChange={setQ} placeholder="Search assistant…" className="w-full sm:w-56" />
          </div>
          {!list.length ? (
            <p className="py-10 text-center text-sm text-gray-400">No assistants yet — add them in Users → Assistants.</p>
          ) : (
            <RTable>
              <thead><tr>
                <Th k="name" s={s} first="asc">Assistant</Th>
                <Th k="students" get={(a) => a.summary.students} s={s}>Students</Th>
                <Th k="atRisk" get={(a) => a.summary.atRisk} s={s}>Risk zone</Th>
                <Th k="attendance" get={(a) => a.summary.attendanceRate} s={s}>Attendance</Th>
                <Th k="quiz" get={(a) => a.summary.quizAverage} s={s}>Quiz avg</Th>
                <Th k="hw" get={(a) => a.summary.homeworkMissed} s={s}>Homework missed</Th>
                <Th k="low" get={(a) => a.summary.lowBalance} s={s}>Sessions running out</Th>
              </tr></thead>
              <tbody>
                {s.sorted.map((a) => (
                  <tr key={a.id} className="a-tr cursor-pointer bg-white" onClick={() => setOpenId(a.id)} title="Each student's progress">
                    <td className="a-td">
                      <p className="font-bold text-gray-800">{a.name}</p>
                      <p className="text-[11px] text-gray-400">{a.email}{a.status !== "active" ? " · inactive" : ""}</p>
                    </td>
                    <td className="a-td font-extrabold">{a.summary.students}</td>
                    <td className="a-td">
                      {a.summary.atRisk ? (
                        <div className="flex flex-wrap gap-1">
                          {["high", "medium", "low"].filter((p) => a.summary[p]).map((p) => <span key={p} className={`a-pill ${PRIORITY[p].cls}`}>{a.summary[p]} {PRIORITY[p].label.toLowerCase()}</span>)}
                        </div>
                      ) : <span className="text-xs text-gray-400">None</span>}
                    </td>
                    <td className={`a-td font-bold ${attTone(a.summary.attendanceRate)}`}>{pctTxt(a.summary.attendanceRate)}</td>
                    <td className={`a-td font-bold ${quizTone(a.summary.quizAverage)}`}>{pctTxt(a.summary.quizAverage)}</td>
                    <td className={`a-td font-bold ${a.summary.homeworkMissed ? "text-red-600" : "text-gray-400"}`}>{a.summary.homeworkMissed}</td>
                    <td className={`a-td font-bold ${a.summary.lowBalance ? "text-amber-700" : "text-gray-400"}`}>{a.summary.lowBalance}</td>
                  </tr>
                ))}
              </tbody>
            </RTable>
          )}
        </section>
      </ReportState>

      {open && <AssistantDrawer a={open} range={data?.range} onClose={() => setOpenId(null)} />}
    </div>
  );
}
