"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";

interface MfgUser {
  name: string | null;
  manufacturer: { name: string };
}

export function ManufacturerHeader() {
  const router = useRouter();
  const [user, setUser] = useState<MfgUser | null>(null);

  useEffect(() => {
    fetch("/api/manufacturer-portal/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setUser(data))
      .catch(() => {});
  }, []);

  async function handleLogout() {
    await fetch("/api/manufacturer-portal/auth/logout", { method: "POST" });
    router.push("/manufacturer-portal/login");
  }

  return (
    <header className="border-b border-neutral-200 bg-white">
      <div className="max-w-5xl mx-auto px-8 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <p className="text-2xl font-serif text-navy">Atelier</p>
          <span className="text-xs uppercase tracking-widest text-neutral-400">
            Manufacturer Portal
          </span>
        </div>
        <div className="flex items-center gap-4">
          {user && (
            <span className="text-sm text-neutral-600">
              {user.name || user.manufacturer.name}
            </span>
          )}
          <Button variant="ghost" size="sm" onClick={handleLogout}>
            Log out
          </Button>
        </div>
      </div>
    </header>
  );
}
