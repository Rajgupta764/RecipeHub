import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';

export function RegisterPage() {
  return (
    <div className="container-page flex min-h-[70vh] items-center justify-center section">
      <div className="w-full max-w-md rounded-panel border border-line bg-card p-8 shadow-soft">
        <p className="eyebrow">— Join RecipeHub</p>
        <h1 className="mt-2 text-3xl font-semibold">Create account</h1>
        <p className="mt-2 text-sm text-muted">
          Registration ships in Phase 2 — name, username, email and password with server-side
          validation.
        </p>
        <div className="mt-6 space-y-3">
          <Button className="w-full" disabled>
            Register (Phase 2)
          </Button>
          <Link to="/login" className="block">
            <Button variant="outline" className="w-full">
              I already have an account
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
