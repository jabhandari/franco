import React from 'react';
import type { LucideIcon } from 'lucide-react';

export type IconButtonVariant = 'plain' | 'outline' | 'solid';

export type IconButtonProps = {
  icon: LucideIcon;
  // Accessible name, required: there is no visible text.
  label: string;
  variant?: IconButtonVariant;
  size?: 'sm' | 'md';
  href?: string;
  onClick?: React.MouseEventHandler<HTMLElement>;
  disabled?: boolean;
  type?: 'button' | 'submit';
  pressed?: boolean;
  key?: React.Key;
};

// v2 icon-only button (close, back, play audio). 44 px target at md.
export function IconButton({ icon: Icon, label, variant = 'outline', size = 'md', href, onClick, disabled = false, type = 'button', pressed }: IconButtonProps) {
  const className = `v2-icon-button v2-icon-button--${variant} v2-icon-button--${size}`;
  const icon = <Icon size={size === 'sm' ? 16 : 20} aria-hidden="true" />;
  if (href && !disabled) return <a className={className} href={href} aria-label={label} onClick={onClick}>{icon}</a>;
  return <button type={type} className={className} aria-label={label} aria-pressed={pressed} onClick={onClick} disabled={disabled}>{icon}</button>;
}
