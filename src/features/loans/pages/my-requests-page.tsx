import { LoanList } from '../components/loan-list';

export function MyRequests() {
  return (
    <>
      <h1 className="my-6 text-4xl font-bold tracking-tight break-words sm:text-5xl">
        My requests
      </h1>
      <LoanList scope="mine" />
    </>
  );
}
