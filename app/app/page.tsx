import Link from "next/link";

const cards = [
  { href: "/dashboard", title: "Dashboard", desc: "View current stock across all GR numbers" },
  { href: "/inbound", title: "Inbound", desc: "Log a newly received parcel" },
  { href: "/outbound", title: "Outbound", desc: "Log a sale against an existing GR number" },
];

export default function Home() {
  return (
    <main className="max-w-2xl mx-auto p-6">
      <h1 className="text-2xl font-semibold mb-6">Lot Tracker</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((c) => (
          <Link
            key={c.href}
            href={c.href}
            className="border rounded-xl p-5 hover:bg-gray-900 transition-colors"
          >
            <h2 className="font-medium mb-1">{c.title}</h2>
            <p className="text-sm text-gray-400">{c.desc}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
