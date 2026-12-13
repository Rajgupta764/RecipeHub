import { ChefHat } from 'lucide-react';
import { Link } from 'react-router-dom';

const columns = [
  {
    title: 'Explore',
    links: [
      { label: 'Discover', to: '/' },
      { label: 'Smart search', to: '/search' },
      { label: 'Meal planner', to: '/planner' },
    ],
  },
  {
    title: 'Community',
    links: [
      { label: 'Feed', to: '/community' },
      { label: 'Log in', to: '/login' },
      { label: 'Join free', to: '/register' },
    ],
  },
];

const YEAR = new Date().getFullYear();

export function Footer() {
  return (
    <footer className="bg-forest text-cream">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-cream text-forest">
              <ChefHat className="h-5 w-5" aria-hidden />
            </span>
            <span className="font-heading text-xl font-semibold">RecipeHub</span>
          </div>
          <p className="mt-3 max-w-xs text-sm text-cream/70">
            Discover. Cook. Share. Repeat. Smart recipes from the ingredients you already have.
          </p>
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-terracotta">
              {col.title}
            </h4>
            <ul className="space-y-2">
              {col.links.map((link) => (
                <li key={link.label}>
                  <Link
                    to={link.to}
                    className="text-sm text-cream/80 transition-colors duration-150 hover:text-cream"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div>
          <h4 className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-terracotta">
            In season
          </h4>
          <p className="text-sm text-cream/70">
            Winter greens, citrus, root vegetables — plan the week around what's fresh.
          </p>
        </div>
      </div>
      <div className="border-t border-cream/10">
        <div className="container-page py-5 text-xs text-cream/50">
          © {YEAR} RecipeHub · B.Tech CSE Final Year Project
        </div>
      </div>
    </footer>
  );
}
