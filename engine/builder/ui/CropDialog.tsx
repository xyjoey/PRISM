import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Asset } from '../model/project.ts';
import Dialog from './Dialog.tsx';
import { drawPicture, openPicture } from './pictures.ts';
import { useStudio } from './studio.ts';

const VIEW = 288;
const RESULT = 800;

/** Cuts a square out of a photo. */
export default function CropDialog({ file, onDone, onClose }: { file: File; onDone: (photo: Asset) => void; onClose: () => void }) {
  const { t, tell } = useStudio();
  const [picture, setPicture] = useState<ImageBitmap | null>(null);
  const [zoom, setZoom] = useState(1);
  /** The point of the photo in the middle of the square, from 0 to 1 */
  const [center, setCenter] = useState({ x: 0.5, y: 0.5 });
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const close = useRef(onClose);

  useEffect(() => {
    openPicture(file).then(setPicture, () => {
      tell(t('badPicture'));
      close.current();
    });
  }, [file, t, tell]);

  const side = picture ? Math.min(picture.width, picture.height) / zoom : 1;
  const limit = (value: number, size: number) => Math.min(Math.max(value, side / 2 / size), 1 - side / 2 / size);
  const middle = picture && { x: limit(center.x, picture.width), y: limit(center.y, picture.height) };
  const area = picture && middle ? [middle.x * picture.width - side / 2, middle.y * picture.height - side / 2, side, side] : null;

  useEffect(() => {
    if (!picture || !area) return;
    const context = canvas.current!.getContext('2d')!;
    context.imageSmoothingQuality = 'high';
    context.drawImage(picture, area[0], area[1], area[2], area[3], 0, 0, VIEW * 2, VIEW * 2);
  });

  const moveBy = (x: number, y: number) => {
    if (picture && middle) setCenter({ x: limit(middle.x - (x * side) / VIEW / picture.width, picture.width), y: limit(middle.y - (y * side) / VIEW / picture.height, picture.height) });
  };
  const drag = (event: PointerEvent) => {
    if (!last.current) return;
    moveBy(event.clientX - last.current.x, event.clientY - last.current.y);
    last.current = { x: event.clientX, y: event.clientY };
  };
  const moveByKey = (event: KeyboardEvent) => {
    const steps: Record<string, [number, number]> = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] };
    if (!steps[event.key]) return;
    event.preventDefault();
    moveBy(...steps[event.key]);
  };

  return (
    <Dialog title={t('photo')} onClose={onClose}>
      <p className="note">{t('cropText')}</p>
      <canvas
        ref={canvas}
        className="crop"
        width={VIEW * 2}
        height={VIEW * 2}
        tabIndex={0}
        role="img"
        aria-label={t('cropText')}
        onKeyDown={moveByKey}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          last.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={drag}
        onPointerUp={() => (last.current = null)}
        onPointerCancel={() => (last.current = null)}
      />
      <label className="zoom">
        {t('zoom')}
        <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(event) => setZoom(Number(event.target.value))} />
      </label>
      <footer>
        <button type="button" onClick={onClose}>{t('cancel')}</button>
        <button type="button" className="main" disabled={!picture} onClick={async () => onDone(await drawPicture(picture!, area!, { width: RESULT, height: RESULT }, 'image/jpeg'))}>{t('usePhoto')}</button>
      </footer>
    </Dialog>
  );
}
