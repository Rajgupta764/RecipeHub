import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/ui/PageHeader';

const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL || 'hello@recipehub.test';
const UPDATED = '24 December 2026';

function LegalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-card border border-forest/10 bg-card p-6">
      <h2 className="font-heading text-xl font-semibold text-forest-deep">{title}</h2>
      <div className="mt-3 space-y-2 text-sm leading-relaxed text-ink-deep">{children}</div>
    </section>
  );
}

export function PrivacyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Legal"
        title={
          <>
            Privacy <span className="italic text-accent-green">policy</span>
          </>
        }
        description={`How RecipeHub handles your data. Last updated ${UPDATED}.`}
        crumbs={[{ label: 'Privacy policy' }]}
      />
      <div className="container-page section grid gap-5 pt-10 lg:max-w-3xl">
        <LegalSection title="What we collect">
          <p>
            Account details (name, username, email, hashed password, optional bio and avatar),
            recipes, comments, ratings, cooked-attempt photos, meal plans, grocery lists, saved
            delivery addresses and marketplace orders (items, totals, delivery details and order
            status history).
          </p>
          <p>
            Order payments are processed by Razorpay when online payment is enabled; RecipeHub
            stores only the payment method, status, timestamps and Razorpay reference ids — never
            full card or UPI credentials. Images are stored with Cloudinary when configured.
          </p>
        </LegalSection>

        <LegalSection title="How we use it">
          <p>
            To run your account and recipes, show your public profile and community activity,
            deliver marketplace orders, send transactional emails (verification, password reset,
            order updates), prevent abuse and moderate reports. Kitchens receive the customer name,
            delivery address, phone number and order note for orders placed with them.
          </p>
          <p>
            If analytics is enabled on a deployment, it uses cookieless Plausible page analytics.
            No advertising trackers are loaded by RecipeHub.
          </p>
        </LegalSection>

        <LegalSection title="Cookies and sessions">
          <p>
            RecipeHub uses an HTTP-only refresh-token cookie to keep you signed in and short-lived
            access tokens in memory. There are no advertising cookies. You can clear the session by
            logging out.
          </p>
        </LegalSection>

        <LegalSection title="Sharing and processors">
          <p>
            We share data only with service providers needed to operate RecipeHub: hosting and
            database providers, Cloudinary (images), Resend (email), Razorpay (payments) and
            infrastructure monitoring. We do not sell personal data.
          </p>
        </LegalSection>

        <LegalSection title="Retention and your choices">
          <p>
            You can edit your profile, recipes and saved addresses in the app. To request a copy
            of your data, correct it, or delete your account, email{' '}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="font-medium text-forest-deep underline-offset-4 hover:underline"
            >
              {CONTACT_EMAIL}
            </a>
            . We may retain order or moderation records where required for legal, fraud-prevention
            or safety reasons.
          </p>
        </LegalSection>

        <LegalSection title="Security and changes">
          <p>
            Passwords are hashed, authentication tokens are never stored in plain text in the
            database, and access is scoped to owners and admins. No service is perfectly secure;
            report a concern to {CONTACT_EMAIL}. We will post material changes on this page and
            update the date above.
          </p>
        </LegalSection>

        <p className="text-xs text-muted-grey">
          See also our <Link to="/terms" className="font-semibold text-forest-deep hover:underline">Terms of service</Link>{' '}
          and <Link to="/contact" className="font-semibold text-forest-deep hover:underline">Contact page</Link>.
        </p>
      </div>
    </>
  );
}

export function TermsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Legal"
        title={
          <>
            Terms of <span className="italic text-accent-green">service</span>
          </>
        }
        description={`The rules for using RecipeHub. Last updated ${UPDATED}.`}
        crumbs={[{ label: 'Terms of service' }]}
      />
      <div className="container-page section grid gap-5 pt-10 lg:max-w-3xl">
        <LegalSection title="Using RecipeHub">
          <p>
            RecipeHub is a community recipe and home-kitchen marketplace platform. You must provide
            accurate account information, keep your login secure and be old enough to form a
            binding contract in your jurisdiction. Do not share your account or impersonate others.
          </p>
        </LegalSection>

        <LegalSection title="Your content">
          <p>
            You keep ownership of recipes, photos, comments and other content you post. By posting,
            you grant RecipeHub a non-exclusive licence to host, display and distribute that content
            to operate the service. Only upload content you have the right to share, and credit
            sources where needed.
          </p>
        </LegalSection>

        <LegalSection title="Community rules">
          <p>
            Be respectful. Do not post harassment, hate speech, threats, spam, malware, infringing
            content, unsafe food guidance or illegal material. Recipes and dish reviews may be
            reported, hidden or removed, and accounts may be restricted or banned for repeated or
            serious violations. Kitchen owners may reply to reviews but may not abuse, dox or
            retaliate against reviewers.
          </p>
        </LegalSection>

        <LegalSection title="Marketplace orders">
          <p>
            Cloud kitchens are independent home-run businesses. RecipeHub provides ordering and
            tracking tools and shows owner-submitted menus, prices and availability. Orders are
            cash on delivery unless online payment is offered and completed through Razorpay.
            Kitchens must accept, prepare and deliver orders safely and lawfully, including
            applicable food-safety and licensing requirements.
          </p>
          <p>
            Customers can cancel while an order is still placed; kitchens may reject or cancel
            orders when needed. Paid online orders that are cancelled require a manual refund
            through the payment provider — contact support. Disputes about food quality, delivery
            or refunds should first be raised with the kitchen and then with RecipeHub support.
          </p>
        </LegalSection>

        <LegalSection title="Prohibited conduct">
          <p>
            Do not scrape or overload the service, attempt to bypass authentication or rate limits,
            reverse-engineer private endpoints, upload malicious files, place fraudulent orders or
            misuse another person’s delivery information.
          </p>
        </LegalSection>

        <LegalSection title="Disclaimers and termination">
          <p>
            RecipeHub is provided on an “as is” and “as available” basis. Recipe and AI suggestions
            are informational; check allergens and food safety yourself. To the fullest extent
            permitted by law, RecipeHub is not liable for indirect or consequential losses, and our
            total liability for a claim is limited to the amount you paid to RecipeHub in the three
            months before the claim (or the minimum allowed by law). We may suspend accounts or
            change/withdraw features to protect the service or comply with law.
          </p>
        </LegalSection>

        <LegalSection title="Contact and governing law">
          <p>
            Questions about these terms: {CONTACT_EMAIL}. These terms are governed by the laws of
            India, with courts in Karnataka having jurisdiction, unless mandatory consumer law in
            your location provides otherwise. If any provision is unenforceable, the rest remains
            in effect.
          </p>
        </LegalSection>

        <p className="text-xs text-muted-grey">
          See also our <Link to="/privacy" className="font-semibold text-forest-deep hover:underline">Privacy policy</Link>{' '}
          and <Link to="/contact" className="font-semibold text-forest-deep hover:underline">Contact page</Link>.
          This template should be reviewed by a qualified legal adviser before a commercial launch.
        </p>
      </div>
    </>
  );
}
