import fs from 'node:fs';
import path from 'node:path';
import { screen } from 'electron';

export interface WindowBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized?: boolean;
}

const DEFAULT_BOUNDS: WindowBounds = {
  width: 1180,
  height: 760,
};

export function loadWindowBounds(userDataDir: string): WindowBounds {
  const filePath = path.join(userDataDir, 'window-state.json');
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<WindowBounds>;
    const width = typeof parsed.width === 'number' && parsed.width >= 720 ? Math.round(parsed.width) : DEFAULT_BOUNDS.width;
    const height = typeof parsed.height === 'number' && parsed.height >= 480 ? Math.round(parsed.height) : DEFAULT_BOUNDS.height;

    if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
      const visible = screen.getAllDisplays().some((d) => {
        const b = d.workArea;
        return (
          parsed.x! >= b.x - 100 &&
          parsed.x! < b.x + b.width - 100 &&
          parsed.y! >= b.y - 40 &&
          parsed.y! < b.y + b.height - 100
        );
      });
      if (visible) {
        return {
          x: Math.round(parsed.x),
          y: Math.round(parsed.y),
          width,
          height,
          isMaximized: Boolean(parsed.isMaximized),
        };
      }
    }

    return { width, height, isMaximized: Boolean(parsed.isMaximized) };
  } catch {
    return { ...DEFAULT_BOUNDS };
  }
}

export function saveWindowBounds(userDataDir: string, bounds: WindowBounds): void {
  const filePath = path.join(userDataDir, 'window-state.json');
  try {
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(bounds, null, 2), 'utf8');
  } catch {
    // Non-fatal persistence error
  }
}
