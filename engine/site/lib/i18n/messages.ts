import type { PublicationStatus, PublicationType } from '@/types/publication';

export interface LocaleMessages {
  common: {
    all: string;
    copyToClipboard: string;
    copied: string;
  };
  navigation: {
    skipToContent: string;
    mainMenu: string;
    openMainMenu: string;
  };
  theme: {
    system: string;
    light: string;
    dark: string;
    currentTheme: string;
    cycleTheme: string;
  };
  profile: {
    email: string;
    location: string;
    workAddress: string;
    click: string;
    /** Opens the map of the location, on any website */
    googleMap: string;
    openMap: string;
    open: string;
    sendEmail: string;
    researchInterests: string;
    like: string;
    liked: string;
    thanks: string;
  };
  home: {
    viewAll: string;
  };
  publications: {
    searchPlaceholder: string;
    filters: string;
    year: string;
    type: string;
    noResults: string;
    /** How many papers a search has found */
    count: string;
    countOne: string;
    abstract: string;
    bibtex: string;
    /** Buttons that come with PRISM, by BibTeX field */
    buttons: Record<'pdf' | 'doi' | 'url' | 'arxiv' | 'code' | 'slides' | 'video', string>;
    status: Record<Exclude<PublicationStatus, 'published'>, string>;
    types: Record<PublicationType, string>;
    keywords: string;
    removeFilter: string;
    /** Heading above the papers without a year */
    undated: string;
    /** Opens a long list of authors. {count} is how many are hidden. */
    moreAuthors: string;
    /** Closes it again */
    fewerAuthors: string;
    /** In front of the names of a book that has editors and no authors */
    editedBy: string;
    /** After the authors, if the .bib file does not name all of them */
    otherAuthors: string;
    /** After the authors of a large experiment */
    collaboration: string;
    /** Of a book in its series */
    volume: string;
  };
  markdown: {
    footnotes: string;
    backToText: string;
    /** Titles of the boxes that start with "> [!NOTE]" */
    callouts: Record<
      | 'note' | 'tip' | 'important' | 'warning' | 'caution' | 'info' | 'todo' | 'abstract' | 'summary' | 'hint' | 'success' | 'question' | 'danger' | 'error' | 'example'
      | 'theorem' | 'lemma' | 'proposition' | 'corollary' | 'definition' | 'proof' | 'remark',
      string
    >;
    playVideo: string;
    enlarge: string;
    close: string;
  };
  blog: {
    latestPosts: string;
    allPosts: string;
    noPosts: string;
    pinned: string;
    draft: string;
    updated: string;
    /** {n} is a number */
    minutes: string;
    contents: string;
    tag: string;
    newer: string;
    older: string;
    pages: string;
    /** {page} and {pages} are numbers */
    pageOf: string;
    /** {language} is the name of a language */
    onlyIn: string;
    feed: string;
    /** For browsers that show the feed as a page */
    feedHint: string;
    allTags: string;
    /** {n} is a number */
    count: string;
    countOne: string;
    /** For search engines. {tag} is the name of a tag */
    aboutTag: string;
    backToTop: string;
    /** In front of the title of the paper that a post is about */
    paper: string;
    /** Above these papers at the end of the post */
    papers: string;
    /** On a paper, leads to the post about it */
    button: string;
    search: string;
    noResults: string;
    /** For readers without a connection */
    noSearch: string;
  };
  footer: {
    lastUpdated: string;
  };
  notFound: {
    text: string;
    home: string;
  };
}

