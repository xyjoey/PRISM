import Link from './Link';
import PostTitle from '@/components/blog/PostTitle';
import { useMessages } from '@/lib/i18n/useMessages';
import type { BlogHint } from '@/types/post';
import { usePage } from './page-context';

export default function NotFound({ blogs }: { blogs: BlogHint[] }) {
  const messages = useMessages();
  const { path } = usePage();
  // Most old links to a personal website lead to posts
  const blog = blogs.find(({ href }) => path.startsWith(`${href}/`));

  return (
    <div className="animate-fade-up flex min-h-[70vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="font-serif text-4xl font-bold text-primary">404</h1>
      <p className="text-neutral-600">{messages.notFound.text}</p>
      {blog && (
        <section className="my-4">
          <h2 className="mb-3 text-sm text-neutral-500">{messages.blog.latestPosts}</h2>
          <ul className="space-y-2">
            {blog.posts.map((post) => <li key={post.href}><Link href={post.href} className="font-medium text-primary hover:text-accent"><PostTitle post={post} /></Link></li>)}
          </ul>
        </section>
      )}
      <p className="flex flex-wrap justify-center gap-x-6 gap-y-2">
        {blog && <Link href={blog.href} className="rounded font-medium text-accent hover:underline underline-offset-4">{messages.blog.allPosts}</Link>}
        <Link href="/" className="rounded font-medium text-accent hover:underline underline-offset-4">
          {messages.notFound.home}
        </Link>
      </p>
    </div>
  );
}
