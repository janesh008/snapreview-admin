import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { GlobalStateProvider } from '@/contexts/GlobalStateProvider'
import { RouteGuard } from '@/components/auth/RouteGuard'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'QR Admin Panel',
  description: 'Admin panel for QR-based AI Review Platform',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className} suppressHydrationWarning>
        <GlobalStateProvider>
          <RouteGuard>
            {children}
          </RouteGuard>
        </GlobalStateProvider>
      </body>
    </html>
  )
}