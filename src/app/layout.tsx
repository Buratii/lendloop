import type { Metadata } from 'next';
import { ApplicationProviders } from '@/features/auth/components/application-providers';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'LendLoop', template: '%s | LendLoop' },
  description: 'Borrow what you need. Lend what you don’t.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en">
      <body>
        <ApplicationProviders>{children}</ApplicationProviders>
      </body>
    </html>
  );
}
