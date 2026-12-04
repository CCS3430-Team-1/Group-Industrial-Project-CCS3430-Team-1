import { useState, type FormEvent } from "react";
import {
  Button,
  Card,
  FooterBar,
  FormErrorSummary,
  HeaderBar,
  Input,
  PageLayout,
  Stack,
  StatusBadge,
  type FormErrorItem,
} from "@welead/ui";
import { Navigate, useLocation, useNavigate } from "react-router";
import { AuthApiError } from "../api/auth";
import { useAuth } from "../auth/AuthContext";
import { SessionLoadingScreen, type LoginRedirectState } from "../auth/RouteGuards";
import { getPostLoginDestination, paths } from "../routes";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FIELD_META: Record<string, { label: string; id: string }> = {
  email: { label: "Work email", id: "admin-email" },
  password: { label: "Password", id: "admin-password" },
};

function formatRateLimitMessage(baseMessage: string, retryAfterSeconds?: number): string {
  if (!retryAfterSeconds) return baseMessage;
  if (retryAfterSeconds < 60) {
    return `${baseMessage} Try again in ${retryAfterSeconds} seconds.`;
  }
  const minutes = Math.ceil(retryAfterSeconds / 60);
  return `${baseMessage} Try again in about ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}

export function LoginPage() {
  const { user, status, sessionError, signedOut, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const redirectState = (location.state as LoginRedirectState | null) ?? null;
  const requestedPath = redirectState?.from ?? null;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [summaryErrors, setSummaryErrors] = useState<FormErrorItem[]>([]);
  const [summaryMessage, setSummaryMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (status === "loading") {
    return <SessionLoadingScreen />;
  }

  if (status === "authenticated" && user) {
    return <Navigate to={getPostLoginDestination(user.role, requestedPath)} replace />;
  }

  const validateClientSide = (): boolean => {
    const trimmedEmail = email.trim();
    const nextFieldErrors: { email?: string; password?: string } = {};
    const nextSummary: FormErrorItem[] = [];

    if (!trimmedEmail) {
      nextFieldErrors.email = "Enter your work email.";
      nextSummary.push({
        field: "Work email",
        message: nextFieldErrors.email,
        fieldId: "admin-email",
      });
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextFieldErrors.email = "Enter a valid work email address.";
      nextSummary.push({
        field: "Work email",
        message: nextFieldErrors.email,
        fieldId: "admin-email",
      });
    }

    if (password.length === 0) {
      nextFieldErrors.password = "Enter your password.";
      nextSummary.push({
        field: "Password",
        message: nextFieldErrors.password,
        fieldId: "admin-password",
      });
    }

    setFieldErrors(nextFieldErrors);
    setSummaryErrors(nextSummary);
    setSummaryMessage(null);
    return nextSummary.length === 0;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    if (!validateClientSide()) {
      return;
    }

    setIsSubmitting(true);
    setFieldErrors({});
    setSummaryErrors([]);
    setSummaryMessage(null);

    try {
      const authenticatedUser = await login({ email: email.trim(), password });
      const destination = getPostLoginDestination(authenticatedUser.role, requestedPath);
      navigate(destination, { replace: true });
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (err.code === "VALIDATION_ERROR" && err.details.length > 0) {
          const nextFieldErrors: { email?: string; password?: string } = {};
          const nextSummary: FormErrorItem[] = err.details.map((detail) => {
            const meta = detail.field ? FIELD_META[detail.field] : undefined;
            if (detail.field === "email" && !nextFieldErrors.email) {
              nextFieldErrors.email = detail.message;
            }
            if (detail.field === "password" && !nextFieldErrors.password) {
              nextFieldErrors.password = detail.message;
            }
            return {
              ...(meta ? { field: meta.label, fieldId: meta.id } : detail.field ? { field: detail.field } : {}),
              message: detail.message,
            };
          });
          setFieldErrors(nextFieldErrors);
          setSummaryErrors(nextSummary);
          setSummaryMessage(null);
        } else if (err.status === 429 || err.code === "RATE_LIMITED") {
          setSummaryMessage(formatRateLimitMessage(err.message, err.retryAfterSeconds));
        } else {
          setSummaryMessage(err.message);
        }
      } else {
        setSummaryMessage("Unable to sign in right now. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const showSignedOutNotice = Boolean(redirectState?.signedOut || signedOut);
  const showRedirectNotice =
    !showSignedOutNotice &&
    Boolean(requestedPath) &&
    requestedPath !== paths.home &&
    requestedPath !== paths.login;

  const effectiveErrorMessage = summaryMessage ?? (summaryErrors.length === 0 ? sessionError : null);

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
      <div className="admin-login-wrap">
        <Stack gap="md">
          <div>
            <h1 className="admin-login-heading">Staff sign in</h1>
            <p className="admin-login-intro">
              Sign in with your WE LEAD manager or reporter account.
            </p>
          </div>

          {showSignedOutNotice && (
            <div className="admin-login-notice" role="status">
              You have been signed out.
            </div>
          )}

          {showRedirectNotice && !showSignedOutNotice && (
            <div className="admin-login-notice" role="status">
              Please sign in to access the requested page.
            </div>
          )}

          <Card tone="surface">
            <form onSubmit={handleSubmit} noValidate>
              <Stack gap="md">
                <FormErrorSummary
                  title="Unable to sign in"
                  message={effectiveErrorMessage}
                  errors={summaryErrors}
                  onDismiss={() => {
                    setSummaryErrors([]);
                    setSummaryMessage(null);
                  }}
                />

                <Input
                  id="admin-email"
                  name="email"
                  label="Work email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@welead.org"
                  required
                  disabled={isSubmitting}
                  value={email}
                  error={fieldErrors.email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (fieldErrors.email) {
                      setFieldErrors((prev) => ({ ...prev, email: undefined }));
                    }
                  }}
                />

                <Input
                  id="admin-password"
                  name="password"
                  label="Password"
                  type="password"
                  autoComplete="current-password"
                  required
                  disabled={isSubmitting}
                  value={password}
                  error={fieldErrors.password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: undefined }));
                    }
                  }}
                />

                <Button type="submit" variant="primary" fullWidth loading={isSubmitting}>
                  {isSubmitting ? "Signing in…" : "Sign in"}
                </Button>
              </Stack>
            </form>
          </Card>
        </Stack>
      </div>
    </PageLayout>
  );
}
