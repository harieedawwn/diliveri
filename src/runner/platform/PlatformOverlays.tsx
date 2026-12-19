// Overlays above the whole game: rotate prompt + "tap to reload" after WebGL context loss.
import { VI } from '../../content/vi';
import { RotateOverlay } from '../ui/RotateOverlay';
import { usePlatform } from './platformStore';

export function PlatformOverlays() {
  const lost = usePlatform((s) => s.contextLost);
  return (
    <>
      <RotateOverlay />
      {lost && (
        <button type="button" className="ui-platform ui-ctxlost" data-testid="context-lost" onClick={() => location.reload()}>
          <h2 className="ui-h ui-h2">{VI.platform.reload}</h2>
        </button>
      )}
    </>
  );
}
