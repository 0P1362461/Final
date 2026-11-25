import React, { useEffect, useRef, useState } from "react";
import {
  createAccount,
  deleteDocument,
  getAdminCases,
  getAdminCaseMessages,
  getAdminDocumentDownloadUrl,
  getAdminDocumentSubmissionReport,
  getAdminUsers,
  getAdminPaymentReceiptDownloadUrl,
  getDocumentDownloadUrl,
  getDocuments,
  getDocumentReview,
  getMessageAttachmentDownloadUrl,
  getMessageThread,
  getMessages,
  getSession,
  getStudentPayment,
  getStudentPaymentInstructionsDownloadUrl,
  getStudentVisaNotifications,
  getStudentVisaProfile,
  getVisaCase,
  markStudentVisaNotificationRead,
  reviewDocumentSet,
  saveStudentVisaProfile,
  uploadAdminPaymentInstructions,
  uploadStudentPaymentReceipt,
  getProfileAvatarUrl,
  setAdminUserAccess,
  updateProfile,
  changePassword,
  sendMessage,
  signIn,
  signOut,
  updateAdminCase,
  uploadDocuments,
} from "./api";

const icons = {
  home: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></>,
  visa: <><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 4.5v17M8 7h8M8 11h6" /></>,
  message: <><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z" /></>,
  spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z" /><path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14z" /></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
  arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  chevron: <path d="m9 18 6-6-6-6" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h8" /></>,
  send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
  close: <><path d="m18 6-12 12M6 6l12 12" /></>,
  pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
};

function Icon({ name, size = 20, className = "" }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {icons[name]}
    </svg>
  );
}

function initialsFor(name = "") {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("") || "ST";
}

function UserAvatar({ user, className = "" }) {
  return (
    <span className={`avatar avatar-student ${className}`} aria-hidden="true">
      {user.has_profile_image
        ? <img src={getProfileAvatarUrl(user.profile_image_version)} alt="" />
        : initialsFor(user.name)}
    </span>
  );
}

function firstNameFor(name = "") {
  return name.trim().split(/\s+/)[0] || "there";
}

function dateFieldValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const navItems = [
  { id: "overview", label: "Overview", icon: "home" },
  { id: "visa", label: "Visa tracker", icon: "visa" },
  { id: "documents", label: "Documents", icon: "file" },
  { id: "messages", label: "Messages", icon: "message" },
  { id: "assistant", label: "AI assistant", icon: "spark" },
  { id: "profile", label: "Profile", icon: "profile" },
];

const visaCaseStatuses = [
  { value: "documents_pending", label: "Documents being prepared" },
  { value: "ready_for_submission", label: "Ready for eCitizen submission" },
  { value: "submitted_to_ecitizen", label: "Submitted to eCitizen" },
  { value: "under_review", label: "Under review" },
  { value: "action_required", label: "Additional documents required" },
  { value: "approved", label: "Approved" },
  { value: "refused", label: "Refused" },
];

const immigrationTypeChoices = [
  { value: "student_pass", label: "Student Pass" },
  { value: "visitor_pass_extension", label: "Visitor's Pass (Extension)" },
  { value: "special_pass", label: "Special Pass" },
  { value: "work_permit", label: "Work Permit" },
  { value: "dependent_pass", label: "Dependant's Pass" },
  { value: "other", label: "Other" },
];

const quickQuestions = [
  "What’s my visa status?",
  "When should I arrive?",
  "Message my advisor",
];

function AssistantReply({ text, navigate }) {
  const lowered = text.toLowerCase();
  let answer;
  let action;
  if (lowered.includes("visa") || lowered.includes("application") || lowered.includes("status")) {
    answer = "Your student visa application is currently under review. Your application and biometrics are complete, and the immigration team is reviewing your file. I’ll take you to your tracker so you can see each step.";
    action = { label: "Open visa tracker", section: "visa" };
  } else if (lowered.includes("arrive") || lowered.includes("travel") || lowered.includes("when")) {
    answer = "Your program begins on September 15, and welcome week starts September 9. We recommend arriving a few days before welcome week so you have time to settle in. Your advisor can help with arrival questions.";
    action = { label: "Ask your advisor", section: "messages" };
  } else if (lowered.includes("message") || lowered.includes("advisor") || lowered.includes("contact")) {
    answer = "Your international student advisor is Ava Morgan. You can message Ava directly from your university inbox — I’ll open it for you.";
    action = { label: "Go to messages", section: "messages" };
  } else {
    answer = "I can help you find your visa updates, get in touch with your advisor, or answer questions about getting ready for campus. What would you like to know?";
  }
  return (
    <div className="assistant-answer">
      <p>{answer}</p>
      {action && (
        <button className="text-action" onClick={() => navigate(action.section)}>
          {action.label} <Icon name="arrow" size={15} />
        </button>
      )}
    </div>
  );
}

