import React, { useState } from "react";
import { Icon, initialsFor } from "../../components/common";
import { getProfileAvatarUrl } from "../../api";
import { readImageAsDataUrl } from "../../utils";

export function ProfilePage({ user, onSaveProfile, onChangePassword }) {
  const [name, setName] = useState(user.name);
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
        profile_picture: picture,
        remove_profile_picture: removePicture,
      });
      setName(updatedUser.name);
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
          <p>Update the name and picture shown to your immigration team.</p>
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
