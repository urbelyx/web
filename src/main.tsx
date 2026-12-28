import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { brand } from './ui/brand';
import './styles/fonts.css';
import './styles/shell.css';
import './styles/tasks.css';
import './styles/card.css';
import './styles/signals.css';
import './styles/admin.css';
import './styles/calendar.css';
import './styles/auth.css';
import './styles/narrow.css';

document.title = brand;
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
