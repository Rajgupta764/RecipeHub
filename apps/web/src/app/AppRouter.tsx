import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { RequireAuth } from '../components/auth/RequireAuth';
import { AppLayout } from '../components/layout/AppLayout';
import { AddressesPage } from '../features/addresses/AddressesPage';
import { AdminDashboardPage } from '../features/admin/AdminDashboardPage';
import { AiKitchenPage } from '../features/ai/AiKitchenPage';
import { CommunityPage } from '../features/community/CommunityPage';
import { HomePage } from '../features/home/HomePage';
import { KitchenDashboardPage } from '../features/kitchen/KitchenDashboardPage';
import { KitchenDetailPage } from '../features/kitchens/KitchenDetailPage';
import { KitchensPage } from '../features/kitchens/KitchensPage';
import { OrderDetailPage } from '../features/orders/OrderDetailPage';
import { OrdersPage } from '../features/orders/OrdersPage';
import { PlannerPage } from '../features/planner/PlannerPage';
import { ProfilePage } from '../features/profile/ProfilePage';
import { SearchPage } from '../features/search/SearchPage';
import { ConfirmEmailChangePage } from '../features/auth/ConfirmEmailChangePage';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { VerifyEmailPage } from '../features/auth/VerifyEmailPage';
import { CreateRecipePage, EditRecipePage } from '../features/recipes/RecipePages';
import { RecipeDetailPage } from '../features/recipes/RecipeDetailPage';
import { RecipesPage } from '../features/recipes/RecipesPage';
import { MyRecipesPage } from '../features/recipes/MyRecipesPage';
import { AboutPage, ContactPage } from '../features/pages/InfoPages';
import { PrivacyPage, TermsPage } from '../features/pages/LegalPages';
import { NotFoundPage } from '../features/pages/NotFoundPage';

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/search', element: <SearchPage /> },
      { path: '/ai', element: <AiKitchenPage /> },
      { path: '/kitchens', element: <KitchensPage /> },
      { path: '/kitchens/:slug', element: <KitchenDetailPage /> },
      {
        path: '/orders',
        element: (
          <RequireAuth>
            <OrdersPage />
          </RequireAuth>
        ),
      },
      {
        path: '/orders/:id',
        element: (
          <RequireAuth>
            <OrderDetailPage />
          </RequireAuth>
        ),
      },
      {
        path: '/kitchen',
        element: (
          <RequireAuth>
            <KitchenDashboardPage />
          </RequireAuth>
        ),
      },
      {
        path: '/addresses',
        element: (
          <RequireAuth>
            <AddressesPage />
          </RequireAuth>
        ),
      },
      {
        path: '/admin',
        element: (
          <RequireAuth>
            <AdminDashboardPage />
          </RequireAuth>
        ),
      },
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
      { path: '/privacy', element: <PrivacyPage /> },
      { path: '/terms', element: <TermsPage /> },
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/verify-email', element: <VerifyEmailPage /> },
      { path: '/confirm-email-change', element: <ConfirmEmailChangePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
