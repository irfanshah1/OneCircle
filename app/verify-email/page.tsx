import { Suspense } from 'react';
import { VerifyEmailForm } from '@/components/VerifyEmailForm';

export const metadata = {
  title: 'Verify your email - OneCircle',
  description: 'Confirm your email address to finish setting up your OneCircle account',
};

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailForm />
    </Suspense>
  );
}