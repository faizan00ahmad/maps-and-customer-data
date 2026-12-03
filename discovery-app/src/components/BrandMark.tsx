import { BRAND } from "@/lib/brand";

/** Edusoft logo: the full wordmark, or just the round "E" mark when `mark` is set. */
export default function BrandMark({ height = 30, mark = false }: { height?: number; mark?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={mark ? BRAND.mark : BRAND.logo} alt={`${BRAND.company} System Solutions`} style={{ height, width: "auto" }} />;
}
