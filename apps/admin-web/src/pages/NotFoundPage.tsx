import { Card, Stack } from "@welead/ui";
import { Link } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { getDefaultRouteForRole, paths } from "../routes";

export function NotFoundPage() {
  const { user } = useAuth();
  const target = user ? getDefaultRouteForRole(user.role) : paths.login;
  const label = user ? "Return to dashboard" : "Go to sign in";

  return (
    <Stack gap="md">
      <h1 className="admin-page-heading">Page not found</h1>
      <Card title="We could not find that page">
        <Stack gap="md" align="start">
          <p className="admin-page-description">
            Check the web address or return to your WE LEAD staff workspace.
          </p>
          <Link to={target} className="wl-btn wl-btn--primary wl-btn--md">
            {label}
          </Link>
        </Stack>
      </Card>
    </Stack>
  );
}
