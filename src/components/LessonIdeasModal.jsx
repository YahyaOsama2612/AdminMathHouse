import React, { useRef, useState } from "react";
import * as tus from "tus-js-client";
import { toast } from "react-hot-toast";
import api from "@/api/api";
import { DOC_ACCEPT, isDocFile } from "@/lib/docs";
import useGet from "@/hooks/useGet";
import usePost from "@/hooks/usePost";
import useDelete from "@/hooks/useDelete";
import usePatch from "@/hooks/usePatch";
import usePut from "@/hooks/usePut";
import DrivePicker from "./Drivepicker";
import { SecureVideoPlayer } from "@/Layout/SecureVideoPlayer";

/** A Drive (Bunny) video of an idea, shown like the file link: click → it plays here. Bunny links are signed and
 *  expire, so there is no fixed URL to print — the link asks the backend for a fresh one (GET /api/drive/stream/:id). */
function DriveVideoLink({ guid, deleted }) {
  const [state, setState] = useState(null); // null | { loading } | { url, title } | { error }
  // the video is no longer in the video library (deleted from Drive): nothing to play
  if (deleted) {
    return (
      <span className="text-sm text-red-600" title={`Video id: ${guid}`}>
        🎥 Video deleted from the video library — upload it again in Drive, then run Sync for this course to link it back.
      </span>
    );
  }
  const open = async () => {
    setState({ loading: true });
    try {
      const r = await api.get(`/api/drive/stream/${guid}`);
      const v = r?.data?.data?.video || r?.data?.video || {};
      if (!v.streamUrl) throw new Error("This video can't be played right now.");
      setState({ url: v.streamUrl, title: v.title || "Video" });
    } catch (e) {
      setState({ error: e?.response?.data?.message || e?.response?.data?.error?.message || e?.message || "Could not open the video" });
    }
  };
  return (
    <>
      <button type="button" onClick={open} className="text-sm text-blue-600 underline break-all text-left">
        🎥 Video: {state?.title || "Watch video"}{state?.loading ? " (loading…)" : ""}
      </button>
      {state?.error && <span className="text-xs text-red-600">{state.error}</span>}
      {state?.url && (
        <div className="fixed inset-0 z-[200] bg-black/70 flex items-center justify-center p-3 sm:p-6" onClick={() => setState((x) => ({ title: x?.title }))}>
          <div className="w-full max-w-4xl bg-gray-950 rounded-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-white">
              <p className="font-semibold truncate">🎥 {state.title}</p>
              <button type="button" onClick={() => setState((x) => ({ title: x?.title }))} className="w-8 h-8 rounded-lg hover:bg-white/10 text-white/80" aria-label="Close video">✕</button>
            </div>
            <div className="aspect-video">
              <SecureVideoPlayer streamUrl={state.url} studentIdentifier="Admin / Instructor View" autoplay />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

const LessonIdeasModal = ({ open, onClose, lessonId }) => {
  // ✅ كل الـ hooks لازم تتنادى قبل أي early return (Rules of Hooks)
  const { data, loading, refetch } = useGet(
    `/api/admin/lessons/ideas/lesson/${lessonId}`,
    { skip: !open },
  );

  const { postData, loading: adding } = usePost("/api/admin/lessons/ideas");
  const { deleteData } = useDelete();
  const { patchData } = usePatch("/api/admin/lessons/ideas/swap-order");
  const { putData, loading: updating } = usePut("/api/admin/lessons/ideas");

  const [newIdea, setNewIdea] = useState("");
  const [newFile, setNewFile] = useState("");
  const [newFileTitle, setNewFileTitle] = useState("");
  const [newVideo, setNewVideo] = useState("");
  const [newVideoGuid, setNewVideoGuid] = useState("");
  const [newVideoTitle, setNewVideoTitle] = useState("");

  const [editingId, setEditingId] = useState(null);
  const [editingValue, setEditingValue] = useState("");
  const [editingFile, setEditingFile] = useState("");
  const [editingFileTitle, setEditingFileTitle] = useState("");
  const [editingVideo, setEditingVideo] = useState("");
  const [editingVideoGuid, setEditingVideoGuid] = useState("");
  const [editingVideoTitle, setEditingVideoTitle] = useState("");

  // Which field the DrivePicker is currently filling:
  // "new-pdf" | "new-video" | "edit-pdf" | "edit-video" | null
  const [pickerTarget, setPickerTarget] = useState(null);
  // uploads from the computer still running (Add / Save wait for them)
  const [busy, setBusy] = useState({});
  const setSlotBusy = (slot) => (on) => setBusy((b) => ({ ...b, [slot]: on }));
  const uploadingNew = busy["new-pdf"] || busy["new-video"];
  const uploadingEdit = busy["edit-pdf"] || busy["edit-video"];

  // ✅ الـ early return بعد كل الـ hooks
  if (!open) return null;

  const ideas = data?.data?.ideas || [];

  const openPicker = (target) => setPickerTarget(target);
  const closePicker = () => setPickerTarget(null);

  const pickerAllowedTypes =
    pickerTarget === "new-pdf" || pickerTarget === "edit-pdf"
      ? ["pdf"]
      : pickerTarget === "new-video" || pickerTarget === "edit-video"
        ? ["video"]
        : [];

  const pickerTitle =
    pickerTarget === "new-pdf" || pickerTarget === "edit-pdf"
      ? "Select a PDF"
      : "Select a video";

  // ---------- Reset helpers ----------
  const resetNewForm = () => {
    setNewIdea("");
    setNewFile("");
    setNewFileTitle("");
    setNewVideo("");
    setNewVideoGuid("");
    setNewVideoTitle("");
  };

  const resetEditForm = () => {
    setEditingId(null);
    setEditingValue("");
    setEditingFile("");
    setEditingFileTitle("");
    setEditingVideo("");
    setEditingVideoGuid("");
    setEditingVideoTitle("");
  };

  const handleDriveSelect = (file) => {
    // فيديوهات Bunny ممكن ماترجعش sourceUrl، فنستخدم الـ bunnyGuid كـ fallback
    const videoValue = file.sourceUrl || file.bunnyGuid || "";

    switch (pickerTarget) {
      case "new-pdf":
        setNewFile(file.sourceUrl || "");
        setNewFileTitle(file.title || "");
        break;
      case "new-video":
        setNewVideo(videoValue);
        setNewVideoGuid(file.bunnyGuid || "");
        setNewVideoTitle(file.title || "");
        break;
      case "edit-pdf":
        setEditingFile(file.sourceUrl || "");
        setEditingFileTitle(file.title || "");
        break;
      case "edit-video":
        setEditingVideo(videoValue);
        setEditingVideoGuid(file.bunnyGuid || "");
        setEditingVideoTitle(file.title || "");
        break;
      default:
        break;
    }
  };

  // Add new idea
  const handleAdd = async () => {
    if (!newIdea.trim()) return;

    await postData(
      {
        idea: newIdea,
        pdf: newFile,
        // الـ backend بيقبل واحد بس: external link في video أو Drive video في bunnyGuid
        video: newVideoGuid ? null : newVideo || null,
        bunnyGuid: newVideoGuid || null,
        lessonId,
      },
      "/api/admin/lessons/ideas",
      "Idea added",
    );

    resetNewForm();
    refetch();
  };

  // Update existing idea
  const handleUpdate = async (id) => {
    if (!editingValue.trim()) return;

    await putData(
      {
        idea: editingValue,
        pdf: editingFile,
        // واحد بس منهم يتبعت، والتاني null عشان يتمسح لو كان متخزّن قبل كده
        video: editingVideoGuid ? null : editingVideo || null,
        bunnyGuid: editingVideoGuid || null,
      },
      `/api/admin/lessons/ideas/${id}`,
      "Idea updated",
    );

    resetEditForm();
    refetch();
  };

  const startEditing = (idea) => {
    setEditingId(idea.id);
    setEditingValue(idea.idea || "");
    setEditingFile(idea.pdf || "");
    setEditingFileTitle("");
    setEditingVideo(idea.video || idea.bunnyGuid || "");
    setEditingVideoGuid(idea.bunnyGuid || "");
    setEditingVideoTitle("");
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-5xl max-h-[90vh] p-6 flex flex-col">
        {/* Header */}
        <div className="flex justify-between items-center">
          <h2 className="text-2xl text-one font-bold">Lesson Ideas</h2>
          <button onClick={onClose} className="text-four text-xl">
            ✕
          </button>
        </div>

        {/* Add Idea */}
        <div className="border border-gray-200 rounded-xl p-5 bg-gray-50 space-y-4">
          <h3 className="text-lg font-semibold text-gray-800">Add New Idea</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              value={newIdea}
              onChange={(e) => setNewIdea(e.target.value)}
              placeholder="Enter new idea"
              className="flex-1 border rounded-lg px-3 py-2"
            />

            <DriveFilePicker
              label="PDF"
              kind="pdf"
              icon="📕"
              url={newFile}
              title={newFileTitle}
              onPick={() => openPicker("new-pdf")}
              onUploaded={({ url, title }) => { setNewFile(url); setNewFileTitle(title); }}
              onBusy={setSlotBusy("new-pdf")}
              onClear={() => {
                setNewFile("");
                setNewFileTitle("");
              }}
            />

            <DriveFilePicker
              label="Video"
              kind="video"
              icon="🎬"
              url={newVideo}
              title={newVideoTitle}
              onPick={() => openPicker("new-video")}
              onUploaded={({ guid, title }) => { setNewVideo(guid); setNewVideoGuid(guid); setNewVideoTitle(title); }}
              onBusy={setSlotBusy("new-video")}
              onClear={() => {
                setNewVideo("");
                setNewVideoGuid("");
                setNewVideoTitle("");
              }}
            />
          </div>
          <div className="flex justify-end">
            <button
              onClick={handleAdd}
              disabled={adding || uploadingNew}
              className="px-6 py-2 bg-one text-white rounded-lg hover:opacity-90 disabled:opacity-50"
            >
              {uploadingNew ? "Uploading…" : adding ? "Adding..." : "Add Idea"}
            </button>
          </div>
        </div>

        <div className="border-t border-gray-200 pt-5 mt-6">
          <h3 className="text-lg font-semibold text-gray-700">Current Ideas</h3>
          <p className="text-sm text-gray-500 mt-1">
            Existing ideas for this lesson.
          </p>
        </div>

        {/* Ideas List */}
        <div className="flex-1 overflow-y-auto pr-2 space-y-3 min-h-0 custom-scroll">
          {ideas.map((idea, index) => (
            <div
              key={idea.id}
              className="border rounded-xl p-4 bg-gray-50 space-y-4"
            >
              {/* Idea & file/video */}
              <div className="flex flex-col gap-4">
                {editingId === idea.id ? (
                  <div className="grid md:grid-cols-3 gap-3">
                    <input
                      value={editingValue}
                      onChange={(e) => setEditingValue(e.target.value)}
                      className="flex-1 border rounded px-2 py-1"
                      placeholder="Idea"
                    />

                    <DriveFilePicker
                      label="PDF"
                      kind="pdf"
                      icon="📕"
                      url={editingFile}
                      title={editingFileTitle}
                      onPick={() => openPicker("edit-pdf")}
                      onUploaded={({ url, title }) => { setEditingFile(url); setEditingFileTitle(title); }}
                      onBusy={setSlotBusy("edit-pdf")}
                      onClear={() => {
                        setEditingFile("");
                        setEditingFileTitle("");
                      }}
                    />

                    <DriveFilePicker
                      label="Video"
                      kind="video"
                      icon="🎬"
                      url={editingVideo}
                      title={editingVideoTitle}
                      onPick={() => openPicker("edit-video")}
                      onUploaded={({ guid, title }) => { setEditingVideo(guid); setEditingVideoGuid(guid); setEditingVideoTitle(title); }}
                      onBusy={setSlotBusy("edit-video")}
                      onClear={() => {
                        setEditingVideo("");
                        setEditingVideoGuid("");
                        setEditingVideoTitle("");
                      }}
                    />
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col gap-1">
                    <p className="font-medium">{idea.idea}</p>
                    {idea.pdf && (
                      <a
                        href={idea.pdf}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-blue-600 underline break-all"
                      >
                        📎 File: {idea.pdf}
                      </a>
                    )}
                    {idea.video && (
                      <a
                        href={idea.video}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-blue-600 underline break-all"
                      >
                        🎥 Video: {idea.video}
                      </a>
                    )}
                    {!idea.video && idea.bunnyGuid && <DriveVideoLink guid={idea.bunnyGuid} deleted={idea.videoDeleted} />}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex gap-2 mt-2 md:mt-0">
                {/* Move Up */}
                <button
                  disabled={index === 0}
                  onClick={async () => {
                    await patchData(
                      { ideaIdA: idea.id, ideaIdB: ideas[index - 1]?.id },
                      null,
                      "Idea moved up",
                    );
                    refetch();
                  }}
                >
                  ↑
                </button>

                {/* Move Down */}
                <button
                  disabled={index === ideas.length - 1}
                  onClick={async () => {
                    await patchData(
                      { ideaIdA: idea.id, ideaIdB: ideas[index + 1]?.id },
                      null,
                      "Idea moved down",
                    );
                    refetch();
                  }}
                >
                  ↓
                </button>

                {/* Edit / Save */}
                {editingId === idea.id ? (
                  <>
                    <button
                      disabled={updating || uploadingEdit}
                      onClick={() => handleUpdate(idea.id)}
                      className="text-green-600 disabled:opacity-50"
                    >
                      {uploadingEdit ? "Uploading…" : updating ? "Saving..." : "Save"}
                    </button>
                    <button onClick={resetEditForm} className="text-gray-500">
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => startEditing(idea)}
                    className="text-blue-600"
                  >
                    Edit
                  </button>
                )}

                {/* Delete */}
                <button
                  onClick={async () => {
                    if (!window.confirm(`Delete the idea "${idea.idea || idea.title || ""}"? This cannot be undone.`)) return;
                    await deleteData(`/api/admin/lessons/ideas/${idea.id}`);
                    refetch();
                  }}
                  className="text-red-600"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}

          {!ideas.length && !loading && (
            <p className="text-center text-gray-500 mt-4">No ideas yet</p>
          )}
        </div>
      </div>

      {/* Shared Drive picker, reused for new/edit + pdf/video */}
      <DrivePicker
        isOpen={pickerTarget !== null}
        onClose={closePicker}
        onSelect={handleDriveSelect}
        allowedTypes={pickerAllowedTypes}
        title={pickerTitle}
      />
    </div>
  );
};

/** A video goes straight to the video library (resumable), like the Drive page. Resolves with its id. */
function uploadVideo(file, onProgress) {
  return new Promise((resolve, reject) => {
    const title = file.name.replace(/\.[^.]+$/, "") || "Lesson video";
    api.post("/api/admin/lessons/ideas/upload/video", { title })
      .then((r) => {
        const d = r?.data?.data || {};
        const c = d.uploadCredentials;
        if (!c?.libraryId || !d.bunnyGuid) throw new Error("Could not start the upload");
        const up = new tus.Upload(file, {
          endpoint: "https://video.bunnycdn.com/tusupload",
          retryDelays: [0, 1000, 3000, 5000],
          chunkSize: 5 * 1024 * 1024,
          uploadDataDuringCreation: true,
          removeFingerprintOnSuccess: true,
          metadata: { filename: file.name, filetype: file.type, title },
          headers: {
            AuthorizationSignature: c.signature,
            AuthorizationExpire: String(c.expirationTime),
            VideoId: c.videoId,
            LibraryId: String(c.libraryId),
          },
          onError: reject,
          onProgress: (sent, total) => onProgress(total ? Math.round((sent / total) * 100) : 0),
          onSuccess: () => resolve({ guid: d.bunnyGuid, title: d.title || title }),
        });
        up.start();
      })
      .catch(reject);
  });
}

/** A PDF is sent to the server (kept in the Drive folder "Uploaded from lessons"). Resolves with its link. */
async function uploadPdf(file, onProgress) {
  const form = new FormData();
  form.append("file", file);
  form.append("title", file.name.replace(/\.(pdf|pptx)$/i, ""));
  const r = await api.post("/api/admin/lessons/ideas/upload/pdf", form, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (e) => onProgress(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
  });
  const d = r?.data?.data || {};
  if (!d.sourceUrl) throw new Error("Upload failed");
  return { url: d.sourceUrl, title: d.title || file.name };
}

const errorText = (err, fallback) =>
  err?.response?.data?.error?.message || err?.response?.data?.message || err?.message || fallback;

/**
 * PDF / video of an idea: pick it from the Drive or upload it from the computer.
 * Once something is chosen it shows its name, with ✕ to remove it.
 */
const DriveFilePicker = ({ label, kind, icon, url, title, onPick, onUploaded, onBusy, onClear }) => {
  const input = useRef(null);
  const [progress, setProgress] = useState(null); // 0–100 while uploading

  const upload = async (file) => {
    if (!file) return;
    if (kind === "pdf" && !isDocFile(file)) return toast.error("Choose a PDF or PowerPoint (PPTX) file");
    if (kind === "pdf" && file.size > 100 * 1024 * 1024) return toast.error("The file is too big (100 MB at most)");
    if (kind === "video" && !(file.type?.startsWith("video/") || /\.(mp4|mov|mkv|avi|wmv|webm|m4v|mpe?g)$/i.test(file.name))) return toast.error("Choose a video file");
    setProgress(0);
    onBusy?.(true);
    try {
      const done = kind === "video" ? await uploadVideo(file, setProgress) : await uploadPdf(file, setProgress);
      onUploaded?.(done);
      toast.success(kind === "video" ? "Video uploaded — students can watch it once it finishes processing" : /\.pptx$/i.test(file.name) ? "PowerPoint uploaded" : "PDF uploaded");
    } catch (err) {
      toast.error(errorText(err, `Could not upload the ${label.toLowerCase()}`));
    } finally {
      setProgress(null);
      onBusy?.(false);
      if (input.current) input.current.value = "";
    }
  };

  const fileInput = (
    <input ref={input} type="file" className="hidden" accept={kind === "pdf" ? DOC_ACCEPT : "video/*"}
      onChange={(e) => upload(e.target.files?.[0])} />
  );

  if (progress !== null) {
    return (
      <div className="flex-1 border rounded-lg px-3 py-2 bg-white">
        <div className="flex items-center justify-between text-xs font-semibold text-gray-600 mb-1">
          <span>{icon} Uploading {label.toLowerCase()}…</span>
          <span>{progress}%</span>
        </div>
        <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
          <div className="h-full bg-one transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>
    );
  }

  if (!url) {
    return (
      <div className="flex-1 border border-dashed rounded-lg px-3 py-2 flex items-center gap-2 min-w-0">
        <span className="text-sm text-gray-500 shrink-0">{icon} {label}:</span>
        <button type="button" onClick={onPick}
          className="text-xs font-bold px-2.5 py-1.5 rounded-md border border-gray-200 bg-white text-gray-700 hover:border-indigo-400 hover:text-indigo-600">
          From Drive
        </button>
        <button type="button" onClick={() => input.current?.click()}
          className="text-xs font-bold px-2.5 py-1.5 rounded-md border border-gray-200 bg-white text-gray-700 hover:border-indigo-400 hover:text-indigo-600">
          From PC
        </button>
        {fileInput}
      </div>
    );
  }

  return (
    <div className="flex-1 flex items-center gap-2 border rounded-lg px-3 py-2 bg-white min-w-0">
      <span className="text-lg shrink-0">{icon}</span>
      <span className="flex-1 text-sm text-left truncate text-gray-700" title={title || url}>{title || url}</span>
      <button type="button" onClick={onPick} className="text-[11px] font-bold text-gray-500 hover:text-indigo-600 shrink-0" title="Pick another from the Drive">Drive</button>
      <button type="button" onClick={() => input.current?.click()} className="text-[11px] font-bold text-gray-500 hover:text-indigo-600 shrink-0" title="Upload another from your computer">PC</button>
      <button type="button" onClick={onClear} className="text-gray-400 hover:text-red-500 shrink-0" aria-label={`Clear ${label}`}>✕</button>
      {fileInput}
    </div>
  );
};

export default LessonIdeasModal;