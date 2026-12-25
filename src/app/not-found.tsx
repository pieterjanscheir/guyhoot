import Link from "next/link";
import { Notice } from "@/components/ui";

export default function NotFound() {
  return <Notice title="Nobody lives in this tree"><Link className="btn btn-main" href="/">Home</Link></Notice>;
}
