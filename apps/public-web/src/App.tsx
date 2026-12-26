import { Navigate, type RouteObject } from "react-router";
import { Layout } from "./components/Layout";
import { CancelMonthlyPage } from "./pages/CancelMonthlyPage";
import { DonationPage } from "./pages/DonationPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PaymentReturnPage } from "./pages/PaymentReturnPage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { ResultPage } from "./pages/ResultPage";
import { paths } from "./routes";

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: paths.home, element: <Navigate to={paths.donation} replace /> },
      { path: paths.donation, element: <DonationPage /> },
      // Return URLs: report the return to the API, then move on to a result page (T17).
      { path: paths.vivaSuccess, element: <PaymentReturnPage result="success" /> },
      { path: paths.vivaFailure, element: <PaymentReturnPage result="failure" /> },
      { path: paths.stubReturn, element: <PaymentReturnPage result="success" /> },
      { path: paths.thankYou, element: <ResultPage variant="success" /> },
      { path: paths.failed, element: <ResultPage variant="failed" /> },
      { path: paths.cancelled, element: <ResultPage variant="cancelled" /> },
      { path: paths.cancelMonthly, element: <CancelMonthlyPage /> },
      { path: paths.privacy, element: <PrivacyPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];
