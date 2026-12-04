import { Card, FooterBar, HeaderBar, PageLayout, StatusBadge } from "@welead/ui";
import { Navigate, Outlet, useLocation } from "react-router";
import { ForbiddenPage } from "../pages/ForbiddenPage";
import { getDefaultRouteForRole, paths, type Role } from "../routes";
import { useAuth } from "./AuthContext";

export interface LoginRedirectState {
  from?: string;
  signedOut?: boolean;
}

export function SessionLoadingScreen() {
  return (
    <PageLayout
      variant="admin"
      maxWidth="sm"
      header={
        <HeaderBar
          brand="WE LEAD Admin"
          actions={<StatusBadge tone="info">Staff Portal</StatusBadge>}
        />
      }
      footer={<FooterBar left="WE LEAD Admin Portal" right="Internal staff access" />}
    >
      <div className="admin-session-status" role="status" aria-live="polite">
        <Card title="Checking session">
          <p className="admin-page-description">Verifying your WE LEAD staff session…</p>
        </Card>
      </div>
    </PageLayout>
  );
}

/** Guards all authenticated admin routes; redirects unauthenticated visitors to `/login`. */
export function RequireAuth() {
  const { status, user, signedOut } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <SessionLoadingScreen />;
  }

  if (status !== "authenticated" || !user) {
    const state: LoginRedirectState = signedOut
      ? { signedOut: true }
      : { from: `${location.pathname}${location.search}${location.hash}` };
    return <Navigate to={paths.login} replace state={state} />;
  }

  return <Outlet />;
}

export interface RequireRoleProps {
  allowedRoles: readonly Role[];
}

/**
 * Guards a route group so only staff with a permitted role can view its pages.
 * Renders an access-denied view instead of mounting forbidden route children.
 */
export function RequireRole({ allowedRoles }: RequireRoleProps) {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <SessionLoadingScreen />;
  }

  if (status !== "authenticated" || !user) {
    const from = `${location.pathname}${location.search}${location.hash}`;
    const state: LoginRedirectState = { from };
    return <Navigate to={paths.login} replace state={state} />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <ForbiddenPage requiredRoles={allowedRoles} />;
  }

  return <Outlet />;
}

/** Redirects `/` to the signed-in user's role landing page, or `/login` when signed out. */
export function RoleHomeRedirect() {
  const { status, user } = useAuth();

  if (status === "loading") {
    return <SessionLoadingScreen />;
  }

  if (status !== "authenticated" || !user) {
    return <Navigate to={paths.login} replace />;
  }

  return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
}
