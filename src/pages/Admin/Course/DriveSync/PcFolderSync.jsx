import { useEffect, useMemo, useRef, useState } from "react";
import { FolderUp, Loader2, X } from "lucide-react";
import { Card } from "@/components/admin/kit";
import { useBackgroundTasks } from "@/context/BackgroundTasks";

/* Sync from a folder on the PC: the folder (laid out like the Drive — course → Subjects / Camp → chapters → lessons)
   is uploaded into the Drive with the same layout, then the usual preview opens. Files already in the Drive under the
   same name in the same folder are skipped, so running it again only sends what's new.
   POST /api/admin/courses/drive-sync/upload/{folder, file, video, video/done} */

const NEW_COURSE = "__new__";
const JUNK = /^(desktop\.ini|thumbs\.db|\.ds_store)$/i;
const VIDEO = /\.(mp4|mov|mkv|avi|wmv|flv|webm|m4v|mpe?g)$/i;
const DOC = /\.(pdf|pptx)$/i;
const IMAGE = /\.(jpe?g|png|gif|webp)$/i;
const kindOf = (f) => (VIDEO.test(f.name) || f.type?.startsWith("video/") ? "video" : DOC.test(f.name) ? "doc" : IMAGE.test(f.name) ? "image" : null);
const mb = (b) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.max(0.1, b / 1024 ** 2).toFixed(1)} MB`);
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
// same course matching as the server ("ACT II" ↔ "ACT 2", "Pre-EST" ↔ "PRE-EST")
const ROMAN = { i: "1", ii: "2", iii: "3", iv: "4", v: "5" };
const courseKey = (s) => String(s || "").toLowerCase().replace(/[_\-.:*()&,/\\]+/g, " ").trim().split(/\s+/).map((w) => ROMAN[w] ?? w).join("");

export default function PcFolderSync({ courses, onUploaded }) {
  const input = useRef(null);
  const [files, setFiles] = useState(null); // FileList
  const [course, setCourse] = useState(""); // "" = match by name

  const picked = useMemo(() => {
    if (!files) return null;
    const all = Array.from(files).filter((f) => !JUNK.test(f.name));
    const root = (all[0]?.webkitRelativePath || "").split("/")[0] || "Folder";
    const usable = [], skipped = [];
    all.forEach((f) => {
      const k = kindOf(f);
      const parts = (f.webkitRelativePath || f.name).split("/").filter(Boolean);
      const entry = { file: f, kind: k, folder: parts.slice(0, -1), path: parts.join("/") };
      if (k) usable.push(entry); else skipped.push(entry);
    });
    const count = (k) => usable.filter((e) => e.kind === k).length;
    return { root, usable, skipped, videos: count("video"), docs: count("doc"), images: count("image"), bytes: usable.reduce((n, e) => n + e.file.size, 0) };
  }, [files]);

  const matched = picked ? courses.find((c) => courseKey(c.name) === courseKey(picked.root)) : null;
  const target = course || (matched ? matched.id : NEW_COURSE);

  // the upload runs in the background (bar at the top of every admin page); this card shows the same progress
  const bg = useBackgroundTasks();
  const run = picked ? [...(bg?.tasks || [])].reverse().find((t) => t.kind === "upload" && t.root === picked.root) : null;
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const start = async () => {
    if (!picked?.usable.length || !bg) return;
    const done = await bg.startPcUpload({ picked, target });
    // still on this page: open the preview here (otherwise the top bar offers it)
    if (done && alive.current) onUploaded(done.folder, done.target);
  };

  const busy = run?.status === "running";
  const pct = run?.totalBytes ? Math.min(100, Math.round((run.bytes / run.totalBytes) * 100)) : 0;
  const reset = () => { if (run && !busy) bg.dismiss(run.id); setFiles(null); setCourse(""); if (input.current) input.current.value = ""; };

  return (
    <Card title="Sync from a folder on your PC" sub="Choose a course folder laid out like the Drive. It's uploaded into the Drive (same folders, nothing sent twice), then the preview opens.">
      <input ref={input} type="file" webkitdirectory="" directory="" multiple className="hidden" onChange={(e) => setFiles(e.target.files?.length ? e.target.files : null)} />
      {!picked ? (
        <button type="button" onClick={() => input.current?.click()} className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 hover:border-one hover:text-one text-gray-500 p-6 text-sm font-semibold transition-colors">
          <FolderUp className="w-5 h-5" /> Choose a folder on your PC
        </button>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-bold text-gray-800 truncate">📁 {picked.root}</p>
              <p className="text-xs text-gray-500">
                {[picked.videos && plural(picked.videos, "video"), picked.docs && `${picked.docs} PDF / PowerPoint`, picked.images && plural(picked.images, "image")].filter(Boolean).join(" · ") || "No files to send"} · {mb(picked.bytes)}
                {picked.skipped.length > 0 && <span className="text-amber-700"> · {plural(picked.skipped.length, "file")} of other types left out</span>}
              </p>
            </div>
            {!busy && <button type="button" onClick={reset} className="a-act" aria-label="Choose another folder" title="Choose another folder"><X size={16} /></button>}
          </div>

          <label className="block max-w-md">
            <span className="a-lbl-f">Goes to course</span>
            <select value={course} onChange={(e) => setCourse(e.target.value)} disabled={!!busy} className="a-inp">
              <option value="">{matched ? `${matched.name} (same name)` : "+ New course (named like the folder)"}</option>
              {courses.filter((c) => c.id !== matched?.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              {matched && <option value={NEW_COURSE}>+ New course…</option>}
            </select>
          </label>

          {run && (
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-gray-600 mb-1">
                <span>{busy ? `Uploading ${Math.min(run.done + 1, run.total)} of ${run.total} — you can leave this page` : run.status === "stopped" ? `Stopped — ${run.sent} sent` : `Done — ${run.sent} sent, ${run.already} already in the Drive`}</span>
                <span>{pct}%</span>
              </div>
              <div className="h-2 rounded-full bg-gray-100 overflow-hidden"><div className="h-full bg-one transition-all" style={{ width: `${pct}%` }} /></div>
              {run.now && <p className="text-[11px] text-gray-400 mt-1 truncate">{run.now}</p>}
              {run.failed.length > 0 && (
                <details className="mt-2 text-xs text-red-700">
                  <summary className="cursor-pointer font-bold">{plural(run.failed.length, "file")} couldn&apos;t be sent</summary>
                  <ul className="mt-1 space-y-0.5">{run.failed.map((f) => <li key={f.path}>{f.path} — {f.why}</li>)}</ul>
                </details>
              )}
            </div>
          )}

          {picked.skipped.length > 0 && !run && (
            <details className="text-xs text-gray-500">
              <summary className="cursor-pointer font-semibold text-amber-700">Left out (only videos, PDF, PowerPoint .pptx and images are used)</summary>
              <ul className="mt-1 space-y-0.5">{picked.skipped.slice(0, 50).map((e) => <li key={e.path}>{e.path}</li>)}</ul>
            </details>
          )}

          <div className="flex flex-wrap gap-2">
            {busy ? (
              <button type="button" onClick={() => bg.stop(run.id)} disabled={run.stopping} className="a-btn"><Loader2 className="w-4 h-4 animate-spin" /> {run.stopping ? "Stopping…" : "Stop after this file"}</button>
            ) : (
              <button type="button" onClick={start} disabled={!picked.usable.length} className="a-btn primary">
                <FolderUp className="w-4 h-4" /> {run ? "Upload again (sends only what's missing)" : "Upload to the Drive & preview"}
              </button>
            )}
          </div>
          {!run && <p className="text-[11px] text-gray-400">It runs in the background: you can open other admin pages (progress shows at the top). Don't close the browser tab until it's done. Videos go straight to the video library; students can watch them once processed.</p>}
        </div>
      )}
    </Card>
  );
}
