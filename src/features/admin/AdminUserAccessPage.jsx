import React, { useEffect, useState } from "react";
import { createAdminUser, getAdminUsers, setAdminUserAccess } from "../../api";

export function AdminUserAccessPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState(null);
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [adminDraft, setAdminDraft] = useState({
    name: "",
    email: "",
    password: "",
    confirmation: "",
  });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getAdminUsers()
      .then(setUsers)
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, []);

  const submitNewAdmin = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (adminDraft.password !== adminDraft.confirmation) {
      setError("Passwords do not match.");
      return;
    }

    setCreatingAdmin(true);
    try {
      const newAdmin = await createAdminUser(adminDraft);
      setUsers((currentUsers) => [newAdmin, ...currentUsers]);
      setAdminDraft({ name: "", email: "", password: "", confirmation: "" });
      setNotice(`${newAdmin.name} was added as an Admin. Share the initial password securely.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setCreatingAdmin(false);
    }
  };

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
        <p>Create Admin accounts, approve officer requests, or allow and deny account access.</p>
      </div>
      {error && <p className="signup-error" role="alert">{error}</p>}
      {notice && <p className="signup-notice" role="status">{notice}</p>}
      <section className="card admin-create-admin-card">
        <h3>Add an Admin</h3>
        <p>Create an active Admin account with an initial password.</p>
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
            minLength={10}
            maxLength={128}
            value={adminDraft.password}
            onChange={(event) => setAdminDraft((current) => ({ ...current, password: event.target.value }))}
          />
          <span className="signup-hint">Use at least 10 characters and share the password securely.</span>
          <label htmlFor="new-admin-confirmation">Confirm initial password</label>
          <input
            id="new-admin-confirmation"
            name="confirmation"
            type="password"
            autoComplete="new-password"
            required
            minLength={10}
            maxLength={128}
            value={adminDraft.confirmation}
            onChange={(event) => setAdminDraft((current) => ({ ...current, confirmation: event.target.value }))}
          />
          <button className="primary-button signup-submit" type="submit" disabled={creatingAdmin || loading}>
            {creatingAdmin ? "Creating Admin..." : "Create Admin"}
          </button>
        </form>
      </section>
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
