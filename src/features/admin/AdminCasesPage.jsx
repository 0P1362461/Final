import React, { useEffect, useState } from "react";
import {
  getAdminCases,
  getAdminCaseMessages,
  getAdminDocumentDownloadUrl,
  getAdminDocumentSubmissionReport,
  getAdminPaymentReceiptDownloadUrl,
  getMessageAttachmentDownloadUrl,
  getMessageThread,
  getMessages,
  reviewDocumentSet,
  sendMessage,
  updateAdminCase,
  uploadAdminPaymentInstructions,
} from "../../api";
import { Icon, initialsFor } from "../../components/common";
import { immigrationTypeChoices, visaCaseStatuses, maxDocumentSize } from "../../constants";
import {
  dateFieldValue,
  visaCaseStatusLabel,
  immigrationTypeLabel,
  formatFileSize,
} from "../../utils";

export function AdminCasesPage({ setMessages }) {
  const [cases, setCases] = useState([]);
  const [reportFrom, setReportFrom] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 29);
    return dateFieldValue(date);
  });
  const [reportTo, setReportTo] = useState(() => dateFieldValue(new Date()));
  const [submissionReport, setSubmissionReport] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [reportError, setReportError] = useState("");
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [caseDraft, setCaseDraft] = useState({
    status: "documents_pending",
    application_type: "",
    application_type_other: "",
    application_reference: "",
    status_note: "",
  });
  const [reviewDraft, setReviewDraft] = useState("");
  const [paymentGuidance, setPaymentGuidance] = useState("");
  const [paymentFile, setPaymentFile] = useState(null);
  const [thread, setThread] = useState([]);
  const [messageDraft, setMessageDraft] = useState("");
  const [messageAttachment, setMessageAttachment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshingCases, setRefreshingCases] = useState(false);
  const [threadLoading, setThreadLoading] = useState(false);
  const [savingCase, setSavingCase] = useState(false);
  const [savingReview, setSavingReview] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const selectedCase = cases.find((item) => item.user_id === selectedUserId);
  const loadCases = async () => {
    const result = await getAdminCases();
    setCases(result);
    setSelectedUserId((current) => current && result.some((item) => item.user_id === current)
      ? current
      : result[0]?.user_id ?? null);
    return result;
  };
  const refreshCases = async () => {
    setError("");
    setRefreshingCases(true);
    try {
      await loadCases();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setRefreshingCases(false);
    }
  };
  const loadThread = async (caseItem) => {
    const [legacyMessages, directThread] = await Promise.all([
      getAdminCaseMessages(caseItem.user_id),
      getMessageThread(caseItem.user_email),
    ]);
    setThread([
      ...legacyMessages.map((message) => ({ ...message, id: `case-${message.id}` })),
      ...directThread.messages.map((message) => ({ ...message, id: `direct-${message.id}` })),
    ].sort((first, second) => first.created_at.localeCompare(second.created_at)));
    setCases((current) => current.map((item) => (
      item.user_id === caseItem.user_id ? { ...item, unread_messages: 0 } : item
    )));
    setMessages(await getMessages());
  };

  const generateSubmissionReport = async (event) => {
    event.preventDefault();
    setReportError("");
    setSubmissionReport(null);
    setLoadingReport(true);
    try {
      setSubmissionReport(await getAdminDocumentSubmissionReport(reportFrom, reportTo));
    } catch (requestError) {
      setReportError(requestError.message);
    } finally {
      setLoadingReport(false);
    }
  };

  const downloadSubmissionReport = () => {
    if (!submissionReport) return;
    const escapeCsv = (value) => `"${String(value).replace(/"/g, '""')}"`;
    const rows = [
      ["Document submissions report"],
      ["Date range", submissionReport.date_from, submissionReport.date_to],
      ["Documents received", submissionReport.total_documents],
      ["Students submitting", submissionReport.student_count],
      [],
      ["Date", "Documents received", "Students"],
      ...submissionReport.daily.map((day) => [day.date, day.documents, day.students]),
    ];
    const csv = rows.map((row) => row.map(escapeCsv).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `document-submissions-${submissionReport.date_from}-to-${submissionReport.date_to}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  useEffect(() => {
    loadCases()
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedCase) return;
    setCaseDraft({
      status: selectedCase.status,
      application_type: selectedCase.application_type || "",
      application_type_other: selectedCase.application_type_other || "",
      application_reference: selectedCase.application_reference || "",
      status_note: selectedCase.status_note || "",
    });
    setReviewDraft(selectedCase.document_review.feedback || "");
    setPaymentGuidance(selectedCase.payment_instructions?.guidance || "");
    setPaymentFile(null);
    setMessageAttachment(null);
    setThreadLoading(true);
    loadThread(selectedCase)
      .catch((requestError) => setError(requestError.message))
      .finally(() => setThreadLoading(false));
  }, [selectedUserId]);

  const refreshSelectedCase = async () => {
    const result = await loadCases();
    const refreshed = result.find((item) => item.user_id === selectedUserId);
    if (refreshed) {
      setCaseDraft({
        status: refreshed.status,
        application_type: refreshed.application_type || "",
        application_type_other: refreshed.application_type_other || "",
        application_reference: refreshed.application_reference || "",
        status_note: refreshed.status_note || "",
      });
      setReviewDraft(refreshed.document_review.feedback || "");
      setPaymentGuidance(refreshed.payment_instructions?.guidance || "");
      setPaymentFile(null);
      await loadThread(refreshed);
    }
  };

  const saveCase = async (event) => {
    event.preventDefault();
    if (!selectedCase) return;
    setError("");
    setNotice("");
    setSavingCase(true);
    try {
      await updateAdminCase(selectedCase.user_id, caseDraft);
      await refreshSelectedCase();
      setNotice(`Visa case updated for ${selectedCase.user_name}.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSavingCase(false);
    }
  };

  const savePaymentInstructions = async (event) => {
    event.preventDefault();
    if (!selectedCase || selectedCase.status !== "approved") return;
    if (!paymentGuidance.trim()) {
      setError("Enter the payment guidance for the student.");
      return;
    }
    if (!paymentFile) {
      setError("Choose the payment instructions file to upload.");
      return;
    }
    if (paymentFile.size > maxDocumentSize) {
      setError("Payment instructions must be 8 MB or smaller.");
      return;
    }
    setError("");
    setNotice("");
    setSavingPayment(true);
    const form = event.currentTarget;
    try {
      await uploadAdminPaymentInstructions(selectedCase.user_id, paymentGuidance, paymentFile);
      await refreshSelectedCase();
      form.reset();
      setNotice(`Payment instructions posted for ${selectedCase.user_name}.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSavingPayment(false);
    }
  };

  const saveDocumentReview = async (status) => {
    if (!selectedCase) return;
    if (status === "action_required" && !reviewDraft.trim()) {
      setError("List the missing or replacement files before requesting them.");
      return;
    }
    const feedback = status === "complete"
      && selectedCase.document_review.status === "action_required"
      && reviewDraft === selectedCase.document_review.feedback
      ? ""
      : reviewDraft;
    setError("");
    setNotice("");
    setSavingReview(true);
    try {
      await reviewDocumentSet(selectedCase.user_id, status, feedback);
      await refreshSelectedCase();
      setNotice(status === "complete" ? "Documents marked complete." : "Missing documents requested.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSavingReview(false);
    }
  };

  const sendReply = async (event) => {
    event.preventDefault();
    if (!selectedCase || (!messageDraft.trim() && !messageAttachment)) return;
    setError("");
    setSendingMessage(true);
    const form = event.currentTarget;
    try {
      await sendMessage(selectedCase.user_email, messageDraft, messageAttachment);
      setMessageDraft("");
      setMessageAttachment(null);
      form.reset();
      await loadThread(selectedCase);
      await loadCases();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSendingMessage(false);
    }
  };
  const chooseMessageAttachment = (event) => {
    const file = event.target.files?.[0] || null;
    setError("");
    if (file && file.size > maxDocumentSize) {
      setError("Message attachments must be 8 MB or smaller.");
      event.target.value = "";
      setMessageAttachment(null);
      return;
    }
    setMessageAttachment(file);
  };

  return (
    <div className="inner-page admin-cases-page">
      <div className="page-intro"><div className="eyebrow">IMMIGRATION OFFICER WORKSPACE</div><h2>Visa case management</h2><p>Download student documents, record eCitizen actions, and send private case updates.</p></div>
      <p className="admin-ecitizen-link">Manual portal hand-off: <a href="https://account.ecitizen.go.ke/login" target="_blank" rel="noreferrer">Open the official eCitizen sign-in <Icon name="arrow" size={13} /></a></p>
      {error && <p className="signup-error" role="alert">{error}</p>}
      {notice && <p className="signup-notice" role="status">{notice}</p>}
      <section className="card submission-report-card">
        <div className="section-heading">
          <div><h2>Document submissions report</h2><p>Count files students uploaded during a selected date range.</p></div>
        </div>
        <form className="submission-report-form" onSubmit={generateSubmissionReport}>
          <div className="submission-report-date">
            <label htmlFor="report-date-from">From</label>
            <input id="report-date-from" type="date" required value={reportFrom} onChange={(event) => setReportFrom(event.target.value)} />
          </div>
          <div className="submission-report-date">
            <label htmlFor="report-date-to">To</label>
            <input id="report-date-to" type="date" required value={reportTo} onChange={(event) => setReportTo(event.target.value)} />
          </div>
          <button className="primary-button" type="submit" disabled={loadingReport}>
            {loadingReport ? "Generating..." : "Generate report"}
          </button>
        </form>
        {reportError && <p className="signup-error" role="alert">{reportError}</p>}
        {submissionReport && (
          <div className="submission-report-results" aria-live="polite">
            <div className="submission-report-summary">
              <div><span>Documents received</span><strong>{submissionReport.total_documents}</strong></div>
              <div><span>Students submitting</span><strong>{submissionReport.student_count}</strong></div>
              <button className="document-download" type="button" onClick={downloadSubmissionReport}>Download CSV</button>
            </div>
            {submissionReport.daily.length === 0 ? (
              <p className="document-empty">No document uploads were received in this date range.</p>
            ) : (
              <div className="submission-report-table-wrap">
                <table className="submission-report-table">
                  <thead><tr><th>Date</th><th>Documents received</th><th>Students</th></tr></thead>
                  <tbody>{submissionReport.daily.map((day) => (
                    <tr key={day.date}><td>{day.date}</td><td>{day.documents}</td><td>{day.students}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
      {loading ? <p className="document-empty">Loading visa cases...</p> : cases.length === 0 ? (
        <div className="card document-empty"><p>No student accounts are available.</p></div>
      ) : (
        <div className="admin-case-layout">
          <aside className="card admin-case-sidebar" aria-label="Student visa cases">
            <div className="inbox-list-header"><strong>Students</strong><span>{cases.length}</span></div>
            {cases.map((item) => (
              <button
                type="button"
                key={item.user_id}
                className={`admin-case-select ${item.user_id === selectedUserId ? "admin-case-selected" : ""}`}
                onClick={() => setSelectedUserId(item.user_id)}
              >
                <span className="avatar avatar-student">{initialsFor(item.user_name)}</span>
                <span className="admin-case-select-copy"><strong>{item.user_name}</strong><small>{visaCaseStatusLabel(item.status)}</small></span>
                {item.unread_messages > 0 && <span className="nav-count">{item.unread_messages}</span>}
              </button>
            ))}
          </aside>
          {selectedCase && (
            <div className="admin-case-content">
              {selectedCase.student_visa_details && (
                <section className="card admin-review-card">
                  <div className="section-heading">
                    <div><h2>Student-reported visa details</h2><p>The student-entered details for their current pass.</p></div>
                    <span className="review-status">
                      {selectedCase.student_visa_details.visa_status === "expired" ? "Expired" : "Active"}
                    </span>
                  </div>
                  <div className="detail-rows">
                    <div><span>Pass type</span><strong>{immigrationTypeLabel(selectedCase.student_visa_details.immigration_status_type, selectedCase.student_visa_details.immigration_status_other)}</strong></div>
                    <div><span>Expiry date</span><strong>{selectedCase.student_visa_details.visa_expiry_date}</strong></div>
                  </div>
                  <p className="document-upload-hint">The student’s proof of the new visa or pass is listed under Student documents.</p>
                </section>
              )}
              <section className="card admin-review-card">
                <div className="section-heading">
                  <div><h2>{selectedCase.user_name}</h2><p>{selectedCase.user_email} · {selectedCase.documents.length} uploaded file{selectedCase.documents.length === 1 ? "" : "s"}</p></div>
                  <span className={`review-status review-badge-${selectedCase.document_review.status}`}>{selectedCase.document_review.status === "action_required" ? "Files requested" : selectedCase.document_review.status === "complete" ? "Files reviewed" : "Review pending"}</span>
                </div>
                <form className="admin-case-form" onSubmit={saveCase}>
                  <label htmlFor="case-application-type">Application type</label>
                  <select id="case-application-type" required value={caseDraft.application_type} onChange={(event) => setCaseDraft((current) => ({ ...current, application_type: event.target.value }))}>
                    <option value="" disabled>Select the application type</option>
                    {immigrationTypeChoices.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                  </select>
                  {caseDraft.application_type === "other" && (
                    <>
                      <label htmlFor="case-application-type-other">Describe the application type</label>
                      <input id="case-application-type-other" maxLength={120} required value={caseDraft.application_type_other} onChange={(event) => setCaseDraft((current) => ({ ...current, application_type_other: event.target.value }))} />
                    </>
                  )}
                  <label htmlFor="case-status">Application status</label>
                  <select id="case-status" value={caseDraft.status} onChange={(event) => setCaseDraft((current) => ({ ...current, status: event.target.value }))}>
                    {visaCaseStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
                  </select>
                  <label htmlFor="case-reference">eCitizen application reference</label>
                  <input id="case-reference" maxLength={150} value={caseDraft.application_reference} onChange={(event) => setCaseDraft((current) => ({ ...current, application_reference: event.target.value }))} placeholder="Enter the reference after submission" />
                  <label htmlFor="case-note">Status update for the student</label>
                  <textarea id="case-note" maxLength={2000} value={caseDraft.status_note} onChange={(event) => setCaseDraft((current) => ({ ...current, status_note: event.target.value }))} placeholder="Add the latest update or next steps." />
                  <button className="primary-button" type="submit" disabled={savingCase}>{savingCase ? "Saving..." : "Save case update"}</button>
                </form>
              </section>

              {caseDraft.status === "approved" && selectedCase.status !== "approved" && (
                <p className="payment-approval-note">Save the approved application status first to enable the Equity Bank payment step.</p>
              )}
              {selectedCase.status === "approved" && (
                <section className="card admin-review-card payment-admin-card">
                  <div className="section-heading">
                    <div><h2>Equity Bank payment</h2><p>Post the payment guidance and file for the approved student.</p></div>
                    <span className="review-status review-badge-complete">Approved</span>
                  </div>
                  {selectedCase.payment_instructions && (
                    <div className="payment-admin-current">
                      <strong>Current instructions</strong>
                      <span>{selectedCase.payment_instructions.filename} · {formatFileSize(selectedCase.payment_instructions.file_size)}</span>
                      <small>Updated {new Date(selectedCase.payment_instructions.updated_at).toLocaleString()}</small>
                    </div>
                  )}
                  {selectedCase.payment_receipt ? (
                    <div className={`payment-receipt-status ${selectedCase.payment_receipt_needs_reupload ? "payment-receipt-stale" : ""}`}>
                      <strong>{selectedCase.payment_receipt_needs_reupload ? "Updated receipt needed" : "Student receipt received"}</strong>
                      <span>{selectedCase.payment_receipt.filename} · {formatFileSize(selectedCase.payment_receipt.file_size)}</span>
                      <small>Uploaded {new Date(selectedCase.payment_receipt.uploaded_at).toLocaleString()}</small>
                      {selectedCase.payment_receipt_needs_reupload && <p>The student should upload a receipt for the latest instructions.</p>}
                      <a className="document-download" href={getAdminPaymentReceiptDownloadUrl(selectedCase.user_id)}>Download bank receipt</a>
                    </div>
                  ) : (
                    <p className="payment-waiting">Waiting for the student to upload a bank payment receipt.</p>
                  )}
                  <form className="admin-case-form payment-instructions-form" onSubmit={savePaymentInstructions}>
                    <label htmlFor="payment-guidance">Payment guidance for the student</label>
                    <textarea
                      id="payment-guidance"
                      maxLength={4000}
                      required
                      value={paymentGuidance}
                      onChange={(event) => setPaymentGuidance(event.target.value)}
                      placeholder="Include the amount, payment reference, Equity Bank steps, and any details the student must follow."
                    />
                    <label htmlFor="payment-instructions-file">
                      {selectedCase.payment_instructions ? "Replace payment instructions file" : "Upload payment instructions file"}
                    </label>
                    <input
                      id="payment-instructions-file"
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                      required
                      onChange={(event) => setPaymentFile(event.target.files?.[0] || null)}
                    />
                    {paymentFile && <p className="document-upload-hint">{paymentFile.name} · {formatFileSize(paymentFile.size)}</p>}
                    <button className="primary-button" type="submit" disabled={savingPayment}>
                      {savingPayment ? "Posting instructions..." : selectedCase.payment_instructions ? "Update payment instructions" : "Post payment instructions"}
                    </button>
                  </form>
                </section>
              )}
              <section className="card admin-review-card">
                <div className="section-heading">
                  <div><h2>Student documents</h2><p>Review and download student files. Refresh to see the latest proof and pass details.</p></div>
                  <div className="title-with-count">
                    <button className="document-download" type="button" onClick={refreshCases} disabled={refreshingCases}>
                      {refreshingCases ? "Refreshing..." : "Refresh files"}
                    </button>
                    <span className="small-count">{selectedCase.documents.length}</span>
                  </div>
                </div>
                {selectedCase.documents.length === 0 ? <p className="document-empty">This student has not uploaded any files.</p> : (
                  <div className="admin-document-list">
                    {selectedCase.documents.map((document) => (
                      <article className="document-item" key={document.id}>
                        <div className="detail-doc-icon"><Icon name="file" /></div>
                        <div className="document-item-info">
                          <strong>{document.filename}</strong>
                          <span>{document.category} · {formatFileSize(document.file_size)}</span>
                          {document.uploaded_at && <small>Uploaded {new Date(document.uploaded_at).toLocaleString()}</small>}
                        </div>
                        <a className="document-download" href={getAdminDocumentDownloadUrl(document.id)}>Download</a>
                      </article>
                    ))}
                  </div>
                )}
                {selectedCase.documents.length > 0 && (
                  <>
                    <label className="review-feedback-label" htmlFor="case-review-feedback">Missing or replacement documents</label>
                    <textarea id="case-review-feedback" maxLength={4000} value={reviewDraft} onChange={(event) => setReviewDraft(event.target.value)} placeholder="List any missing or unreadable files." />
                    <div className="review-actions">
                      <button type="button" className="primary-button" disabled={savingReview} onClick={() => saveDocumentReview("complete")}>{savingReview ? "Saving..." : "Mark files complete"}</button>
                      <button type="button" className="document-delete" disabled={savingReview} onClick={() => saveDocumentReview("action_required")}>Request missing files</button>
                    </div>
                  </>
                )}
              </section>

              <section className="card admin-review-card">
                <div className="section-heading"><div><h2>Private conversation</h2><p>Student concerns and officer replies are visible only to this student and authorized officers.</p></div></div>
                <div className="case-chat-thread" aria-live="polite">
                  {threadLoading ? <p className="document-empty">Loading conversation...</p> : thread.length === 0 ? <p className="document-empty">No messages yet. Send the first case update below.</p> : thread.map((message) => (
                    <article className={`case-chat-message ${message.is_mine || message.sender_role === "admin" ? "case-chat-outbound" : ""}`} key={message.id}>
                      <div className="message-sender-line"><strong>{message.sender}</strong><span>{message.date}</span></div>
                      {message.body && <p>{message.body}</p>}
                      {message.attachment && (
                        <a className="message-attachment" href={getMessageAttachmentDownloadUrl(message.attachment.id)}>
                          <Icon name="file" size={14} />
                          {message.attachment.filename} · {formatFileSize(message.attachment.file_size)}
                        </a>
                      )}
                    </article>
                  ))}
                </div>
                <form className="case-chat-compose" onSubmit={sendReply}>
                  <label className="review-feedback-label" htmlFor="officer-message">Reply or send an application update</label>
                  <textarea id="officer-message" maxLength={4000} value={messageDraft} onChange={(event) => setMessageDraft(event.target.value)} placeholder="Write a private message to this student." />
                  <label className="review-feedback-label" htmlFor="officer-message-attachment">Attach a PDF, PNG, or JPEG (up to 8 MB)</label>
                  <input id="officer-message-attachment" className="private-message-file" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" onChange={chooseMessageAttachment} />
                  {messageAttachment && <small>{messageAttachment.name} · {formatFileSize(messageAttachment.size)}</small>}
                  <button className="primary-button" type="submit" disabled={sendingMessage || (!messageDraft.trim() && !messageAttachment)}>{sendingMessage ? "Sending..." : "Send update"} <Icon name="send" size={15} /></button>
                </form>
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
