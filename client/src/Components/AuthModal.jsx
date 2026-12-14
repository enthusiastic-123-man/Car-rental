import { useState } from "react";
import { useAuth } from "../context/useAuth";

const AuthModal = ({ onClose }) => {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("renter");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { signIn, register } = useAuth();
  const isLogin = mode === "login";

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage("");
    setSubmitting(true);
    try {
      if (isLogin) {
        await signIn({ email, password });
      } else {
        await register({ name, email, password, role });
      }
      onClose();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-overlay" onClick={onClose}>
      <div
        className="auth-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="auth-close" onClick={onClose} aria-label="Close sign-in dialog">
          ×
        </button>
        <h2 id="auth-title">{isLogin ? "Welcome back" : "Create your account"}</h2>
        <form className="auth-form" onSubmit={handleSubmit}>
          {!isLogin && (
            <>
              <input
                className="auth-input"
                placeholder="Full name"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                minLength={2}
                maxLength={100}
                required
              />
              <select
                className="auth-input"
                aria-label="Account type"
                value={role}
                onChange={(event) => setRole(event.target.value)}
              >
                <option value="renter">I&apos;m looking to rent</option>
                <option value="owner">I want to list my car</option>
              </select>
            </>
          )}
          <input
            className="auth-input"
            type="email"
            placeholder="Email address"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            maxLength={254}
            required
          />
          <input
            className="auth-input"
            type="password"
            placeholder="Password (at least 10 characters)"
            autoComplete={isLogin ? "current-password" : "new-password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={10}
            maxLength={72}
            required
          />
          <button type="submit" className="button button-primary" disabled={submitting}>
            {submitting ? "Please wait…" : isLogin ? "Sign in" : "Create account"}
          </button>
        </form>

        {message && <p className="auth-message form-error" role="alert">{message}</p>}
        <p className="auth-switch">
          {isLogin ? "New to ExpressWheels?" : "Already have an account?"}{" "}
          <button
            type="button"
            onClick={() => {
              setMode(isLogin ? "register" : "login");
              setMessage("");
            }}
          >
            {isLogin ? "Create an account" : "Sign in"}
          </button>
        </p>
      </div>
    </div>
  );
};

export default AuthModal;
