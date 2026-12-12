import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BidManagerApp } from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BidManagerApp />
  </StrictMode>
);
