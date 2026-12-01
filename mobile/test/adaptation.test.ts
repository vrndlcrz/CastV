import { describe, expect, it } from 'vitest';
import { AdaptationController } from '../src/services/AdaptationController';

describe('AdaptationController', () => {
  it('steps down bitrate, then resolution, then FPS under sustained congestion/heat', () => {
    const ctrl = new AdaptationController('default');
    expect(ctrl.getSnapshot()).toMatchObject({
      bitrateMbps: 12,
      shortSidePx: 1080,
      fps: 60,
    });

    // Trigger step-downs every 5s (5s cooldown)
    const step = () => {
      for (let i = 0; i < 5; i++) {
        ctrl.tick({ rttMs: 120, packetLossPct: 5, thermalStatus: 0 });
      }
    };

    step(); // 12 -> 9 Mbps
    expect(ctrl.getSnapshot().bitrateMbps).toBe(9);

    step(); // 9 -> 6.75 Mbps
    expect(ctrl.getSnapshot().bitrateMbps).toBe(6.75);

    step(); // 6.75 -> 5.06 Mbps
    step(); // 5.06 -> 4 Mbps (minBitrateMbps)
    expect(ctrl.getSnapshot().bitrateMbps).toBe(4);

    step(); // Resolution 1080 -> 720
    expect(ctrl.getSnapshot().shortSidePx).toBe(720);

    step(); // Resolution 720 -> 540
    expect(ctrl.getSnapshot().shortSidePx).toBe(540);

    step(); // FPS 60 -> 30
    expect(ctrl.getSnapshot().fps).toBe(30);
  });

  it('recovers one step after 30 stable seconds', () => {
    const ctrl = new AdaptationController('default');
    // Force one bitrate step-down
    ctrl.tick({ rttMs: 100, packetLossPct: 4, thermalStatus: 0 });
    expect(ctrl.getSnapshot().bitrateMbps).toBe(9);

    // 29 stable seconds: no recovery yet
    for (let i = 0; i < 29; i++) {
      ctrl.tick({ rttMs: 12, packetLossPct: 0, thermalStatus: 0 });
    }
    expect(ctrl.getSnapshot().bitrateMbps).toBe(9);

    // 30th stable second: steps back up
    ctrl.tick({ rttMs: 12, packetLossPct: 0, thermalStatus: 0 });
    expect(ctrl.getSnapshot().bitrateMbps).toBe(11.25);
  });
});
