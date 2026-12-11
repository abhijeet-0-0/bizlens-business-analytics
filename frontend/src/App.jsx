import { Component } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { useWorkspace } from "./context/Workspace";
import { Brand, Button, Feedback, Toasts } from "./components/ui";
import { Layout } from "./components/Layout";
import { AuthPage, Landing } from "./pages/Public";
import { Overview, Products } from "./pages/Analytics";
import { DataPage } from "./pages/Data";
import { Simulator } from "./pages/Decisions";
import { SettingsPage } from "./pages/WorkspacePages";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <main className="session-loading">
          <Brand />
          <p className="muted">Something went wrong rendering this page.</p>
          <Button
            variant="primary"
            onClick={() => {
              this.setState({ hasError: false });
              window.location.reload();
            }}
          >
            Reload page
          </Button>
        </main>
      );
    }
    return this.props.children;
  }
}

function Guard() {
  const { user } = useWorkspace();
  if (user === undefined)
    return (
      <main className="session-loading">
        <Brand />
        <Feedback loading />
      </main>
    );
  return user ? <Layout /> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <ErrorBoundary>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<AuthPage key="login" />} />
          <Route
            path="/register"
            element={<AuthPage key="register" register />}
          />
          <Route path="/app" element={<Guard />}>
            <Route index element={<Overview />} />
            <Route path="products" element={<Products />} />
            <Route path="simulator" element={<Simulator />} />
            <Route path="data" element={<DataPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="sales" element={<Navigate to="/app/products" replace />} />
            <Route path="profitability" element={<Navigate to="/app/products" replace />} />
            <Route path="insights" element={<Navigate to="/app" replace />} />
            <Route path="forecast" element={<Navigate to="/app/simulator" replace />} />
            <Route path="reports" element={<Navigate to="/app/settings" replace />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ErrorBoundary>
      <Toasts />
    </MotionConfig>
  );
}
