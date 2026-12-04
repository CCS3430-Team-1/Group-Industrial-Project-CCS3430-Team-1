import { Card, Stack, StatusBadge } from "@welead/ui";
import { Link } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { formatRoleLabel, getDefaultRouteForRole, type Role } from "../routes";

export interface ForbiddenPageProps {
  requiredRoles?: readonly Role[];
}

export function ForbiddenPage({ requiredRoles }: ForbiddenPageProps) {
  const { user } = useAuth();
  const homePath = user ? getDefaultRouteForRole(user.role) : "/";
  const homeLabel = user?.role === "MANAGER" ? "Go to Donations" : "Go to Reports";
  const allowedText = requiredRoles?.length
    ? requiredRoles.map(formatRoleLabel).join(" or ")
    : "an authorized role";

  return (
    <Stack gap="md">
      <Stack direction="horizontal" align="center" justify="between" wrap>
        <h1 className="admin-page-heading">Access restricted</h1>
        <StatusBadge tone="danger">403 Forbidden</StatusBadge>
      </Stack>

      <Card
        title="You do not have permission to view this page"
        subtitle={`This page requires ${allowedText} access.`}
      >
        <Stack gap="md" align="start">
          <p className="admin-page-description">
            {user
              ? `You are signed in as ${user.email} (${formatRoleLabel(user.role)}).`
              : "Your current role does not allow access to this section."}
          </p>
          <Link to={homePath} className="wl-btn wl-btn--primary wl-btn--md">
            {homeLabel}
          </Link>
        </Stack>
      </Card>
    </Stack>
  );
}
