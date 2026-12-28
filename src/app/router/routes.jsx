
// Layouts
import { MainLayout } from '../layouts/MainLayout';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { ProtectedRoute } from './ProtectedRoute';
import { Page, Register, Login, Dashboard, EmergencyRequest, MyRequests, RequestDetail, RequestDetailsScreen, IncomingRequest, DonorHistory, ProfileSettings, Inbox, Admin, Policy, Unsubscribe } from './lazyPages';
import { AdminRoute } from './AdminRoute';


// Pages
import Landing from '../../pages/Landing';
import Launch from '../../pages/Launch';
import NotFound from '../../pages/NotFound';
import ErrorPage from '../../pages/ErrorPage';

export const routes = [
  {
    path: '/',
    element: <MainLayout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <Launch /> },
      { path: 'home', element: <Landing /> },
      { path: 'unsubscribe', element: <Page><Unsubscribe /></Page> },
      { path: 'login', element: <Page><Login /></Page> },
      { path: 'privacy', element: <Page><Policy type="privacy" /></Page> },
      { path: 'terms', element: <Page><Policy type="terms" /></Page> },
      { element: <ProtectedRoute />, children: [
        { element: <AdminRoute />, children: [{ path: 'admin', element: <Page><Admin /></Page> }] },
      ] },
      {
        // Logged in, profile not required yet: this is where the profile is completed.
        element: <ProtectedRoute requireProfile={false} />,
        children: [{ path: 'register', element: <Page><Register /></Page> }],
      },
      {
        // Creating a request needs an account and a profile (#25).
        element: <ProtectedRoute />,
        children: [{ path: 'request', element: <Page><EmergencyRequest /></Page> }, { path: 'profile', element: <Page><ProfileSettings /></Page> }],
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
          { path: 'requests/:requestId', handle: { dashboardScreen: 'tracking' }, element: <Page><RequestDetail /></Page> },
          { path: 'requests/:requestId/details', element: <Page><RequestDetailsScreen /></Page> },
          { path: 'incoming/:requestId', element: <Page><IncomingRequest /></Page> },
          { path: 'inbox', handle: { dashboardScreen: 'inbox' }, element: <Page><Inbox /></Page> },
          { path: 'history', handle: { dashboardScreen: 'history' }, element: <Page><DonorHistory /></Page> },

          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
];
