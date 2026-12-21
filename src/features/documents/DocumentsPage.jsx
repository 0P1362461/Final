import React, { useEffect, useState } from "react";
import {
  deleteDocument,
  getDocumentDownloadUrl,
  getDocumentReview,
  getDocuments,
  getVisaCase,
  uploadDocuments,
} from "../../api";
import { Icon } from "../../components/common";
import {
  documentCategories,
  studentPassChecklist,
  maxDocumentCount,
  maxDocumentSize,
} from "../../constants";
import { formatFileSize } from "../../utils";

export function DocumentsPage({ onVisaCaseUpdate }) {
  const [documents, setDocuments] = useState([]);
  const [category, setCategory] = useState(documentCategories[0].value);
  const [review, setReview] = useState(null);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getDocuments()
      .then(setDocuments)
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
    getDocumentReview()
      .then(setReview)
      .catch((requestError) => setError(requestError.message));
    getVisaCase()
      .then(onVisaCaseUpdate)
      .catch((requestError) => setError(requestError.message));
  }, []);

  const handleUpload = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (files.length === 0) {
      setError("Choose one or more files to upload.");
      return;
    }
    if (files.length > maxDocumentCount) {
      setError(`Upload up to ${maxDocumentCount} files at a time.`);
      return;
    }
    const oversizedFile = files.find((file) => file.size > maxDocumentSize);
    if (oversizedFile) {
      setError(`${oversizedFile.name} is larger than 8 MB.`);
      return;
    }

    const form = event.currentTarget;
    setUploading(true);
    try {
      const result = await uploadDocuments(category, files);
      setDocuments((current) => [...result.documents, ...current]);
      onVisaCaseUpdate(await getVisaCase());
      setFiles([]);
      setCategory(documentCategories[0].value);
      setReview({ status: "pending", feedback: null, reviewer_name: null });
      form.reset();
      setNotice("Your files were received and are waiting for an admin review.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setUploading(false);
    }
  };

  const removeDocument = async (document) => {
    setError("");
    setNotice("");
    try {
      await deleteDocument(document.id);
      setDocuments((current) => current.filter((item) => item.id !== document.id));
      setReview(documents.length <= 1
        ? null
        : { status: "pending", feedback: null, reviewer_name: null });
      setNotice(`${document.filename} was removed.`);
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  return (
    <div className="inner-page documents-page">
      <div className="page-intro">
        <div className="eyebrow">YOUR IMMIGRATION PAPERWORK</div>
        <h2>Documents</h2>
        <p>Upload the documents for your Kenya immigration application. Requirements depend on the application type and your circumstances.</p>
      </div>
      <section className="card checklist-card">
        <div className="section-heading">
          <div><h2>Official Form 30 checklist</h2><p>Kenya Student/Research/Internship Pass requirements from eFNS.</p></div>
          <span className="small-count">{studentPassChecklist.length}</span>
        </div>
        <ul className="student-pass-checklist">
          {studentPassChecklist.map((item) => <li key={item}>{item}</li>)}
        </ul>
        <p className="document-upload-hint">
          Conditional items apply only in the stated cases. Confirm the current checklist in{" "}
          <a href="https://fns.immigration.go.ke/infopack/passes/studentpass" target="_blank" rel="noreferrer">official eFNS guidance</a>
          {" "}before applying.
        </p>
      </section>
      {review && (
        <section className={`card document-review-card review-${review.status}`} aria-live="polite">
          <div className="section-heading">
            <div><h2>Admin review</h2><p>
              {review.status === "pending"
                ? "Your latest upload is waiting for review."
                : review.status === "complete"
                  ? "The admin marked your submitted documents complete."
                  : "The admin requested additional or replacement documents."}
            </p></div>
            <span className="review-status">{review.status === "action_required" ? "Action required" : review.status === "complete" ? "Reviewed" : "Pending"}</span>
          </div>
          {review.feedback && <div className="review-feedback"><strong>Feedback from {review.reviewer_name || "the admin"}</strong><p>{review.feedback}</p></div>}
          {review.status === "action_required" && <p className="document-upload-hint">Upload the requested files above. A new upload will be sent for review.</p>}
        </section>
      )}
      <section className="card document-upload-card">
        <div className="section-heading">
          <div><h2>Upload documents</h2><p>Choose the matching checklist item. Files are private to your account.</p></div>
          <div className="detail-doc-icon"><Icon name="file" /></div>
        </div>
        <form className="document-upload-form" onSubmit={handleUpload}>
          <label htmlFor="document-category">Document type</label>
          <select id="document-category" value={category} onChange={(event) => setCategory(event.target.value)}>
            {documentCategories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          <label htmlFor="document-files">Select files</label>
          <input
            id="document-files"
            type="file"
            multiple
            accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
            onChange={(event) => setFiles(Array.from(event.target.files || []))}
          />
          <p className="document-upload-hint">PDF, PNG, or JPEG · one checklist item per upload · up to 5 files per upload · 8 MB maximum per file</p>
          {files.length > 0 && (
            <ul className="selected-files">
              {files.map((file) => <li key={`${file.name}-${file.lastModified}`}>{file.name} <span>{formatFileSize(file.size)}</span></li>)}
            </ul>
          )}
          {error && <p className="signup-error" role="alert">{error}</p>}
          {notice && <p className="signup-notice" role="status">{notice}</p>}
          <button className="primary-button document-upload-button" type="submit" disabled={uploading || files.length === 0}>
            {uploading ? "Uploading..." : "Upload files"} <Icon name="arrow" size={16} />
          </button>
        </form>
      </section>
      <section className="card document-list-card">
        <div className="section-heading">
          <div><h2>Your uploaded files</h2><p>Download or remove files from your account.</p></div>
          <span className="small-count">{documents.length}</span>
        </div>
        {loading ? (
          <p className="document-empty">Loading your documents...</p>
        ) : documents.length === 0 ? (
          <div className="document-empty"><div className="empty-inbox-icon"><Icon name="file" /></div><p>You haven’t uploaded any files yet.</p></div>
        ) : (
          <div className="document-list">
            {documents.map((document) => (
              <article className="document-item" key={document.id}>
                <div className="detail-doc-icon"><Icon name="file" /></div>
                <div className="document-item-info">
                  <strong>{document.filename}</strong>
                  <span>{document.category} · {formatFileSize(document.file_size)}</span>
                </div>
                <a className="document-download" href={getDocumentDownloadUrl(document.id)}>Download</a>
                <button className="document-delete" type="button" onClick={() => removeDocument(document)}>Remove</button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
