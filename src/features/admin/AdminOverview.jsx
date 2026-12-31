import React from "react";
import { Icon } from "../../components/common";

const shortcuts = [
  {
    section: "accounts",
    title: "Accounts",
    description: "Review student and immigration officer access.",
    icon: "profile",
  },
  {
    section: "add-admin",
    title: "Add an Admin",
    description: "Create an administrator for your organization.",
    icon: "plus",
  },
  {
    section: "branding",
    title: "Organization branding",
    description: "Update your name, logo, colors, and portal identity.",
    icon: "spark",
  },
  {
    section: "messages",
    title: "Messages",
    description: "Manage private conversations with your community.",
    icon: "message",
  },
];

export function AdminOverview({ firstName, organizationName, systemName, navigate }) {
  return (
    <div className="admin-overview">
      <section className="admin-overview-hero">
        <div className="admin-overview-hero-copy">
          <span className="eyebrow">ADMIN WORKSPACE</span>
          <h2>Welcome back, {firstName}</h2>
          <p>
            Manage {systemName} for {organizationName || "your organization"}—from account access
            to your portal’s look and feel.
          </p>
          <div className="admin-overview-hero-actions">
            <button
              className="primary-button admin-overview-primary"
              type="button"
              onClick={() => navigate("accounts")}
            >
              <Icon name="profile" size={15} />
              Manage accounts
            </button>
            <button
              className="admin-overview-secondary"
              type="button"
              onClick={() => navigate("branding")}
            >
              Customize portal
              <Icon name="arrow" size={14} />
            </button>
          </div>
        </div>
        <div className="admin-overview-identity">
          <span className="admin-overview-identity-icon"><Icon name="spark" size={17} /></span>
          <span className="eyebrow">PORTAL IDENTITY</span>
          <strong>{systemName}</strong>
          <p>{organizationName || "Organization name not set"}</p>
          <button type="button" onClick={() => navigate("branding")}>
            Edit branding <Icon name="chevron" size={13} />
          </button>
        </div>
      </section>

      <section className="admin-overview-tools">
        <div className="admin-overview-section-heading">
          <div>
            <span className="eyebrow">QUICK ACCESS</span>
            <h2>Manage your workspace</h2>
          </div>
          <p>Jump directly to the tools you use to run your organization’s portal.</p>
        </div>
        <div className="admin-overview-shortcuts">
          {shortcuts.map((shortcut) => (
            <button
              className="admin-overview-shortcut"
              key={shortcut.section}
              type="button"
              onClick={() => navigate(shortcut.section)}
            >
              <span className="admin-overview-shortcut-top">
                <span className="admin-overview-shortcut-icon">
                  <Icon name={shortcut.icon} size={18} />
                </span>
                <Icon className="admin-overview-shortcut-arrow" name="arrow" size={15} />
              </span>
              <strong>{shortcut.title}</strong>
              <span className="admin-overview-shortcut-description">{shortcut.description}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
