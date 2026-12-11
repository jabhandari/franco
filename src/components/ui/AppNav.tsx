import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { LogOut, Moon, Sun } from 'lucide-react';
import { NavButton, UserMenu } from './Nav';

export type AppNavItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  href: string;
  // Also in the phone tab bar.
  phone: boolean;
};

export type AppNavProps = {
  items: readonly AppNavItem[];
  activeId: string | null;
  onNavigate: (id: string) => void;
  homeHref: string;
  user: { name: string; level?: string | null };
  profileHref: string;
  profileActive: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLogout: () => void;
};

// App shell navigation (FRA-245): the sidebar (brand, primary nav, theme and
// log out, profile row) and, on phones, a top bar plus a bottom tab bar.
export function AppNav({ items, activeId, onNavigate, homeHref, user, profileHref, profileActive, theme, onToggleTheme, onLogout }: AppNavProps) {
  const ThemeIcon = theme === 'dark' ? Sun : Moon;
  const themeLabel = theme === 'dark' ? 'Light mode' : 'Dark mode';
  return (
    <>
      <aside className="v2-app-nav">
        <a
          className="v2-app-nav__brand"
          href={homeHref}
          aria-label="Franco, today"
          onClick={event => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onNavigate('home');
          }}
        >
          <span className="v2-app-nav__mark" aria-hidden="true">fr</span>
          <span className="v2-app-nav__name" aria-hidden="true">Franco</span>
        </a>
        <nav className="v2-app-nav__links" aria-label="Main navigation">
          {items.map(item => (
            <NavButton key={item.id} icon={item.icon} label={item.label} href={item.href} active={item.id === activeId} onNavigate={() => onNavigate(item.id)} />
          ))}
        </nav>
        <div className="v2-app-nav__actions">
          <button type="button" className="v2-app-nav__action" onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
            <ThemeIcon size={18} aria-hidden="true" />
            <span>{themeLabel}</span>
          </button>
          <button type="button" className="v2-app-nav__action" onClick={onLogout}>
            <LogOut size={18} aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
        <UserMenu name={user.name} level={user.level} href={profileHref} active={profileActive} onOpen={() => onNavigate('profile')} />
      </aside>
      <nav className="v2-tab-bar" aria-label="Phone navigation">
        {items.filter(item => item.phone).map(item => (
          <NavButton key={item.id} variant="tab" icon={item.icon} label={item.label} href={item.href} active={item.id === activeId} onNavigate={() => onNavigate(item.id)} />
        ))}
      </nav>
    </>
  );
}
