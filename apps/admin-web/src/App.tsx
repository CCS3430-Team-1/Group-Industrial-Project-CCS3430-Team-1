import type { RouteObject } from "react-router";
import { RequireAuth, RequireRole, RoleHomeRedirect } from "./auth/RouteGuards";
import { AdminLayout } from "./components/AdminLayout";
import { ContentPage } from "./pages/ContentPage";
import { DonationsPage } from "./pages/DonationsPage";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { OptInsPage } from "./pages/OptInsPage";
import { ReportsPage } from "./pages/ReportsPage";
import { SubscriptionsPage } from "./pages/SubscriptionsPage";
import { MANAGER_ONLY, paths, STAFF_ROLES } from "./routes";

export const routes: RouteObject[] = [
  {
    path: paths.login,
    element: <LoginPage />,
  },
  {
    path: paths.home,
    element: <RoleHomeRedirect />,
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          {
            element: <RequireRole allowedRoles={MANAGER_ONLY} />,
            children: [
              { path: paths.donations, element: <DonationsPage /> },
              { path: paths.subscriptions, element: <SubscriptionsPage /> },
              { path: paths.optIns, element: <OptInsPage /> },
              { path: paths.content, element: <ContentPage /> },
            ],
          },
          {
            element: <RequireRole allowedRoles={STAFF_ROLES} />,
            children: [{ path: paths.reports, element: <ReportsPage /> }],
          },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
