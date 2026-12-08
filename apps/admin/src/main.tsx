import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createApi } from './api/client';
import { App } from './App';

const container = document.getElementById('root');

if (container === null) {
  throw new Error('Missing #root element');
}

// Same origin: in production the reverse proxy routes /api to the API, in development Vite does.
// Tokens live in sessionStorage, so closing the tab signs out.
const api = createApi(window.location.origin, window.sessionStorage);

createRoot(container).render(
  <StrictMode>
    <App api={api} />
  </StrictMode>,
);
