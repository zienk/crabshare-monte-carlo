import { Button, type ButtonProps } from '../../ui';

/** A button that stays dark while its choice is in force. */
export function Choice({ chosen, className = '', ...rest }: ButtonProps & { chosen: boolean }) {
  return <Button aria-pressed={chosen} className={`${chosen ? 'border-ink bg-ink text-white' : ''} ${className}`} {...rest} />;
}
