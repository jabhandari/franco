import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { AppLink, type NavigateHandler } from './AppLink';

// App buttons (FRA-243): solid (the primary action), secondary, ghost and
// link, in sizes sm and md. wide stretches full width. With href the button
// renders a link that looks like it. No className/style escape hatches.
//
// FRA-320: `primary` and `text` are deprecated aliases of solid and link,
// kept only until open branches that still pass them land. New code uses
// the v2 names.
export type ButtonVariant = 'solid' | 'secondary' | 'ghost' | 'link';
export type DeprecatedButtonVariant = 'primary' | 'text';
export type ButtonSize = 'sm' | 'md';

// Aria attribute values are caller-provided primitives by definition.
type AriaValue = string | number | boolean | undefined;

const ALIAS: Record<DeprecatedButtonVariant, ButtonVariant> = { primary: 'solid', text: 'link' };

function resolveVariant(variant: ButtonVariant | DeprecatedButtonVariant): ButtonVariant {
  return variant === 'primary' || variant === 'text' ? ALIAS[variant] : variant;
}

export type ButtonProps = {
  variant?: ButtonVariant | DeprecatedButtonVariant;
  size?: ButtonSize;
  wide?: boolean;
  // A pressed toggle (secondary): the selected answer-mode or filter.
  active?: boolean;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  loading?: boolean;
  icon?: LucideIcon | null;
  iconSize?: number;
  iconPosition?: 'before' | 'after';
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  // Render a link that looks like this button. With onNavigate,
  // plain clicks stay in the app; modified clicks open a new tab as usual.
  href?: string;
  onNavigate?: NavigateHandler;
  children?: React.ReactNode;
  // The <button>, for callers that move focus to it (the lesson player's
  // Continue after an answer is checked).
  ref?: React.Ref<HTMLButtonElement>;
  key?: React.Key;
  // Extra props spread onto the <button> (e.g. aria-label), but only
  // aria-* attributes are part of the contract.
  [ariaProp: `aria-${string}`]: AriaValue;
};

export function Button({
  variant = 'solid',
  size = 'md',
  wide = false,
  active = false,
  type = 'button',
  disabled = false,
  loading = false,
  icon: Icon = null,
  iconSize = 18,
  iconPosition = 'before',
  href,
  onNavigate,
  onClick,
  children,
  ref,
  ...rest
}: ButtonProps) {
  const look = resolveVariant(variant);
  const classes = ['v2-button', `v2-button--${look}`, `v2-button--${size}`, wide ? 'v2-button--wide' : '', active ? 'v2-button--active' : '']
    .filter(Boolean)
    .join(' ');
  const iconNode = Icon ? <Icon size={iconSize} aria-hidden="true" /> : null;
  if (href) {
    return (
      <AppLink className={classes} href={href} onNavigate={onNavigate} {...rest}>
        {iconPosition === 'before' && iconNode}
        {children}
        {iconPosition === 'after' && iconNode}
      </AppLink>
    );
  }
  return (
    <button ref={ref} type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} onClick={onClick} {...rest}>
      {iconPosition === 'before' && iconNode}
      {children}
      {iconPosition === 'after' && iconNode}
    </button>
  );
}
