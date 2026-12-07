// Shared pieces of the student's Reports in admin (Subjects | EXAM | Diagnose) — ported from the student
// dashboard (student-math/src/pages/Reports/parts.jsx) so admin sees the same design. Styles: .sr in admin.css.
import { useEffect, useRef, useState } from "react";
import { isSlidesUrl } from "@/lib/docs";
import { createPortal } from "react-dom";
import { FileText, Video, X } from "lucide-react";
import { SecureVideoPlayer } from "@/Layout/SecureVideoPlayer";

/* ── Helpers ── */

export const cleanHtmlText = (text) =>
  String(text || "").replace(/<\/?[^>]+(>|$)/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

export const isUrl = (value) => typeof value === "string" && /^https?:\/\//i.test(value);
export const validDate = (value) => Boolean(value) && !Number.isNaN(new Date(value).getTime());
export const fmtShort = (value) => (validDate(value) ? new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
export const fmtLong = (value) => {
  if (!validDate(value)) return "—";
  const d = new Date(value);
  return `${d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })} · ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
};
export const optionLetter = (order) => {
  if (order === undefined || order === null || order === "") return "";
  const n = Number(order);
  return Number.isFinite(n) && n > 0 ? String.fromCharCode(64 + n) : String(order);
};
export const extractList = (response) => {
  if (Array.isArray(response?.data?.data)) return response.data.data;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response)) return response;
  return [];
};
/** Download rows (first row = header) as a CSV file (opens right in Excel, Arabic included). */
export const downloadCsv = (filename, rows) => {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const url = URL.createObjectURL(new Blob(["﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.replace(/[\\/:*?"<>|]+/g, " ");
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* ── Small UI pieces ── */

export const Kpi = ({ label, value, sub, tone = "" }) => (
  <div className="rp-kpi">
    <p className="rp-kpi-label">{label}</p>
    <p className={`rp-kpi-value ${tone}`}>{value}</p>
    <p className="rp-kpi-sub">{sub}</p>
  </div>
);

export const PageHead = ({ title, text, children }) => (
  <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
    <div>
      <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">{title}</h2>
      {text && <p className="text-sm text-gray-500">{text}</p>}
    </div>
    {children}
  </div>
);

export const TabChip = ({ active, children, ...props }) => (
  <button type="button" className={`tab-btn ${active ? "active" : ""}`} {...props}>{children}</button>
);

export const SearchBox = ({ value, onChange, placeholder, className = "" }) => (
  <div className={`relative ${className}`}>
    <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="input pr-9" />
    {value && (
      <button type="button" onClick={() => onChange("")} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1">
        <X size={14} />
      </button>
    )}
  </div>
);

export const AttendedTag = ({ attended }) =>
  attended ? <span className="att yes">✓ Lesson attended</span> : <span className="att text-slate-400">Lesson not attended</span>;

export const AnsChip = ({ value, ok, title }) => {
  const text = String(value ?? "—");
  return (
    <span className={`ans ${ok ? "ok" : "no"}`} title={title} style={text.length > 2 ? { width: "auto", minWidth: 26, padding: "0 7px", maxWidth: 220 } : undefined}>
      <span className="truncate">{text}</span>
    </span>
  );
};

export const RecCard = ({ badge, count, title, sub, extra }) => (
  <div className="rec-card">
    <div className="flex items-start justify-between gap-2">
      <span className="pl-course truncate">{badge}</span>
      {count > 0 && <span className="rec-count">{plural(count, "mistake")}</span>}
    </div>
    <div className="mt-2">
      <p className="font-bold text-slate-900 leading-snug">{title}</p>
      {sub && <p className="text-xs text-slate-500 line-clamp-1">{sub}</p>}
      {extra && <p className="mt-1">{extra}</p>}
    </div>
  </div>
);

export const RecSection = ({ title, sub, children }) => (
  <section className="rp-card mb-5">
    <div className="mb-3">
      <h3 className="font-bold text-slate-900">{title}</h3>
      <p className="text-xs text-slate-500">{sub}</p>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">{children}</div>
  </section>
);

export const ReportSkeleton = () => (
  <>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">{[1, 2, 3, 4].map((i) => <div key={i} className="skel h-24"></div>)}</div>
    <div className="rp-card"><div className="skel h-40"></div></div>
  </>
);

export const ErrorCard = ({ error, onRetry }) => (
  <section className="rp-card text-center py-10">
    <p className="font-bold text-slate-900 mb-1">Could not load this report</p>
    <p className="text-sm text-slate-500 mb-4">{String(error || "Something went wrong.")}</p>
    {onRetry && <button type="button" className="pl-btn" onClick={onRetry}>Try again</button>}
  </section>
);

export const Legend = ({ children }) => <p className="text-xs text-slate-400 mt-3">{children}</p>;

/* ── Mistakes ── */

export const mistakeAnswers = (mistake) => {
  const isGrid = Boolean(mistake.answerType) && !/mcq/i.test(mistake.answerType);
  const options = Array.isArray(mistake.options) ? mistake.options : [];
  const studentOpt = options.find((o) => o.id && o.id === mistake.studentSelectedOptionId);
  const correctOpt = isGrid ? null : options.find((o) => o.isCorrect === true) || (mistake.correctOption ? options.find((o) => o.answer && o.answer === mistake.correctOption) : null);
  const yours = isGrid ? mistake.studentGridInAnswer || "—" : (studentOpt && optionLetter(studentOpt.order)) || cleanHtmlText(mistake.studentOption) || "—";
  const correct = isGrid ? mistake.correctOption || "?" : (correctOpt && optionLetter(correctOpt.order)) || cleanHtmlText(mistake.correctOption) || "?";
  return { isGrid, options, correctOpt, yours, correct };
};

export const solutionVideo = (ans) => (ans?.video && (ans.video.streamUrl || ans.video.url) ? ans.video : isUrl(ans?.answerVideo) ? ans.answerVideo : null);
const solutionsOf = (mistake) =>
  (Array.isArray(mistake.answers) ? mistake.answers : []).filter((a) => a.answerText || a.answerImage || a.answerPdf || solutionVideo(a));

export const MistakeQuestion = ({ mistake, index }) => {
  const { isGrid, options, correctOpt } = mistakeAnswers(mistake);
  const questionText = cleanHtmlText(mistake.questionText);
  const showOptions = !isGrid && options.some((o) => cleanHtmlText(o.answer));
  return (
    <>
      {questionText && <p className="text-sm text-slate-800 mb-1">{questionText}</p>}
      {mistake.questionImage && <ResultImage src={mistake.questionImage} alt={`Question ${index}`} className="my-2" />}
      {showOptions && (
        <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {options.map((opt, i) => {
            const picked = opt.id === mistake.studentSelectedOptionId;
            const right = correctOpt && opt.id === correctOpt.id;
            return (
              <div key={opt.id || i} className={`rounded-lg border px-2.5 py-1.5 text-xs ${right ? "border-green-200 bg-green-50 font-semibold text-green-800" : picked ? "border-red-200 bg-red-50 font-semibold text-red-800" : "border-slate-200 bg-white text-slate-600"}`}>
                {optionLetter(opt.order) && <b className="me-1">{optionLetter(opt.order)}.</b>}
                {cleanHtmlText(opt.answer)}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};

export const MistakeSolution = ({ mistake, index, onOpenPdf, onOpenVideo }) => {
  const [open, setOpen] = useState(false);
  const answers = solutionsOf(mistake);
  if (!answers.length) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen((v) => !v)} className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-one hover:underline">
        {open ? "Hide solution" : "Show solution"}
      </button>
      {open && (
        <div className="mt-2 space-y-2 rounded-lg bg-slate-50 border border-slate-100 p-3">
          {answers.map((ans, i) => (
            <div key={ans.id || i} className="space-y-2">
              {ans.answerText && <p className="whitespace-pre-wrap text-xs text-slate-700">{cleanHtmlText(ans.answerText)}</p>}
              {ans.answerImage && <ResultImage src={ans.answerImage} alt={`Question ${index} solution`} maxH="max-h-[480px]" />}
              {(solutionVideo(ans) || ans.answerPdf) && (
                <div className="flex flex-wrap gap-2">
                  {solutionVideo(ans) && (
                    <button type="button" className="pl-btn" onClick={() => onOpenVideo(solutionVideo(ans), `Question ${index} — video solution`)}>
                      <Video size={14} /> Video
                    </button>
                  )}
                  {ans.answerPdf && (
                    <button type="button" className="pl-btn" onClick={() => onOpenPdf(ans.answerPdf, `Question ${index} — PDF solution`)}>
                      <FileText size={14} /> PDF
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
};

export const MistakeItem = ({ mistake, index, onOpenPdf, onOpenVideo }) => {
  const { isGrid, yours, correct } = mistakeAnswers(mistake);
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold mb-1">
        <span className="flex items-center gap-2">
          <span className="text-one">Question {index}</span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">{isGrid ? "Grid-in" : "MCQ"}</span>
        </span>
        <span className="flex items-center gap-1.5 min-w-0">
          <AnsChip value={yours} title="Student's answer" /> →
          <AnsChip value={correct} ok title={correct === "?" ? "See the solution" : "Correct answer"} />
        </span>
      </div>
      <MistakeQuestion mistake={mistake} index={index} />
      {(mistake.lesson?.name || mistake.attendedLesson !== undefined) && (
        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          {mistake.lesson?.name && <span>Topic: {mistake.lesson.name}</span>}
          {mistake.lesson && <AttendedTag attended={mistake.attendedLesson} />}
        </p>
      )}
      <MistakeSolution mistake={mistake} index={index} onOpenPdf={onOpenPdf} onOpenVideo={onOpenVideo} />
    </div>
  );
};

/* ── PDF and video viewers ── */

// Esc closes only the viewer on top (a PDF / video / image opened from a quiz window doesn't close the quiz window
// too): open viewers form a stack, and one listener — on window, before the windows' own listeners on document —
// closes the top one and stops the key there.
const escStack = [];
const onEscKey = (e) => {
  if (e.key !== "Escape" || !escStack.length) return;
  e.stopPropagation();
  e.stopImmediatePropagation();
  escStack[escStack.length - 1].current();
};
const useEscape = (active, onClose) => {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!active) return undefined;
    escStack.push(closeRef);
    if (escStack.length === 1) window.addEventListener("keydown", onEscKey, true);
    return () => {
      const i = escStack.indexOf(closeRef);
      if (i >= 0) escStack.splice(i, 1);
      if (!escStack.length) window.removeEventListener("keydown", onEscKey, true);
    };
  }, [active]);
};

const ViewerBar = ({ kind, title, onClose, extra }) => (
  <div className="pv-bar">
    <span className="pv-kind">{kind}</span>
    <p className="text-sm font-semibold text-white truncate flex-1">{title}</p>
    {extra}
    <button type="button" className="pv-tool" onClick={onClose} aria-label="Close preview">✕</button>
  </div>
);

export const toVideoEmbed = (url) => {
  if (typeof url !== "string") return null;
  let m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/);
  if (m) return `https://www.youtube.com/embed/${m[1]}?rel=0`;
  m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (m) return `https://player.vimeo.com/video/${m[1]}`;
  m = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]+)/);
  if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
  return null;
};

