import { useTranslation } from "react-i18next";

export function ContentError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="content-error" role="alert">
      <p>{t("donation.content.error")}</p>
      <button type="button" className="wl-btn wl-btn--secondary wl-btn--sm" onClick={onRetry}>
        {t("donation.content.retry")}
      </button>
    </div>
  );
}
