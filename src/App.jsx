import React, { useEffect, useState } from "react";
import {
  getMessages,
  getSession,
  getStudentPayment,
  getStudentVisaNotifications,
  getStudentVisaProfile,
  getBrandingAssetUrl,
  getVisaCase,
  markStudentVisaNotificationRead,
  saveStudentVisaProfile,
  uploadStudentPaymentReceipt,
  updateProfile,
  changePassword,
  signOut,
} from "./api";
import { Sidebar, Header } from "./components/layout/PortalLayout";
import { OrganizationSupport } from "./components/common";
import { ProfilePage } from "./features/account/ProfilePage";
import { VisaProfileForm, Overview, VisaPage } from "./features/visa/VisaPages";
import { DocumentsPage } from "./features/documents/DocumentsPage";
import { AdminCasesPage } from "./features/admin/AdminCasesPage";
import { AdminOverview } from "./features/admin/AdminOverview";
import { AdminUserAccessPage } from "./features/admin/AdminUserAccessPage";
import { MessagesPage } from "./features/messages/MessagesPage";
import { AssistantPage } from "./features/assistant/AssistantPages";
import { SignupPage, SigninPage } from "./features/auth/AuthPages";
import { defaultPortalBranding } from "./constants";
import { firstNameFor } from "./utils";

const white = "#ffffff";
const darkInk = "#202a3b";

function hexToRgb(hex) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error("Portal theme colors must be six-digit hexadecimal colors.");
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function blendHex(color, target, amount) {
  const rgb = hexToRgb(color);
  const targetRgb = hexToRgb(target);
  return `#${rgb.map((channel, index) => (
    Math.round(channel * (1 - amount) + targetRgb[index] * amount)
      .toString(16)
      .padStart(2, "0")
  )).join("")}`;
}

