import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { RequireAuth } from '../components/auth/RequireAuth';
import { AppLayout } from '../components/layout/AppLayout';
import { CommunityPage } from '../features/community/CommunityPage';
import { HomePage } from '../features/home/HomePage';
import { PlannerPage } from '../features/planner/PlannerPage';
import { ProfilePage } from '../features/profile/ProfilePage';
import { SearchPage } from '../features/search/SearchPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/search', element: <SearchPage /> },
      { path: '/community', element: <CommunityPage /> },
      {
        path: '/planner',
        element: (
          <RequireAuth>
            <PlannerPage />
          </RequireAuth>
        ),
      },
      { path: '/profile/:username', element: <ProfilePage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '*', element: <HomePage /> },
    ],
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
