// Students → Content & attendance → Reports: the student dashboard's Reports page (Subjects | EXAM | Diagnose),
// same design, with attendance admin can mark on the Subjects table.
import { useState } from "react";
import SubjectsReport from "./SubjectsReport";
import ExamReport from "./ExamReport";

const TABS = [
  { id: "subjects", label: "Subjects" },
  { id: "exams", label: "EXAM" },
  { id: "diagnostic", label: "Diagnose" },
];

export default function StudentReports({ studentId }) {
  const [tab, setTab] = useState("subjects");
  return (
    <div className="sr">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex gap-1 bg-slate-100 rounded-xl p-1" role="tablist" aria-label="Reports">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={`rp-seg ${tab === t.id ? "active" : ""}`}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {/* kept mounted so unsaved attendance marks survive switching tabs */}
      <div className={tab === "subjects" ? "" : "hidden"}><SubjectsReport studentId={studentId} /></div>
      {tab === "exams" && <ExamReport studentId={studentId} kind="exam" />}
      {tab === "diagnostic" && <ExamReport studentId={studentId} kind="diagnostic" />}
    </div>
  );
}
