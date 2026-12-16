"use client";

import { useWorkspace } from "./context";
import Link from "next/link";
import { bytesLabel, dateLabel } from "@/lib/format";
import { navGroups } from "./shared";

export function SidebarSection() {
  const { mobileOpen, quota, section, setMobileOpen, signOut, storagePercent, title, usedStorage, user } = useWorkspace();
  return <aside className={`app-sidebar ${mobileOpen ? "open" : ""}`}>
    <div className="sidebar-brand"><Link href="/dashboard" className="brand-lockup"><span className="brand-mark"><i /><i /><i /><i /></span><span>Pixel<span className="brand-ai">_ai</span></span></Link><button className="sidebar-menu" onClick={signOut} title="Log out" aria-label="Log out">↗</button></div>
    <nav aria-label="Workspace navigation">{navGroups.map((group) => <div key={group.title}><div className="workspace-label">{group.title}</div><div className="sidebar-nav">{group.items.map((item) => <Link href={item.path} key={item.path} className={section === item.key ? "active" : ""} onClick={() => setMobileOpen(false)}><span className="nav-icon" aria-hidden="true">{item.icon}</span><span className="nav-label">{item.label}</span></Link>)}</div></div>)}</nav>
    <div className="sidebar-spacer" />
    <div className="sidebar-plan-card"><div className="sidebar-plan-top"><span>Cloud storage</span><span className="plan-tag">Free studio</span></div><p>{bytesLabel(usedStorage)} of {bytesLabel(quota)} used</p><div className="storage-mini-track"><i style={{ width: `${storagePercent}%` }} /></div><div className="sidebar-plan-bottom"><span>{storagePercent}% used</span><Link href="/storage">Manage →</Link></div></div>
    <div className="sidebar-footer"><span className="avatar">{user.name.trim().slice(0, 1).toUpperCase()}</span><div className="sidebar-user"><strong>{user.name}</strong><span>{user.email}</span></div><button className="sidebar-menu" aria-label="Log out" onClick={signOut}>···</button></div>
  </aside>;
}
