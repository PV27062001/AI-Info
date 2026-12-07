import Link from "next/link";

export default function NotFound() {
  return (
    <div className="empty stack" style={{ alignItems: "center" }}>
      <h1>Not found</h1>
      <p>That page or item is not in the current data. News rolls off after 30 days.</p>
      <Link href="/benchmarks" className="btn">
        Go to Benchmarks
      </Link>
    </div>
  );
}
