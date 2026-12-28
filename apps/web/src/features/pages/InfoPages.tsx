import { ArrowRight, ChefHat, Leaf, Mail, NotebookPen, Timer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/ui/PageHeader';

const values = [
  {
    icon: Leaf,
    title: 'Cook with what you have',
    body: 'Tell us what is in your kitchen and our search engine ranks the recipes you can actually make right now.',
  },
  {
    icon: NotebookPen,
    title: 'Share your best dishes',
    body: 'Publish public or private recipes with photos, ingredients and step-by-step instructions in minutes.',
  },
  {
    icon: Timer,
    title: 'Plan the whole week',
    body: 'Drop recipes into a weekly meal plan and generate a unit-merged grocery list with one click.',
  },
];

export function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="About us"
        title={
          <>
            A quiet companion for <span className="italic text-accent-green">modern home cooking</span>
          </>
        }
        description="RecipeHub is a recipe discovery and meal-planning app built for home cooks. Browse dishes from the community, search by the ingredients already in your kitchen, plan your week and keep a shopping list that adds itself up."
      />

      <div className="container-page section pt-10">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {values.map((value) => (
            <div key={value.title} className="rounded-card border border-forest/10 bg-card p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-tint text-forest-deep">
                <value.icon className="h-5 w-5" aria-hidden />
              </span>
              <h2 className="mt-4 font-heading text-xl font-semibold text-ink-deep">{value.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-grey">{value.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-wrap items-center gap-4">
          <Link
            to="/search"
            className="group inline-flex items-center gap-3 rounded-full bg-forest-deep py-2 pl-6 pr-2 text-sm font-semibold text-cream transition-colors duration-150 hover:bg-forest-night"
          >
            Explore Recipes
            <span
              aria-hidden
              className="flex h-9 w-9 items-center justify-center rounded-full bg-cream text-forest-deep transition-transform duration-150 group-hover:translate-x-0.5"
            >
              <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
          <Link
            to="/register"
            className="text-sm font-semibold text-forest-deep underline-offset-4 hover:underline"
          >
            Join free — it takes a minute
          </Link>
        </div>

        <p className="mt-16 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted-grey">
          <ChefHat className="h-4 w-4 text-accent-green" aria-hidden />
          Made for home cooks, everywhere
        </p>
      </div>
    </>
  );
}

const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL || 'hello@recipehub.test';

export function ContactPage() {
  return (
    <>
      <PageHeader
        eyebrow="Contact"
        title={
          <>
            Say <span className="italic text-accent-green">hello</span>
          </>
        }
        description="Questions, feedback or a bug you spotted? We read everything — drop us a line and we will get back to you within a couple of days."
      />

      <div className="container-page section pt-10">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div className="rounded-card border border-forest/10 bg-card p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-tint text-forest-deep">
              <Mail className="h-5 w-5" aria-hidden />
            </span>
            <h2 className="mt-4 font-heading text-xl font-semibold text-ink-deep">Email</h2>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="mt-2 block text-sm font-medium text-forest-deep underline-offset-4 hover:underline"
            >
              {CONTACT_EMAIL}
            </a>
            <p className="mt-1 text-sm text-muted-grey">
              Support, privacy requests, abuse reports and kitchen onboarding.
            </p>
          </div>

          <div className="rounded-card border border-forest/10 bg-card p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-tint text-forest-deep">
              <ChefHat className="h-5 w-5" aria-hidden />
            </span>
            <h2 className="mt-4 font-heading text-xl font-semibold text-ink-deep">Community</h2>
            <Link
              to="/community"
              className="mt-2 block text-sm font-medium text-forest-deep underline-offset-4 hover:underline"
            >
              Visit the community feed
            </Link>
            <p className="mt-1 text-sm text-muted-grey">
              See what other home cooks are making. Use the Report button on recipes, comments
              and dish reviews to flag content for moderator review.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
