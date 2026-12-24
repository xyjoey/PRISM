/** Below 0 if the first version is older, above 0 if it is newer. */
export function compareVersions(a: string, b: string): number {
  const [[mainA, extraA], [mainB, extraB]] = [a, b].map((version) => {
    const [main, ...extra] = version.replace(/^v/, '').split('-');
    return [main, extra.join('-')];
  });
  const byNumber = (x: string, y: string) => x.localeCompare(y, 'en', { numeric: true });

  // 2.0.0-beta.1 comes before 2.0.0
  return byNumber(mainA, mainB) || Number(extraA === '') - Number(extraB === '') || byNumber(extraA, extraB);
}

/** The parts of CHANGELOG.md about the versions after `from`, up to `to`. */
export function changesBetween(changelog: string, from: string, to: string): string {
  const parts = changelog.split(/^(?=## )/m).filter((part) => {
    const version = part.match(/^## v?(\d+\.\d+\.\d+\S*)/)?.[1];
    return version && compareVersions(version, from) > 0 && compareVersions(version, to) <= 0;
  });

  return parts.map((part) => part.trim()).join('\n\n');
}
