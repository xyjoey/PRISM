import HomePageClient from '@/components/home/HomePageClient';
import { loadHomeData } from '@/lib/pageData';

export default function Home() {
  return <HomePageClient {...loadHomeData()} />;
}
