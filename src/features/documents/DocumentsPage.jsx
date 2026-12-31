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
  studentPassRequirements,
  internshipResearchPassRequirements,
  passportPhotoCategory,
  maxDocumentCount,
  maxDocumentSize,
  maxPassportPhotoSize,
} from "../../constants";
import { formatFileSize } from "../../utils";

export function DocumentsPage({ onVisaCaseUpdate }) {
  const [documents, setDocuments] = useState([]);
  const [category, setCategory] = useState(documentCategories[0].value);
  const [review, setReview] = useState(null);
  const [files, setFiles] = useState([]);
  const [photoRequirementsConfirmed, setPhotoRequirementsConfirmed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const isPassportPhotoUpload = category === passportPhotoCategory;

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
    if (isPassportPhotoUpload && !photoRequirementsConfirmed) {
      setError("Confirm the photo requirements declaration before uploading.");
      return;
    }
    if (isPassportPhotoUpload) {
      const invalidPhoto = files.find((file) => (
        !/\.jpe?g$/i.test(file.name)
        || (file.type && file.type !== "image/jpeg")
        || file.size > maxPassportPhotoSize
      ));
      if (invalidPhoto) {
        setError(`${invalidPhoto.name} must be a JPEG no larger than 293 KB.`);
        return;
      }
    }
    const oversizedFile = files.find((file) => file.size > maxDocumentSize);
    if (oversizedFile) {
      setError(`${oversizedFile.name} is larger than 8 MB.`);
      return;
    }

    const form = event.currentTarget;
    setUploading(true);
    try {
      const result = await uploadDocuments(category, files, photoRequirementsConfirmed);
      setDocuments((current) => [...result.documents, ...current]);
      onVisaCaseUpdate(await getVisaCase());
      setFiles([]);
      setCategory(documentCategories[0].value);
      setPhotoRequirementsConfirmed(false);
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
          <div><h2>Student/Internship/Research Pass application requirements</h2><p>Official Form 30 guidance for applications in Kenya.</p></div>
          <span className="small-count">{studentPassRequirements.length + internshipResearchPassRequirements.length}</span>
        </div>
        <div className="pass-purpose-grid">
          <article>
            <h3>Kenya Student Pass</h3>
            <p>A document for foreign students accepted by an approved education or training institution in Kenya to pursue their studies (section 30(1) of the Kenya Citizenship and Immigration Regulations, 2012).</p>
          </article>
          <article>
            <h3>Kenya Internship/Research Pass</h3>
            <p>A document for a person accepted by an institution in Kenya to undertake an internship or academic research. Interns and researchers may remain in Kenya for up to 12 months.</p>
          </article>
        </div>
        <section className="pass-guidance-links">
          <h3>What you need to know before you apply</h3>
          <ul>
            <li><a href="https://fns.immigration.go.ke/infopack/passes/studentpass/#sec2" target="_blank" rel="noreferrer">Application Disclaimer</a></li>
            <li><a href="https://fns.immigration.go.ke/infopack/passes/studentpass/#sec1" target="_blank" rel="noreferrer">How to Apply</a></li>
            <li><a href="https://fns.immigration.go.ke/infopack/passes/studentpass/#sec3" target="_blank" rel="noreferrer">Issues you should be aware of</a></li>
            <li><a href="https://fns.immigration.go.ke/dash/myapplications.php" target="_blank" rel="noreferrer">My Applications (reprint Form 30)</a></li>
          </ul>
        </section>
        <div className="pass-requirements-grid">
          <section>
            <h3>Kenya Student Pass Requirements</h3>
            <ul className="student-pass-checklist">
              {studentPassRequirements.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </section>
          <section>
            <h3>Kenya Internship/Research Pass Requirements</h3>
            <ul className="student-pass-checklist">
              {internshipResearchPassRequirements.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </section>
        </div>
        <section className="pass-fees">
          <h3>Fees</h3>
          <table>
            <thead><tr><th scope="col">Fee</th><th scope="col">Amount</th></tr></thead>
            <tbody>
              <tr><td>Processing fee</td><td>Nil</td></tr>
              <tr><td>Student Pass issuance fee</td><td>$100 per year</td></tr>
              <tr><td>Research Pass issuance fee</td><td>$100 per year</td></tr>
              <tr><td>Internship Pass issuance fee</td><td>$100 per year</td></tr>
            </tbody>
          </table>
          <p>Issuance fees are payable upon approval. East African Community citizens (Uganda, Tanzania, Rwanda, and Burundi) are exempt from the Student/Research/Internship Pass fee.</p>
        </section>
        <section className="pass-notes">
          <h3>Important notes</h3>
          <ul>
            <li>Make payments through the provided online module.</li>
            <li>It is an offence to receive education or training at an educational or training establishment in Kenya without a pupil's pass (section 30(7) of the Kenya Citizenship and Immigration Regulations, 2012).</li>
            <li>A Student Pass does not authorize employment, whether paid or unpaid.</li>
            <li>Additional information or documents may be required.</li>
            <li>Submit the application three months before studies commence.</li>
          </ul>
        </section>
        <p className="document-upload-hint">
          Verify that you meet the criteria and have the required documents before applying. Review the current{" "}
          <a href="https://fns.immigration.go.ke/infopack/passes/studentpass" target="_blank" rel="noreferrer">official eFNS guidance</a>
          {" "}and{" "}
          <a href="https://fns.immigration.go.ke/infopack/downloads/Student%20Pass%20Checklist%20.pdf" target="_blank" rel="noreferrer">download the Student Pass checklist</a>.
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
          <select
            id="document-category"
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setFiles([]);
              setPhotoRequirementsConfirmed(false);
              setError("");
            }}
          >
            {documentCategories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          {isPassportPhotoUpload && (
            <section className="passport-photo-policy" aria-labelledby="passport-photo-requirements">
              <h3 id="passport-photo-requirements">PHOTO REQUIREMENTS</h3>
              <ol>
                <li>DO NOT take a photograph of or scan the photo in your passport.</li>
                <li>Must be taken within the past 6 months, showing your current appearance.</li>
                <li>The photo should be 2 by 2 inches.</li>
                <li>The photo must be in colour and show your full face, front view, with a plain white or off-white background.</li>
                <li>Must be taken in normal street attire. Uniforms should NOT BE worn except for religious attire worn daily.</li>
                <li>Do not wear a hat or headgear that obscures the hair or hairline.</li>
                <li>If you normally wear prescription glasses, a hearing device, wig, or similar articles, they should be worn for your picture.</li>
                <li>Dark glasses or nonprescription glasses with tinted lenses are not acceptable unless needed for medical reasons. A medical certificate may be required.</li>
                <li>An example is shown below.</li>
              </ol>
              <a
                className="passport-photo-example"
                href="https://autom8.pesaflow.com/resources/download/passportpicture"
                target="_blank"
                rel="noreferrer"
              >
                <img
                  src="https://autom8.pesaflow.com/resources/download/passportpicture"
                  alt="Example passport photo"
                />
              </a>
              <h4>Photo Requirements Declaration</h4>
              <label className="passport-photo-declaration">
                <input
                  type="checkbox"
                  checked={photoRequirementsConfirmed}
                  required
                  onChange={(event) => setPhotoRequirementsConfirmed(event.target.checked)}
                />
                <span>I hereby confirm that I have read and understood the photo requirements above.</span>
              </label>
              <h4>UPLOADS</h4>
              <p>We only accept JPEG uploads up to 293 KB per file.</p>
            </section>
          )}
          <label htmlFor="document-files">Select files</label>
          <input
            key={category}
            id="document-files"
            type="file"
            multiple
            accept={isPassportPhotoUpload ? ".jpg,.jpeg,image/jpeg" : ".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"}
            onChange={(event) => setFiles(Array.from(event.target.files || []))}
          />
          <p className="document-upload-hint">
            {isPassportPhotoUpload
              ? "JPEG only · up to 5 photos per upload · 293 KB maximum per photo"
              : "PDF, PNG, or JPEG · one checklist item per upload · up to 5 files per upload · 8 MB maximum per file"}
          </p>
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