function luminance(hex) {
  const channels = hexToRgb(hex).map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrastRatio(first, second) {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function readableBrandShade(primary) {
  let shade = primary;
  for (let attempt = 0; attempt < 12 && contrastRatio(shade, white) < 4.5; attempt += 1) {
    shade = blendHex(shade, "#000000", 0.15);
  }
  return shade;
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
  const [portalBranding, setPortalBranding] = useState(defaultPortalBranding);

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
      .then(async ({ user: sessionUser, branding }) => {
        if (!activeEffect) return;
        setPortalBranding(branding);
        setUser(sessionUser);
        setActive(sessionUser?.is_system_admin ? "accounts" : sessionUser?.is_admin ? "admin" : "overview");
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
    const root = document.documentElement;
    const primary = portalBranding.primary_color;
    const accent = portalBranding.accent_color;
    const darkShade = readableBrandShade(primary);
    const textColor = contrastRatio(primary, white) >= contrastRatio(primary, darkInk)
      ? white
      : darkInk;
    [
      ["--teal", primary],
      ["--teal-button", primary],
      ["--deep-teal", darkShade],
      ["--teal-text", darkShade],
      ["--teal-bright", blendHex(primary, white, 0.28)],
      ["--teal-tint", blendHex(primary, white, 0.86)],
      ["--teal-soft", blendHex(primary, white, 0.92)],
      ["--teal-pale", blendHex(primary, white, 0.96)],
      ["--teal-border", blendHex(primary, white, 0.78)],
      ["--primary-foreground", textColor],
      ["--accent", accent],
      ["--focus-ring", blendHex(primary, white, 0.46)],
    ].forEach(([name, value]) => root.style.setProperty(name, value));

    document.title = `${portalBranding.system_name} · International Student Portal`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", primary);
    let favicon = document.querySelector('link[data-portal-favicon="true"]');
    const faviconUrl = getBrandingAssetUrl("favicon", portalBranding.favicon_version);
    if (faviconUrl) {
      if (!favicon) {
        favicon = document.createElement("link");
        favicon.rel = "icon";
        favicon.dataset.portalFavicon = "true";
        document.head.append(favicon);
      }
      favicon.href = faviconUrl;
    } else {
      favicon?.remove();
    }
  }, [portalBranding]);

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
    setActive(signedInUser.is_system_admin ? "accounts" : signedInUser.is_admin ? "admin" : "overview");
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
    return (
      <SignupPage
        systemName={portalBranding.system_name}
        logoVersion={portalBranding.logo_version}
        support={portalBranding}
        onSignIn={openSignin}
        onSuccess={finishSignup}
      />
    );
  }
  if (authPage === "signin" || !user) {
    return (
      <SigninPage
        systemName={portalBranding.system_name}
        logoVersion={portalBranding.logo_version}
        signInHeading={portalBranding.sign_in_heading}
        signInMessage={portalBranding.sign_in_message}
        support={portalBranding}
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
        systemName={portalBranding.system_name}
        logoVersion={portalBranding.logo_version}
        support={portalBranding}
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
      ? ["Admin overview", "Manage your organization’s portal from one place."]
      : ["Your dashboard", "A little peace of mind for the journey ahead."],
    visa: ["Visa tracker", "Stay in the know, every step of the way."],
    documents: ["Documents", "Upload and manage your immigration paperwork."],
    messages: [
      "Messages",
      user.is_system_admin
        ? "Manage private conversations with students and immigration officers."
        : "Stay connected with your immigration officer.",
    ],
    assistant: ["AI assistant", "A friendly guide to help you find your way."],
    profile: ["Profile & settings", "Manage your personal information and account security."],
    admin: ["Case management", "Manage visa applications, documents, and student concerns."],
    accounts: ["Accounts", "Review student and immigration officer account access."],
    "add-admin": ["Add an Admin", "Create an active Admin account for this organization."],
    branding: ["Organization branding", "Update the university name and customize the organization’s portal branding."],
  };
  const [title, subtitle] = titles[active];
  const unreadCount = messages.filter((message) => message.unread).length;
  return (
    <div className="app-shell">
      <Sidebar active={active} navigate={navigate} mobileOpen={mobileOpen} closeMobile={() => setMobileOpen(false)} unreadCount={unreadCount} user={user} onSignOut={handleSignOut} systemName={portalBranding.system_name} logoVersion={portalBranding.logo_version} />
      <main className="main-panel">
        <Header title={title} subtitle={subtitle} onMenu={() => setMobileOpen(true)} onNotify={() => setShowNotifications((shown) => !shown)} showNotifications={showNotifications} user={user} onProfile={() => navigate("profile")} visaNotifications={visaNotifications} onReadVisaNotification={markVisaNotificationRead} />
        <div className={`page-content page-${active}`}>
          {dbError && <div className="db-error db-error-banner" role="alert"><strong>Database unavailable:</strong> {dbError}</div>}
          {active === "overview" && user.is_system_admin && (
            <AdminOverview
              firstName={firstName}
              organizationName={user.university_name}
              systemName={portalBranding.system_name}
              navigate={navigate}
            />
          )}
          {active === "overview" && !user.is_system_admin && (
            <Overview
              navigate={navigate}
              messages={messages}
              openMessage={openMessage}
              firstName={firstName}
              universityName={user.university_name || "Northbridge University"}
              profileOrganization={user.university}
              profileSubtitle={user.program}
              isImmigrationOfficer={user.is_admin && !user.is_system_admin}
              programStartDate={user.program_start_date}
              visaCase={visaCase}
              visaProfile={visaProfile}
              studentPayment={studentPayment}
              onUploadPaymentReceipt={submitPaymentReceipt}
            />
          )}
          {active === "visa" && !user.is_admin && <VisaPage navigate={navigate} visaCase={visaCase} visaProfile={visaProfile} studentPayment={studentPayment} onUploadPaymentReceipt={submitPaymentReceipt} onSaveVisaProfile={submitVisaProfile} savingVisaProfile={savingVisaProfile} visaProfileError={visaProfileError} onEditVisaProfile={() => setVisaProfileEditing(true)} />}
          {active === "documents" && <DocumentsPage onVisaCaseUpdate={setVisaCase} />}
          {active === "admin" && user.is_admin && <AdminCasesPage setMessages={setMessages} />}
          {["accounts", "add-admin", "branding"].includes(active) && user.is_system_admin && <AdminUserAccessPage section={active} universityName={user.university_name} portalBranding={portalBranding} onPortalBrandingUpdate={setPortalBranding} onUniversityNameUpdate={(universityName) => setUser((current) => ({ ...current, university: universityName, university_name: universityName }))} />}
          {active === "messages" && <MessagesPage messages={messages} setMessages={setMessages} user={user} />}
          {active === "assistant" && (
            <AssistantPage
              systemName={portalBranding.system_name}
              navigate={navigate}
              firstName={firstName}
              user={user}
              universityName={user.university_name || "Northbridge University"}
              visaCase={visaCase}
              visaProfile={visaProfile}
              studentPayment={studentPayment}
            />
          )}
          {active === "profile" && <ProfilePage user={user} onSaveProfile={submitUserProfile} onChangePassword={submitPasswordChange} />}
          <footer className="page-footer">
            <span>© 2026 {portalBranding.system_name} Student Portal</span>
            <OrganizationSupport
              className="page-footer-support"
              supportName={portalBranding.support_name}
              supportEmail={portalBranding.support_email}
              supportPhone={portalBranding.support_phone}
              supportUrl={portalBranding.support_url}
            />
            <span>Made for wherever you’re going <span className="footer-heart">✦</span></span>
          </footer>
        </div>
      </main>
    </div>
  );
}
