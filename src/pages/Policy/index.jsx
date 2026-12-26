import { Link } from 'react-router-dom';

const privacy = [
  ['Information you provide', 'Your account uses an email address and password. We verify your email when you first register. Your profile includes your name and phone number. A donor profile can also include blood group, city, area, availability and self-reported donation history. A request includes hospital, city, blood group, urgency, units and a contact number. Optional notes, address, map pin and private reference may also be entered. Avoid patient medical details in notes or references.'],
  ['Who can see it', 'Donors cannot be browsed in a public directory. Matching donors can see request details and donor notes. After a donor accepts, the app shares contact details between that donor and the requester. Your private reference is for you only.'],
  ['When access ends', 'Withdrawal or a finished, cancelled or expired request stops future access to shared contacts in the app. Someone may already have copied a number. The app cannot erase copies saved outside it.'],
  ['Storage and cleanup', 'Supabase provides account and database services. Cloudflare Pages hosts the web app. A daily cleanup removes the stored request contact number, private reference and notes once a request has been fulfilled, cancelled or expired for at least 30 days. This cleanup does not delete an active profile or an active request. Provider backups may have separate retention periods.'],
  ['Delete your account', 'Use Delete account on My Profile and confirm the action. The app closes your active requests, withdraws your donor acceptances and removes your stored account, profile, owned requests and device subscriptions. Other users may keep generic status notices without your contact details. Deletion cannot erase numbers already copied, emails already delivered or copies held under a provider’s backup policy.'],
  ['Alerts and devices', 'Matching donors can turn donor email alerts on or off in the dashboard. This choice is separate from availability and device notifications. Accounts without a donor profile receive status updates in the private inbox. Gmail currently sends donor email alerts; a sending result does not guarantee inbox receipt. Enabling browser push stores a subscription for that device. You can disable push in the app. Browser and device settings also affect notifications. Automatic WhatsApp alerts are planned.'],
  ['Questions and changes', 'You can update your profile, availability and pause date in the app. If you receive a donor alert email, its unsubscribe link can turn off donor email alerts. Your availability and dashboard matching stay unchanged. A public privacy contact will be added after the team confirms it.'],
];

const terms = [
  ['What the app does', 'Blood Connect helps people in Karachi share blood requests with matching voluntary donors. A match or acceptance does not guarantee a donation, a response time or medical suitability. Contact the hospital directly for urgent care.'],
  ['Use accurate information', 'Provide accurate request and profile details. Confirm the hospital and contact details before travelling or sharing information. Email verification does not verify a hospital or the medical need for a request.'],
  ['Respect privacy', 'Use shared contact details only to arrange the donation for the accepted request. Do not post private information in notes. Never request payment for a donation through the app.'],
  ['Donor decisions', 'Participation is voluntary. A donor can withdraw an acceptance. The hospital or blood bank decides whether donation is suitable. The app does not provide medical clearance.'],
  ['Service limits', 'The service is being developed and may be unavailable or incomplete. Matching donors can report a suspicious request for admin review. A report does not automatically hide the request. These draft terms need review before public use.'],
];

export default function Policy({ type }) {
  const isPrivacy = type === 'privacy';
  const title = isPrivacy ? 'Privacy' : 'Terms';
  return (
    <article className="mx-auto max-w-3xl space-y-6 px-5 py-12 text-gray-800 sm:px-8">
      <header>
        <p className="text-sm font-bold text-red-700">Draft · Pending review</p>
        <h1 className="mt-2 text-3xl font-extrabold text-gray-900">{title}</h1>
        <p className="mt-2 text-sm text-gray-600">This page describes the current app and clearly marks planned features. The team must review it before public launch.</p>
      </header>
      {(isPrivacy ? privacy : terms).map(([heading, body]) => (
        <section key={heading}>
          <h2 className="text-xl font-bold text-gray-900">{heading}</h2>
          <p className="mt-2 leading-relaxed">{body}</p>
        </section>
      ))}
      <nav aria-label="Policy links" className="flex flex-wrap gap-4 text-sm font-bold text-red-700 underline">
        <Link to="/">Home</Link>
        <Link to={isPrivacy ? '/terms' : '/privacy'}>{isPrivacy ? 'Terms' : 'Privacy'}</Link>
      </nav>
    </article>
  );
}
