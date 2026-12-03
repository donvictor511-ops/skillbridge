import { useState } from "react";
import type { ReactElement } from "react";
import { Link, useSearchParams } from "react-router";
import { paths } from "../app/paths";
import { AuthCard } from "../features/auth/AuthCard";
import { LoginForm } from "../features/auth/LoginForm";
import { SocialAuthButtons } from "../features/auth/SocialAuthButtons";

export default function LoginPage(): ReactElement {
  const [searchParams] = useSearchParams();
  const [awaitingTwoFactor, setAwaitingTwoFactor] = useState(() => searchParams.get("twoFactor") === "required");
  return (
    <AuthCard
      title="Welcome back"
      description="Log in to your SkillBridge account."
      footer={
        <>
          New to SkillBridge?{" "}
          <Link
            to={paths.register}
            className="rounded-control font-semibold text-brand underline underline-offset-4 hover:text-brand-hover"
          >
            Create an account
          </Link>
        </>
      }
    >
      <>
        <LoginForm onTwoFactorChallengeChange={setAwaitingTwoFactor} />
        {!awaitingTwoFactor ? <SocialAuthButtons /> : null}
      </>
    </AuthCard>
  );
}
