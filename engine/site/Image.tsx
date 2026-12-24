import { useState, type CSSProperties, type ImgHTMLAttributes } from 'react';
import { toRelative, usePage } from './page-context';

interface ImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  /** Fill the parent element instead of using width and height. */
  fill?: boolean;
  /** Load at once. Other images wait until they are near the viewport. */
  priority?: boolean;
}

const fillStyle: CSSProperties = { position: 'absolute', height: '100%', width: '100%', left: 0, top: 0, right: 0, bottom: 0 };

export default function Image({ src, alt, fill, priority, style, ...rest }: ImageProps) {
  const { root } = usePage();
  const [failed, setFailed] = useState(false);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...rest}
      alt={alt}
      loading={priority ? undefined : 'lazy'}
      decoding="async"
      // Hides the alt text while the image loads
      style={{ ...(fill ? fillStyle : {}), ...(failed ? {} : { color: 'transparent' }), ...style }}
      src={toRelative(root, src)}
      onError={() => setFailed(true)}
    />
  );
}
