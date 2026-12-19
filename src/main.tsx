import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {PlatformOverlays} from './runner/platform/PlatformOverlays';
import {installLifecycle} from './runner/platform/lifecycle';
import {installFirstTap} from './runner/platform/firstTap';
import {registerSW} from './runner/platform/sw';

installLifecycle();
installFirstTap();
registerSW();

createRoot(document.getElementById('root')!).render(<App />);
// Platform overlays live in their own root so they sit above everything (rotate prompt, context lost).
const host = document.createElement('div');
host.id = 'platform-root';
document.body.appendChild(host);
createRoot(host).render(<PlatformOverlays />);
