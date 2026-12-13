import Link from "next/link";
import { Brand } from "@/components/brand/brand";
import { Theme } from "@/components/ui/controls";
export default function Public({ children }: { children: React.ReactNode }) {
  return (
    <div className="wrap">
      <header>
        <Brand />
        <div className="row">
          <Theme />
          <Link prefetch={false} href="/sign-in">
            Sign in
          </Link>
        </div>
      </header>
      {children}
      <footer>
        <Brand />
        <nav className="row">
          {["Download", "Privacy", "Terms", "AI"].map((t) => (
            <Link prefetch={false} key={t} href={"/" + t.toLowerCase()}>
              {t}
            </Link>
          ))}
        </nav>
      </footer>
    </div>
  );
}
