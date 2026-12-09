'use client';

import { useParams } from 'next/navigation';
import { LoanDetails } from '@/features/loans/components/loan-details';
import type { Id } from '@convex/_generated/dataModel';

export default function LoanPage() {
  const { id } = useParams<{ id: string }>();
  return <LoanDetails loanId={id as Id<'loans'>} />;
}
