import type { ProfileData, ProfileLink } from '@/types/blocks';
import { getConfig, type ProfileLinkConfig } from './config';
import { getPageConfig } from './content';
import { resolveIcon } from './icons';
import { resolveLinks, toIcon, toLinkAddress } from './links';
import { renderInline, renderLines } from './markdown';
import { comesFrom, originAs, partOf } from './origin';
import { HOME } from './pages';
import { socialPresets } from './socialLinks';
import { loadMessages } from './text';
import { tablesOf, textOf, textsOf } from './values';

/** Other maps, such as Amap or OpenStreetMap, get a button with a general name. */
const GOOGLE_MAPS = /^(https?:\/\/)?((www\.|maps\.)?google\.[a-z.]+(\/|$)|(maps\.app\.)?goo\.gl\/)/i;

/** Something that is no address, such as the name on WeChat, is shown as it is. A telephone number is both. */
function withAddress(link: ProfileLink, value: string, url = toLinkAddress(value)): ProfileLink {
  return url && !url.startsWith('tel:') ? { ...link, url } : { ...link, url, detail: [value.replace(/^tel:/, '')] };
}

/** The links of [social] and [[links]], in the order in which they are written. */
function loadProfileLinks(locale?: string): ProfileLink[] {
  const { social = {}, links } = getConfig(locale);
  const { profile } = loadMessages(locale);
  const { location, location_url, location_details } = social;

  const emailLink = (address: string): ProfileLink => ({
    label: profile.email, icon: resolveIcon('mail'), url: `mailto:${address}`, detail: [address.replace('@', ' (at) ')], action: profile.sendEmail,
  });
  const addressLines = textsOf(location_details);
  const locationLink = (): ProfileLink => ({
    label: profile.location,
    icon: resolveIcon('map-pin'),
    url: toLinkAddress(location_url),
    ...(addressLines.length > 0 ? { heading: profile.workAddress, detail: addressLines } : { detail: textsOf(location) }),
    action: GOOGLE_MAPS.test(textOf(location_url) ?? '') ? profile.googleMap : profile.openMap,
  });

  const file = comesFrom('config.toml');
  const builtIn = Object.entries(social).flatMap(([field, content]): ProfileLink[] => linkOf(field, content).map((link) => ({ ...link, ...partOf(file, 'social', !field.startsWith('location') ? field : addressLines.length > 0 ? 'location_details' : 'location') })));

  function linkOf(field: string, content: unknown): ProfileLink[] {
    const lines = textsOf(content).map((line) => line.trim());
    const [value] = lines;
    if (field === 'email') return value ? [emailLink(value.replace(/^mailto:\s*/i, ''))] : [];
    if (field.startsWith('location')) {
      const isFirst = field === Object.keys(social).find((name) => name.startsWith('location'));
      return isFirst && (textOf(location) || addressLines.length > 0) ? [locationLink()] : [];
    }
    if (!value) return [];

    const preset = socialPresets.find((known) => known.field === field);
    const link = preset
      ? { label: (locale?.startsWith('zh') && preset.nameZh) || preset.name, icon: resolveIcon(preset.icon) }
      : { label: field[0].toUpperCase() + field.slice(1).replace(/_/g, ' ') };
    // "ada.lovelace" can be a name, although it looks like a website
    if (lines.length > 1 || (preset?.isName && !value.includes('/'))) return [{ ...link, detail: lines }];
    return [withAddress(link, value, preset?.address?.(value))];
  }

  const own = tablesOf<ProfileLinkConfig>(links).flatMap(({ label, url, icon, detail }, index): ProfileLink[] => {
    const origin = partOf(file, 'links', index);
    const lines = textOf(detail)?.trim().split('\n');
    const [link] = resolveLinks({ label, url, icon });
    if (link) return [{ ...link, detail: lines, ...origin }];
    return lines ? [{ label: textOf(label) ?? lines[0], icon: toIcon(icon), detail: lines, ...origin }] : [];
  });

  return [...builtIn, ...own];
}

export function loadProfile(locale?: string): ProfileData {
  const { author, features } = getConfig(locale);
  const about = getPageConfig<{ profile?: { research_interests?: string[] } }>(HOME, locale);

  return {
    name: textOf(author.name) ?? '',
    // Some people write several lines as a list
    title: textsOf(author.title).flatMap(renderLines),
    institution: textsOf(author.institution).flatMap(renderLines),
    avatar: textOf(author.avatar),
    avatarSize: typeof author.avatar_size === 'number' ? Math.min(Math.max(author.avatar_size, 25), 150) / 100 : undefined,
    avatarShape: author.avatar_shape,
    avatarPosition: textOf(author.avatar_position),
    avatarLink: toLinkAddress(author.avatar_link),
    links: loadProfileLinks(locale),
    researchInterests: textsOf(about?.profile?.research_interests).map(renderInline),
    showLikes: Boolean(features.enable_likes),
    ...originAs('author', comesFrom('config.toml', 'author')),
    ...originAs('interests', comesFrom(`${HOME}.toml`, 'profile', 'research_interests')),
  };
}
