import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { startLetters } from '@/app/letters';
import { startPwa } from '@/app/pwa';
import { router } from '@/app/router';
import { dropVisitorToken } from '@/services/storage';
import '@/styles/index.css';
import '@/styles/hud.css';
import '@/styles/lab.css';
import '@/styles/film.css';

startLetters();
dropVisitorToken();
createRoot(document.getElementById('root')!).render(<StrictMode><RouterProvider router={router} /></StrictMode>);
startPwa();
