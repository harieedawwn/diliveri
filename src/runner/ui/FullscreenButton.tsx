// Fullscreen toggle (spec v6). Rendered only where the Fullscreen API exists; placed in the pause panel (P27 adds it to Settings).
import { useEffect, useState } from 'react';
import { VI } from '../../content/vi';
import { canFullscreen, isFullscreen, onFullscreenChange, toggleFullscreen } from '../platform/fullscreen';
import { Btn } from './Kit';

export function FullscreenButton({ style }: { style?: React.CSSProperties }) {
  const [on, setOn] = useState(isFullscreen);
  useEffect(() => onFullscreenChange(() => setOn(isFullscreen())), []);
  if (!canFullscreen()) return null;
  return <Btn tone="sec" className="ui-wide" data-testid="fullscreen" style={style} onClick={toggleFullscreen}>{on ? VI.platform.fullscreenOff : VI.platform.fullscreenOn}</Btn>;
}
