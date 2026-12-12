import Phaser from 'phaser';

// Project the suit's box mesh through a perspective camera, then paint back to front.
export function drawDiver(g: Phaser.GameObjects.Graphics, x: number, y: number, scale: number,
  suit: number, form: number, turn: number, weapon: number) {
  const yaw = turn * .46;
  const faces: { depth: number; color: number; points: Phaser.Math.Vector2[] }[] = [];
  function box(cx: number, cy: number, cz: number, width: number, height: number, depth: number, color: number) {
    const vertices = Array.from({length: 8}, (_, i) => {
      const dx = cx + (i & 1 ? 1 : -1) * width / 2;
      const dy = cy + (i & 2 ? 1 : -1) * height / 2;
      const dz = cz + (i & 4 ? 1 : -1) * depth / 2;
      const z = dz * Math.cos(yaw) - dx * Math.sin(yaw);
      const distance = 300 + z - dy * .23;
      const k = scale * 300 / distance;
      return { distance, point: new Phaser.Math.Vector2(
        x + (dx * Math.cos(yaw) + dz * Math.sin(yaw)) * k,
        y - (dy + z * .23) * k) };
    });
    const sides = [[0,1,3,2],[4,6,7,5],[0,2,6,4],[1,5,7,3],[2,3,7,6],[0,4,5,1]];
    sides.forEach((indices, i) => {
      const light = [ .87,.62,.57,.71,1,.42 ][i];
      const shade = [16,8,0].reduce((sum, shift) => sum | (((color >> shift) & 255) * light << shift), 0);
      faces.push({ depth: indices.reduce((sum,j) => sum + vertices[j].distance, 0),
        color: shade, points: indices.map(j => vertices[j].point) });
    });
  }
  const navy = 0x142543;
  for (const side of [-1,1]) {
    box(side*10, 16, 0, 12, 28, 13, navy);
    box(side*10, 6, 0, 15, 9, 19, suit);
    box(side*22, 45, 3, 10, 23, 14, navy);
    box(side*22, 55, 3, 13 + form*2, 11, 18, suit);
  }
  box(0, 44, 0, 34, 33, 22, suit);
  box(0, 46, -13, 21, 25, 9, navy);
  box(0, 47, -19, 13, 4, 2, 0x89ffff);
  box(0, 73, 0, 29, 24, 25, suit);
  box(0, 72, -13, 24, 9, 3, navy);
  box(0, 72, -15, 15, 2, 2, 0x9affff);
  box(27, 55, 14, 10, 13, 33 + weapon * 6, navy);
  box(27, 61, 14, 6, 3, 31 + weapon * 6, 0x79faff);
  faces.sort((a,b) => b.depth - a.depth);
  for (const face of faces) g.fillStyle(face.color).fillPoints(face.points,true);
}
