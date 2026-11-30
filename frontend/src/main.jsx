import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './i18n';
import App from './App.jsx';
import './styles/global.css';
import './styles/components.css';

/* Entry point: React takes over the <div id="root"> in index.html.
   BrowserRouter lets the app change pages without reloading. */
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
