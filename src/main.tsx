import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './enhancements.css';
import './contact.css';

const loader = document.getElementById('loading-screen');
const root = createRoot(document.getElementById('root')!);

function reveal(){
  root.render(<App />);
  if (!loader) return;
  loader.classList.add('fade-out');
  window.setTimeout(() => loader.remove(), 750);
}

// Start the bulb and card drops as the loading screen fades.
const remaining = Number(loader?.dataset.reveal) - performance.now();
if (remaining > 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  window.setTimeout(reveal, remaining);
} else {
  reveal();
}
