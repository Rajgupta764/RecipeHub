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
import { CreateRecipePage, EditRecipePage } from '../features/recipes/RecipePages';
import { RecipeDetailPage } from '../features/recipes/RecipeDetailPage';
import { RecipesPage } from '../features/recipes/RecipesPage';
import { MyRecipesPage } from '../features/recipes/MyRecipesPage';
import { AboutPage, ContactPage } from '../features/pages/InfoPages';
import { NotFoundPage } from '../features/pages/NotFoundPage';

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/search', element: <SearchPage /> },
      { path: '/community', element: <CommunityPage /> },
      { path: '/recipes', element: <RecipesPage /> },
      { path: '/recipes/:slug', element: <RecipeDetailPage /> },
      {
        path: '/create',
        element: (
          <RequireAuth>
            <CreateRecipePage />
          </RequireAuth>
        ),
      },
      {
        path: '/recipes/:slug/edit',
        element: (
          <RequireAuth>
            <EditRecipePage />
          </RequireAuth>
        ),
      },
      {
        path: '/my-recipes',
        element: (
          <RequireAuth>
            <MyRecipesPage />
          </RequireAuth>
        ),
      },
      {
        path: '/planner',
        element: (
          <RequireAuth>
            <PlannerPage />
          </RequireAuth>
        ),
      },
      { path: '/profile/:username', element: <ProfilePage /> },
      { path: '/about', element: <AboutPage /> },
      { path: '/contact', element: <ContactPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
