import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { notificationSummary } from '../../utils/notificationResult';
import { SafetyNotice } from '../../components/common/SafetyNotice';
import { Card } from '../../components/common/Card';

export function RequestResult({ result, onNewRequest }) {
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#FFFBFB] px-4 py-10">
      <Card className="mx-auto max-w-xl rounded-3xl border-gray-100 p-8 text-center space-y-4">
        <CheckCircle2 size={48} className="mx-auto text-green-600" aria-hidden="true" />
        <h1 className="text-2xl font-extrabold text-gray-900">Your request is live</h1>
        {notificationSummary(result).map((message) => <p key={message} className="text-gray-600">{message}</p>)}
        <p className="text-sm text-gray-500">When a donor accepts, their name and phone appear on your dashboard. Only donors who accept share their contact details.</p>
        <p className="text-sm text-gray-500">Acceptances count toward the contact target. They do not confirm donated units. The hospital confirms the donation.</p>
        <SafetyNotice />
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link to={`/dashboard/requests/${result.id}`} className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700">View your request</Link>
          <Link to="/dashboard/requests" className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-bold text-gray-700">My requests</Link>
          <button type="button" onClick={onNewRequest} className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-bold text-gray-700">New request</button>
        </div>
      </Card>
    </div>
  );
}