export const PdfModal = ({ modal, onClose }) => {
  useEscape(Boolean(modal), onClose);
  if (!modal) return null;
  const embed = toVideoEmbed(modal.url) || modal.url; // Drive links → preview page
  return createPortal(
    <div className="sr-pv" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <ViewerBar kind={isSlidesUrl(modal.url) ? "PowerPoint" : "PDF"} title={modal.title} onClose={onClose}
        extra={<a href={modal.url} target="_blank" rel="noreferrer" className="pv-tool text-xs">Open in new tab</a>} />
      {isSlidesUrl(modal.url) ? (
        // a PowerPoint (.pptx) can't be shown in this window: download it (students see it drawn in their page)
        <div className="flex-1 flex items-center justify-center bg-white" onClick={(e) => e.target === e.currentTarget && onClose()}>
          <div className="text-center p-6">
            <p className="font-bold text-gray-800 mb-1">PowerPoint file</p>
            <p className="text-sm text-gray-500 mb-4">Students and teachers see the slides inside their page.</p>
            <a href={modal.url} target="_blank" rel="noreferrer" download className="pl-btn primary">Download the PowerPoint</a>
          </div>
        </div>
      ) : (
        <iframe src={embed} title={modal.title} className="flex-1 w-full border-0 bg-white" />
      )}
    </div>,
    document.body,
  );
};

