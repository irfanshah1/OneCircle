import Link from 'next/link';

export const metadata = { title: 'Help & Support - OneCircle' };

const FAQS = [
  {
    q: 'How do I change who can see my profile?',
    a: "Go to your profile, open Edit Profile, and adjust the privacy setting for each section (like relationship status or family) individually.",
  },
  {
    q: 'How do I add or remove a friend?',
    a: 'Visit someone\u2019s profile and use the friend request button there, or manage pending requests from the Friends page.',
  },
  {
    q: 'How do I change my password?',
    a: 'Password changes aren\u2019t available from the app yet — reach out to support below and we\u2019ll help you directly.',
  },
  {
    q: 'How do I delete a post?',
    a: 'Open the \u2022\u2022\u2022 menu on any of your posts in the feed to edit or delete it.',
  },
];

export default function HelpPage() {
  return (
    <main className="min-h-screen px-4 py-10" style={{ background: 'var(--oc-paper)' }}>
      <div className="max-w-2xl mx-auto">
        <Link href="/feed" className="text-sm font-medium mb-6 inline-block" style={{ color: 'var(--oc-violet)' }}>
          &larr; Back to Feed
        </Link>

        <h1 className="font-display font-bold text-3xl mb-2" style={{ color: 'var(--oc-ink)' }}>
          Help &amp; Support
        </h1>
        <p className="oc-muted mb-8">Answers to common questions about using OneCircle.</p>

        <div className="space-y-3">
          {FAQS.map((item) => (
            <div key={item.q} className="oc-card p-4">
              <h2 className="font-semibold mb-1" style={{ color: 'var(--oc-ink)' }}>{item.q}</h2>
              <p className="text-sm oc-muted">{item.a}</p>
            </div>
          ))}
        </div>

        <div className="oc-card p-4 mt-6">
          <h2 className="font-semibold mb-1" style={{ color: 'var(--oc-ink)' }}>Still need help?</h2>
          <p className="text-sm oc-muted mb-3">Reach our support team directly and we'll get back to you.</p>
          <a href="mailto:support@onecircle.app" className="oc-btn-primary inline-block px-4 py-2 text-sm">
            Email support@onecircle.app
          </a>
        </div>
      </div>
    </main>
  );
}
