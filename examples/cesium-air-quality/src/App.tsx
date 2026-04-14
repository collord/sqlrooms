/**
 * Top-level App component.
 */

import React from 'react';
import {ThemeProvider} from '@sqlrooms/ui';
import {Room} from './Room';

export const App: React.FC = () => {
  return (
    <ThemeProvider defaultTheme="dark" storageKey="cesium-air-quality-theme">
      <Room />
    </ThemeProvider>
  );
};
