
// Layouts
import { MainLayout } from '../layouts/MainLayout';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { ProtectedRoute } from './ProtectedRoute';

// Pages
import Landing from '../../pages/Landing';
import Register from '../../pages/Register';
import Login from '../../pages/Login';
import Dashboard from '../../pages/Dashboard';
import EmergencyRequest from '../../pages/EmergencyRequest';
import NotFound from '../../pages/NotFound';
import ErrorPage from '../../pages/ErrorPage';
import MyRequests from '../../pages/MyRequests';
import RequestDetail from '../../pages/RequestDetail';

export const routes = [
  {
    path: '/',
    element: <MainLayout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <Landing /> },
      { path: 'login', element: <Login /> },
      {
        // Logged in, profile not required yet: this is where the profile is completed.
        element: <ProtectedRoute requireProfile={false} />,
        children: [{ path: 'register', element: <Register /> }],
      },
      {
        // Creating a request needs an account and a profile (#25).
        element: <ProtectedRoute />,
        children: [{ path: 'request', element: <EmergencyRequest /> }],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
  {
    path: '/dashboard',
    element: <ProtectedRoute />,
    errorElement: <ErrorPage />,
    children: [
      {
        element: <DashboardLayout />,
        children: [
          { index: true, element: <Dashboard /> },
          { path: 'requests', element: <MyRequests /> },
          { path: 'requests/:requestId', element: <RequestDetail /> },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
];
