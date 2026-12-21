import React from "react";
import { Icon, UserAvatar } from "../common";
import { navItems } from "../../constants";

export function Sidebar({ active, navigate, mobileOpen, closeMobile, unreadCount, user, onSignOut }) {
  const visibleNavItems = user.is_admin
    ? [
        ...navItems.filter((item) => item.id !== "visa"
          && (!user.is_system_admin || (item.id !== "documents" && item.id !== "messages"))),
        ...(!user.is_system_admin ? [{ id: "admin", label: "Case management", icon: "file" }] : []),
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
          {!user.is_system_admin && (
            <div className="advisor-card">
              <div className="advisor-orbit"><Icon name="spark" size={17} /></div>
              <strong>Here for your journey</strong>
              <p>Your international student team is just a message away.</p>
              <button onClick={() => navigate("messages")}>Contact support <Icon name="arrow" size={14} /></button>
            </div>
          )}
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

export function Header({ title, subtitle, onMenu, onNotify, showNotifications, user, onProfile, visaNotifications, onReadVisaNotification }) {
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
