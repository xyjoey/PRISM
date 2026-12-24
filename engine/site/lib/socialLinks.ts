// The fields of [social] that PRISM knows. The schema makes its fields from this list, so Node reads this file directly.

export interface SocialPreset {
  field: string;
  name: string;
  nameZh?: string;
  icon: string;
  /** Turns a user name or number into an address. */
  address?: (name: string) => string | undefined;
  /** People find each other by a name there, and it has no address. */
  isName?: boolean;
}

function userAt(start: string) {
  const website = new URL(start).hostname.replace(/^www\./, '');
  // "ada.medium.com" is an address already
  return (name: string) => (/^@?[\w.+-]+$/.test(name) && !`.${name}`.toLowerCase().endsWith(`.${website}`) ? start + name.replace('@', '') : undefined);
}

/** The digits to dial, with "+" before the code of a country: "+44 (0)131 650 1000 ext. 89" is +441316501000. */
function numberToDial(text: string): string | undefined {
  const main = text.replace(/^tel:/i, '').replace(/(ext|x|#|转).*$/i, '');
  if (/\p{L}/u.test(main)) return undefined;
  // The 0 in brackets is only for calls inside the country
  const number = (/^\s*\+/.test(main) ? main.replace('(0)', '') : main).replace(/[^\d+]/g, '');
  // Two numbers in one field are none that somebody can call
  return /^\+?\d{2,15}$/.test(number) ? number : undefined;
}

const mastodonAddress = (name: string) => {
  const [, user, server] = name.match(/^@?([\w.-]+)@([\w.-]+)$/) ?? [];
  return user && `https://${server}/@${user}`;
};

/** E-mail and location are not in the list, because they consist of several fields. */
export const socialPresets: SocialPreset[] = [
  { field: 'google_scholar', name: 'Google Scholar', icon: 'graduation-cap', address: userAt('https://scholar.google.com/citations?user=') },
  { field: 'orcid', name: 'ORCID', icon: 'orcid', address: userAt('https://orcid.org/') },
  { field: 'github', name: 'GitHub', icon: 'github', address: userAt('https://github.com/') },
  { field: 'linkedin', name: 'LinkedIn', icon: 'linkedin', address: userAt('https://www.linkedin.com/in/') },
  { field: 'semantic_scholar', name: 'Semantic Scholar', icon: 'semantic-scholar', address: userAt('https://www.semanticscholar.org/author/') },
  { field: 'dblp', name: 'DBLP', icon: 'dblp' },
  { field: 'researchgate', name: 'ResearchGate', icon: 'researchgate', address: userAt('https://www.researchgate.net/profile/') },
  { field: 'arxiv', name: 'arXiv', icon: 'arxiv', address: userAt('https://arxiv.org/a/') },
  { field: 'openreview', name: 'OpenReview', icon: 'message-square-text', address: (name) => (/^~[^\s/]+$/.test(name) ? `https://openreview.net/profile?id=${name}` : undefined) },
  { field: 'huggingface', name: 'Hugging Face', icon: 'hugging-face', address: userAt('https://huggingface.co/') },
  { field: 'gitlab', name: 'GitLab', icon: 'gitlab', address: userAt('https://gitlab.com/') },
  { field: 'x', name: 'X', icon: 'x', address: userAt('https://x.com/') },
  { field: 'twitter', name: 'Twitter', icon: 'twitter', address: userAt('https://x.com/') },
  { field: 'bluesky', name: 'Bluesky', icon: 'bluesky', address: userAt('https://bsky.app/profile/') },
  { field: 'mastodon', name: 'Mastodon', icon: 'mastodon', address: mastodonAddress },
  { field: 'threads', name: 'Threads', icon: 'threads', address: userAt('https://www.threads.com/@') },
  { field: 'instagram', name: 'Instagram', icon: 'instagram', address: userAt('https://www.instagram.com/') },
  { field: 'facebook', name: 'Facebook', icon: 'facebook', address: userAt('https://www.facebook.com/') },
  { field: 'youtube', name: 'YouTube', icon: 'youtube', address: userAt('https://www.youtube.com/@') },
  { field: 'medium', name: 'Medium', icon: 'medium', address: userAt('https://medium.com/@') },
  { field: 'zhihu', name: 'Zhihu', nameZh: '知乎', icon: 'zhihu', address: userAt('https://www.zhihu.com/people/') },
  { field: 'bilibili', name: 'Bilibili', nameZh: '哔哩哔哩', icon: 'bilibili', address: userAt('https://space.bilibili.com/') },
  { field: 'wechat', name: 'WeChat', nameZh: '微信', icon: 'wechat', isName: true },
  { field: 'qq', name: 'QQ', icon: 'qq', isName: true },
  { field: 'weibo', name: 'Weibo', nameZh: '微博', icon: 'weibo', address: userAt('https://weibo.com/') },
  { field: 'xiaohongshu', name: 'Xiaohongshu', nameZh: '小红书', icon: 'xiaohongshu', isName: true },
  { field: 'telegram', name: 'Telegram', icon: 'telegram', address: userAt('https://t.me/') },
  { field: 'whatsapp', name: 'WhatsApp', icon: 'whatsapp', address: (text) => numberToDial(text)?.replace(/^\+?/, 'https://wa.me/') },
  { field: 'discord', name: 'Discord', icon: 'discord', isName: true },
  { field: 'phone', name: 'Phone', nameZh: '电话', icon: 'phone', address: (text) => numberToDial(text)?.replace(/^/, 'tel:') },
  { field: 'website', name: 'Website', nameZh: '网站', icon: 'globe' },
  { field: 'cv', name: 'CV', nameZh: '简历', icon: 'file-user' },
  { field: 'rss', name: 'RSS', icon: 'rss' },
];
