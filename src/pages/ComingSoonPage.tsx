import { PageHeader } from '../components/AppShell';

/** Placeholder for sections that haven't been rebuilt yet. */
export default function ComingSoonPage({ title, what }: { title: string; what: string }) {
  return (
    <section className="max-w-xl">
      <PageHeader title={title} />
      <div className="card p-5">
        <p className="font-display text-xl tracking-wider text-gold">Coming soon</p>
        <p className="mt-2 text-gray-l">{what} is being rebuilt and will show up here.</p>
      </div>
    </section>
  );
}
