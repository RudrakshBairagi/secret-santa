import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initAriaValidationSync, initCopyCommands } from './lib/copyUtils';
import App from './App';
import './styles.css';

initCopyCommands();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// Initialize aria-invalid / :user-invalid sync after initial render
requestAnimationFrame(() => initAriaValidationSync());
