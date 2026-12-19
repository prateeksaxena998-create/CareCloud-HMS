import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Activity, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

interface PortalLayoutProps {
  portalName: string;
  pageTitle: string;
  sections: NavSection[];
  topbarExtra?: React.ReactNode;
  children: React.ReactNode;
}

export function PortalLayout({
  portalName,
  pageTitle,
  sections,
  topbarExtra,
  children,
}: PortalLayoutProps) {
  const { session, wsConnected, notice, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="app-shell">
      <aside className={`sidebar ${drawerOpen ? 'open' : ''}`}>
        <div className="brand-row">
          <div className="brand-mark">
            <Activity size={16} strokeWidth={1.5} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="brand-name">CareCloud HMS</div>
            <div className="portal-tag">{portalName}</div>
          </div>
          <button
            type="button"
            className="btn secondary sm mobile-menu-btn"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <nav style={{ flex: 1, overflowY: 'auto' }}>
          {sections.map((sec) => (
            <div key={sec.title}>
              <div className="nav-section-label">{sec.title}</div>
              <div className="nav-list">
                {sec.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => setDrawerOpen(false)}
                  >
                    <span className="nav-icon-box">{item.icon}</span>
                    <span>{item.label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          {session && (
            <div className="user-chip">
              <div className="user-chip-name">{session.user.name}</div>
              <div className="user-chip-meta mono">
                <span>{session.user.tenant_id}</span>
                <span>·</span>
                <span>{session.user.role}</span>
              </div>
            </div>
          )}
          <button type="button" className="btn secondary sm" onClick={logout}>
            <LogOut size={15} strokeWidth={1.5} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn secondary sm mobile-menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={16} strokeWidth={1.5} />
            </button>
            <div className="topbar-context">
              <div className="topbar-breadcrumb">
                <span className="topbar-portal-name">{portalName}</span>
                <span className="topbar-sep">/</span>
                <h1 className="page-title">{pageTitle}</h1>
              </div>
              {session && (
                <div className="topbar-meta">
                  <span className="mono">{session.user.tenant_id}</span>
                  <span>·</span>
                  <span>{session.user.name}</span>
                  {session.user.department && (
                    <>
                      <span>·</span>
                      <span>{session.user.department}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="topbar-right">
            {topbarExtra}
            <div className="status-indicator" style={{ padding: '4px 10px', border: '1px solid rgba(15, 23, 42, 0.08)', borderRadius: 6 }}>
              <span className={`status-dot ${wsConnected ? '' : 'danger'}`} />
              <span className="mono">{wsConnected ? 'Live' : 'Offline'}</span>
            </div>
          </div>
        </header>

        <main className="page-body">
          {notice && <div className={`notice ${notice.type}`}>{notice.text}</div>}
          {children}
        </main>
      </div>
    </div>
  );
}
