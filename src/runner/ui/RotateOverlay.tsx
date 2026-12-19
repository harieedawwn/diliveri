// "Xoay dọc để chơi": full-viewport kit surface, plain text only (spec v6). The run is paused by platform/lifecycle.
import { VI } from '../../content/vi';
import { usePlatform } from '../platform/platformStore';

export function RotateOverlay() {
  const landscape = usePlatform((s) => s.landscape);
  if (!landscape) return null;
  return (
    <div className="ui-platform ui-rotate" role="alert" data-testid="rotate-overlay">
      <h2 className="ui-h ui-h2">{VI.platform.rotate}</h2>
    </div>
  );
}
