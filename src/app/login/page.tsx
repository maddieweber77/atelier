"use client";

import { Button } from "@/components/ui/Button";
import { signIn } from "next-auth/react";

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-white flex items-center justify-center">
      <div className="text-center max-w-sm">
        <div className="mb-10">
          <p className="text-5xl font-serif text-navy">Atelier</p>
          <p className="text-[11px] uppercase tracking-widest text-neutral-400 mt-2">Custom-Goods Operations</p>
        </div>
        <h1 className="text-2xl font-serif text-navy mb-2">Welcome back</h1>
        <p className="text-sm text-neutral-500 mb-8">
          Sign in with your Google account to access the order management platform.
        </p>
        <Button
          onClick={() => signIn("google", { callbackUrl: "/" })}
          size="lg"
          className="w-full"
        >
          Sign in with Google
        </Button>
      </div>
    </div>
  );
}
