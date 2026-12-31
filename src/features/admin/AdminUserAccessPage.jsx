import React, { useEffect, useState } from "react";
import {
  createAdminUser,
  getBrandingAssetUrl,
  getAdminUsers,
  removeAdminBrandingAsset,
  setAdminUserAccess,
  uploadAdminBrandingAsset,
  updateAdminPortalBranding,
  updateAdminUniversityName,
} from "../../api";
import { defaultPortalBranding, portalThemePresets } from "../../constants";
import { PortalBrand } from "../../components/common";

export function AdminUserAccessPage({
  section = "accounts",
  universityName: currentUniversityName,
  portalBranding: currentPortalBranding = defaultPortalBranding,
  onUniversityNameUpdate,
  onPortalBrandingUpdate,
}) {
  const sectionDetails = {
    accounts: {
      title: "Accounts",
      description: "Review student and immigration officer accounts and control access.",
    },
    "add-admin": {
      title: "Add an Admin",
      description: "Create an active Admin account for this organization.",
    },
    branding: {
      title: "Organization branding",
      description: "Update the university name and customize the organization’s portal branding.",
    },
  };
  const currentSection = sectionDetails[section] || sectionDetails.accounts;
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState(null);
  const [universityName, setUniversityName] = useState(currentUniversityName || "Northbridge University");
  const [savingUniversityName, setSavingUniversityName] = useState(false);
  const [universityError, setUniversityError] = useState("");
  const [universityNotice, setUniversityNotice] = useState("");
  const [portalBranding, setPortalBranding] = useState(currentPortalBranding);
  const [savingBranding, setSavingBranding] = useState(false);
  const [brandingError, setBrandingError] = useState("");
  const [brandingNotice, setBrandingNotice] = useState("");
  const [busyBrandingAsset, setBusyBrandingAsset] = useState("");
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [adminDraft, setAdminDraft] = useState({
    name: "",
    email: "",
    password: "",
    confirmation: "",
  });
  const [accountError, setAccountError] = useState("");
  const [accountNotice, setAccountNotice] = useState("");
  const [adminError, setAdminError] = useState("");
  const [adminNotice, setAdminNotice] = useState("");

  useEffect(() => {
    getAdminUsers()
      .then(setUsers)
      .catch((requestError) => setAccountError(requestError.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setUniversityName(currentUniversityName || "Northbridge University");
  }, [currentUniversityName]);

  const submitUniversityName = async (event) => {
    event.preventDefault();
    setUniversityError("");
    setUniversityNotice("");
    setSavingUniversityName(true);
    try {
      const result = await updateAdminUniversityName(universityName);
      setUniversityName(result.university_name);
      onUniversityNameUpdate(result.university_name);
      setUniversityNotice("University name updated throughout the portal.");
    } catch (requestError) {
      setUniversityError(requestError.message);
    } finally {
      setSavingUniversityName(false);
    }
  };

  const submitPortalBranding = async (event) => {
    event.preventDefault();
    setBrandingError("");
    setBrandingNotice("");
    setSavingBranding(true);
    try {
      const result = await updateAdminPortalBranding({
        theme_preset: portalBranding.theme_preset,
        primary_color: portalBranding.primary_color,
        accent_color: portalBranding.accent_color,
        sign_in_heading: portalBranding.sign_in_heading,
        sign_in_message: portalBranding.sign_in_message,
        support_name: portalBranding.support_name,
        support_email: portalBranding.support_email,
        support_phone: portalBranding.support_phone,
        support_url: portalBranding.support_url,
        notification_sender_name: portalBranding.notification_sender_name,
        notification_footer: portalBranding.notification_footer,
        system_name: portalBranding.system_name.trim(),
      });
      setPortalBranding(result.branding);
      onPortalBrandingUpdate(result.branding);
      setBrandingNotice("Organization branding and contact settings updated.");
    } catch (requestError) {
      setBrandingError(requestError.message);
    } finally {
      setSavingBranding(false);
    }
  };

  const saveBrandingAsset = async (assetKey, file) => {
    if (!file) return;
    setBrandingError("");
    setBrandingNotice("");
    setBusyBrandingAsset(assetKey);
    try {
      const result = await uploadAdminBrandingAsset(assetKey, file);
      setPortalBranding((current) => ({
        ...current,
        [`${assetKey}_version`]: result.branding[`${assetKey}_version`],
      }));
      onPortalBrandingUpdate(result.branding);
      setBrandingNotice(`${assetKey === "logo" ? "Logo" : "Favicon"} updated.`);
    } catch (requestError) {
      setBrandingError(requestError.message);
    } finally {
      setBusyBrandingAsset("");
    }
  };

  const deleteBrandingAsset = async (assetKey) => {
    setBrandingError("");
    setBrandingNotice("");
    setBusyBrandingAsset(assetKey);
    try {
      const result = await removeAdminBrandingAsset(assetKey);
      setPortalBranding((current) => ({
        ...current,
        [`${assetKey}_version`]: null,
      }));
      onPortalBrandingUpdate(result.branding);
      setBrandingNotice(`Default ${assetKey === "logo" ? "wordmark" : "browser icon"} restored.`);
    } catch (requestError) {
      setBrandingError(requestError.message);
    } finally {
      setBusyBrandingAsset("");
    }
  };

  const chooseTheme = (event) => {
    const themePreset = event.target.value;
    const preset = portalThemePresets[themePreset];
    setPortalBranding((current) => ({
      ...current,
      theme_preset: themePreset,
      ...(preset.primary_color ? {
        primary_color: preset.primary_color,
        accent_color: preset.accent_color,
      } : {}),
    }));
  };

  const updateCustomColor = (key, value) => {
    setPortalBranding((current) => ({
      ...current,
      theme_preset: "custom",
      [key]: value,
    }));
  };

  const submitNewAdmin = async (event) => {
    event.preventDefault();
    setAdminError("");
    setAdminNotice("");
    if (adminDraft.password !== adminDraft.confirmation) {
      setAdminError("Passwords do not match.");
      return;
    }

    setCreatingAdmin(true);
    try {
      const newAdmin = await createAdminUser({ ...adminDraft, university: universityName });
      onUniversityNameUpdate(newAdmin.university_name);
      setUsers((currentUsers) => [newAdmin, ...currentUsers]);
      setAdminDraft({ name: "", email: "", password: "", confirmation: "" });
      setAdminNotice(`${newAdmin.name} was added as an Admin. Share the initial password securely.`);
    } catch (requestError) {
      setAdminError(requestError.message);
    } finally {
      setCreatingAdmin(false);
    }
  };

  const decideAccess = async (user, accessStatus) => {
    setAccountError("");
    setAccountNotice("");
    setBusyUserId(user.id);
    try {
      await setAdminUserAccess(user.id, accessStatus);
      setUsers((currentUsers) => currentUsers.map((currentUser) => (
        currentUser.id === user.id
          ? { ...currentUser, access_status: accessStatus }
          : currentUser
      )));
      setAccountNotice(
        `${user.name} (${user.email}) access ${accessStatus === "approved" ? "allowed" : "denied"}.`,
      );
    } catch (requestError) {
      setAccountError(requestError.message);
    } finally {
      setBusyUserId(null);
    }
  };

  const renderBrandingAsset = (assetKey, title, description) => {
    const version = portalBranding[`${assetKey}_version`];
    const imageUrl = getBrandingAssetUrl(assetKey, version);
    return (
      <div className="admin-branding-asset" key={assetKey}>
        <div className={`admin-branding-asset-preview ${assetKey === "favicon" ? "admin-favicon-preview" : ""}`}>
          {imageUrl
            ? <img src={imageUrl} alt={`Current ${title.toLowerCase()}`} />
            : assetKey === "logo"
              ? <PortalBrand systemName={portalBranding.system_name} />
              : <span>Default icon</span>}
        </div>
        <div className="admin-branding-asset-details">
          <strong>{title}</strong>
          <p>{description}</p>
          <div className="admin-branding-asset-actions">
            <label className="admin-branding-upload">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label={`Choose ${title.toLowerCase()}`}
                disabled={Boolean(busyBrandingAsset)}
                onChange={(event) => {
                  const [file] = event.target.files || [];
                  event.target.value = "";
                  if (file) saveBrandingAsset(assetKey, file);
                }}
              />
              {busyBrandingAsset === assetKey ? "Uploading..." : imageUrl ? "Replace image" : "Upload image"}
            </label>
            {imageUrl && (
              <button
                className="admin-branding-remove"
                type="button"
                disabled={Boolean(busyBrandingAsset)}
                onClick={() => deleteBrandingAsset(assetKey)}
              >
                Remove
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="inner-page admin-user-access-page">
      <div className="page-intro">
        <div className="eyebrow">ADMIN</div>
        <h2>{currentSection.title}</h2>
        <p>{currentSection.description}</p>
      </div>
      {section === "branding" && (
        <>
          <section className="card admin-branding-card">
          <div className="admin-branding-card-heading">
            <div>
              <h3>Organization branding</h3>
              <p>Customize the name, logo, theme, support details, and notification branding for this organization.</p>
            </div>
          </div>
          <div className="admin-branding-assets">
            {renderBrandingAsset("logo", "Portal logo", "PNG, JPEG, or WebP; up to 2 MB.")}
            {renderBrandingAsset("favicon", "Browser icon", "Use a square PNG, JPEG, or WebP; up to 512 KB.")}
          </div>
          <form className="admin-branding-form" onSubmit={submitPortalBranding}>
            <div className="admin-branding-group">
              <h4>Portal appearance</h4>
              <div className="admin-branding-fields">
                <label className="admin-branding-field" htmlFor="admin-system-name">
                  <span>System name</span>
                  <input
                    id="admin-system-name"
                    name="system-name"
                    required
                    minLength={2}
                    maxLength={60}
                    value={portalBranding.system_name}
                    onChange={(event) => setPortalBranding((current) => ({
                      ...current,
                      system_name: event.target.value,
                    }))}
                  />
                </label>
                <label className="admin-branding-field" htmlFor="admin-theme-preset">
                  <span>Theme preset</span>
                  <select id="admin-theme-preset" value={portalBranding.theme_preset} onChange={chooseTheme}>
                    {Object.entries(portalThemePresets).map(([value, preset]) => (
                      <option key={value} value={value}>{preset.label}</option>
                    ))}
                  </select>
                </label>
                {portalBranding.theme_preset === "custom" && (
                  <div className="admin-branding-colors">
                    <label className="admin-branding-field" htmlFor="admin-primary-color">
                      <span>Primary color</span>
                      <span className="admin-theme-color-control">
                        <input
                          id="admin-primary-color"
                          type="color"
                          value={portalBranding.primary_color}
                          onChange={(event) => updateCustomColor("primary_color", event.target.value)}
                        />
                        <code>{portalBranding.primary_color}</code>
                      </span>
                    </label>
                    <label className="admin-branding-field" htmlFor="admin-accent-color">
                      <span>Accent color</span>
                      <span className="admin-theme-color-control">
                        <input
                          id="admin-accent-color"
                          type="color"
                          value={portalBranding.accent_color}
                          onChange={(event) => updateCustomColor("accent_color", event.target.value)}
                        />
                        <code>{portalBranding.accent_color}</code>
                      </span>
                    </label>
                  </div>
                )}
                <label className="admin-branding-field" htmlFor="admin-signin-heading">
                  <span>Sign-in heading</span>
                  <input
                    id="admin-signin-heading"
                    maxLength={100}
                    placeholder={`Sign in to ${portalBranding.system_name}`}
                    value={portalBranding.sign_in_heading}
                    onChange={(event) => setPortalBranding((current) => ({
                      ...current,
                      sign_in_heading: event.target.value,
                    }))}
                  />
                </label>
                <label className="admin-branding-field admin-branding-field-full" htmlFor="admin-signin-message">
                  <span>Sign-in message</span>
                  <textarea
                    id="admin-signin-message"
                    maxLength={500}
                    rows={3}
                    value={portalBranding.sign_in_message}
                    onChange={(event) => setPortalBranding((current) => ({
                      ...current,
                      sign_in_message: event.target.value,
                    }))}
                  />
                </label>
              </div>
            </div>
            <div className="admin-branding-group">
              <h4>Organization support</h4>
              <div className="admin-branding-fields">
                <label className="admin-branding-field" htmlFor="admin-support-name">
                  <span>Support team name</span>
                  <input
                    id="admin-support-name"
                    maxLength={100}
                    value={portalBranding.support_name}
                    onChange={(event) => setPortalBranding((current) => ({
                      ...current,
                      support_name: event.target.value,
                    }))}
                  />
                </label>
                <label className="admin-branding-field" htmlFor="admin-support-email">
                  <span>Support email</span>
                  <input
                    id="admin-support-email"
                    type="email"
                    maxLength={254}
                    value={portalBranding.support_email}
                    onChange={(event) => setPortalBranding((current) => ({
                      ...current,
                      support_email: event.target.value,
                    }))}
                  />
                </label>
                <label className="admin-branding-field" htmlFor="admin-support-phone">
                  <span>Support phone</span>
                  <input
                    id="admin-support-phone"
                    type="tel"
                    maxLength={30}
                    value={portalBranding.support_phone}
                    onChange={(event) => setPortalBranding((current) => ({
                      ...current,
                      support_phone: event.target.value,
                    }))}
                  />
                </label>
                <label className="admin-branding-field" htmlFor="admin-support-url">
                  <span>Support website</span>
                  <input
                    id="admin-support-url"
                    type="url"
                    maxLength={500}
                    placeholder="https://example.org"
                    value={portalBranding.support_url}
                    onChange={(event) => setPortalBranding((current) => ({
                      ...current,
                      support_url: event.target.value,
                    }))}
                  />
                </label>
              </div>
            </div>
            <div className="admin-branding-group">
              <h4>Email notification branding</h4>
              <p>Uses your configured email delivery provider. SMS and WhatsApp sender identities remain controlled by their providers.</p>
              <div className="admin-branding-fields">
                <label className="admin-branding-field" htmlFor="admin-notification-sender">
                  <span>Sender display name</span>
                  <input
                    id="admin-notification-sender"
                    maxLength={100}
                    placeholder={portalBranding.system_name}
                    value={portalBranding.notification_sender_name}
                    onChange={(event) => setPortalBranding((current) => ({
                      ...current,
                      notification_sender_name: event.target.value,
                    }))}
                  />
                </label>
                <label className="admin-branding-field admin-branding-field-wide" htmlFor="admin-notification-footer">
                  <span>Email footer</span>
                  <textarea
                    id="admin-notification-footer"
                    maxLength={500}
                    rows={3}
                    value={portalBranding.notification_footer}
                    onChange={(event) => setPortalBranding((current) => ({
                      ...current,
                      notification_footer: event.target.value,
                    }))}
                  />
                </label>
              </div>
            </div>
            {brandingError && <p className="signup-error" role="alert">{brandingError}</p>}
            {brandingNotice && <p className="signup-notice" role="status">{brandingNotice}</p>}
            <button className="primary-button admin-branding-save" type="submit" disabled={savingBranding || Boolean(busyBrandingAsset)}>
              {savingBranding ? "Saving..." : "Save organization branding"}
            </button>
          </form>
          </section>
          <section className="card admin-create-admin-card admin-branding-university-settings">
          <h3>University settings</h3>
          <p>Update the university name displayed throughout the portal.</p>
          <form className="signup-form" onSubmit={submitUniversityName}>
            <label htmlFor="admin-university-name">University name</label>
            <input
              id="admin-university-name"
              name="university"
              autoComplete="organization"
              required
              minLength={2}
              maxLength={150}
              value={universityName}
              onChange={(event) => setUniversityName(event.target.value)}
            />
            {universityError && <p className="signup-error" role="alert">{universityError}</p>}
            {universityNotice && <p className="signup-notice" role="status">{universityNotice}</p>}
            <button className="primary-button signup-submit" type="submit" disabled={savingUniversityName}>
              {savingUniversityName ? "Saving..." : "Save university name"}
            </button>
          </form>
          </section>
        </>
      )}
      {section === "add-admin" && (
        <div className="admin-access-settings-grid admin-access-settings-grid-single">
            <section className="card admin-create-admin-card">
              <h3>Add an Admin</h3>
              <p>Create an active Admin account for this organization.</p>
              <form className="signup-form" onSubmit={submitNewAdmin}>
                <label htmlFor="new-admin-name">Full name</label>
                <input
                  id="new-admin-name"
                  name="name"
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={80}
                  value={adminDraft.name}
                  onChange={(event) => setAdminDraft((current) => ({ ...current, name: event.target.value }))}
                />
                <label htmlFor="new-admin-email">Email address</label>
                <input
                  id="new-admin-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={150}
                  value={adminDraft.email}
                  onChange={(event) => setAdminDraft((current) => ({ ...current, email: event.target.value }))}
                />
                <label htmlFor="new-admin-password">Initial password</label>
                <input
                  id="new-admin-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  maxLength={128}
                  value={adminDraft.password}
                  onChange={(event) => setAdminDraft((current) => ({ ...current, password: event.target.value }))}
                />
                <span className="signup-hint">Use at least 6 characters and share the password securely.</span>
                <label htmlFor="new-admin-confirmation">Confirm initial password</label>
                <input
                  id="new-admin-confirmation"
                  name="confirmation"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  maxLength={128}
                  value={adminDraft.confirmation}
                  onChange={(event) => setAdminDraft((current) => ({ ...current, confirmation: event.target.value }))}
                />
                {adminError && <p className="signup-error" role="alert">{adminError}</p>}
                {adminNotice && <p className="signup-notice" role="status">{adminNotice}</p>}
                <button className="primary-button signup-submit" type="submit" disabled={creatingAdmin}>
                  {creatingAdmin ? "Creating Admin..." : "Create Admin"}
                </button>
              </form>
            </section>
        </div>
      )}
      {section === "accounts" && (
        <>
          {accountError && <p className="signup-error" role="alert">{accountError}</p>}
          {accountNotice && <p className="signup-notice" role="status">{accountNotice}</p>}
          <section className="card admin-user-access-card" aria-label="Accounts">
            <h3>Accounts</h3>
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
        </>
      )}
    </div>
  );
}
