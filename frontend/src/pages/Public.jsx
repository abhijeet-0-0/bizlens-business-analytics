import { reveal, stagger } from "../components/motion";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Eye, EyeOff, Search } from "lucide-react";
import { useWorkspace } from "../context/Workspace";
import { message } from "../services/api";
import { Brand, Button, Field } from "../components/ui";

function DemoButton({ variant = "primary", label = "Open editable demo" }) {
  const { user, enter, notify } = useWorkspace();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={variant}
      busy={busy}
      onClick={async () => {
        setBusy(true);
        try {
          if (!user) await enter("demo");
          navigate("/app");
        } catch (error) {
          notify(message(error), "error");
        } finally {
          setBusy(false);
        }
      }}
    >
      {label}
      <ArrowRight size={17} />
    </Button>
  );
}

export function Landing() {
  const reduced = useReducedMotion();
  const { user, enter, notify } = useWorkspace();
  const navigate = useNavigate();
  const [industry, setIndustry] = useState("hardware");
  const [entry, setEntry] = useState("");
  const [busy, setBusy] = useState(false);

  async function research(event) {
    event.preventDefault();
    const term = entry.trim();
    if (!term || busy) return;
    setBusy(true);
    try {
      if (!user) await enter("demo");
      navigate(
        "/app?" + new URLSearchParams({ q: term, industry }),
      );
    } catch (error) {
      notify(message(error), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="landing">
      <header className="landing-nav">
        <Link to="/" aria-label="BizLens home">
          <Brand />
        </Link>
        <div className="actions">
          {user ? (
            <Link className="btn secondary" to="/app">
              Open workspace <ArrowRight size={15} />
            </Link>
          ) : (
            <>
              <Link className="btn quiet" to="/login">
                Sign in
              </Link>
              <Link className="btn secondary" to="/register">
                Create account
              </Link>
            </>
          )}
        </div>
      </header>
      <main id="content">
        <section className="landing-hero research-landing">
          <motion.div
            className="hero-copy"
            variants={stagger}
            initial={reduced ? false : "hidden"}
            animate="visible"
          >
            <motion.h1 variants={reveal}>
              Test a product idea
              <br /> <em>with real-time market data.</em>
            </motion.h1>
            <motion.p variants={reveal}>
              1. Pick your business approach · 2. Check live product demand ·
              3. Track sale value, profit or loss · 4. Compare better products.
            </motion.p>
            <motion.form
              className="landing-research-form"
              variants={reveal}
              onSubmit={research}
            >
              <select
                aria-label="Business approach"
                value={industry}
                onChange={(event) => setIndustry(event.target.value)}
              >
                <option value="hardware">Hardware store</option>
                <option value="retail">General retail</option>
                <option value="grocery">Grocery store</option>
                <option value="restaurants">Cafe / restaurant</option>
                <option value="clothing">Clothing store</option>
                <option value="electronics">Electronics store</option>
                <option value="furniture">Furniture & home</option>
                <option value="sporting">Sporting goods</option>
                <option value="online">Online store</option>
              </select>
              <input
                type="search"
                aria-label="Product idea"
                placeholder="e.g. cordless drill"
                value={entry}
                onChange={(event) => setEntry(event.target.value)}
                required
                maxLength={100}
              />
              <Button type="submit" variant="primary" busy={busy}>
                <Search size={17} /> Check idea
              </Button>
            </motion.form>
            <motion.div className="actions" variants={reveal}>
              <DemoButton variant="quiet" label="Open editable demo" />
              {[
                ["hardware", "cordless drill", "Hardware · Cordless drill"],
                ["restaurants", "pizza", "Cafe · Pizza"],
                ["electronics", "smartwatch", "Electronics · Smartwatch"],
              ].map(([ind, q, label]) => (
                <button
                  key={q}
                  type="button"
                  className="feed-badge"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      if (!user) await enter("demo");
                      navigate(
                        "/app?" + new URLSearchParams({ q, industry: ind }),
                      );
                    } catch (error) {
                      notify(message(error), "error");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {label}
                </button>
              ))}
            </motion.div>
          </motion.div>
        </section>
        <section
          className="landing-section landing-basics"
          aria-label="How BizLens works"
        >
          <article>
            <h2>1. Pick a business approach</h2>
            <p>
              See live U.S. Census retail trends and which products are selling
              well vs. cooling right now.
            </p>
          </article>
          <article>
            <h2>2. Track profit or loss</h2>
            <p>
              Add your own products and sales in the demo workspace to inspect
              sale value, cost, and gross profit by category.
            </p>
          </article>
          <article>
            <h2>3. Compare better options</h2>
            <p>
              Spot stronger market alternatives and higher-margin products in
              your catalog before committing budget.
            </p>
          </article>
        </section>
      </main>
    </div>
  );
}

export function AuthPage({ register = false }) {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { enter } = useWorkspace();
  const navigate = useNavigate();

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await enter(
        register ? "register" : "login",
        Object.fromEntries(new FormData(event.currentTarget)),
      );
      navigate("/app");
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <div className="auth-side">
        <Link to="/">
          <Brand />
        </Link>
        <div>
          <h1>Real-time market signals. Clear profit & loss.</h1>
          <p>
            Choose a business direction, test product ideas against live public
            data, and manage your own product catalogue.
          </p>
        </div>
        <div className="auth-pattern" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
      </div>
      <section className="auth-form">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Link className="back-link" to="/">
            ← Home
          </Link>
          <h2>{register ? "Create your workspace" : "Welcome back"}</h2>
          <p>
            {register
              ? "Set up a private MongoDB-backed BizLens workspace."
              : "Sign in to your BizLens workspace."}
          </p>
          <form onSubmit={submit} className="form-stack">
            {register && (
              <>
                <Field label="Full name">
                  <input
                    name="full_name"
                    autoComplete="name"
                    maxLength={120}
                    required
                  />
                </Field>
                <Field label="Business name">
                  <input
                    name="business_name"
                    autoComplete="organization"
                    maxLength={160}
                    required
                  />
                </Field>
              </>
            )}
            <Field label="Email address">
              <input name="email" type="email" autoComplete="email" required />
            </Field>
            <Field label="Password">
              <span className="password-wrap">
                <input
                  name="password"
                  aria-label="Password"
                  type={visible ? "text" : "password"}
                  autoComplete={register ? "new-password" : "current-password"}
                  minLength={register ? 10 : undefined}
                  maxLength={72}
                  required
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={visible ? "Hide password" : "Show password"}
                  onClick={() => setVisible((value) => !value)}
                >
                  {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </Field>
            {error && (
              <div className="inline-error" role="alert">
                {error}
              </div>
            )}
            <Button busy={busy} variant="primary" type="submit">
              {register ? "Create workspace" : "Sign in"}{" "}
              <ArrowRight size={16} />
            </Button>
          </form>
          <div className="auth-footer">
            {register ? "Already have an account?" : "New to BizLens?"}{" "}
            <Link to={register ? "/login" : "/register"}>
              {register ? "Sign in" : "Create an account"}
            </Link>
          </div>
          <DemoButton variant="secondary" label="Open editable demo" />
        </motion.div>
      </section>
    </main>
  );
}
