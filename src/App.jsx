import { RouterProvider } from 'react-router-dom';
import { router } from './app/router';
import { AuthProvider } from './app/providers/AuthProvider';
import { ToastProvider } from './app/providers/ToastProvider';

function App() {
  return (
    <ToastProvider>
      <AuthProvider><RouterProvider router={router} /></AuthProvider>
    </ToastProvider>
  );
}

export default App;
