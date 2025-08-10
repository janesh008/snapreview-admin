'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LoadingState } from '@/components/ui/LoadingSpinner';
import { performanceMonitor } from '@/lib/performance';

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    // Record initial page load performance
    const startTime = performance.now();
    
    // Redirect to dashboard on load
    router.push('/dashboard');
    
    // End performance measurement
    const duration = performance.now() - startTime;
    performanceMonitor.recordMetric('home-page-load', duration);
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <LoadingState message="Redirecting to dashboard..." />
    </div>
  );
}