function Sidebar({ active, navigate, mobileOpen, closeMobile, unreadCount, user, onSignOut }) {
  const visibleNavItems = user.is_admin
    ? [
        ...navItems.filter((item) => item.id !== "visa"),
        { id: "admin", label: "Case management", icon: "file" },
        ...(user.is_system_admin
          ? [{ id: "access", label: "User access", icon: "profile" }]
          : []),
      ]
    : navItems;
  return (
    <>
      {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={closeMobile} />}
      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><span /></div>
          <span>orbit<span className="brand-period">.</span></span>
          <button className="mobile-close" aria-label="Close navigation" onClick={closeMobile}><Icon name="close" /></button>
        </div>
        <div className="workspace-label">
          {user.is_system_admin ? "ADMIN WORKSPACE" : user.is_admin ? "IMMIGRATION OFFICER WORKSPACE" : "STUDENT PORTAL"}
        </div>
        <nav className="main-nav" aria-label="Main navigation">
          {visibleNavItems.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${active === item.id ? "nav-active" : ""}`}
              onClick={() => navigate(item.id)}
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {item.id === "messages" && unreadCount > 0 && <span className="nav-count">{unreadCount}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="advisor-card">
            <div className="advisor-orbit"><Icon name="spark" size={17} /></div>
            <strong>Here for your journey</strong>
            <p>Your international student team is just a message away.</p>
            <button onClick={() => navigate("messages")}>Contact support <Icon name="arrow" size={14} /></button>
          </div>
          <div className="profile-footer">
            <button className="profile-button" onClick={() => navigate("profile")} aria-label={`Open profile settings for ${user.name}`}>
              <UserAvatar user={user} />
              <span className="profile-copy"><strong>{user.name}</strong><small>Profile &amp; settings</small></span>
            </button>
            <button className="profile-signout" onClick={onSignOut} aria-label="Sign out" title="Sign out">
              <Icon name="logout" size={17} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

function Header({ title, subtitle, onMenu, onNotify, showNotifications, user, onProfile, visaNotifications, onReadVisaNotification }) {
  const unreadVisaNotifications = visaNotifications.filter((item) => item.unread).length;
  return (
    <header className="topbar">
      <button className="mobile-menu" aria-label="Open navigation" onClick={onMenu}><Icon name="menu" /></button>
      <div className="page-heading">
        <h1>{title}</h1>
        <span className={`account-role-badge ${user.is_admin ? "account-role-officer" : "account-role-student"}`}>
          {user.is_system_admin ? "ADMIN" : user.is_admin ? "IMMIGRATION OFFICER" : "STUDENT"}
        </span>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div className="topbar-actions">
        <span className="term-pill"><span /> Fall 2027</span>
        {!user.is_admin && (
          <div className="notification-wrap">
            <button className={`icon-button ${showNotifications ? "icon-button-active" : ""}`} aria-label={unreadVisaNotifications ? `Notifications, ${unreadVisaNotifications} unread` : "Notifications"} onClick={onNotify}>
              <Icon name="bell" size={19} />{unreadVisaNotifications > 0 && <i />}
            </button>
            {showNotifications && (
              <div className="notification-popover">
                <strong>{unreadVisaNotifications ? `${unreadVisaNotifications} unread visa alert${unreadVisaNotifications === 1 ? "" : "s"}` : "Visa expiry alerts"}</strong>
                {visaNotifications.length === 0 ? (
                  <p>No visa expiry alerts yet. Reminder alerts appear here based on your expiry date.</p>
                ) : (
                  <div className="visa-notification-list">
                    {visaNotifications.map((item) => (
                      <article className={`visa-notification-item ${item.unread ? "visa-notification-unread" : ""}`} key={item.id}>
                        <p>{item.body}</p>
                        <small>{item.created_at ? new Date(item.created_at).toLocaleString() : ""}</small>
                        {item.unread && <button type="button" onClick={() => onReadVisaNotification(item.id)}>Mark as read</button>}
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        <button className="avatar-button" aria-label="Open profile settings" title="Profile settings" onClick={onProfile}>
          <UserAvatar user={user} className="top-avatar" />
        </button>
      </div>
    </header>
  );
}

function readImageAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("The selected picture could not be read."));
    };
    reader.onerror = () => reject(new Error("The selected picture could not be read."));
    reader.readAsDataURL(file);
  });
}

function ProfilePage({ user, onSaveProfile, onChangePassword }) {
  const [name, setName] = useState(user.name);
  const [university, setUniversity] = useState(user.university || "");
  const [program, setProgram] = useState(user.program || "");
  const [picture, setPicture] = useState(null);
  const [picturePreview, setPicturePreview] = useState("");
  const [removePicture, setRemovePicture] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const choosePicture = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setProfileError("");
    setProfileSuccess("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setProfileError("Choose a PNG, JPEG, or WebP image.");
      event.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setProfileError("Profile pictures must be 2 MB or smaller.");
      event.target.value = "";
      return;
    }
    try {
      const dataUrl = await readImageAsDataUrl(file);
      setPicture(dataUrl);
      setPicturePreview(dataUrl);
      setRemovePicture(false);
    } catch (error) {
      setProfileError(error.message);
    }
  };

  const submitProfile = async (event) => {
    event.preventDefault();
    setSavingProfile(true);
    setProfileError("");
    setProfileSuccess("");
    try {
      const updatedUser = await onSaveProfile({
        name,
        university,
        program,
        profile_picture: picture,
        remove_profile_picture: removePicture,
      });
      setName(updatedUser.name);
      setUniversity(updatedUser.university || "");
      setProgram(updatedUser.program || "");
      setPicture(null);
      setPicturePreview("");
      setRemovePicture(false);
      setProfileSuccess("Your profile has been updated.");
    } catch (error) {
      setProfileError(error.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const submitPassword = async (event) => {
    event.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");
    if (newPassword !== confirmPassword) {
      setPasswordError("The new passwords do not match.");
      return;
    }
    setSavingPassword(true);
    try {
      await onChangePassword({ current_password: currentPassword, new_password: newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess("Password updated. Other active sessions have been signed out.");
    } catch (error) {
      setPasswordError(error.message);
    } finally {
      setSavingPassword(false);
    }
  };

  const avatarSrc = picturePreview || (
    user.has_profile_image && !removePicture
      ? getProfileAvatarUrl(user.profile_image_version)
      : ""
  );

  return (
    <div className="profile-settings-grid">
      <section className="card profile-settings-card">
        <div className="profile-settings-heading">
          <span className="eyebrow">PERSONAL INFORMATION</span>
          <h2>Edit your profile</h2>
          <p>Update the details and picture shown on your account.</p>
        </div>
        <form className="profile-settings-form" onSubmit={submitProfile}>
          <div className="profile-picture-control">
            <span className="profile-picture-preview" aria-hidden="true">
              {avatarSrc
                ? <img src={avatarSrc} alt="" />
                : initialsFor(name)}
            </span>
            <div className="profile-picture-actions">
              <input
                id="profile-picture"
                className="profile-file-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={choosePicture}
              />
              <label className="profile-file-label" htmlFor="profile-picture">
                Choose picture
              </label>
              {(user.has_profile_image || picture) && (
                <button
                  type="button"
                  className="text-action profile-remove-picture"
                  onClick={() => {
                    setPicture(null);
                    setPicturePreview("");
                    setRemovePicture(Boolean(user.has_profile_image));
                  }}
                >
                  Remove picture
                </button>
              )}
              <small>PNG, JPEG, or WebP · up to 2 MB</small>
            </div>
          </div>
          <label htmlFor="profile-name">Full name</label>
          <input
            id="profile-name"
            autoComplete="name"
            minLength={2}
            maxLength={80}
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <label htmlFor="profile-university">University</label>
          <input
            id="profile-university"
            autoComplete="organization"
            maxLength={150}
            value={university}
            onChange={(event) => setUniversity(event.target.value)}
          />
          <label htmlFor="profile-program">
            {user.is_admin ? "Position at The university" : "Program of study"}
          </label>
          <input
            id="profile-program"
            maxLength={150}
            value={program}
            onChange={(event) => setProgram(event.target.value)}
          />
          <label htmlFor="profile-email">Email address</label>
          <input id="profile-email" type="email" value={user.email} readOnly />
          <p className="profile-form-hint">To change your email address, contact support.</p>
          {profileError && <p className="signup-error" role="alert">{profileError}</p>}
          {profileSuccess && <p className="profile-success" role="status">{profileSuccess}</p>}
          <button className="primary-button profile-submit" type="submit" disabled={savingProfile}>
            {savingProfile ? "Saving profile..." : "Save profile"} <Icon name="check" size={16} />
          </button>
        </form>
      </section>

      <section className="card profile-settings-card">
        <div className="profile-settings-heading">
          <span className="eyebrow">ACCOUNT SECURITY</span>
          <h2>Change password</h2>
          <p>Use your current password to set a new one. Your other sessions will be signed out.</p>
        </div>
        <form className="profile-settings-form" onSubmit={submitPassword}>
          <label htmlFor="current-password">Current password</label>
          <input
            id="current-password"
            type="password"
            autoComplete="current-password"
            maxLength={128}
            required
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
          />
          <label htmlFor="new-password">New password</label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            minLength={10}
            maxLength={128}
            required
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
          />
          <small className="profile-form-hint">Use 10–128 characters.</small>
          <label htmlFor="confirm-password">Confirm new password</label>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            minLength={10}
            maxLength={128}
            required
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
          {passwordError && <p className="signup-error" role="alert">{passwordError}</p>}
          {passwordSuccess && <p className="profile-success" role="status">{passwordSuccess}</p>}
          <button className="primary-button profile-submit" type="submit" disabled={savingPassword}>
            {savingPassword ? "Updating password..." : "Update password"} <Icon name="check" size={16} />
          </button>
        </form>
      </section>
    </div>
  );
}

function visaCaseStatusLabel(status) {
  return visaCaseStatuses.find((item) => item.value === status)?.label || "Documents being prepared";
}

function immigrationTypeLabel(type, other = "") {
  const label = immigrationTypeChoices.find((item) => item.value === type)?.label;
  if (!label) return "Not specified";
  return type === "other" && other ? `${label}: ${other}` : label;
}

function daysUntilVisaExpiry(expiryDate) {
  const [year, month, day] = expiryDate.split("-").map(Number);
  const [todayYear, todayMonth, todayDay] = dateFieldValue(new Date()).split("-").map(Number);
  return Math.round(
    (Date.UTC(year, month - 1, day) - Date.UTC(todayYear, todayMonth - 1, todayDay))
    / 86400000
  );
}

function VisaExpiryBanner({ profile }) {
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

function VisaSummary({ navigate, visaCase }) {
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

function ProgressCard({ navigate, visaCase }) {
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

function MessagesCard({ messages, navigate, openMessage }) {
  const unreadCount = messages.filter((message) => message.unread).length;
  return (
    <section className="card messages-card">
      <div className="section-heading">
        <div className="title-with-count"><h2>Private messages</h2>{unreadCount > 0 && <span className="small-count">{unreadCount} new</span>}</div>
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

function AssistantCard({ onAsk, navigate, compact = false, firstName }) {
  const [input, setInput] = useState("");
  const [answer, setAnswer] = useState("");
  const submit = (value = input) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setAnswer(trimmed);
    setInput("");
    if (onAsk) onAsk(trimmed);
  };
  return (
    <section className={`card assistant-card ${compact ? "assistant-compact" : ""}`}>
      <div className="assistant-card-heading">
        <div className="assistant-icon"><Icon name="spark" size={18} /></div>
        <div><h2>Ask Orbit</h2><p>Your student support assistant</p></div>
        <span className="online-indicator"><i /> Online</span>
      </div>
      {!compact && (
        <div className="assistant-greeting">
          <div className="assistant-mini-avatar"><Icon name="spark" size={14} /></div>
          <div className="assistant-bubble"><p>Hi {firstName}! I can help you find your way around. What’s on your mind?</p><span>Orbit · just now</span></div>
        </div>
      )}
      {answer && (
        <div className="assistant-response">
          <div className="user-question">{answer}</div>
          <div className="assistant-mini-avatar"><Icon name="spark" size={14} /></div>
          <AssistantReply text={answer} navigate={navigate} />
        </div>
      )}
      <div className="quick-questions">
        {quickQuestions.map((question) => <button key={question} onClick={() => submit(question)}>{question}</button>)}
      </div>
      <form className="assistant-input" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <input aria-label="Ask Orbit a question" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask me anything..." />
        <button type="submit" aria-label="Send question" disabled={!input.trim()}><Icon name="arrow" size={17} /></button>
      </form>
      <p className="assistant-disclaimer">Orbit can make mistakes. For official advice, message your advisor.</p>
    </section>
  );
}

function StudentPaymentPanel({ status, payment, onUploadReceipt }) {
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

function Overview({ navigate, messages, openMessage, firstName, user, visaCase, visaProfile, studentPayment, onUploadPaymentReceipt }) {
  const university = user.university || "University not set";
  const program = user.program || "Program not set";
  return (
    <>
      <div className="welcome-row">
        <div><div className="eyebrow">SUNDAY, NOVEMBER 22, 2026</div><h2>Good morning, {firstName} <span>✦</span></h2><p>Here’s what’s happening with your journey to {user.university || "your university"}.</p></div>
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
          <AssistantCard navigate={navigate} firstName={firstName} />
          <section className="card next-card">
            <div className="next-card-icon"><Icon name="pin" size={18} /></div>
            <div className="eyebrow">YOUR NEXT CHAPTER</div>
            <h3>{university}</h3>
            <p>{program}<br />September 15, 2027</p>
            <div className="next-card-footer"><span><span className="tiny-dot" /> Offer accepted</span><span>View details <Icon name="chevron" size={14} /></span></div>
          </section>
        </div>
      </div>
    </>
  );
}

function NewVisaProofUpload({ visaProfile, onSaveDetails, savingDetails, detailsError }) {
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

function VisaPage({ navigate, visaCase, visaProfile, studentPayment, onUploadPaymentReceipt, onSaveVisaProfile, savingVisaProfile, visaProfileError, onEditVisaProfile }) {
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

function VisaProfileForm({ user, initialProfile, availableChannels, saving, error, onSave, onCancel }) {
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
          <div className="brand-mark"><span /></div>
          <span>orbit<span className="brand-period">.</span></span>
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
      </section>
    </main>
  );
}

const documentCategories = [
  { value: "Form 30 (institution signed/stamped)", label: "Form 30 (institution signed/stamped)" },
  { value: "Institution cover letter (course and duration)", label: "Institution cover letter (course and duration)" },
  { value: "Sponsor commitment letter", label: "Sponsor commitment letter" },
  { value: "Sponsor passport copy", label: "Sponsor passport copy" },
  { value: "Proof of funds (self-sponsored)", label: "Proof of funds (self-sponsored)" },
  { value: "Parent consent letter (minor)", label: "Parent consent letter (minor)" },
  { value: "Parent passport + birth certificate (minor)", label: "Parent passport + birth certificate (minor)" },
  { value: "Applicant passport bio-data page", label: "Applicant passport bio-data page" },
  { value: "Current immigration status (if in Kenya)", label: "Current immigration status (if in Kenya)" },
  { value: "Two recent passport-size color photos", label: "Two recent passport-size color photos" },
  { value: "Certified academic certificates (new student)", label: "Certified academic certificates (new student)" },
  { value: "Certified progress report/transcripts (renewal)", label: "Certified progress report/transcripts (renewal)" },
  { value: "Previous student pass (renewal)", label: "Previous student pass (renewal)" },
  { value: "Institution registration certificate (new student)", label: "Institution registration certificate (new student)" },
  { value: "English translation of foreign-language documents", label: "English translation of foreign-language documents" },
  { value: "Refugee Affairs clearance (if applicable)", label: "Refugee Affairs clearance (if applicable)" },
  { value: "Parent Kenya residence permit (minor, non-boarder)", label: "Parent Kenya residence permit (minor, non-boarder)" },
  { value: "Police clearance certificate", label: "Police clearance certificate" },
  { value: "Official student pass checklist", label: "Official student pass checklist" },
  { value: "Other immigration form", label: "Other immigration form" },
  { value: "Other supporting document", label: "Other supporting document" },
];
const studentPassChecklist = [
  "Form 30, completed, signed and stamped by the institution's authorized person",
  "Signed institutional cover letter to the Director of Immigration Services, stating course and duration",
  "Signed sponsor commitment letter",
  "Sponsor's national passport copy",
  "Proof of funds for self-sponsored students",
  "Applicant's valid passport bio-data page",
  "Current immigration status if the applicant is already in Kenya",
  "Two recent passport-size color photos",
  "Certified academic certificates for new tertiary/university applicants",
  "Institution registration certificate for new applications",
  "Certified progress report/transcripts and previous student pass for renewals",
  "English translations for documents in other languages",
  "Police clearance certificate from country of origin, or Kenya Police if resident",
  "Refugee Affairs clearance for refugees",
  "For minors: parent consent, parent's passport, and applicant's birth certificate",
  "For minors who are not boarders: parent's Kenya residence permit",
  "Official student pass checklist copy",
];
const newVisaProofCategory = "Proof of new visa/pass (student upload)";
const maxDocumentSize = 8 * 1024 * 1024;
const maxDocumentCount = 5;

function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function DocumentsPage({ onVisaCaseUpdate }) {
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

function AdminCasesPage({ setMessages }) {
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
    setMessageDraft("");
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
          <label htmlFor="report-date-from">From</label>
          <input id="report-date-from" type="date" required value={reportFrom} onChange={(event) => setReportFrom(event.target.value)} />
          <label htmlFor="report-date-to">To</label>
          <input id="report-date-to" type="date" required value={reportTo} onChange={(event) => setReportTo(event.target.value)} />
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
                <div className="section-heading"><div><h2>Private conversation</h2><p>New messages are addressed to the student email shown below. Earlier case updates remain in the conversation history.</p></div></div>
                <div className="case-chat-thread" aria-live="polite">
                  {threadLoading ? <p className="document-empty">Loading conversation...</p> : thread.length === 0 ? <p className="document-empty">No messages yet. Send the first case update below.</p> : thread.map((message) => (
                    <article className={`case-chat-message ${message.sender_role === "admin" ? "case-chat-outbound" : ""}`} key={message.id}>
                      <div className="message-sender-line"><strong>{message.sender}</strong><span>{message.date}</span></div>
                      {message.body && <p>{message.body}</p>}
                      {message.attachment && (
                        <a
                          className="message-attachment"
                          href={getMessageAttachmentDownloadUrl(message.attachment.id)}
                        >
                          <Icon name="file" size={14} />
                          {message.attachment.filename} · {formatFileSize(message.attachment.file_size)}
                        </a>
                      )}
                    </article>
                  ))}
                </div>
                <form className="case-chat-compose" onSubmit={sendReply}>
                  <label className="review-feedback-label" htmlFor="officer-message-recipient">To</label>
                  <input id="officer-message-recipient" className="case-chat-recipient" type="email" value={selectedCase.user_email} readOnly />
                  <label className="review-feedback-label" htmlFor="officer-message">Message {selectedCase.user_name}</label>
                  <textarea id="officer-message" maxLength={4000} value={messageDraft} onChange={(event) => setMessageDraft(event.target.value)} placeholder="Write a private message to this student." />
                  <label className="review-feedback-label" htmlFor="officer-message-attachment">Attach a PDF, PNG, or JPEG (up to 8 MB)</label>
                  <input id="officer-message-attachment" className="private-message-file" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" onChange={chooseMessageAttachment} />
                  {messageAttachment && <small>{messageAttachment.name} · {formatFileSize(messageAttachment.size)}</small>}
                  <button className="primary-button" type="submit" disabled={sendingMessage || (!messageDraft.trim() && !messageAttachment)}>{sendingMessage ? "Sending..." : "Send message"} <Icon name="send" size={15} /></button>
                </form>
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AdminUserAccessPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getAdminUsers()
      .then(setUsers)
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, []);

  const decideAccess = async (user, accessStatus) => {
    setError("");
    setNotice("");
    setBusyUserId(user.id);
    try {
      await setAdminUserAccess(user.id, accessStatus);
      setUsers((currentUsers) => currentUsers.map((currentUser) => (
        currentUser.id === user.id
          ? { ...currentUser, access_status: accessStatus }
          : currentUser
      )));
      setNotice(
        `${user.name} (${user.email}) access ${accessStatus === "approved" ? "allowed" : "denied"}.`,
      );
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="inner-page">
      <div className="page-intro">
        <div className="eyebrow">ADMIN</div>
        <h2>User access</h2>
        <p>Approve officer requests or allow and deny account access.</p>
      </div>
      {error && <p className="signup-error" role="alert">{error}</p>}
      {notice && <p className="signup-notice" role="status">{notice}</p>}
      <section className="card admin-user-access-card" aria-label="User access list">
        {loading ? (
          <p className="document-empty">Loading users...</p>
        ) : users.length === 0 ? (
          <p className="document-empty">No users found.</p>
        ) : (
          <ul className="admin-user-access-list">
            {users.map((listedUser) => (
              <li key={listedUser.id}>
                <div>
                  <strong>{listedUser.name}</strong>
                  <span>{listedUser.email}</span>
                  <small>{listedUser.role === "admin" ? "Admin" : listedUser.role === "officer" ? "Immigration officer" : "Student"}</small>
                </div>
                <div className="admin-user-access-actions">
                  {listedUser.role === "admin" ? (
                    <span className="review-status review-badge-complete">Admin</span>
                  ) : (
                    <>
                      <span className={`review-status ${listedUser.access_status === "approved" ? "review-badge-complete" : listedUser.access_status === "pending" ? "review-badge-pending" : "review-badge-action_required"}`}>
                        {listedUser.access_status === "approved" ? "Allowed" : listedUser.access_status === "pending" ? "Pending" : "Denied"}
                      </span>
                      {listedUser.access_status !== "approved" && (
                        <button
                          className="primary-button admin-access-allow"
                          type="button"
                          disabled={busyUserId === listedUser.id}
                          onClick={() => decideAccess(listedUser, "approved")}
                        >
                          Allow
                        </button>
                      )}
                      {listedUser.access_status !== "denied" && (
                        <button
                          className="document-delete admin-access-deny"
                          type="button"
                          disabled={busyUserId === listedUser.id}
                          onClick={() => decideAccess(listedUser, "denied")}
                        >
                          Deny
                        </button>
                      )}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function MessagesPage({ messages, setMessages, user }) {
  const attachmentInputRef = useRef(null);
  const [recipientDraft, setRecipientDraft] = useState("");
  const [contact, setContact] = useState(null);
  const [thread, setThread] = useState([]);
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const activeConversationId = contact?.role === "team"
    ? "case-history"
    : contact ? `direct-${contact.id}` : null;

  const openConversation = async (recipientEmail) => {
    const isSameConversation = recipientEmail === "case"
      ? contact?.role === "team"
      : contact?.email === recipientEmail.trim().toLowerCase();
    if (!isSameConversation) {
      setContact(null);
      setThread([]);
      setDraft("");
      setAttachment(null);
      if (attachmentInputRef.current) attachmentInputRef.current.value = "";
    }
    setError("");
    setLoadingThread(true);
    try {
      const result = await getMessageThread(recipientEmail);
      setContact(result.contact);
      setThread(result.messages);
      setRecipientDraft(result.contact.email || "");
      setMessages(await getMessages());
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoadingThread(false);
    }
  };

  const openByEmail = (event) => {
    event.preventDefault();
    if (!recipientDraft.trim()) return;
    openConversation(recipientDraft.trim());
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!contact?.email || (!draft.trim() && !attachment)) return;
    setError("");
    setSending(true);
    const form = event.currentTarget;
    try {
      await sendMessage(contact.email, draft, attachment);
    } catch (requestError) {
      setError(requestError.message);
      setSending(false);
      return;
    }
    setDraft("");
    setAttachment(null);
    form.reset();
    try {
      const result = await getMessageThread(contact.email);
      setThread(result.messages);
      setMessages(await getMessages());
    } catch (requestError) {
      setError(`Message sent, but the conversation could not be refreshed: ${requestError.message}`);
    } finally {
      setSending(false);
    }
  };

  const chooseAttachment = (event) => {
    const file = event.target.files?.[0] || null;
    setError("");
    if (file && file.size > maxDocumentSize) {
      setError("Message attachments must be 8 MB or smaller.");
      event.target.value = "";
      setAttachment(null);
      return;
    }
    setAttachment(file);
  };

  return (
    <div className="inner-page">
      <div className="page-intro"><div className="eyebrow">PRIVATE, EMAIL-ADDRESSED CONVERSATIONS</div><h2>Messages</h2><p>{user.is_admin ? "Enter a registered student or immigration officer email." : "Enter an immigration officer’s registered email."} Only you and the recipient can view a private conversation.</p></div>
      <form className="private-message-recipient" onSubmit={openByEmail}>
        <label htmlFor="message-recipient-email">Recipient email</label>
        <input
          id="message-recipient-email"
          type="email"
          autoComplete="email"
          maxLength={150}
          required
          disabled={loadingThread || sending}
          value={recipientDraft}
          onChange={(event) => {
            const nextEmail = event.target.value;
            setRecipientDraft(nextEmail);
            if (contact?.email && nextEmail.trim().toLowerCase() !== contact.email.toLowerCase()) {
              setContact(null);
              setThread([]);
              setDraft("");
              setAttachment(null);
              if (attachmentInputRef.current) attachmentInputRef.current.value = "";
            }
          }}
          placeholder="name@example.com"
        />
        <button className="primary-button" type="submit" disabled={loadingThread || sending}>
          {loadingThread ? "Opening..." : "Open conversation"}
        </button>
      </form>
      {error && <p className="signup-error" role="alert">{error}</p>}
      <section className="card inbox-layout">
        <aside className="inbox-list" aria-label="Private conversations">
          <div className="inbox-list-header"><strong>Conversations</strong><span>{messages.length}</span></div>
          {messages.map((conversation) => (
            <button
              type="button"
              className={`inbox-message ${conversation.unread ? "inbox-unread" : ""} ${conversation.id === activeConversationId ? "inbox-selected" : ""}`}
              key={conversation.id}
              disabled={loadingThread || sending}
              onClick={() => openConversation(conversation.kind === "case" ? "case" : conversation.peer_email)}
            >
              <span className={`avatar avatar-${conversation.color}`}>{initialsFor(conversation.peer_name)}</span>
              <div>
                <span className="message-sender-line"><strong>{conversation.peer_name}</strong><span>{conversation.date}</span></span>
                <b>{conversation.peer_email || "Previous case conversation"}</b>
                <p>{conversation.preview}</p>
              </div>
              {conversation.unread && <span className="unread-dot" />}
            </button>
          ))}
          {messages.length === 0 && <p className="document-empty">No conversations yet.</p>}
        </aside>
        <div className="inbox-conversation">
          {contact ? (
            <>
              <header className="conversation-header">
                <span className={`avatar avatar-${contact.role === "admin" ? "lavender" : "peach"}`}>
                  {initialsFor(contact.name)}
                </span>
                <div><strong>{contact.name}</strong><span>{contact.email || "Previous case history"}</span></div>
                <span className="conversation-topic">
                  {contact.role === "team" ? "Historical case thread" : "Private"}
                </span>
              </header>
              <div className="conversation-body case-chat-thread" aria-live="polite">
                {loadingThread ? <p className="document-empty">Loading conversation...</p> : thread.length === 0 ? (
                  <p className="document-empty">No messages yet. Start the conversation below.</p>
                ) : thread.map((message) => (
                  <article className={`case-chat-message ${message.is_mine ? "case-chat-outbound" : ""}`} key={message.id}>
                    <div className="message-sender-line"><strong>{message.is_mine ? user.name : message.sender}</strong><span>{message.date}</span></div>
                    {message.body && <p>{message.body}</p>}
                    {message.attachment && (
                      <a
                        className="message-attachment"
                        href={getMessageAttachmentDownloadUrl(message.attachment.id)}
                      >
                        <Icon name="file" size={14} />
                        {message.attachment.filename} · {formatFileSize(message.attachment.file_size)}
                      </a>
                    )}
                  </article>
                ))}
              </div>
              {contact.role === "team" ? (
                <p className="document-upload-hint private-message-history-note">
                  This earlier case conversation is kept as history. Start a new private conversation by entering the recipient’s email above.
                </p>
              ) : (
                <form className="case-chat-compose private-message-compose" onSubmit={submit}>
                  <label className="review-feedback-label" htmlFor="private-message-body">Message {contact.name}</label>
                  <textarea id="private-message-body" maxLength={4000} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write a private message..." />
                  <label className="review-feedback-label" htmlFor="private-message-attachment">Attach a PDF, PNG, or JPEG (up to 8 MB)</label>
                  <input
                    id="private-message-attachment"
                    ref={attachmentInputRef}
                    className="private-message-file"
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                    onChange={chooseAttachment}
                  />
                  {attachment && (
                    <small>
                      {attachment.name} · {formatFileSize(attachment.size)}{" "}
                      <button
                        type="button"
                        className="text-action"
                        onClick={() => {
                          setAttachment(null);
                          if (attachmentInputRef.current) attachmentInputRef.current.value = "";
                        }}
                      >
                        Remove
                      </button>
                    </small>
                  )}
                  <button className="primary-button" type="submit" disabled={sending || (!draft.trim() && !attachment)}>
                    {sending ? "Sending..." : "Send message"} <Icon name="send" size={15} />
                  </button>
                </form>
              )}
            </>
          ) : (
            <div className="new-message-state">
              <div className="empty-inbox-icon"><Icon name="message" size={20} /></div>
              <h3>Choose a conversation</h3>
              <p>Enter a recipient’s registered email above, or select an existing conversation to view its saved history.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function AssistantPage({ navigate, firstName }) {
  return (
    <div className="inner-page assistant-page">
      <div className="page-intro"><div className="eyebrow">A LITTLE HELP, RIGHT WHEN YOU NEED IT</div><h2>Meet Orbit</h2><p>Your guide to visa updates, university support, and finding your way around.</p></div>
      <div className="assistant-page-content">
        <div className="assistant-welcome-panel"><div className="assistant-big-icon"><Icon name="spark" size={27} /></div><h3>Hi {firstName}, where can I help?</h3><p>Ask me a question or choose a suggestion below. I can point you to the right place in your portal.</p><div className="assistant-capabilities"><span><Icon name="check" size={14} /> Visa application updates</span><span><Icon name="check" size={14} /> Connecting with your advisor</span><span><Icon name="check" size={14} /> Finding your way around</span></div></div>
        <AssistantCard navigate={navigate} compact firstName={firstName} />
      </div>
      <div className="assistant-note"><Icon name="clock" size={17} /><span>For official immigration advice, please contact your university advisor. Orbit is here to help you navigate, not replace expert guidance.</span></div>
    </div>
  );
}

function SignupPage({ onSignIn, onSuccess }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [accountType, setAccountType] = useState("student");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (password !== confirmation) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const account = await createAccount({ name, email, password, accountType });
      onSuccess(account);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="signup-page">
      <section className="signup-card card">
        <div className="brand signup-brand">
          <div className="brand-mark"><span /></div>
          <span>orbit<span className="brand-period">.</span></span>
        </div>
        <div className="eyebrow">{accountType === "officer" ? "IMMIGRATION OFFICER ACCESS" : "YOUR STUDENT JOURNEY STARTS HERE"}</div>
        <h1>Create your account</h1>
        <p className="signup-intro">
          {accountType === "officer"
            ? "Request immigration officer access. An Admin must approve your request before you can sign in."
            : "Sign up to keep your university updates and support in one place."}
        </p>
        <form className="signup-form" onSubmit={submit}>
          <fieldset className="signin-role-options">
            <legend>Account type</legend>
            <div className="signin-role-grid">
              <label className={`signin-role-choice ${accountType === "student" ? "signin-role-selected" : ""}`}>
                <input
                  type="radio"
                  name="signup-account-type"
                  value="student"
                  checked={accountType === "student"}
                  onChange={() => setAccountType("student")}
                />
                <span><strong>Student</strong><small>Student portal</small></span>
              </label>
              <label className={`signin-role-choice ${accountType === "officer" ? "signin-role-selected" : ""}`}>
                <input
                  type="radio"
                  name="signup-account-type"
                  value="officer"
                  checked={accountType === "officer"}
                  onChange={() => setAccountType("officer")}
                />
                <span><strong>Immigration officer</strong><small>Case management</small></span>
              </label>
            </div>
            {accountType === "officer" && (
              <p className="signin-role-hint">Your request will appear in the Admin user list for approval.</p>
            )}
          </fieldset>
          <label htmlFor="signup-name">Full name</label>
          <input id="signup-name" name="name" autoComplete="name" required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
          <label htmlFor="signup-email">Email address</label>
          <input id="signup-email" name="email" type="email" autoComplete="email" required maxLength={150} value={email} onChange={(event) => setEmail(event.target.value)} />
          <label htmlFor="signup-password">Password</label>
          <input id="signup-password" name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
          <span className="signup-hint">Use at least 10 characters.</span>
          <label htmlFor="signup-confirm">Confirm password</label>
          <input id="signup-confirm" name="confirm-password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
          {error && <p className="signup-error" role="alert">{error}</p>}
          <button className="primary-button signup-submit" type="submit" disabled={submitting}>
            {submitting ? "Creating account..." : "Create account"} <Icon name="arrow" size={16} />
          </button>
        </form>
        <button className="signup-return" onClick={() => onSignIn({ email })}>Already have an account? Sign in</button>
      </section>
    </main>
  );
}

function SigninPage({ initialEmail, notice, error: serverError, onSuccess, onSignup }) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await signIn({ email, password });
      onSuccess(user);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="signup-page">
      <section className="signup-card card">
        <div className="brand signup-brand">
          <div className="brand-mark"><span /></div>
          <span>orbit<span className="brand-period">.</span></span>
        </div>
        <div className="eyebrow">WELCOME BACK</div>
        <h1>Sign in to Orbit</h1>
        <p className="signup-intro">Sign in with your email and password. Your account role is applied automatically.</p>
        {notice && <p className="signup-notice" role="status">{notice}</p>}
        {serverError && <p className="signup-error" role="alert">{serverError}</p>}
        <form className="signup-form" onSubmit={submit}>
          <label htmlFor="signin-email">Email address</label>
          <input id="signin-email" name="email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
          <label htmlFor="signin-password">Password</label>
          <input id="signin-password" name="password" type="password" autoComplete="current-password" required maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
          {error && <p className="signup-error" role="alert">{error}</p>}
          <button className="primary-button signup-submit" type="submit" disabled={submitting}>
            {submitting ? "Signing in..." : "Sign in"} <Icon name="arrow" size={16} />
          </button>
        </form>
        <button className="signup-return" onClick={onSignup}>New to Orbit? Create an account</button>
      </section>
    </main>
  );
}

export default function App() {
  const [authPage, setAuthPage] = useState(() => {
    if (window.location.pathname === "/signup") return "signup";
    if (window.location.pathname === "/signin") return "signin";
    return null;
  });
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signinNotice, setSigninNotice] = useState("");
  const [user, setUser] = useState(null);
  const [active, setActive] = useState("overview");
  const [messages, setMessages] = useState([]);
  const [visaCase, setVisaCase] = useState(null);
  const [visaProfile, setVisaProfile] = useState(null);
  const [visaProfileLoaded, setVisaProfileLoaded] = useState(false);
  const [visaProfileEditing, setVisaProfileEditing] = useState(false);
  const [visaProfileError, setVisaProfileError] = useState("");
  const [savingVisaProfile, setSavingVisaProfile] = useState(false);
  const [studentPayment, setStudentPayment] = useState(null);
  const [availableNotificationChannels, setAvailableNotificationChannels] = useState({
    email: false,
    sms: false,
    whatsapp: false,
  });
  const [visaNotifications, setVisaNotifications] = useState([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [dbError, setDbError] = useState("");

  const loadStudentVisaData = async () => {
    const [profileResult, notifications, payment] = await Promise.all([
      getStudentVisaProfile(),
      getStudentVisaNotifications(),
      getStudentPayment(),
    ]);
    setVisaProfile(profileResult.profile);
    setAvailableNotificationChannels(profileResult.available_channels);
    setVisaNotifications(notifications);
    setStudentPayment(payment);
    setVisaProfileError("");
    setVisaProfileLoaded(true);
  };

  useEffect(() => {
    let activeEffect = true;
    getSession()
      .then(async (sessionUser) => {
        if (!activeEffect) return;
        setUser(sessionUser);
        setActive(sessionUser?.is_admin ? "admin" : "overview");
        const path = window.location.pathname;
        if (sessionUser) {
          if (path === "/signup") {
            setAuthPage("signup");
            return;
          }
          setAuthPage(null);
          if (path !== "/") window.history.replaceState({}, "", "/");
          try {
            const [currentMessages, currentVisaCase] = await Promise.all([getMessages(), getVisaCase()]);
            setMessages(currentMessages);
            setVisaCase(currentVisaCase);
            if (sessionUser.is_admin) {
              setVisaProfile(null);
              setVisaProfileLoaded(true);
              setVisaNotifications([]);
              setStudentPayment(null);
            } else {
              try {
                await loadStudentVisaData();
              } catch (error) {
                setVisaProfileError(error.message);
                setVisaProfileLoaded(true);
                throw error;
              }
            }
          } catch (error) {
            setDbError(error.message);
          }
          return;
        }

        const nextPage = path === "/signup" ? "signup" : "signin";
        setAuthPage(nextPage);
        if (path !== "/signup" && path !== "/signin") {
          window.history.replaceState({}, "", "/signin");
        }
      })
      .catch((error) => {
        if (!activeEffect) return;
        setAuthError(`Unable to connect to the account service: ${error.message}`);
        const nextPage = window.location.pathname === "/signup" ? "signup" : "signin";
        setAuthPage(nextPage);
      })
      .finally(() => {
        if (activeEffect) setAuthReady(true);
      });
    return () => {
      activeEffect = false;
    };
  }, []);

  useEffect(() => {
    const syncPath = () => {
      const path = window.location.pathname;
      if (path === "/signup") setAuthPage("signup");
      else if (!user) setAuthPage("signin");
      else setAuthPage(null);
    };
    window.addEventListener("popstate", syncPath);
    return () => window.removeEventListener("popstate", syncPath);
  }, [user]);

  const navigateToAuth = (page) => {
    window.history.pushState({}, "", `/${page}`);
    setAuthPage(page);
    setAuthError("");
  };
  const finishSignup = (account) => {
    setSignupEmail(account.email);
    setSigninNotice(account.access_status === "pending"
      ? "Your officer access request was sent to the Admin. You can sign in after it is approved."
      : account.is_system_admin
        ? "Admin account created. Sign in to continue."
        : "Student account created. Sign in to continue.");
    navigateToAuth("signin");
  };
  const finishSignin = async (signedInUser) => {
    setUser(signedInUser);
    setActive(signedInUser.is_admin ? "admin" : "overview");
    setVisaProfile(null);
    setVisaProfileLoaded(Boolean(signedInUser.is_admin));
    setVisaProfileEditing(false);
    setVisaProfileError("");
    setVisaNotifications([]);
    setStudentPayment(null);
    setMobileOpen(false);
    setShowNotifications(false);
    setAuthPage(null);
    setAuthError("");
    setSigninNotice("");
    setDbError("");
    window.history.pushState({}, "", "/");
    try {
      const [currentMessages, currentVisaCase] = await Promise.all([getMessages(), getVisaCase()]);
      setMessages(currentMessages);
      setVisaCase(currentVisaCase);
      if (!signedInUser.is_admin) {
        await loadStudentVisaData();
      }
      setDbError("");
    } catch (error) {
      if (!signedInUser.is_admin) {
        setVisaProfileError(error.message);
        setVisaProfileLoaded(true);
      }
      setDbError(error.message);
    }
  };
  const retryVisaProfileLoad = async () => {
    setVisaProfileError("");
    setVisaProfileLoaded(false);
    try {
      await loadStudentVisaData();
    } catch (error) {
      setVisaProfileError(error.message);
      setVisaProfileLoaded(true);
    }
  };
  const submitVisaProfile = async (profile) => {
    setSavingVisaProfile(true);
    setVisaProfileError("");
    try {
      const result = await saveStudentVisaProfile(profile);
      setVisaProfile(result.profile);
      setVisaProfileLoaded(true);
      setVisaProfileEditing(false);
      setVisaNotifications(await getStudentVisaNotifications());
      setDbError("");
      return true;
    } catch (error) {
      setVisaProfileError(error.message);
      return false;
    } finally {
      setSavingVisaProfile(false);
    }
  };
  const submitUserProfile = async (profile) => {
    const result = await updateProfile(profile);
    setUser(result.user);
    return result.user;
  };
  const submitPasswordChange = async (passwords) => {
    await changePassword(passwords);
  };
  const submitPaymentReceipt = async (file) => {
    const result = await uploadStudentPaymentReceipt(file);
    setStudentPayment((current) => ({
      ...current,
      receipt: result.receipt,
      receipt_needs_reupload: false,
    }));
  };
  const markVisaNotificationRead = async (notificationId) => {
    try {
      await markStudentVisaNotificationRead(notificationId);
      setVisaNotifications((current) => current.map((item) => (
        item.id === notificationId ? { ...item, unread: false } : item
      )));
    } catch (error) {
      setDbError(error.message);
    }
  };
  const handleSignOut = async () => {
    try {
      await signOut();
      setUser(null);
      setMessages([]);
      setVisaCase(null);
      setVisaProfile(null);
      setVisaProfileLoaded(false);
      setVisaProfileEditing(false);
      setVisaProfileError("");
      setVisaNotifications([]);
      setStudentPayment(null);
      setActive("overview");
      setMobileOpen(false);
      setShowNotifications(false);
      setDbError("");
      setAuthPage("signin");
      window.history.pushState({}, "", "/signin");
    } catch (error) {
      setDbError(error.message);
    }
  };
  const openSignup = () => {
    setSignupEmail("");
    setSigninNotice("");
    navigateToAuth("signup");
  };
  const openSignin = ({ email = "" } = {}) => {
    setSignupEmail(email);
    setSigninNotice("");
    navigateToAuth("signin");
  };

  if (!authReady) {
    return <main className="signup-page"><p className="signup-loading">Checking your account...</p></main>;
  }
  if (authPage === "signup") {
    return <SignupPage onSignIn={openSignin} onSuccess={finishSignup} />;
  }
  if (authPage === "signin" || !user) {
    return (
      <SigninPage
        initialEmail={signupEmail}
        notice={signinNotice}
        error={authError}
        onSuccess={finishSignin}
        onSignup={openSignup}
      />
    );
  }

  if (!user.is_admin && !visaProfileLoaded) {
    return <main className="signup-page"><p className="signup-loading">Checking your visa expiry details...</p></main>;
  }
  if (!user.is_admin && visaProfileError && visaProfileLoaded) {
    return (
      <main className="signup-page">
        <section className="signup-card card">
          <h1>Unable to load visa details</h1>
          <p className="signup-error" role="alert">{visaProfileError}</p>
          <button className="primary-button signup-submit" type="button" onClick={retryVisaProfileLoad}>Try again</button>
        </section>
      </main>
    );
  }
  if (!user.is_admin && (!visaProfile || visaProfileEditing)) {
    return (
      <VisaProfileForm
        user={user}
        initialProfile={visaProfile}
        availableChannels={availableNotificationChannels}
        saving={savingVisaProfile}
        error={visaProfileError}
        onSave={submitVisaProfile}
        onCancel={visaProfile ? () => setVisaProfileEditing(false) : null}
      />
    );
  }

  const firstName = firstNameFor(user.name);
  const navigate = (section) => {
    if (user.is_admin && section === "visa") return;
    setActive(section);
    setMobileOpen(false);
    setShowNotifications(false);
    if (!user.is_admin && (section === "overview" || section === "visa")) {
      Promise.all([getVisaCase(), getStudentPayment()])
        .then(([currentVisaCase, payment]) => {
          setVisaCase(currentVisaCase);
          setStudentPayment(payment);
        })
        .catch((error) => setDbError(error.message));
    }
  };
  const openMessage = () => navigate("messages");
  const titles = { overview: ["Your dashboard", "A little peace of mind for the journey ahead."], visa: ["Visa tracker", "Stay in the know, every step of the way."], documents: ["Documents", "Upload and manage your immigration paperwork."], messages: ["Messages", "Stay connected with your immigration officer."], assistant: ["AI assistant", "A friendly guide to help you find your way."], profile: ["Profile & settings", "Manage your personal information and account security."], admin: ["Case management", "Manage visa applications, documents, and student concerns."], access: ["User access", "Review officer requests and control account access."] };
  const [title, subtitle] = titles[active];
  const unreadCount = messages.filter((message) => message.unread).length;
  return (
    <div className="app-shell">
      <Sidebar active={active} navigate={navigate} mobileOpen={mobileOpen} closeMobile={() => setMobileOpen(false)} unreadCount={unreadCount} user={user} onSignOut={handleSignOut} />
      <main className="main-panel">
        <Header title={title} subtitle={subtitle} onMenu={() => setMobileOpen(true)} onNotify={() => setShowNotifications((shown) => !shown)} showNotifications={showNotifications} user={user} onProfile={() => navigate("profile")} visaNotifications={visaNotifications} onReadVisaNotification={markVisaNotificationRead} />
        <div className={`page-content page-${active}`}>
          {dbError && <div className="db-error db-error-banner" role="alert"><strong>Database unavailable:</strong> {dbError}</div>}
          {active === "overview" && <Overview navigate={navigate} messages={messages} openMessage={openMessage} firstName={firstName} user={user} visaCase={visaCase} visaProfile={visaProfile} studentPayment={studentPayment} onUploadPaymentReceipt={submitPaymentReceipt} />}
          {active === "visa" && !user.is_admin && <VisaPage navigate={navigate} visaCase={visaCase} visaProfile={visaProfile} studentPayment={studentPayment} onUploadPaymentReceipt={submitPaymentReceipt} onSaveVisaProfile={submitVisaProfile} savingVisaProfile={savingVisaProfile} visaProfileError={visaProfileError} onEditVisaProfile={() => setVisaProfileEditing(true)} />}
          {active === "documents" && <DocumentsPage onVisaCaseUpdate={setVisaCase} />}
          {active === "admin" && user.is_admin && <AdminCasesPage setMessages={setMessages} />}
          {active === "access" && user.is_system_admin && <AdminUserAccessPage />}
          {active === "messages" && <MessagesPage messages={messages} setMessages={setMessages} user={user} />}
          {active === "assistant" && <AssistantPage navigate={navigate} firstName={firstName} />}
          {active === "profile" && <ProfilePage user={user} onSaveProfile={submitUserProfile} onChangePassword={submitPasswordChange} />}
          <footer className="page-footer"><span>© 2026 Orbit Student Portal</span><span>Made for wherever you’re going <span className="footer-heart">✦</span></span></footer>
        </div>
      </main>
    </div>
  );
}
