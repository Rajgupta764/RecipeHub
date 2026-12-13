import { ChefHat, Menu, Search, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../ui/Button';
import { PillNav, type PillNavItem } from '../ui/PillNav';

const navItems: PillNavItem[] = [
  { to: '/', label: 'Discover', end: true },
  { to: '/search', label: 'Search' },
  { to: '/planner', label: 'Planner' },
  { to: '/community', label: 'Community' },
];

export function NavBar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-card/95 backdrop-blur">
      <div className="container-page flex h-16 items-center justify-between gap-4 lg:h-[72px]">
        <Link to="/" className="flex items-center gap-2.5" aria-label="RecipeHub home">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-forest text-cream">
            <ChefHat className="h-5 w-5" aria-hidden />
          </span>
          <span className="font-heading text-xl font-semibold text-forest">RecipeHub</span>
        </Link>

        <PillNav items={navItems} className="hidden md:block" />

        <div className="flex items-center gap-2">
          <Link
            to="/search"
            aria-label="Search recipes"
            className="hidden rounded-full p-2 text-ink transition-colors duration-150 hover:bg-sage sm:block"
          >
            <Search className="h-5 w-5" aria-hidden />
          </Link>
          <Link to="/login" className="hidden sm:block">
            <Button variant="ghost" size="sm">
              Log in
            </Button>
          </Link>
          <Link to="/register" className="hidden sm:block">
            <Button size="sm">Join free</Button>
          </Link>
          <button
            type="button"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="cursor-pointer rounded-full p-2 text-ink hover:bg-sage md:hidden"
          >
            {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-line bg-card px-4 py-4 md:hidden">
          <PillNav
            items={navItems}
            ariaLabel="Mobile"
            orientation="vertical"
            onNavigate={() => setOpen(false)}
          />
          <div className="mt-4 flex gap-2 px-2">
            <Link to="/login" onClick={() => setOpen(false)} className="flex-1">
              <Button variant="outline" size="sm" className="w-full">
                Log in
              </Button>
            </Link>
            <Link to="/register" onClick={() => setOpen(false)} className="flex-1">
              <Button size="sm" className="w-full">
                Join free
              </Button>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
