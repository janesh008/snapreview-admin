import dynamic from 'next/dynamic';

// Dashboard components - lazy loaded
export const DynamicStatsCards = dynamic(
  () => import('@/components/dashboard/StatsCards').then(mod => ({ default: mod.StatsCards })),
  { 
    loading: () => null,
    ssr: true
  }
);

export const DynamicTrendsChart = dynamic(
  () => import('@/components/dashboard/TrendsChart').then(mod => ({ default: mod.TrendsChart })),
  { 
    loading: () => null,
    ssr: false // Charts don't need SSR
  }
);

export const DynamicRealtimeMetrics = dynamic(
  () => import('@/components/dashboard/RealtimeMetrics').then(mod => ({ default: mod.RealtimeMetrics })),
  { 
    loading: () => null,
    ssr: false
  }
);

// QR components - lazy loaded
export const DynamicQRGenerator = dynamic(
  () => import('@/components/qr/QRGenerator').then(mod => ({ default: mod.QRGenerator })),
  { 
    loading: () => null,
    ssr: false
  }
);

export const DynamicQRManagement = dynamic(
  () => import('@/components/qr/QRManagement').then(mod => ({ default: mod.QRManagement })),
  { 
    loading: () => null,
    ssr: false
  }
);

// User management components - lazy loaded
export const DynamicUserManagement = dynamic(
  () => import('@/components/users/UserManagement').then(mod => ({ default: mod.UserManagement })),
  { 
    loading: () => null,
    ssr: false
  }
);

export const DynamicActivityLog = dynamic(
  () => import('@/components/users/ActivityLog').then(mod => ({ default: mod.ActivityLog })),
  { 
    loading: () => null,
    ssr: false
  }
);

// Heavy chart components - lazy loaded
export const DynamicChart = dynamic(
  () => import('recharts').then((mod) => mod.ResponsiveContainer as any),
  {
    loading: () => null,
    ssr: false
  }
);

export const DynamicPieChart = dynamic(
  () => import('recharts').then((mod) => mod.PieChart as any),
  {
    loading: () => null,
    ssr: false
  }
);

export const DynamicPie = dynamic(
  () => import('recharts').then((mod) => mod.Pie as any),
  {
    loading: () => null,
    ssr: false
  }
);

export const DynamicCell = dynamic(
  () => import('recharts').then((mod) => mod.Cell as any),
  {
    loading: () => null,
    ssr: false
  }
);

export const DynamicLegend = dynamic(
  () => import('recharts').then((mod) => mod.Legend as any),
  {
    loading: () => null,
    ssr: false
  }
);

export const DynamicTooltip = dynamic(
  () => import('recharts').then((mod) => mod.Tooltip as any),
  {
    loading: () => null,
    ssr: false
  }
);

export const DynamicBarChart = dynamic(
  () => import('recharts').then((mod) => mod.BarChart as any),
  {
    loading: () => null,
    ssr: false
  }
);

export const DynamicBar = dynamic(
  () => import('recharts').then((mod) => mod.Bar as any),
  {
    loading: () => null,
    ssr: false
  }
);

export const DynamicXAxis = dynamic(
  () => import('recharts').then((mod) => mod.XAxis as any),
  {
    loading: () => null,
    ssr: false
  }
);

export const DynamicYAxis = dynamic(
  () => import('recharts').then((mod) => mod.YAxis as any),
  {
    loading: () => null,
    ssr: false
  }
);

export const DynamicCartesianGrid = dynamic(
  () => import('recharts').then((mod) => mod.CartesianGrid as any),
  {
    loading: () => null,
    ssr: false
  }
);

export const DynamicLineChart = dynamic(
  () => import('recharts').then((mod) => mod.LineChart as any),
  {
    loading: () => null,
    ssr: false
  }
);

export const DynamicLine = dynamic(
  () => import('recharts').then((mod) => mod.Line as any),
  {
    loading: () => null,
    ssr: false
  }
);

export const DynamicAreaChart = dynamic(
  () => import('recharts').then((mod) => mod.AreaChart as any),
  {
    loading: () => null,
    ssr: false
  }
);

export const DynamicArea = dynamic(
  () => import('recharts').then((mod) => mod.Area as any),
  {
    loading: () => null,
    ssr: false
  }
);

// Error boundary for dynamic components
export const DynamicErrorBoundary = dynamic(
  () => import('@/components/ui/ErrorBoundary').then(mod => ({ default: mod.ErrorBoundary })),
  { 
    loading: () => null,
    ssr: true
  }
);