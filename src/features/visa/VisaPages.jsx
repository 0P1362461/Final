import React, { useState } from "react";
import {
  getStudentPaymentInstructionsDownloadUrl,
  uploadDocuments,
} from "../../api";
import { Icon, initialsFor, OrganizationSupport, PortalBrand } from "../../components/common";
import { AssistantCard } from "../assistant/AssistantPages";
import {
  immigrationTypeChoices,
  newVisaProofCategory,
  maxDocumentSize,
} from "../../constants";
import {
  visaCaseStatusLabel,
  immigrationTypeLabel,
  daysUntilVisaExpiry,
  formatFileSize,
} from "../../utils";

export function VisaExpiryBanner({ profile }) {
  if (!profile) return null;
  const daysUntil = daysUntilVisaExpiry(profile.visa_expiry_date);
  if (daysUntil > 60) return null;
  const expired = daysUntil < 0;
  return (
    <div className={`visa-expiry-banner ${expired ? "visa-expiry-banner-expired" : ""}`} role="alert">
      <strong>{expired ? "Your visa has expired" : daysUntil === 0 ? "Your visa expires today" : `Your visa expires in ${daysUntil} day${daysUntil === 1 ? "" : "s"}`}</strong>
      <p>
        {expired
          ? "Please contact the immigration office or visit the office promptly to confirm renewal steps."
          : `Expiry date: ${profile.visa_expiry_date}. Prepare for renewal and contact the immigration office if you need assistance.`}
      </p>
    </div>
  );
}

