import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import DynamicPageClient from '@/components/pages/DynamicPageClient';
import { getPageConfig } from '@/lib/content';
import { getPageSlugs, loadSubPageData } from '@/lib/pageData';
import type { BasePageConfig } from '@/types/page';

export function generateStaticParams() {
  return getPageSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const pageConfig = getPageConfig(slug) as BasePageConfig | null;

  if (!pageConfig) {
    return {};
  }

  return {
    title: pageConfig.title,
    description: pageConfig.description,
  };
}

export default async function DynamicPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = loadSubPageData(slug);

  if (!data) {
    notFound();
  }

  return <DynamicPageClient {...data} />;
}
