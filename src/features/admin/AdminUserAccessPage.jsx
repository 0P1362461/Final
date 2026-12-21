import React, { useEffect, useState } from "react";
import { getAdminUsers, setAdminUserAccess } from "../../api";

export function AdminUserAccessPage() {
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
