import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../utils/cn";

export type ContainerSize = "sm" | "md" | "lg" | "xl" | "full";

export interface ContainerProps extends HTMLAttributes<HTMLDivElement> {
  size?: ContainerSize;
}

export function Container({ size = "lg", className, children, ...rest }: ContainerProps) {
  return (
    <div className={cn("wl-container", `wl-container--${size}`, className)} {...rest}>
      {children}
    </div>
  );
}

export interface HeaderBarProps extends HTMLAttributes<HTMLElement> {
  brand?: ReactNode;
  nav?: ReactNode;
  actions?: ReactNode;
  tone?: "primary" | "surface";
}

export function HeaderBar({
  brand,
  nav,
  actions,
  tone = "primary",
  className,
  ...rest
}: HeaderBarProps) {
  return (
    <header className={cn("wl-header", `wl-header--${tone}`, className)} {...rest}>
      <div className="wl-header__inner">
        {brand && <div className="wl-header__brand">{brand}</div>}
        {nav && <nav className="wl-header__nav">{nav}</nav>}
        {actions && <div className="wl-header__actions">{actions}</div>}
      </div>
    </header>
  );
}

export interface FooterBarProps extends HTMLAttributes<HTMLElement> {
  left?: ReactNode;
  right?: ReactNode;
}

export function FooterBar({ left, right, className, children, ...rest }: FooterBarProps) {
  return (
    <footer className={cn("wl-footer", className)} {...rest}>
      <div className="wl-footer__inner">
        {left && <div>{left}</div>}
        {children}
        {right && <div>{right}</div>}
      </div>
    </footer>
  );
}

export interface PageLayoutProps {
  header?: ReactNode;
  sidebar?: ReactNode;
  footer?: ReactNode;
  skipToContentLabel?: string;
  maxWidth?: ContainerSize;
  variant?: "public" | "admin";
  className?: string;
  children: ReactNode;
}

export function PageLayout({
  header,
  sidebar,
  footer,
  skipToContentLabel = "Skip to main content",
  maxWidth = "lg",
  variant = "public",
  className,
  children,
}: PageLayoutProps) {
  return (
    <div className={cn("wl-page", `wl-page--${variant}`, className)}>
      <a className="wl-skip-link" href="#wl-main-content">
        {skipToContentLabel}
      </a>
      {header}
      <div className={cn("wl-page__body", Boolean(sidebar) && "wl-page__body--with-sidebar")}>
        {sidebar && <aside className="wl-page__sidebar">{sidebar}</aside>}
        <main id="wl-main-content" className="wl-page__main">
          <Container size={maxWidth}>{children}</Container>
        </main>
      </div>
      {footer}
    </div>
  );
}

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  tone?: "surface" | "accent" | "primary";
}

export function Card({
  title,
  subtitle,
  actions,
  footer,
  tone = "surface",
  className,
  children,
  ...rest
}: CardProps) {
  const hasHeader = Boolean(title || subtitle || actions);

  return (
    <section className={cn("wl-card", `wl-card--${tone}`, className)} {...rest}>
      {hasHeader && (
        <div className="wl-card__header">
          <div>
            {title && <h2 className="wl-card__title">{title}</h2>}
            {subtitle && <p className="wl-card__subtitle">{subtitle}</p>}
          </div>
          {actions && <div>{actions}</div>}
        </div>
      )}
      <div className="wl-card__body">{children}</div>
      {footer && <div className="wl-card__footer">{footer}</div>}
    </section>
  );
}

export interface StackProps extends HTMLAttributes<HTMLDivElement> {
  direction?: "vertical" | "horizontal";
  gap?: "xs" | "sm" | "md" | "lg" | "xl";
  align?: "start" | "center" | "end" | "stretch";
  justify?: "start" | "center" | "end" | "between";
  wrap?: boolean;
}

export function Stack({
  direction = "vertical",
  gap = "md",
  align = "stretch",
  justify = "start",
  wrap = false,
  className,
  children,
  ...rest
}: StackProps) {
  return (
    <div
      className={cn(
        "wl-stack",
        `wl-stack--${direction}`,
        `wl-stack--gap-${gap}`,
        `wl-stack--align-${align}`,
        `wl-stack--justify-${justify}`,
        wrap && "wl-stack--wrap",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
