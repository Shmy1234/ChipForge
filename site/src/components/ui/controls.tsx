"use client";
import { useEffect, useState } from "react";
import { motion, MotionConfig } from "motion/react";
import { ArrowRight, SunMoon } from "lucide-react";
export function Register() {
  useEffect(() => {
    if ("serviceWorker" in navigator)
      void navigator.serviceWorker.register("/sw.js");
  }, []);
  return null;
}
export function Theme() {
  const [theme, set] = useState("system");
  useEffect(() => set(localStorage.theme || "system"), []);
  return (
    <button
      aria-label={"Theme: " + theme}
      title={"Theme: " + theme}
      onClick={() => {
        const next =
          theme === "system"
            ? matchMedia("(prefers-color-scheme:dark)").matches
              ? "light"
              : "dark"
            : theme === "light"
              ? "dark"
              : "system";
        localStorage.theme = next;
        document.documentElement.dataset.theme = next;
        set(next);
      }}
    >
      <SunMoon size={19} />
      <span className="themeName">{theme}</span>
    </button>
  );
}
export function Demo({ id }: { id?: string }) {
  return (
    <form method="post" action="/api/demo">
      <input type="hidden" name="id" value={id || ""} />
      <MotionConfig reducedMotion="user">
        <motion.button
          className={id ? "" : "primary"}
          whileTap={{ scale: 0.97 }}
          whileHover={{ y: -2 }}
          transition={{ type: "spring", duration: 0.18, bounce: 0.18 }}
        >
          {id ? "Open in demo" : "Try the demo"}
          <ArrowRight size={19} />
        </motion.button>
      </MotionConfig>
    </form>
  );
}
