import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';

export function LoginPage() {
  return (
    <div className="container-page flex min-h-[70vh] items-center justify-center section">
      <div className="w-full max-w-md rounded-panel border border-line bg-card p-8 shadow-soft">
        <p className="eyebrow">— Welcome back</p>
        <h1 className="mt-2 text-3xl font-semibold">Log in</h1>
        <p className="mt-2 text-sm text-muted">
          Authentication ships in Phase 2 — register/login with JWT + refresh cookies.
        </p>
        <div className="mt-6 space-y-3">
          <Button className="w-full" disabled>
            Log in (Phase 2)
          </Button>
          <Link to="/register" className="block">
            <Button variant="outline" className="w-full">
              Create an account
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
