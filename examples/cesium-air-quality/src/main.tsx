/**
 * Application entry point.
 * Sets up Cesium Ion token (optional) and CSS imports.
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import {App} from './App';

// Cesium widgets CSS for timeline/animation controls
import 'cesium/Build/Cesium/Widgets/widgets.css';

// Tailwind + sqlrooms preset
import './index.css';

// Optional: Cesium Ion token (enables Bing imagery + world terrain).
// Without a token the demo falls back to OpenStreetMap + flat ellipsoid,
// which is enough for the air-quality story.
import {Ion} from 'cesium';
Ion.defaultAccessToken = import.meta.env.VITE_CESIUM_ION_TOKEN ?? '';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
