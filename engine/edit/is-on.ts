/** Whether a setting such as "draft" is on. YAML reads yes, no and off as texts, but people who write them mean the same. */
export const isOn = (value: unknown): boolean => value !== undefined && !/^(false|no|off|0|null|)$/i.test(String(value).trim());
