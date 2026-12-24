// What the check finds, in words for people who fill in forms. Its own messages also say what to write into which file.
import { describeIssue, type Issue, type IssueCode, type Locale } from '../../schema/index.ts';

const texts: Partial<Record<IssueCode, Record<Locale, string>>> = {
  'menu-name': {
    en: 'This page or link has no name, so the menu shows its title or its address. Enter a name in “Name in the menu”.',
    zh: '此页面或链接没有名称，菜单中显示标题或网址。请填写“菜单名称”。',
  },
  'site-address': {
    en: 'The address of your website is missing, so there is no map of the site for search engines and no RSS feed. Enter it in “Site settings” once you know it.',
    zh: '未填写网站地址，因此不会生成供搜索引擎使用的网站地图和博客 RSS。确定地址后，请在“网站设置”中填写。',
  },
  'unused-file': {
    en: 'Nothing on your website uses this text, so visitors do not see it.',
    zh: '网站中未使用此内容，访客无法看到。',
  },
  'blog-off': {
    en: 'This blog is not in the menu, so visitors do not see it. Select + next to “Pages” to add it again.',
    zh: '此博客不在菜单中，访客无法看到。如需显示，请点击“页面”旁的 + 重新添加。',
  },
  'blog-empty': {
    en: 'The blog has no posts yet. Open it and select “New post”.',
    zh: '博客暂无文章。请打开博客页面，点击“写文章”。',
  },
  'post-title': {
    en: 'This post has no title, so visitors see the name of its file.',
    zh: '文章没有标题，访客看到的是文件名。',
  },
  'post-date': {
    en: 'This post has no date, so it comes last.',
    zh: '文章没有日期，将排在最后。',
  },
  'post-future': {
    en: 'This date is in the future, but the post is public already. If it should wait, select “Back to draft”.',
    zh: '日期晚于今天，但文章已经公开。如需延后发布，请点击“转为草稿”。',
  },
  'post-draft-files': {
    en: 'Drafts are left out of the finished website, but their pictures and files are not, such as “{value}”. Add them later if nobody may see them yet.',
    zh: '发布的网站不含草稿，但包含草稿使用的图片和文件，例如“{value}”。如需保密，请在发布文章时再添加。',
  },
  'post-paper': {
    en: 'No paper has the citation key “{key}”, so the post shows none. Correct the key, or take it out.',
    zh: '没有引用名为“{key}”的论文，因此文章中不会显示。请改正或移除。',
  },
  'section-no-blog': {
    en: 'This section does not appear, because the website has no blog. Add a page for the blog, or delete the section.',
    zh: '网站中没有博客，因此不会显示此区块。请添加博客页面，或删除此区块。',
  },
  'section-empty': {
    en: 'This section has no content yet, so it does not appear.',
    zh: '此区块暂无内容，不会显示。',
  },
  'source-unused': {
    en: 'This section has content of its own, so what is in {value} does not appear. To show it again, delete the content of the section.',
    zh: '此区块已直接填写内容，因此不显示 {value} 中的内容。如需恢复显示，请删除区块中的内容。',
  },
  'gallery-picture': {
    en: 'This entry has no picture, so it does not appear. Choose one, or delete the entry.',
    zh: '此项没有图片，不会显示。请选择图片，或删除此项。',
  },
  'public-missing': {
    en: 'The file “{value}” does not exist. Choose another one, or take it out.',
    zh: '文件“{value}”不存在，请重新选择或移除。',
  },
  'bib-year': {
    en: 'The year of the paper {entry} cannot be read, so please enter it with four digits.',
    zh: '论文 {entry} 的年份无法识别，请填写四位数的年份。',
  },
  'bib-owner': {
    en: 'None of the papers has the name “{value}”, so nothing stands out. If they spell your name in another way, add this in “About you”.',
    zh: '论文中未找到姓名“{value}”，因此不会突出显示。如论文使用其他写法，请在“个人信息”中添加。',
  },
};

export const advice = (issue: Issue, locale: Locale) => describeIssue(issue, locale, texts[issue.code]?.[locale]);
