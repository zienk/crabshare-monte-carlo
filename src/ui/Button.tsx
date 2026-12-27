import type { Icon } from '@phosphor-icons/react';
import type { ButtonHTMLAttributes } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary: the one main action; plain: any other; quiet: small, beside a chart or a table. */
  kind?: 'primary' | 'plain' | 'quiet';
  icon?: Icon;
}

export function Button({ kind = 'plain', icon: Glyph, className = '', children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={`button button--${kind} ${className}`} {...rest}>
      {Glyph && <Glyph size={kind === 'quiet' ? 16 : 18} aria-hidden />}
      {children}
    </button>
  );
}
