import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Quizpace — Platform Kuis Kelas Interaktif',
  description:
    'Platform kuis kelas interaktif dengan mode 1 device bersama dan mode device masing-masing untuk sekolah.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={inter.variable}>
      <body className="min-h-screen bg-[#F5F5FF] text-[#18182F] antialiased">
        {children}
      </body>
    </html>
  );
}
