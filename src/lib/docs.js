/* PDF or PowerPoint (.pptx): the system takes both everywhere a PDF is uploaded. Both are kept as they are (nothing
   installed on the server); a .pptx is drawn in the page (view only) by the student and teacher sites. */
export const DOC_ACCEPT = ".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation";
const DOC_TYPES = ["application/pdf", "application/vnd.openxmlformats-officedocument.presentationml.presentation"];
/** Is this file a PDF or a PowerPoint (.pptx)? (by its name or its type) */
export const isDocFile = (file) => !!file && (/\.(pdf|pptx)$/i.test(file.name || "") || DOC_TYPES.includes(file.type));
export const isSlidesFile = (file) => !!file && (/\.pptx$/i.test(file.name || "") || file.type === DOC_TYPES[1]);
export const DOC_LABEL = "PDF or PowerPoint (PPTX)";

/** Is this link a PowerPoint (.pptx) file? */
export const isSlidesUrl = (url) => /\.pptx(\?|#|$)/i.test(String(url || ""));