function formatStudyStartDate(value) {
  const [year, month, day] = (value || "2027-09-15").split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function VisaSummary({ navigate, visaCase }) {
  return (
    <section className="visa-card">
      <div className="visa-card-top">
        <div>
          <div className="eyebrow eyebrow-light">YOUR IMMIGRATION APPLICATION</div>
          <h2>{visaCaseStatusLabel(visaCase?.status)}</h2>
          <p className="visa-description">{visaCase?.status_note || "Your immigration team will share updates here."}</p>
        </div>
        <div className="status-illustration" aria-hidden="true">
          <div className="status-ring ring-one" /><div className="status-ring ring-two" />
          <div className="passport"><span /><i /><b /></div>
          <span className="sparkle sparkle-a">✦</span><span className="sparkle sparkle-b">✧</span>
        </div>
      </div>
      <div className="visa-card-footer">
        <div className="visa-meta">
          <span>Last updated</span>
          <strong><Icon name="clock" size={14} /> {visaCase?.updated_at ? new Date(visaCase.updated_at).toLocaleDateString() : "Awaiting update"}</strong>
        </div>
        <div className="visa-meta visa-meta-ref">
          <span>Application reference</span>
          <strong>{visaCase?.application_reference || "Not assigned"}</strong>
        </div>
        <button className="visa-link" onClick={() => navigate("visa")}>View full tracker <Icon name="arrow" size={16} /></button>
      </div>
    </section>
  );
}

export function ProgressCard({ navigate, visaCase }) {
  return (
    <section className="card progress-card">
      <div className="section-heading">
        <div><h2>Application progress</h2><p>Updates from your immigration officer appear here.</p></div>
        <button className="subtle-link" onClick={() => navigate("visa")}>Full details <Icon name="arrow" size={15} /></button>
      </div>
      <div className="case-progress-status">
        <span>Current status</span><strong>{visaCaseStatusLabel(visaCase?.status)}</strong>
      </div>
      {visaCase?.status_note && <p className="case-progress-note">{visaCase.status_note}</p>}
      <div className="timeline-note"><Icon name="spark" size={16} /><span>For eCitizen submissions, your officer records updates here after completing the portal action.</span></div>
    </section>
  );
}

export function MessagesCard({ messages, navigate, openMessage }) {
  const unreadCount = messages.filter((message) => message.unread).length;
  return (
    <section className="card messages-card">
      <div className="section-heading">
        <div className="title-with-count"><h2>From your university</h2>{unreadCount > 0 && <span className="small-count">{unreadCount} new</span>}</div>
        <button className="subtle-link" onClick={() => navigate("messages")}>All messages <Icon name="arrow" size={15} /></button>
      </div>
      <div className="message-preview-list">
        {messages.slice(0, 3).map((message) => (
          <button className={`message-preview ${message.unread ? "message-unread" : ""}`} key={message.id} onClick={() => openMessage()}>
            <div className={`avatar avatar-${message.color}`}>{initialsFor(message.sender)}</div>
            <div className="message-preview-copy">
              <div className="message-sender-line"><strong>{message.sender}</strong><span>{message.date}</span></div>
              <b>{message.subject}</b>
              <p>{message.preview}</p>
            </div>
            {message.unread && <span className="unread-dot" />}
          </button>
        ))}
        {messages.length === 0 && <p className="messages-empty-preview">Your private visa conversation will appear here.</p>}
      </div>
    </section>
  );
}

export function StudentPaymentPanel({ status, payment, onUploadReceipt }) {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  if (status !== "approved") return null;

  const submitReceipt = async (event) => {
    event.preventDefault();
    if (!file) {
      setError("Choose your Equity Bank payment receipt to upload.");
      return;
    }
    if (file.size > maxDocumentSize) {
      setError("Payment receipts must be 8 MB or smaller.");
      return;
    }
    setUploading(true);
    setError("");
    setNotice("");
    const form = event.currentTarget;
    try {
      await onUploadReceipt(file);
      setFile(null);
      form.reset();
      setNotice("Your payment receipt was uploaded for the immigration officer to review.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <section className="card payment-card" aria-live="polite">
      <div className="section-heading">
        <div>
          <div className="eyebrow">APPLICATION APPROVED</div>
          <h2>Equity Bank payment</h2>
          <p>Follow the officer's instructions and upload the bank receipt here.</p>
        </div>
      </div>
      {!payment ? (
        <p className="document-empty">Loading payment instructions...</p>
      ) : !payment.instructions ? (
        <p className="payment-waiting">
          Your application is approved. The immigration officer will post the payment
          instructions here before you make a payment.
        </p>
      ) : (
        <>
          <div className="payment-guidance">
            <h3>Payment guidance</h3>
            <p>{payment.instructions.guidance}</p>
            <a className="document-download" href={getStudentPaymentInstructionsDownloadUrl()}>
              Download payment instructions ({payment.instructions.filename})
            </a>
          </div>
          {payment.receipt && (
            <div className={`payment-receipt-status ${payment.receipt_needs_reupload ? "payment-receipt-stale" : ""}`}>
              <strong>{payment.receipt_needs_reupload ? "Updated receipt needed" : "Receipt uploaded"}</strong>
              <span>{payment.receipt.filename} · {formatFileSize(payment.receipt.file_size)}</span>
              {payment.receipt_needs_reupload
                ? <p>The officer updated the payment instructions after this receipt was uploaded. Please upload a receipt for the current instructions.</p>
                : <p>Your receipt is available to the immigration officer for review.</p>}
            </div>
          )}
          {!payment.receipt && <p className="payment-waiting">No bank receipt has been uploaded yet.</p>}
          <form className="payment-receipt-form" onSubmit={submitReceipt}>
            <label htmlFor="payment-receipt-file">
              {payment.receipt ? "Upload or replace your bank receipt" : "Upload your bank receipt"}
            </label>
            <input
              id="payment-receipt-file"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
              onChange={(event) => {
                setFile(event.target.files?.[0] || null);
                setError("");
              }}
            />
            {file && <p className="document-upload-hint">{file.name} · {formatFileSize(file.size)}</p>}
            {error && <p className="signup-error" role="alert">{error}</p>}
            {notice && <p className="signup-notice" role="status">{notice}</p>}
            <button className="primary-button" type="submit" disabled={!file || uploading}>
              {uploading ? "Uploading receipt..." : "Submit receipt"} <Icon name="arrow" size={16} />
            </button>
          </form>
        </>
      )}
    </section>
  );
}

export function Overview({
  navigate,
  messages,
  openMessage,
  firstName,
  universityName,
  profileOrganization,
  profileSubtitle,
  isImmigrationOfficer,
  programStartDate,
  visaCase,
  visaProfile,
  studentPayment,
  onUploadPaymentReceipt,
}) {
  return (
    <>
      <div className="welcome-row">
        <div><div className="eyebrow">SUNDAY, NOVEMBER 22, 2026</div><h2>Good morning, {firstName} <span>✦</span></h2><p>Here’s what’s happening with your journey to {universityName}.</p></div>
        <div className="welcome-art" aria-hidden="true"><div className="welcome-sun" /><div className="welcome-hill hill-back" /><div className="welcome-hill hill-front" /><div className="welcome-star">✦</div></div>
      </div>
      <VisaExpiryBanner profile={visaProfile} />
      <StudentPaymentPanel status={visaCase?.status} payment={studentPayment} onUploadReceipt={onUploadPaymentReceipt} />
      <VisaSummary navigate={navigate} visaCase={visaCase} />
      <div className="dashboard-grid">
        <div className="dashboard-main">
          <ProgressCard navigate={navigate} visaCase={visaCase} />
          <MessagesCard messages={messages} navigate={navigate} openMessage={openMessage} />
        </div>
        <div className="dashboard-aside">
          <AssistantCard
            navigate={navigate}
            firstName={firstName}
            context={{ firstName, universityName, visaCase, visaProfile, studentPayment }}
          />
          <section className="card next-card">
            <div className="next-card-icon">
              <Icon name={isImmigrationOfficer ? "briefcase" : "graduation"} size={18} />
            </div>
            <div className="eyebrow">{isImmigrationOfficer ? "YOUR PROFESSIONAL PROFILE" : "YOUR NEXT CHAPTER"}</div>
            <h3>{profileOrganization || universityName}</h3>
            {isImmigrationOfficer
              ? <p>{profileSubtitle || "Position not set"}</p>
              : <p>{profileSubtitle || "MA International Relations"}<br />{formatStudyStartDate(programStartDate)}</p>}
            <div className="next-card-footer">
              <button className="next-card-details" type="button" onClick={() => navigate("profile")}>
                View details <Icon name="chevron" size={14} />
              </button>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

export function NewVisaProofUpload({ visaProfile, onSaveDetails, savingDetails, detailsError }) {
  const [file, setFile] = useState(null);
  const [visaStatus, setVisaStatus] = useState(visaProfile.visa_status);
  const [immigrationStatusType, setImmigrationStatusType] = useState(visaProfile.immigration_status_type);
  const [immigrationStatusOther, setImmigrationStatusOther] = useState(visaProfile.immigration_status_other);
  const [expiryDate, setExpiryDate] = useState(visaProfile.visa_expiry_date);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [detailsNotice, setDetailsNotice] = useState("");

  const submitProof = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!file) {
      setError("Choose the proof of your new visa or pass to upload.");
      return;
    }
    if (file.size > maxDocumentSize) {
      setError("Visa proof must be 8 MB or smaller.");
      return;
    }
    const form = event.currentTarget;
    setUploading(true);
    try {
      await uploadDocuments(newVisaProofCategory, [file]);
      setFile(null);
      form.reset();
      setNotice("Your visa proof was sent to the immigration officer. Update your pass type and expiry date manually below.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setUploading(false);
    }
  };

  const submitDetails = async (event) => {
    event.preventDefault();
    setDetailsNotice("");
    const saved = await onSaveDetails({
      visa_status: visaStatus,
      immigration_status_type: immigrationStatusType,
      immigration_status_other: immigrationStatusOther,
      visa_expiry_date: expiryDate,
      phone_number: visaProfile.phone_number,
      notify_email: visaProfile.notify_email,
      notify_sms: visaProfile.notify_sms,
      notify_whatsapp: visaProfile.notify_whatsapp,
    });
    if (saved) setDetailsNotice("Your new pass details and expiry reminders have been saved.");
  };

  return (
    <section className="card visa-proof-card">
      <div className="section-heading">
        <div><h2>New visa or pass details</h2><p>If your current pass has expired or your application is approved, upload proof for the officer and enter the new pass details below.</p></div>
        <div className="detail-doc-icon"><Icon name="file" /></div>
      </div>
      <form className="document-upload-form" onSubmit={submitProof}>
        <label htmlFor="new-visa-proof">Upload proof of your new visa or pass</label>
        <input
          id="new-visa-proof"
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
          onChange={(event) => {
            setFile(event.target.files?.[0] || null);
            setError("");
            setNotice("");
          }}
        />
        {file && <p className="document-upload-hint">{file.name} · {formatFileSize(file.size)}</p>}
        <p className="document-upload-hint">The expiry date is not read from this file. Enter it manually in the form below.</p>
        {error && <p className="signup-error" role="alert">{error}</p>}
        {notice && <p className="signup-notice" role="status">{notice}</p>}
        <button className="primary-button" type="submit" disabled={!file || uploading}>
          {uploading ? "Uploading proof..." : "Upload visa proof"} <Icon name="arrow" size={16} />
        </button>
      </form>
      <form className="document-upload-form visa-profile-form" onSubmit={submitDetails}>
        <label htmlFor="new-pass-type">New pass type</label>
        <select id="new-pass-type" required value={immigrationStatusType} onChange={(event) => setImmigrationStatusType(event.target.value)}>
          {immigrationTypeChoices.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
        </select>
        {immigrationStatusType === "other" && (
          <>
            <label htmlFor="new-pass-type-other">Describe the new pass type</label>
            <input id="new-pass-type-other" maxLength={120} required value={immigrationStatusOther} onChange={(event) => setImmigrationStatusOther(event.target.value)} />
          </>
        )}
        <label htmlFor="new-pass-validity">New pass validity</label>
        <select id="new-pass-validity" required value={visaStatus} onChange={(event) => setVisaStatus(event.target.value)}>
          <option value="active">Still active</option>
          <option value="expired">Expired</option>
        </select>
        <label htmlFor="new-pass-expiry-date">New pass expiry date</label>
        <input id="new-pass-expiry-date" type="date" required value={expiryDate} onChange={(event) => setExpiryDate(event.target.value)} />
        {detailsError && <p className="signup-error" role="alert">{detailsError}</p>}
        {detailsNotice && <p className="signup-notice" role="status">{detailsNotice}</p>}
        <button className="primary-button" type="submit" disabled={savingDetails}>
          {savingDetails ? "Saving new pass details..." : "Save new pass details"} <Icon name="check" size={16} />
        </button>
      </form>
    </section>
  );
}

export function VisaPage({ navigate, visaCase, visaProfile, studentPayment, onUploadPaymentReceipt, onSaveVisaProfile, savingVisaProfile, visaProfileError, onEditVisaProfile }) {
  const [updateToolsEnabled] = useState(
    () => visaCase?.status === "approved" || visaProfile?.visa_status === "expired"
  );
  const canUpdateVisaDetails = updateToolsEnabled || visaCase?.status === "approved" || visaProfile?.visa_status === "expired";
  return (
    <div className="inner-page">
      <div className="page-intro"><div className="eyebrow">IMMIGRATION UPDATES</div><h2>Your visa tracker</h2><p>Follow your Kenya immigration application and read the latest update from your immigration officer.</p></div>
      <VisaExpiryBanner profile={visaProfile} />
      {canUpdateVisaDetails && (
        <NewVisaProofUpload
          visaProfile={visaProfile}
          onSaveDetails={onSaveVisaProfile}
          savingDetails={savingVisaProfile}
          detailsError={visaProfileError}
        />
      )}
      <StudentPaymentPanel status={visaCase?.status} payment={studentPayment} onUploadReceipt={onUploadPaymentReceipt} />
      <VisaSummary navigate={navigate} visaCase={visaCase} />
      <div className="visa-detail-grid">
        <ProgressCard navigate={navigate} visaCase={visaCase} />
        <section className="card detail-card">
          <div className="section-heading"><div><h2>Application details</h2><p>Your information at a glance.</p></div><div className="detail-doc-icon"><Icon name="file" /></div></div>
          <div className="detail-rows">
            <div><span>Application type</span><strong>{immigrationTypeLabel(visaCase?.application_type, visaCase?.application_type_other)}</strong></div>
            <div><span>Current pass type</span><strong>{immigrationTypeLabel(visaProfile.immigration_status_type, visaProfile.immigration_status_other)}</strong></div>
            <div><span>Country</span><strong>Kenya</strong></div>
            <div><span>Current validity</span><strong>{visaProfile.visa_status === "expired" ? "Expired" : "Active"}</strong></div>
            <div><span>Pass expiry date</span><strong>{visaProfile.visa_expiry_date}</strong></div>
            <div><span>Current status</span><strong>{visaCaseStatusLabel(visaCase?.status)}</strong></div>
            <div><span>Reference number</span><strong>{visaCase?.application_reference || "Not assigned"}</strong></div>
          </div>
          {canUpdateVisaDetails && (
            <button className="document-download visa-profile-edit" type="button" onClick={onEditVisaProfile}>Manage visa and reminder settings</button>
          )}
          <div className="help-note"><Icon name="file" size={16} /><p>Need to send immigration paperwork? <button onClick={() => navigate("documents")}>Upload documents</button></p></div>
        </section>
      </div>
    </div>
  );
}

export function VisaProfileForm({
  systemName = "Orbit",
  logoVersion,
  support = {},
  user,
  initialProfile,
  availableChannels,
  saving,
  error,
  onSave,
  onCancel,
}) {
  const [visaStatus, setVisaStatus] = useState(initialProfile?.visa_status || "active");
  const [immigrationStatusType, setImmigrationStatusType] = useState(initialProfile?.immigration_status_type || "");
  const [immigrationStatusOther, setImmigrationStatusOther] = useState(initialProfile?.immigration_status_other || "");
  const [expiryDate, setExpiryDate] = useState(initialProfile?.visa_expiry_date || "");
  const [phoneNumber, setPhoneNumber] = useState(initialProfile?.phone_number || "");
  const [notifyEmail, setNotifyEmail] = useState(initialProfile?.notify_email ?? false);
  const [notifySms, setNotifySms] = useState(initialProfile?.notify_sms ?? false);
  const [notifyWhatsapp, setNotifyWhatsapp] = useState(initialProfile?.notify_whatsapp ?? false);

  const submit = (event) => {
    event.preventDefault();
    onSave({
      visa_status: visaStatus,
      immigration_status_type: immigrationStatusType,
      immigration_status_other: immigrationStatusOther,
      visa_expiry_date: expiryDate,
      phone_number: phoneNumber,
      notify_email: notifyEmail,
      notify_sms: notifySms,
      notify_whatsapp: notifyWhatsapp,
    });
  };

  return (
    <main className="signup-page">
      <section className="signup-card card visa-profile-card">
        <div className="brand signup-brand">
          <PortalBrand systemName={systemName} logoVersion={logoVersion} />
        </div>
        <div className="eyebrow">IMMIGRATION STATUS & EXPIRY REMINDERS</div>
        <h1>{initialProfile ? "Update visa details" : "Tell us about your visa"}</h1>
        <p className="signup-intro">
          {initialProfile
            ? "If your current pass has expired or your visa application is approved, enter the new pass details and expiry date manually. You do not need to upload proof for the date to be saved."
            : `Before continuing, ${user.name}, tell us your current pass type and whether it is active or expired.`}
        </p>
        <form className="signup-form visa-profile-form" onSubmit={submit}>
          <label htmlFor="immigration-status-type">Current immigration status type</label>
          <select id="immigration-status-type" required value={immigrationStatusType} onChange={(event) => setImmigrationStatusType(event.target.value)}>
            <option value="" disabled>Select your current status type</option>
            {immigrationTypeChoices.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
          </select>
          {immigrationStatusType === "other" && (
            <>
              <label htmlFor="immigration-status-other">Describe your current status</label>
              <input id="immigration-status-other" maxLength={120} required value={immigrationStatusOther} onChange={(event) => setImmigrationStatusOther(event.target.value)} />
            </>
          )}
          <label htmlFor="visa-validity-status">{initialProfile ? "New pass validity" : "Current pass validity"}</label>
          <select id="visa-validity-status" value={visaStatus} onChange={(event) => setVisaStatus(event.target.value)}>
            <option value="active">Still active</option>
            <option value="expired">Expired</option>
          </select>
          <label htmlFor="visa-expiry-date">{initialProfile ? "New pass expiry date" : "Pass expiry date"}</label>
          <input id="visa-expiry-date" type="date" required value={expiryDate} onChange={(event) => setExpiryDate(event.target.value)} />
          <fieldset className="visa-notification-preferences">
            <legend>How should we remind you?</legend>
            <p>In-app alerts are always on. Advance reminders are scheduled 60, 30, and 7 days before expiry. Expired passes receive an immediate alert.</p>
            <label className="visa-channel-choice">
              <input type="checkbox" checked={notifyEmail} onChange={(event) => setNotifyEmail(event.target.checked)} />
              <span>Email <small>({user.email}){availableChannels.email ? "" : " · queued until email delivery is configured"}</small></span>
            </label>
            <label className="visa-channel-choice">
              <input type="checkbox" checked={notifySms} onChange={(event) => setNotifySms(event.target.checked)} />
              <span>SMS <small>{availableChannels.sms ? "· available" : "· queued until SMS delivery is configured"}</small></span>
            </label>
            <label className="visa-channel-choice">
              <input type="checkbox" checked={notifyWhatsapp} onChange={(event) => setNotifyWhatsapp(event.target.checked)} />
              <span>WhatsApp <small>{availableChannels.whatsapp ? "· available" : "· queued until WhatsApp delivery is configured"}</small></span>
            </label>
          </fieldset>
          {(notifySms || notifyWhatsapp) && (
            <>
              <label htmlFor="visa-phone-number">Mobile number with country code</label>
              <input
                id="visa-phone-number"
                type="tel"
                autoComplete="tel"
                required
                maxLength={20}
                value={phoneNumber}
                onChange={(event) => setPhoneNumber(event.target.value)}
                placeholder="+254712345678"
              />
              <p className="visa-consent-note">By selecting SMS or WhatsApp, you agree to receive visa-expiry reminders at this number. Standard message rates may apply. You can turn these off later.</p>
            </>
          )}
          {error && <p className="signup-error" role="alert">{error}</p>}
          <button className="primary-button signup-submit" type="submit" disabled={saving}>
            {saving ? "Saving..." : initialProfile ? "Save visa details" : "Save and continue"} <Icon name="arrow" size={16} />
          </button>
        </form>
        {onCancel && <button className="signup-return" type="button" onClick={onCancel}>Cancel</button>}
        <OrganizationSupport
          className="auth-support"
          supportName={support.support_name}
          supportEmail={support.support_email}
          supportPhone={support.support_phone}
          supportUrl={support.support_url}
        />
      </section>
    </main>
  );
}
