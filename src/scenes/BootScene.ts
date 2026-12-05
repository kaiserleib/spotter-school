import { MATCH_ID } from '../content/course';
import { flags } from '../debug/flags';
import type { Scene } from '../engine/scene';
import type { Renderer } from '../gfx/renderer';
import { loadSave, useMemorySave } from '../meta';
import { platform } from '../platform';
import { debugSave, GAME_TITLE } from '../ui';
import { flow } from './flow';

/**
 * Loads the save, then hands over to the title screen, or straight into a run with
 * `?sandbox` or `?t=` (which the feature tickets' test keys, store screenshots and
 * ad capture rely on).
 */
export class BootScene implements Scene {
  private ready = false;

  enter(): void {
    void this.boot().finally(() => {
      this.ready = true;
    });
  }

  private async boot(): Promise<void> {
    void platform.orientation.lockPortrait();
    try {
      // Crafted saves live in memory so they never overwrite the real one.
      if (flags.save) useMemorySave(debugSave(flags.save));
      await loadSave();
    } catch (e) {
      console.error('Save failed to load; continuing with defaults', e);
    }
  }

  exit(): void {}

  // Switch on an update rather than inside the promise, so replace() isn't re-entered.
  update(): void {
    if (!this.ready) return;
    if (flags.sandbox || flags.t !== null || flags.lesson !== null) {
      flow.launch({
        lessonId: flags.lesson ?? (flags.sandbox ? MATCH_ID : undefined),
        startT: flags.t ?? 0,
      });
    } else flow.title();
  }

  render(r: Renderer): void {
    r.ctx.fillStyle = '#000';
    r.ctx.fillRect(0, 0, r.width, r.height);
    const oy = r.offsetY;
    r.offsetY = 0;
    r.text(GAME_TITLE, r.width / 2, r.height / 2 - 4, { align: 'center' });
    r.offsetY = oy;
  }
}
