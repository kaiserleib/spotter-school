// The app icon at the sizes it ships in, drawn by the same renderer the build uses.
import { renderIcon, type IconStyle } from '../pwa/icons';
import { el, registerGallerySection } from '../galleryRegistry';

const SIZES = [512, 192, 64, 48];

function iconCanvas(size: number, style: IconStyle, mask?: 'circle'): HTMLCanvasElement {
  const img = renderIcon(size, style);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  canvas.title = `${style} ${size}`;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.putImageData(new ImageData(new Uint8ClampedArray(img.data), size, size), 0, 0);
  // Shown at its real size: this is the check that it reads small.
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  if (mask) canvas.style.borderRadius = '50%';
  return canvas;
}

registerGallerySection('App icon', (root) => {
  const square = el('div', { class: 'row' });
  for (const size of SIZES) square.append(iconCanvas(size, 'square'));
  const masked = el('div', { class: 'row' });
  masked.append(iconCanvas(192, 'maskable'), iconCanvas(192, 'maskable', 'circle'));
  masked.append(iconCanvas(48, 'maskable', 'circle'));
  root.append(
    el('div', { class: 'card' }, el('h3', { text: 'square: 512, 192, 64, 48 px' }), square),
    el(
      'div',
      { class: 'card' },
      el('h3', { text: 'maskable: whole, and under a circular mask at 192 and 48 px' }),
      masked,
    ),
  );
});
