import { lazy, Suspense } from 'react';
import { Loader } from '../../components/common/Loader';

export const Register = lazy(() => import('../../pages/Register'));
export const Login = lazy(() => import('../../pages/Login'));
export const Dashboard = lazy(() => import('../../pages/Dashboard'));
export const EmergencyRequest = lazy(() => import('../../pages/EmergencyRequest'));
export const MyRequests = lazy(() => import('../../pages/MyRequests'));
export const RequestDetail = lazy(() => import('../../pages/RequestDetail'));
export const RequestDetailsScreen = lazy(() => import('../../pages/RequestDetails'));
export const IncomingRequest = lazy(() => import('../../pages/IncomingRequest'));
export const Inbox = lazy(() => import('../../pages/Inbox'));
export const DonorHistory = lazy(() => import('../../pages/DonorHistory'));

export const Policy = lazy(() => import('../../pages/Policy'));
export const Admin = lazy(() => import('../../pages/Admin'));
export const Unsubscribe = lazy(() => import('../../pages/Unsubscribe'));

export function Page({ children }) {
  return <Suspense fallback={<div role="status" aria-label="Loading page"><Loader /></div>}>{children}</Suspense>;
}
export const ProfileSettings = lazy(() => import('../../pages/ProfileSettings'));
