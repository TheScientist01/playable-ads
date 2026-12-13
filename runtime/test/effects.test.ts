import { describe, expect, it } from 'vitest';

import {
  type EffectsLayer,
  spawnBurst,
  spawnFloater,
  stepEffectsLayer,
} from '../effects';
import { createRandom } from '../random';

const emptyLayer = (): EffectsLayer => ({ floaters: [], particles: [] });

describe('effects', () => {
  it('spawns the requested number of particles and moves them', () => {
    const layer = emptyLayer();
    spawnBurst(layer, createRandom(1), 100, 100, '#ffffff', {
      count: 12,
      speed: 200,
      size: 5,
      lifetime: 1,
    });
    expect(layer.particles).toHaveLength(12);
    stepEffectsLayer(layer, 0.1);
    expect(
      layer.particles.some(
        (particle) => particle.x !== 100 || particle.y !== 100,
      ),
    ).toBe(true);
  });

  it('pulls gravity particles down', () => {
    const layer = emptyLayer();
    spawnBurst(layer, createRandom(2), 0, 0, '#ffffff', {
      count: 1,
      speed: 0,
      size: 5,
      lifetime: 2,
      hasGravity: true,
    });
    stepEffectsLayer(layer, 0.5);
    expect(layer.particles[0]?.y).toBeGreaterThan(0);
  });

  it('drops floaters and particles once their lifetime is over', () => {
    const layer = emptyLayer();
    spawnFloater(layer, { x: 0, y: 0, text: '+5', color: '#fff', size: 20 });
    spawnBurst(layer, createRandom(3), 0, 0, '#ffffff', {
      count: 4,
      speed: 10,
      size: 2,
      lifetime: 0.2,
    });
    stepEffectsLayer(layer, 5);
    expect(layer.floaters).toHaveLength(0);
    expect(layer.particles).toHaveLength(0);
  });
});
