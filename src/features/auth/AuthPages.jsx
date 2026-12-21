import React, { useState } from "react";
import { createAccount, signIn } from "../../api";
import { Icon } from "../../components/common";

export function SignupPage({ onSignIn, onSuccess }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [accountType, setAccountType] = useState("student");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (password !== confirmation) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const account = await createAccount({ name, email, password, accountType });
      onSuccess(account);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="signup-page">
      <section className="signup-card card">
        <div className="brand signup-brand">
          <div className="brand-mark"><span /></div>
          <span>orbit<span className="brand-period">.</span></span>
        </div>
        <div className="eyebrow">{accountType === "officer" ? "IMMIGRATION OFFICER ACCESS" : "YOUR STUDENT JOURNEY STARTS HERE"}</div>
        <h1>Create your account</h1>
        <p className="signup-intro">
          {accountType === "officer"
            ? "Request immigration officer access. An Admin must approve your request before you can sign in."
            : "Sign up to keep your university updates and support in one place."}
        </p>
        <form className="signup-form" onSubmit={submit}>
          <fieldset className="signin-role-options">
            <legend>Account type</legend>
            <div className="signin-role-grid">
              <label className={`signin-role-choice ${accountType === "student" ? "signin-role-selected" : ""}`}>
                <input
                  type="radio"
                  name="signup-account-type"
                  value="student"
                  checked={accountType === "student"}
                  onChange={() => setAccountType("student")}
                />
                <span><strong>Student</strong><small>Student portal</small></span>
              </label>
              <label className={`signin-role-choice ${accountType === "officer" ? "signin-role-selected" : ""}`}>
                <input
                  type="radio"
                  name="signup-account-type"
                  value="officer"
                  checked={accountType === "officer"}
                  onChange={() => setAccountType("officer")}
                />
                <span><strong>Immigration officer</strong><small>Case management</small></span>
              </label>
            </div>
            {accountType === "officer" && (
              <p className="signin-role-hint">Your request will appear in Admin user access for approval.</p>
            )}
          </fieldset>
          <label htmlFor="signup-name">Full name</label>
          <input id="signup-name" name="name" autoComplete="name" required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
          <label htmlFor="signup-email">Email address</label>
          <input id="signup-email" name="email" type="email" autoComplete="email" required maxLength={150} value={email} onChange={(event) => setEmail(event.target.value)} />
          <label htmlFor="signup-password">Password</label>
          <input id="signup-password" name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
          <span className="signup-hint">Use at least 10 characters.</span>
          <label htmlFor="signup-confirm">Confirm password</label>
          <input id="signup-confirm" name="confirm-password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
          {error && <p className="signup-error" role="alert">{error}</p>}
          <button className="primary-button signup-submit" type="submit" disabled={submitting}>
            {submitting ? "Creating account..." : "Create account"} <Icon name="arrow" size={16} />
          </button>
        </form>
        <button className="signup-return" onClick={() => onSignIn({ email })}>Already have an account? Sign in</button>
      </section>
    </main>
  );
}

export function SigninPage({ initialEmail, notice, error: serverError, onSuccess, onSignup }) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await signIn({ email, password });
      onSuccess(user);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="signup-page">
      <section className="signup-card card">
        <div className="brand signup-brand">
          <div className="brand-mark"><span /></div>
          <span>orbit<span className="brand-period">.</span></span>
        </div>
        <div className="eyebrow">WELCOME BACK</div>
        <h1>Sign in to Orbit</h1>
        <p className="signup-intro">Sign in with your email and password. Your account role is applied automatically.</p>
        {notice && <p className="signup-notice" role="status">{notice}</p>}
        {serverError && <p className="signup-error" role="alert">{serverError}</p>}
        <form className="signup-form" onSubmit={submit}>
          <label htmlFor="signin-email">Email address</label>
          <input id="signin-email" name="email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
          <label htmlFor="signin-password">Password</label>
          <input id="signin-password" name="password" type="password" autoComplete="current-password" required maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
          {error && <p className="signup-error" role="alert">{error}</p>}
          <button className="primary-button signup-submit" type="submit" disabled={submitting}>
            {submitting ? "Signing in..." : "Sign in"} <Icon name="arrow" size={16} />
          </button>
        </form>
        <button className="signup-return" onClick={onSignup}>New to Orbit? Create an account</button>
      </section>
    </main>
  );
}
