import Link from "next/link";
import Image from "next/image";
export function Brand() {
  return (
    <Link prefetch={false} className="brand" href="/">
      <Image src="/brand/mark.svg" alt="" width={34} height={34} />
      ChipForge
    </Link>
  );
}
