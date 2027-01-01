import React, { Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthProvider';
import { useAuth } from './contexts/AuthContext';
import { ToastProvider } from './components/ui/ToastContainer';
import { ConfirmProvider } from './components/ui/ConfirmModal';
import { InstallPrompt } from './components/InstallPrompt';
import AppLayout from './components/layout/AppLayout';
import { canSeeMePage } from './lib/featureFlags';

const Login = React.lazy(() => import('./pages/Login'));
const Dashboard = React.lazy(() => import('./pages/Dashboard'));
const Players = React.lazy(() => import('./pages/Players'));
const Matches = React.lazy(() => import('./pages/Matches'));
const NewMatch = React.lazy(() => import('./pages/NewMatch'));
const ActiveMatch = React.lazy(() => import('./pages/ActiveMatch'));
const Leaderboard = React.lazy(() => import('./pages/Leaderboard'));
const Payments = React.lazy(() => import('./pages/Payments'));
const Seasons = React.lazy(() => import('./pages/Seasons'));
const Rules = React.lazy(() => import('./pages/Rules'));
const Me = React.lazy(() => import('./pages/Me'));

/** The Me page is admin-only until launch. The profile is loaded before routes render. */
function MePageGate({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth();
  if (!canSeeMePage(profile)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  
  if (loading) {
    return <div className="min-h-screen bg-neutral-950 flex items-center justify-center text-primary-500">Loading...</div>;
  }
  
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  
  return <>{children}</>;
}

/** Me replaces Home for admins; everyone else keeps Home until launch. */
function HomeRoute() {
  const { profile } = useAuth();
  return canSeeMePage(profile) ? <Navigate to="/me" replace /> : <Dashboard />;
}

function AppRoutes() {
  const { user } = useAuth();
  
  return (
    <Suspense fallback={<div className="min-h-screen bg-neutral-950 flex items-center justify-center text-primary-500">Loading...</div>}>
      <Routes>
        <Route path="/login" element={!user ? <Login /> : <Navigate to="/" />} />
        
        <Route path="/" element={<AppLayout />}>
          {/* Public Routes */}
          <Route path="matches/:id" element={<ActiveMatch />} />
          
          {/* Protected Routes */}
          <Route index element={<ProtectedRoute><HomeRoute /></ProtectedRoute>} />
          <Route path="matches" element={<ProtectedRoute><Matches /></ProtectedRoute>} />
          <Route path="matches/new" element={<ProtectedRoute><NewMatch /></ProtectedRoute>} />
          <Route path="players" element={<ProtectedRoute><Players /></ProtectedRoute>} />
          <Route path="payments" element={<ProtectedRoute><Payments /></ProtectedRoute>} />
          <Route path="leaderboard" element={<ProtectedRoute><Leaderboard /></ProtectedRoute>} />
          <Route path="seasons" element={<ProtectedRoute><Seasons /></ProtectedRoute>} />
          <Route path="rules" element={<ProtectedRoute><Rules /></ProtectedRoute>} />
          <Route path="me" element={<ProtectedRoute><MePageGate><Me /></MePageGate></ProtectedRoute>} />
        </Route>
      </Routes>
    </Suspense>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      refetchOnWindowFocus: false,
    },
  },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <ConfirmProvider>
              <InstallPrompt />
              <AppRoutes />
            </ConfirmProvider>
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
