import { AtSign, Camera, ChefHat, Mail, Video } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../ui/toastContext';

const columns: { title: string; links: { label: string; to: string }[] }[] = [
  {
    title: 'Explore',
    links: [
      { label: 'Discover', to: '/' },
      { label: 'Smart search', to: '/search' },
      { label: 'Meal planner', to: '/planner' },
      { label: 'All recipes', to: '/recipes' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About us', to: '/about' },
      { label: 'Contact', to: '/contact' },
      { label: 'My recipes', to: '/my-recipes' },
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

const socials = [
  { icon: Camera, label: 'Instagram' },
  { icon: AtSign, label: 'X (Twitter)' },
  { icon: Video, label: 'YouTube' },
];

const YEAR = new Date().getFullYear();

export function Footer() {
  const { toast } = useToast();
  const [email, setEmail] = useState('');

  function handleNewsletter(event: FormEvent) {
    event.preventDefault();
    if (!email.trim()) return;
    setEmail('');
    toast('You are on the list — see you next week.', 'success');
  }

  return (
    <footer className="relative isolate overflow-hidden bg-forest-night text-cream">
      {/* Organic top edge — the page colour bleeds into the footer */}
      <svg
        aria-hidden
        viewBox="0 0 1440 80"
        preserveAspectRatio="none"
        className="absolute inset-x-0 top-0 z-0 h-14 w-full text-cream-warm lg:h-20"
      >
        <path
          fill="currentColor"
          d="M0,0 L1440,0 L1440,34 C1260,58 1140,22 960,36 C780,50 700,74 520,62 C340,50 180,20 0,44 Z"
        />
      </svg>
      {/* Blob accents */}
      <svg
        aria-hidden
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-y-0 right-0 z-0 hidden h-full w-[35%] lg:block"
      >
        <path
          d="M34,0 C29,5 25,8 27,14 C30,23 12,27 11,39 C10,51 27,53 25,63 C23,73 11,77 12,87 C13,94 17,98 19,100 L100,100 L100,0 Z"
          className="fill-accent-green/10"
        />
      </svg>

      <div className="relative z-10">
        {/* Newsletter */}
        <div className="container-page pt-16 lg:pt-24">
          <div className="flex flex-col gap-6 rounded-panel border border-white/10 bg-white/5 p-6 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between lg:p-8">
            <div>
              <p className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-cream/70">
                <span className="h-px w-8 bg-accent-green" aria-hidden />
                Newsletter
              </p>
              <h3 className="mt-2 font-heading text-2xl font-semibold text-cream lg:text-3xl">
                Fresh recipes, once a week
              </h3>
            </div>
            <form onSubmit={handleNewsletter} className="flex w-full max-w-md gap-2">
              <label htmlFor="footer-email" className="sr-only">
                Email address
              </label>
              <input
                id="footer-email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="h-12 w-full min-w-0 rounded-full border border-white/20 bg-white/10 px-5 text-sm text-cream outline-none transition-shadow placeholder:text-cream/50 focus:border-accent-green focus:ring-2 focus:ring-accent-green/30"
              />
              <button
                type="submit"
                aria-label="Subscribe"
                className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-cream text-forest-deep transition-all duration-150 hover:-translate-y-0.5 hover:bg-white"
              >
                <Mail className="h-4 w-4" aria-hidden />
              </button>
            </form>
          </div>
        </div>

        {/* Columns + brand */}
        <div className="container-page grid grid-cols-1 gap-10 py-14 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-cream text-forest-deep">
                <ChefHat className="h-5 w-5" aria-hidden />
              </span>
              <span className="font-heading text-xl font-semibold text-cream">RecipeHub</span>
            </div>
            <p className="mt-3 max-w-xs text-sm text-cream/70">
              Discover. Cook. Share. Repeat. Smart recipes from the ingredients you already have.
            </p>
            <div className="mt-5 flex gap-2">
              {socials.map((social) => (
                <a
                  key={social.label}
                  href="#"
                  aria-label={social.label}
                  onClick={(event) => event.preventDefault()}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 text-cream/80 transition-all duration-150 hover:-translate-y-0.5 hover:border-accent-green hover:text-cream"
                >
                  <social.icon className="h-4 w-4" aria-hidden />
                </a>
              ))}
            </div>
          </div>

          {columns.map((col) => (
            <div key={col.title}>
              <h4 className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-accent-green">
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
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-accent-green">
              Legal
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link
                  to="/terms"
                  className="text-cream/80 transition-colors duration-150 hover:text-cream"
                >
                  Terms of service
                </Link>
              </li>
              <li>
                <Link
                  to="/privacy"
                  className="text-cream/80 transition-colors duration-150 hover:text-cream"
                >
                  Privacy policy
                </Link>
              </li>
              <li>
                <Link
                  to="/contact"
                  className="text-cream/80 transition-colors duration-150 hover:text-cream"
                >
                  Contact &amp; moderation
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="border-t border-white/10">
          <div className="container-page flex flex-wrap items-center justify-between gap-2 py-5 text-xs text-cream/50">
            <span>© {YEAR} RecipeHub</span>
            <span>Cooked with care, served with love.</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
