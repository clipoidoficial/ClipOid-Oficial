import '@fontsource-variable/inter';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { tokensToCss } from './design/tokens';

// Las variables CSS salen de tokens.ts: una sola fuente para la marca
const style = document.createElement('style');
style.id = 'design-tokens';
style.textContent = tokensToCss();
document.head.prepend(style);

const root = document.getElementById('root');
if (!root) throw new Error('Falta el elemento #root');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
