
// Layouts
import { MainLayout } from '../layouts/MainLayout';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { ProtectedRoute } from './ProtectedRoute';
import { Page, Register, Login, Dashboard, EmergencyRequest, MyRequests, RequestDetail, Policy, Admin } from './lazyPages';

// Pages
import Landing from '../../pages/Landing';
import NotFound from '../../pages/NotFound';
import ErrorPage from '../../pages/ErrorPage';

export const routes = [
  {
    path: '/',
    element: <MainLayout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <Landing /> },
      { path: 'login', element: <Page><Login /></Page> },
      { path: 'privacy', element: <Page><Policy type="privacy" /></Page> },
      { path: 'terms', element: <Page><Policy type="terms" /></Page> },
      {
        // Logged in, profile not required yet: this is where the profile is completed.
        element: <ProtectedRoute requireProfile={false} />,
        children: [{ path: 'register', element: <Page><Register /></Page> }],
      },
      {
        // Creating a request needs an account and a profile (#25).
        element: <ProtectedRoute />,
        children: [{ path: 'request', element: <Page><EmergencyRequest /></Page> }],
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
          { index: true, element: <Page><Dashboard /></Page> },
          { path: 'requests', element: <Page><MyRequests /></Page> },
          { path: 'requests/:requestId', element: <Page><RequestDetail /></Page> },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
  {
    path: '/admin',
    element: <ProtectedRoute requireAdmin />,
    errorElement: <ErrorPage />,
    children: [
      {
        element: <DashboardLayout />,
        children: [{ index: true, element: <Page><Admin /></Page> }],
      },
    ],
  },
];
