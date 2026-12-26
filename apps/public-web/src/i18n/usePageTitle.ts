import { useEffect } from "react";
import { useTranslation } from "react-i18next";

export function usePageTitle(title: string) {
  const { t } = useTranslation();
  const defaultTitle = t("meta.title");

  useEffect(() => {
    document.title = `${title} | WE LEAD`;
    return () => {
      document.title = defaultTitle;
    };
  }, [title, defaultTitle]);
}
