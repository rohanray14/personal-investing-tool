"use client";

import { useRouter, usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export function useAuth() {
  const router = useRouter();
  const pathname = usePathname();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      router.push("/login");
      setIsLoading(false);
      return;
    }

    setIsAuthenticated(true);

    // Skip profile check on onboarding page itself
    if (pathname === "/onboarding") {
      setIsLoading(false);
      return;
    }

    // Check if user has completed onboarding
    fetch(`${API_BASE}/api/chat/has-profile`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (!data.has_profile) {
          router.push("/onboarding");
        }
      })
      .catch(() => {
        // If check fails, let them through — don't block
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [router, pathname]);

  const logout = () => {
    localStorage.removeItem("token");
    router.push("/login");
  };

  return { isAuthenticated, isLoading, logout };
}
