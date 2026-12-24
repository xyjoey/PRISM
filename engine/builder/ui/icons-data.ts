// Loaded when somebody chooses an icon, because it holds all of them.
import nodes from 'lucide-static/icon-nodes.json';
import tags from 'lucide-static/tags.json';
import type { IconData } from '../../site/types/icon.ts';

type Shapes = Extract<IconData, { type: 'svg' }>['shapes'];

export const icons = nodes as unknown as Record<string, Shapes>;
const words = tags as unknown as Record<string, string[]>;

/** What Chinese users are likely to look for */
const chinese: Record<string, string> = {
  海报: 'image', 图片: 'image', 照片: 'camera', 数据: 'database', 数据集: 'database', 代码: 'code', 视频: 'video', 演讲: 'presentation', 幻灯片: 'presentation', 论文: 'file-text', 文件: 'file', 文档: 'file-text',
  主页: 'house', 项目: 'folder', 博客: 'pen-line', 新闻: 'newspaper', 奖: 'trophy', 奖项: 'trophy', 邮箱: 'mail', 邮件: 'mail', 电话: 'phone', 地图: 'map', 地点: 'map-pin', 链接: 'link', 网站: 'globe', 下载: 'download',
  书: 'book-open', 学校: 'graduation-cap', 教学: 'graduation-cap', 模型: 'box', 机器人: 'bot', 聊天: 'message-circle', 微信: 'message-circle', 音乐: 'music', 播客: 'mic', 日历: 'calendar', 时间: 'clock', 星: 'star', 实验: 'flask-conical', 图表: 'chart-line', 引用: 'quote', 演示: 'play',
};

const suggestions = 'file-text image presentation video play code database github globe link download book-open newspaper mic bot box folder flask-conical chart-line trophy award medal star quote message-circle mail calendar map-pin graduation-cap'.split(' ');

export function searchIcons(query: string): string[] {
  const text = query.trim().toLowerCase();
  if (!text) return suggestions.filter((name) => Object.hasOwn(icons, name));

  const translated = Object.entries(chinese).filter(([word]) => word.includes(text) || text.includes(word)).map(([, name]) => name);
  const rank = (name: string) => (name === text ? 0 : name.startsWith(text) ? 1 : name.includes(text) ? 2 : words[name]?.includes(text) ? 3 : words[name]?.some((word) => word.startsWith(text)) ? 4 : 9);
  const found = Object.keys(icons).map((name) => ({ name, rank: rank(name) })).filter((icon) => icon.rank < 9).sort((a, b) => a.rank - b.rank || a.name.length - b.name.length);
  return [...new Set([...translated, ...found.map(({ name }) => name)])].slice(0, 60);
}
