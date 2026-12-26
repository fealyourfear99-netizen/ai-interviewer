import { MotionConfig } from 'motion/react';
import { BrowserRouter } from 'react-router-dom';
import { AdminPage } from './AdminPage';

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AdminPage />
      </BrowserRouter>
    </MotionConfig>
  );
}
