import { useState } from "react";
import { Button, FooterBar, HeaderBar, PageLayout, StatusBadge } from "@welead/ui";
import { NavLink, Outlet } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { formatRoleLabel, getAllowedNavItems } from "../routes";

/** Authenticated staff portal frame with role-filtered sidebar navigation and sign-out action. */
export function AdminLayout() {
  const { user, logout } = useAuth();
  const [isSigningOut, setIsSigningOut] = useState(false);

  if (!user) {
    return null;
  }

  const navItems = getAllowedNavItems(user.role);
  const roleLabel = formatRoleLabel(user.role);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await logout();
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <PageLayout
      variant="admin"
      maxWidth="xl"
      header={
        <HeaderBar
          brand="WE LEAD Admin"
          actions={
            <div className="admin-header-user">
              <span className="admin-header-email">{user.email}</span>
              <StatusBadge tone={user.role === "MANAGER" ? "warning" : "info"}>
                {roleLabel}
              </StatusBadge>
              <Button
                variant="outline"
                size="sm"
                loading={isSigningOut}
                onClick={handleSignOut}
              >
                Sign out
              </Button>
            </div>
          }
        />
      }
      sidebar={
        <nav className="admin-nav" aria-label="Admin navigation">
          <p className="admin-nav__section-label">{roleLabel} workspace</p>
          <ul className="admin-nav__list">
            {navItems.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  className={({ isActive }) =>
                    isActive ? "admin-nav__link admin-nav__link--active" : "admin-nav__link"
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      }
      footer={<FooterBar left="WE LEAD Admin Portal" right="Internal staff access" />}
    >
      <Outlet />
    </PageLayout>
  );
}
