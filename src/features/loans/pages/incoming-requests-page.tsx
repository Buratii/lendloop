import { LoanList } from '../components/loan-list';

export function IncomingRequests() {
  return (
    <>
      <h1 className="my-6 text-4xl font-bold tracking-tight break-words sm:text-5xl">
        Incoming requests
      </h1>
      <LoanList scope="incoming" />
    </>
  );
}
