// TEMPORARY diagnostic page: WebSocket connection to the same agent. Not linked anywhere; 404 in production.
import { notFound } from "next/navigation";
import { WsDiag } from "./ws-diag";

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <WsDiag />;
}
