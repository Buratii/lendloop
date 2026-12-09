export function FeedbackMessage({ message }: { message: string }) {
  return (
    <p className="my-2 break-words empty:m-0" role="status">
      {message}
    </p>
  );
}
