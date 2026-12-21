import React, { useEffect, useState } from "react";
import {
  getMessages,
  getSession,
  getStudentPayment,
  getStudentVisaNotifications,
  getStudentVisaProfile,
  getVisaCase,
  markStudentVisaNotificationRead,
  saveStudentVisaProfile,
  uploadStudentPaymentReceipt,
  updateProfile,
  changePassword,
  signOut,
} from "./api";
import { Sidebar, Header } from "./components/layout/PortalLayout";
import { ProfilePage } from "./features/account/ProfilePage";
import { VisaProfileForm, Overview, VisaPage } from "./features/visa/VisaPages";
import { DocumentsPage } from "./features/documents/DocumentsPage";
import { AdminCasesPage } from "./features/admin/AdminCasesPage";
import { AdminUserAccessPage } from "./features/admin/AdminUserAccessPage";
import { MessagesPage } from "./features/messages/MessagesPage";
import { AssistantPage } from "./features/assistant/AssistantPages";
import { SignupPage, SigninPage } from "./features/auth/AuthPages";
import { firstNameFor } from "./utils";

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
        setActive(sessionUser?.is_system_admin ? "access" : sessionUser?.is_admin ? "admin" : "overview");
        const path = window.location.pathname;
        if (sessionUser) {
          if (path === "/signup") {
            setAuthPage("signup");
            return;
          }
          setAuthPage(null);
          if (path !== "/") window.history.replaceState({}, "", "/");
          try {
            const currentMessages = await getMessages();
            setMessages(currentMessages);
            if (sessionUser.is_admin) {
              setVisaCase(null);
              setVisaProfile(null);
              setVisaProfileLoaded(true);
              setVisaNotifications([]);
              setStudentPayment(null);
            } else {
              try {
                setVisaCase(await getVisaCase());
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
    setSigninNotice(
      account.access_status === "pending"
        ? "Your officer access request was sent to the Admin. You can sign in after it is approved."
        : account.role === "admin"
          ? "Admin account created. Sign in to continue."
          : "Student account created. Sign in to continue."
    );
    navigateToAuth("signin");
  };
  const finishSignin = async (signedInUser) => {
    setUser(signedInUser);
    setActive(signedInUser.is_system_admin ? "access" : signedInUser.is_admin ? "admin" : "overview");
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
      const currentMessages = await getMessages();
      setMessages(currentMessages);
      if (signedInUser.is_admin) {
        setVisaCase(null);
      } else {
        setVisaCase(await getVisaCase());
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
    if (section === "messages") getMessages().then(setMessages).catch((error) => setDbError(error.message));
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
  const titles = {
    overview: user.is_system_admin
      ? ["Admin overview", "A quick starting point for account access."]
      : ["Your dashboard", "A little peace of mind for the journey ahead."],
    visa: ["Visa tracker", "Stay in the know, every step of the way."],
    documents: ["Documents", "Upload and manage your immigration paperwork."],
    messages: ["Messages", "Stay connected with your immigration officer."],
    assistant: ["AI assistant", "A friendly guide to help you find your way."],
    profile: ["Profile & settings", "Manage your personal information and account security."],
    admin: ["Case management", "Manage visa applications, documents, and student concerns."],
    access: ["User access", "Review officer requests and control account access."],
  };
  const [title, subtitle] = titles[active];
  const unreadCount = messages.filter((message) => message.unread).length;
  return (
    <div className="app-shell">
      <Sidebar active={active} navigate={navigate} mobileOpen={mobileOpen} closeMobile={() => setMobileOpen(false)} unreadCount={unreadCount} user={user} onSignOut={handleSignOut} />
      <main className="main-panel">
        <Header title={title} subtitle={subtitle} onMenu={() => setMobileOpen(true)} onNotify={() => setShowNotifications((shown) => !shown)} showNotifications={showNotifications} user={user} onProfile={() => navigate("profile")} visaNotifications={visaNotifications} onReadVisaNotification={markVisaNotificationRead} />
        <div className={`page-content page-${active}`}>
          {dbError && <div className="db-error db-error-banner" role="alert"><strong>Database unavailable:</strong> {dbError}</div>}
          {active === "overview" && user.is_system_admin && (
            <section className="card">
              <div className="eyebrow">ADMIN WORKSPACE</div>
              <h2>Welcome, {firstName}</h2>
              <p>Review officer requests and manage account access from User access.</p>
              <button className="primary-button" type="button" onClick={() => navigate("access")}>Open user access</button>
            </section>
          )}
          {active === "overview" && !user.is_system_admin && <Overview navigate={navigate} messages={messages} openMessage={openMessage} firstName={firstName} visaCase={visaCase} visaProfile={visaProfile} studentPayment={studentPayment} onUploadPaymentReceipt={submitPaymentReceipt} />}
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
