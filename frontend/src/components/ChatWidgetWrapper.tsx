"use client";

import { usePathname } from "next/navigation";
import ChatWidget from "./ChatWidget";

const HIDDEN_ROUTES = ["/login", "/register", "/onboarding"];

export default function ChatWidgetWrapper() {
  const pathname = usePathname();

  if (HIDDEN_ROUTES.includes(pathname)) return null;

  // Only show if user has a token (logged in)
  if (typeof window !== "undefined" && !localStorage.getItem("token")) return null;

  return <ChatWidget />;
}
