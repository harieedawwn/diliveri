// Small shared UI pieces: bevelled button (the face sinks on press; transform only), navy cash pill, screen header.
import { forwardRef, ReactNode } from 'react';
import { formatMoney } from '../../content/vi';
import { Icon, IconName } from './icons';

type Tone = 'cta' | 'mint' | 'navy' | 'cream';
interface BtnProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  tone?: Tone; icon?: IconName; iconAfter?: boolean; size?: 'xl' | 'md' | 'sm'; children?: ReactNode;
}
export function Btn({ tone = 'cta', icon, iconAfter, size = 'md', className = '', children, type = 'button', ...rest }: BtnProps) {
  const ic = icon ? <Icon name={icon} size={size === 'xl' ? 30 : size === 'md' ? 22 : 18} /> : null;
  return (
    <button type={type} className={`gm-btn gm-${tone} gm-${size} ${className}`} {...rest}>
      <span className="gm-face">{!iconAfter && ic}{children !== undefined && <span className="gm-label">{children}</span>}{iconAfter && ic}</span>
    </button>
  );
}

export const CashPill = forwardRef<HTMLDivElement, { amount: number; testid?: string; hidden?: boolean }>(function CashPill({ amount, testid, hidden }, ref) {
  return (
    <div ref={ref} className="gm-pill gm-cash" style={hidden ? { opacity: 0 } : undefined}>
      <Icon name="cash" size={26} />
      <b className="gm-num" data-testid={testid}>{formatMoney(amount)}</b>
    </div>
  );
});

/** Header row of a tab screen: back button + outlined title; the cash pill sits on the right (drawn by the shell). */
export function ScreenTitle({ title, onBack, backLabel }: { title: string; onBack: () => void; backLabel: string }) {
  return (
    <div className="gm-titlerow">
      <Btn tone="navy" size="sm" icon="back" aria-label={backLabel} className="gm-square" onClick={onBack} />
      <h2 className="gm-out gm-h2">{title}</h2>
    </div>
  );
}
