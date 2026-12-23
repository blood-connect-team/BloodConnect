import { lazy, Suspense } from 'react';
import { Loader } from '../../components/common/Loader';

export const Register = lazy(() => import('../../pages/Register'));
export const Login = lazy(() => import('../../pages/Login'));
export const Dashboard = lazy(() => import('../../pages/Dashboard'));
export const EmergencyRequest = lazy(() => import('../../pages/EmergencyRequest'));
export const MyRequests = lazy(() => import('../../pages/MyRequests'));
export const History = lazy(() => import('../../pages/History'));
export const RequestDetail = lazy(() => import('../../pages/RequestDetail'));
export const Policy = lazy(() => import('../../pages/Policy'));

export function Page({ children }) {
  return <Suspense fallback={<div role="status" aria-label="Loading page"><Loader /></div>}>{children}</Suspense>;
}
