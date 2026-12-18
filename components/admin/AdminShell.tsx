"use client";

import React, { useEffect } from "react";

/** Locks document scroll so only the admin main pane scrolls (no double scrollbar). */
export default function AdminShell({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    const prevHtmlH = html.style.height;
    const prevBodyH = body.style.height;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    html.style.height = "100%";
    body.style.height = "100%";
    html.classList.add("admin-lock");
    return () => {
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
      html.style.height = prevHtmlH;
      body.style.height = prevBodyH;
      html.classList.remove("admin-lock");
    };
  }, []);

  return <>{children}</>;
}
