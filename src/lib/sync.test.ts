import { describe, expect, it } from 'vitest';
import { applySyncStates, createEmptyGame, generateDuelBoard, generateFromFirstClick, revealCell, touchesRevealed, endGameReveal } from './gameEngine';
import { endlessConfig } from '@/types';

const cfg = { width: 12, height: 10, mines: 20 };
const revealedIds = (g: ReturnType<typeof createEmptyGame>) => g.cells.filter(c => c.status === 'revealed').map(c => c.id);

describe('synchronisation multijoueur', () => {
  it('deux joueurs obtiennent la même grille à partir du même premier clic (co-op)', () => {
    const a = revealCell({ ...createEmptyGame(cfg), seed: 42 }, '5:5', false);
    const b = generateFromFirstClick({ ...createEmptyGame(cfg), seed: 42 }, { x: 5, y: 5 });
    expect(b.cells.map(c => c.hasMine)).toEqual(a.cells.map(c => c.hasMine));
    expect(b.cells.map(c => c.adjacentMines)).toEqual(a.cells.map(c => c.adjacentMines));
  });

  it('pure logique : grille identique chez les deux joueurs', () => {
    const p = { ...cfg, pureLogic: true };
    const a = revealCell({ ...createEmptyGame(p), seed: 7 }, '3:3', false);
    const b = generateFromFirstClick({ ...createEmptyGame(p), seed: 7 }, { x: 3, y: 3 });
    expect(b.cells.map(c => c.hasMine)).toEqual(a.cells.map(c => c.hasMine));
  });

  it("les chiffres s'affichent chez le coéquipier (cases révélées par l'autre)", () => {
    const a = revealCell({ ...createEmptyGame(cfg), seed: 3 }, '0:0', false);
    let b = generateFromFirstClick({ ...createEmptyGame(cfg), seed: 3 }, { x: 0, y: 0 });
    b = applySyncStates(b, [{ revealedCells: revealedIds(a) }]);
    const shown = b.cells.filter(c => c.status === 'revealed');
    expect(shown.length).toBe(revealedIds(a).length);
    expect(shown.some(c => c.adjacentMines > 0)).toBe(true);
  });

  it('les drapeaux retirés par le joueur disparaissent (marques autoritatives)', () => {
    let g = generateFromFirstClick({ ...createEmptyGame(cfg), seed: 9 }, { x: 0, y: 0 });
    g = applySyncStates(g, [{ flaggedCells: ['11:9'] }], { clearMarks: true });
    expect(g.cells.find(c => c.id === '11:9')?.mark).toBe('flag');
    g = applySyncStates(g, [{ flaggedCells: [] , revealedCells: ['0:0'] }], { clearMarks: true });
    expect(g.cells.find(c => c.id === '11:9')?.mark).toBe(null);
  });

  it('duel : le premier coup ouvre une zone (jamais une case seule)', () => {
    for (let seed = 1; seed < 30; seed++) {
      const d = generateDuelBoard({ ...cfg, pureLogic: seed % 2 === 0 }, seed);
      expect(d.cells.filter(c => c.status === 'revealed').length).toBeGreaterThanOrEqual(9);
    }
  });

  it('pure logique : une case isolée ne touche pas la zone ouverte', () => {
    const d = generateDuelBoard(cfg, 5);
    const far = d.cells.find(c => c.status === 'hidden' && !touchesRevealed(d, c.id));
    expect(far).toBeDefined();
  });

  it('fin de partie : mines révélées, drapeaux corrects conservés', () => {
    const g = endGameReveal(generateFromFirstClick({ ...createEmptyGame(cfg), seed: 1 }, { x: 0, y: 0 }), false);
    expect(g.result).toBe('lost');
    expect(g.cells.filter(c => c.hasMine).every(c => c.status === 'revealed')).toBe(true);
  });

  it('endless : les niveaux grandissent', () => {
    const a = endlessConfig(1), b = endlessConfig(8);
    expect(b.width * b.height).toBeGreaterThan(a.width * a.height);
    expect(b.mines / (b.width * b.height)).toBeGreaterThan(a.mines / (a.width * a.height));
  });
});