const en: LocaleMessages = {
  common: {
    all: 'All',
    copyToClipboard: 'Copy to clipboard',
    copied: 'Copied',
  },
  navigation: {
    skipToContent: 'Skip to content',
    mainMenu: 'Main menu',
    openMainMenu: 'Open main menu',
  },
  theme: {
    system: 'System',
    light: 'Light',
    dark: 'Dark',
    currentTheme: 'Current theme',
    cycleTheme: 'Click to cycle theme',
  },
  profile: {
    email: 'Email',
    location: 'Location',
    workAddress: 'Work Address',
    click: 'Click',
    googleMap: 'Google Map',
    openMap: 'Open map',
    open: 'Open',
    sendEmail: 'Send Email',
    researchInterests: 'Research Interests',
    like: 'Like',
    liked: 'Liked',
    thanks: 'Thanks!',
  },
  home: {
    viewAll: 'View All',
  },
  publications: {
    searchPlaceholder: 'Search publications...',
    filters: 'Filters',
    year: 'Year',
    type: 'Type',
    noResults: 'No publications found matching your criteria.',
    count: '{count} publications',
    countOne: '1 publication',
    abstract: 'Abstract',
    bibtex: 'BibTeX',
    buttons: {
      pdf: 'PDF',
      doi: 'DOI',
      url: 'Paper',
      arxiv: 'arXiv',
      code: 'Code',
      slides: 'Slides',
      video: 'Video',
    },
    status: {
      accepted: 'Accepted',
      'under-review': 'Under review',
      submitted: 'Submitted',
      'in-preparation': 'In preparation',
      draft: 'Draft',
    },
    types: {
      journal: 'Journal',
      conference: 'Conference',
      workshop: 'Workshop',
      'book-chapter': 'Book Chapter',
      book: 'Book',
      thesis: 'Thesis',
      preprint: 'Preprint',
      patent: 'Patent',
      'technical-report': 'Technical Report',
      software: 'Software',
      dataset: 'Dataset',
      other: 'Other',
    },
    keywords: 'Keywords',
    removeFilter: 'Remove filter',
    undated: 'Without a year',
    moreAuthors: '+{count} more',
    fewerAuthors: 'show fewer',
    editedBy: 'Edited by',
    otherAuthors: 'et al.',
    collaboration: '{name} Collaboration',
    volume: 'vol. {number}',
  },
  markdown: {
    footnotes: 'Footnotes',
    backToText: 'Back to the text',
    callouts: {
      note: 'Note',
      tip: 'Tip',
      important: 'Important',
      warning: 'Warning',
      caution: 'Caution',
      info: 'Info',
      todo: 'To do',
      abstract: 'Abstract',
      summary: 'Summary',
      hint: 'Hint',
      success: 'Success',
      question: 'Question',
      danger: 'Danger',
      error: 'Error',
      example: 'Example',
      theorem: 'Theorem',
      lemma: 'Lemma',
      proposition: 'Proposition',
      corollary: 'Corollary',
      definition: 'Definition',
      proof: 'Proof',
      remark: 'Remark',
    },
    playVideo: 'Play video',
    enlarge: 'Enlarge picture',
    close: 'Close',
  },
  blog: {
    latestPosts: 'Latest Posts',
    allPosts: 'All posts',
    noPosts: 'There are no posts yet.',
    pinned: 'Pinned',
    draft: 'Draft',
    updated: 'Updated',
    minutes: '{n} min read',
    contents: 'On this page',
    tag: 'Tag',
    newer: 'Newer',
    older: 'Older',
    pages: 'Pages',
    pageOf: 'Page {page} of {pages}',
    onlyIn: 'This post is only available in {language}.',
    feed: 'RSS feed',
    feedHint: 'This is an RSS feed. Copy its address into a feed reader to follow new posts.',
    allTags: 'All tags',
    count: '{n} posts',
    countOne: '1 post',
    aboutTag: 'Posts about {tag}',
    backToTop: 'Back to top',
    paper: 'Paper',
    papers: 'Related papers',
    button: 'Blog',
    search: 'Search posts',
    noResults: 'No posts found.',
    noSearch: 'Search is not available here at the moment.',
  },
  footer: {
    lastUpdated: 'Last updated',
  },
  notFound: {
    text: 'This page could not be found.',
    home: 'Go to the home page',
  },
};

