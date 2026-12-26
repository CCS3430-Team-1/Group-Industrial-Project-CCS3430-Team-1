import { FooterBar, HeaderBar, PageLayout } from "@welead/ui";
import { useTranslation } from "react-i18next";
import { Link, Outlet, ScrollRestoration } from "react-router";
import logo from "../assets/welead-logo.png";
import { WELEAD_SITE_URL, paths } from "../routes";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { useHeadingFocus } from "./useHeadingFocus";

/** Page frame shared by every public page: header, green main area, yellow footer band. */
export function Layout() {
  const { t } = useTranslation();
  useHeadingFocus();
  return (
    <>
      <PageLayout
        variant="public"
        maxWidth="full"
        className="site"
        skipToContentLabel={t("layout.skipToContent")}
        header={
          <HeaderBar
            tone="surface"
            className="site-header"
            brand={
              <a className="site-header__logo" href={WELEAD_SITE_URL}>
                <img src={logo} alt={t("layout.logoAlt")} width={130} height={24} />
              </a>
            }
            actions={
              <>
                <LanguageSwitcher />
                <a className="site-header__link" href={WELEAD_SITE_URL}>
                  {t("layout.siteLink")}
                </a>
              </>
            }
          />
        }
        footer={
          <FooterBar
            className="site-footer"
            left={t("layout.footerTagline")}
            right={t("layout.copyright", { year: new Date().getFullYear() })}
          >
            <Link className="site-footer__link" to={paths.privacy}>{t("layout.privacy")}</Link>
          </FooterBar>
        }
      >
        <Outlet />
      </PageLayout>
      <ScrollRestoration />
    </>
  );
}
