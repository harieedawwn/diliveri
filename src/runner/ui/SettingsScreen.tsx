// CÀI ĐẶT tab + the same rows inside the pause panel: sound on/off, minimap corner.
import { VI } from '../../content/vi';
import { sound } from '../../audio/sound';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { Glyph } from './glyphs';
import { KitIcon } from './KitIcon';
import { ScreenTitle } from './Kit';

const T = VI.runner;
const S = T.settings;

function Seg<V extends string>({ value, options, onPick, testid }: { value: V; options: Array<[V, string]>; onPick: (v: V) => void; testid: string }) {
  return (
    <div className="ui-seg" role="radiogroup" data-testid={testid}>
      {options.map(([v, label]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => { if (v !== value) onPick(v); }}>{label}</button>
      ))}
    </div>
  );
}

export function SettingsRows({ game, from = 0 }: { game: Game; from?: number }) {
  const soundOn = useRunStore((s) => s.soundOn);
  const mapPos = useRunStore((s) => s.minimapPos);
  const setSound = (on: boolean) => {
    sound.setMuted(!on); useRunStore.getState().patch({ soundOn: on });
    try { localStorage.setItem('diliveri.runner.sound', on ? '1' : '0'); } catch { /* private mode */ }
    game.sfx('button');
  };
  return (
    <>
      <div className="ui-card ui-set" style={{ ['--i' as string]: from }}>
        <span className="ui-set-ic"><Glyph name={soundOn ? 'sound_on' : 'sound_off'} size={28} /></span><span>{S.sound}</span>
        <Seg testid="sound" value={soundOn ? 'on' : 'off'} options={[['on', S.on], ['off', S.off]]} onPick={(v) => setSound(v === 'on')} />
      </div>
      <div className="ui-card ui-set" style={{ ['--i' as string]: from + 1 }}>
        <span className="ui-set-ic"><KitIcon name="ic_map" size={28} /></span><span>{S.minimap}</span>
        <Seg testid="map-pos" value={mapPos} options={[['tl', S.mapTop], ['bl', S.mapBottom]]} onPick={(v) => { game.sfx('button'); game.setMinimapPos(v); }} />
      </div>
    </>
  );
}

export function SettingsScreen({ game }: { game: Game }) {
  return (
    <div className="ui-screen" data-testid="settings-panel">
      <div className="ui-head"><ScreenTitle title={S.title} backLabel={T.back} onBack={() => { game.sfx('button'); game.openTab('main'); }} /></div>
      <div className="ui-scroll mo-stagger"><SettingsRows game={game} /></div>
    </div>
  );
}
