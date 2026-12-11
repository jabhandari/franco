import React from 'react';

// In-app links for the library (not exported from the barrel). A real <a>,
// so it can open in a new tab; with onNavigate, plain left clicks stay in
// the app instead of reloading the page.

export type NavigateHandler = (href: string) => void;

// Plain left clicks navigate in the app; modified clicks (new tab, new
// window) and other buttons keep the browser's link behaviour.
export function inAppClick(event: React.MouseEvent<HTMLAnchorElement>): boolean {
  return !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

type AriaValue = string | number | boolean | undefined;

export type AppLinkProps = {
  href: string;
  onNavigate?: NavigateHandler;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
  // Internal: the calling library component's own class, never a caller's.
  className: string;
  children?: React.ReactNode;
  [ariaProp: `aria-${string}`]: AriaValue;
};

export function AppLink({ href, onNavigate, onClick, className, children, ...aria }: AppLinkProps) {
  return (
    <a
      className={className}
      href={href}
      {...aria}
      onClick={event => {
        onClick?.(event);
        if (!onNavigate || !inAppClick(event)) return;
        event.preventDefault();
        onNavigate(href);
      }}
    >
      {children}
    </a>
  );
}
