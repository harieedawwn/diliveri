// Zalo / Facebook in-app browser banner (main screen) and the iOS "add to home screen" hint (after the first run). Dismiss persists.
import { useState } from 'react';
import { VI } from '../../content/vi';
import { flag, isInApp, setFlag } from '../platform/env';

function Dismissable({ id, text, testid }: { id: string; text: string; testid: string }) {
  const [hidden, setHidden] = useState(() => flag(id));
  if (hidden) return null;
  return (
    <div className="ui-pill ui-inapp" role="note" data-testid={testid}>
      <span>{text}</span>
      <button type="button" className="ui-inapp-x" aria-label={VI.platform.dismiss} data-testid={`${testid}-x`} onClick={() => { setFlag(id); setHidden(true); }}>
        <span aria-hidden>×</span>
      </button>
    </div>
  );
}
export function InAppBanner() {
  return isInApp() ? <Dismissable id="inapp" text={VI.platform.inApp} testid="inapp-banner" /> : null;
}
export function IosHint({ show }: { show: boolean }) {
  return show ? <Dismissable id="iosHint" text={VI.platform.iosHint} testid="ios-hint" /> : null;
}
