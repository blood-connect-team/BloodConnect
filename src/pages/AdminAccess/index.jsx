import { Link } from 'react-router-dom';
import { Card } from '../../components/common/Card';

export default function AdminAccess() {
  return <Card as="section" className="mx-auto max-w-3xl rounded-3xl p-6">
    <h1 className="text-2xl font-extrabold">Admin access</h1>
    <p className="mt-3 text-sm text-gray-600">Your app-admin role is active. Moderation tools will be available when the review queue is implemented.</p>
    <Link to="/dashboard" className="mt-4 inline-block font-bold text-red-700 underline">Back to dashboard</Link>
  </Card>;
}
