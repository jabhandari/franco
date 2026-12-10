import React from 'react';
import { Flame } from 'lucide-react';

export type FlamePopProps = {
  size?: 'sm' | 'lg';
};

// FRA-292 (from FRA-238): the small flame that pops in and settles when an
// answer was recorded toward the streak. Decorative; reduced motion skips
// the animation.
export function FlamePop({ size = 'sm' }: FlamePopProps) {
  return (
    <span className={`flame-pop flame-pop--${size}`} aria-hidden="true">
      <Flame size={size === 'lg' ? 28 : 18} />
    </span>
  );
}
