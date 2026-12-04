import { Navigate, type RouteObject } from "react-router";
import { Layout } from "./components/Layout";
import { DonationPage } from "./pages/DonationPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PaymentReturnPage } from "./pages/PaymentReturnPage";
import { ResultPage } from "./pages/ResultPage";
import { paths } from "./routes";

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: paths.home, element: <Navigate to={paths.donation} replace /> },
      { path: paths.donation, element: <DonationPage /> },
      // Return URLs: T17 reports the return to the API and moves on to a result page.
      { path: paths.vivaSuccess, element: <PaymentReturnPage /> },
      { path: paths.vivaFailure, element: <PaymentReturnPage /> },
      { path: paths.stubReturn, element: <PaymentReturnPage /> },
      { path: paths.thankYou, element: <ResultPage variant="success" /> },
      { path: paths.failed, element: <ResultPage variant="failed" /> },
      { path: paths.cancelled, element: <ResultPage variant="cancelled" /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];
