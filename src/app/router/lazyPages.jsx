import { lazy, Suspense } from 'react';
import { Loader } from '../../components/common/Loader';
import { importRoute } from './routeImport';

export const Register = lazy(() => importRoute(() => import('../../pages/Register'), 'Register'));
export const Login = lazy(() => importRoute(() => import('../../pages/Login'), 'Login'));
export const Dashboard = lazy(() => importRoute(() => import('../../pages/Dashboard'), 'Dashboard'));
export const EmergencyRequest = lazy(() => importRoute(() => import('../../pages/EmergencyRequest'), 'EmergencyRequest'));
export const MyRequests = lazy(() => importRoute(() => import('../../pages/MyRequests'), 'MyRequests'));
export const RequestDetail = lazy(() => importRoute(() => import('../../pages/RequestDetail'), 'RequestDetail'));
export const RequestDetailsScreen = lazy(() => importRoute(() => import('../../pages/RequestDetails'), 'RequestDetails'));
export const IncomingRequest = lazy(() => importRoute(() => import('../../pages/IncomingRequest'), 'IncomingRequest'));
export const Inbox = lazy(() => importRoute(() => import('../../pages/Inbox'), 'Inbox'));
export const DonorHistory = lazy(() => importRoute(() => import('../../pages/DonorHistory'), 'DonorHistory'));

export const Policy = lazy(() => importRoute(() => import('../../pages/Policy'), 'Policy'));
export const Admin = lazy(() => importRoute(() => import('../../pages/Admin'), 'Admin'));
export const Unsubscribe = lazy(() => importRoute(() => import('../../pages/Unsubscribe'), 'Unsubscribe'));

export function Page({ children }) {
  return <Suspense fallback={<div role="status" aria-label="Loading page"><Loader /></div>}>{children}</Suspense>;
}
export const ProfileSettings = lazy(() => importRoute(() => import('../../pages/ProfileSettings'), 'ProfileSettings'));