export const VideoModal = ({ modal, onClose }) => {
  useEscape(Boolean(modal), onClose);
  if (!modal) return null;
  const v = modal.url;
  const stream = v && typeof v === "object" ? v.streamUrl : null;
  const link = v && typeof v === "object" ? v.url : v;
  const embed = !stream && toVideoEmbed(link);
  return createPortal(
    <div className="sr-pv" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <ViewerBar kind="Video" title={modal.title} onClose={onClose} />
      <div className="flex-1 min-h-0 flex items-center justify-center p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <div className="w-full max-w-5xl aspect-video bg-black rounded-lg overflow-hidden">
          {stream ? (
            <SecureVideoPlayer key={stream} streamUrl={stream} studentIdentifier="Admin view" />
          ) : embed ? (
            <iframe src={embed} title={modal.title} className="w-full h-full border-0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
          ) : (
            <video controls autoPlay className="w-full h-full" src={link} />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

/** Question / solution picture: real size, capped in height, full screen on click. */
export const ResultImage = ({ src, alt = "", maxH = "max-h-[420px]", className = "" }) => {
  const [zoom, setZoom] = useState(false);
  useEscape(zoom, () => setZoom(false));
  if (!src) return null;
  return (
    <>
      <button type="button" onClick={() => setZoom(true)} title="Click to enlarge"
        className={`block w-fit max-w-full mx-auto rounded-xl border border-slate-200 bg-white p-1.5 cursor-zoom-in ${className}`}>
        <img src={src} alt={alt} className={`block h-auto w-auto max-w-full ${maxH} object-contain`} />
      </button>
      {zoom && createPortal(
        <div className="fixed inset-0 z-[200] bg-black/90 flex items-center justify-center p-3 sm:p-6 cursor-zoom-out" onClick={() => setZoom(false)}>
          <img src={src} alt={alt} className="max-w-full max-h-full object-contain rounded-lg bg-white" />
          <button type="button" className="absolute top-3 right-3 w-10 h-10 rounded-full bg-white/15 text-white text-lg" aria-label="Close">✕</button>
        </div>,
        document.body,
      )}
    </>
  );
};

