import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { inAppClick } from './AppLink';

export type NavButtonVariant = 'sidebar' | 'tab';

export type NavButtonProps = {
  icon: LucideIcon;
  label: string;
  href: string;
  active?: boolean;
  onNavigate: () => void;
  variant?: NavButtonVariant;
  key?: React.Key;
};

// One navigation link for the sidebar and the phone tab bar (FRA-245): a real
// link (so it can open in a new tab) with aria-current on the active one.
export function NavButton({ icon: Icon, label, href, active = false, onNavigate, variant = 'sidebar' }: NavButtonProps) {
  return (
    <a
      className={`v2-nav-link v2-nav-link--${variant}`}
      href={href}
      aria-current={active ? 'page' : undefined}
      onClick={event => {
        if (!inAppClick(event)) return;
        event.preventDefault();
        onNavigate();
      }}
    >
      <Icon size={variant === 'tab' ? 20 : 18} aria-hidden="true" />
      <span className="v2-nav-link__label">{label}</span>
    </a>
  );
}

export type UserMenuProps = {
  name: string;
  level?: string | null;
  href: string;
  active?: boolean;
  onOpen: () => void;
};

// Profile row at the bottom of the sidebar; on phones only the avatar shows.
export function UserMenu({ name, level, href, active = false, onOpen }: UserMenuProps) {
  const initial = Array.from(name.trim())[0]?.toUpperCase() || 'F';
  return (
    <a
      className="v2-user-menu"
      href={href}
      aria-current={active ? 'page' : undefined}
      aria-label={`Profile: ${name}, ${level ? `level ${level}` : 'not placed yet'}`}
      onClick={event => {
        if (!inAppClick(event)) return;
        event.preventDefault();
        onOpen();
      }}
    >
      <span className="v2-user-menu__avatar" aria-hidden="true">{initial}</span>
      <span className="v2-user-menu__text" aria-hidden="true">
        <strong className="v2-user-menu__name">{name}</strong>
        <span className="v2-user-menu__level">{level ? `${level} · French learner` : 'Not placed yet'}</span>
      </span>
    </a>
  );
}
