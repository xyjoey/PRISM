import Link from './Link';
import { useMessages } from '@/lib/i18n/useMessages';

export default function NotFound() {
  const messages = useMessages().notFound;

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="font-serif text-4xl font-bold text-primary">404</h1>
      <p className="text-neutral-600">{messages.text}</p>
      <Link href="/" className="rounded font-medium text-accent hover:underline underline-offset-4">
        {messages.home}
      </Link>
    </div>
  );
}
