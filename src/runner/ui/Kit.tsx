// Small shared UI pieces (docs/DESIGN.md): button, cash pill, screen header. Icons come from the kit (KitIcon) or glyphs.tsx.
import { forwardRef, ReactNode } from 'react';
import { formatMoney } from '../../content/vi';
import { KitIcon } from './KitIcon';

type Tone = 'primary' | 'sec' | 'teal';
interface BtnProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  tone?: Tone; size?: 'xl' | 'md' | 'sm'; round?: boolean; icon?: ReactNode; children?: ReactNode;
}
export function Btn({ tone = 'primary', size = 'md', round, icon, className = '', children, type = 'button', ...rest }: BtnProps) {
  const cls = ['ui-btn', tone === 'primary' ? '' : tone, size === 'md' ? '' : size, round ? 'round' : '', className].filter(Boolean).join(' ');
  return <button type={type} className={cls} {...rest}>{icon}{children !== undefined && <span>{children}</span>}</button>;
}

export const CashPill = forwardRef<HTMLDivElement, { amount: number; testid?: string; hidden?: boolean; numRef?: React.Ref<HTMLElement> }>(
  function CashPill({ amount, testid, hidden, numRef }, ref) {
    return (
      <div ref={ref} className="ui-pill ui-cash" style={hidden ? { opacity: 0 } : undefined}>
        <KitIcon name="ic_cash" size={28} />
        <b className="ui-num" ref={numRef} data-testid={testid}>{formatMoney(amount)}</b>
      </div>
    );
  },
);

/** Header row of a tab screen: back button + title; the cash pill sits on the right (drawn by the shell). */
export function ScreenTitle({ title, onBack, backLabel }: { title: string; onBack: () => void; backLabel: string }) {
  return (
    <div className="ui-titlerow">
      <Btn tone="sec" round aria-label={backLabel} data-testid="back" onClick={onBack} icon={<KitIcon name="ic_back" size={22} />} />
      <h2 className="ui-h ui-h2">{title}</h2>
    </div>
  );
}
