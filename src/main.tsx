// Fowl Play entry: the app shell lives in src/ui, state and flows in src/app.
import { render } from 'preact';
import './ui/styles.css';
import { App } from './ui/App';
import * as session from './app/session';
import * as stage from './app/stage';
import * as saveMod from './app/save';

render(<App />, document.getElementById('app')!);

// development-only handle for automated play-testing (stripped from production builds)
if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__fp = { session, stage, save: saveMod };
