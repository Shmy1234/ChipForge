import { Login } from "../form";
import { challenge, providers } from "@/server/auth";
import { Brand } from "@/components/brand/brand";
import { Theme } from "@/components/ui/controls";
import { Snow } from "@/components/scenery/snow";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ copy?: string }>;
}) {
  return (
    <div className="wrap">
      <header>
        <Brand />
        <Theme />
      </header>
      <main className="split">
        <Login
          signup={false}
          providers={Object.keys(providers)}
          siteKey={challenge}
          copy={(await searchParams).copy || ""}
        />
        <Snow still />
      </main>
    </div>
  );
}