const zh: LocaleMessages = {
  common: {
    all: '全部',
    copyToClipboard: '复制到剪贴板',
    copied: '已复制',
  },
  navigation: {
    skipToContent: '跳到正文',
    mainMenu: '主菜单',
    openMainMenu: '打开主菜单',
  },
  theme: {
    system: '跟随系统',
    light: '浅色',
    dark: '深色',
    currentTheme: '当前主题',
    cycleTheme: '点击切换主题',
  },
  profile: {
    email: '邮箱',
    location: '地址',
    workAddress: '办公地址',
    click: '点击',
    googleMap: '谷歌地图',
    openMap: '打开地图',
    open: '打开',
    sendEmail: '发送邮件',
    researchInterests: '研究兴趣',
    like: '点赞',
    liked: '已点赞',
    thanks: '感谢支持！',
  },
  home: {
    viewAll: '查看全部',
  },
  publications: {
    searchPlaceholder: '搜索论文...',
    filters: '筛选',
    year: '年份',
    type: '类型',
    noResults: '未找到符合条件的论文。',
    count: '{count} 篇论文',
    countOne: '1 篇论文',
    abstract: '摘要',
    bibtex: 'BibTeX',
    buttons: {
      pdf: 'PDF',
      doi: 'DOI',
      url: '论文',
      arxiv: 'arXiv',
      code: '代码',
      slides: '幻灯片',
      video: '视频',
    },
    status: {
      accepted: '已录用',
      'under-review': '审稿中',
      submitted: '已投稿',
      'in-preparation': '准备中',
      draft: '草稿',
    },
    types: {
      journal: '期刊',
      conference: '会议',
      workshop: '研讨会',
      'book-chapter': '书籍章节',
      book: '书籍',
      thesis: '学位论文',
      preprint: '预印本',
      patent: '专利',
      'technical-report': '技术报告',
      software: '软件',
      dataset: '数据集',
      other: '其他',
    },
    keywords: '关键词',
    removeFilter: '取消筛选',
    undated: '未注明年份',
    moreAuthors: '另有 {count} 位',
    fewerAuthors: '收起',
    editedBy: '编者',
    otherAuthors: '等',
    collaboration: '{name} 合作组',
    volume: '第 {number} 卷',
  },
  markdown: {
    footnotes: '脚注',
    backToText: '返回正文',
    callouts: {
      note: '说明',
      tip: '提示',
      important: '重要',
      warning: '警告',
      caution: '注意',
      info: '信息',
      todo: '待办',
      abstract: '摘要',
      summary: '小结',
      hint: '提示',
      success: '成功',
      question: '问题',
      danger: '危险',
      error: '错误',
      example: '示例',
      theorem: '定理',
      lemma: '引理',
      proposition: '命题',
      corollary: '推论',
      definition: '定义',
      proof: '证明',
      remark: '注',
    },
    playVideo: '播放视频',
    enlarge: '放大图片',
    close: '关闭',
  },
  blog: {
    latestPosts: '最新文章',
    allPosts: '全部文章',
    noPosts: '暂无文章。',
    pinned: '置顶',
    draft: '草稿',
    updated: '更新于',
    minutes: '约 {n} 分钟',
    contents: '本页内容',
    tag: '标签',
    newer: '较新',
    older: '较早',
    pages: '分页',
    pageOf: '第 {page} 页，共 {pages} 页',
    onlyIn: '本文暂无中文版，以下为{language}原文。',
    feed: 'RSS 订阅',
    feedHint: '这是 RSS 订阅源。将此页网址复制到阅读器，即可订阅新文章。',
    allTags: '全部标签',
    count: '{n} 篇文章',
    countOne: '1 篇文章',
    aboutTag: '关于“{tag}”的文章',
    backToTop: '返回顶部',
    paper: '论文',
    papers: '相关论文',
    button: '博客',
    search: '搜索文章',
    noResults: '未找到相关文章。',
    noSearch: '此处暂时无法搜索。',
  },
  footer: {
    lastUpdated: '最近更新',
  },
  notFound: {
    text: '页面不存在。',
    home: '返回首页',
  },
};

export const messages: Record<string, LocaleMessages> = {
  en,
  zh,
};

export function getMessages(locale: string): LocaleMessages {
  return messages[locale] || en;
}
