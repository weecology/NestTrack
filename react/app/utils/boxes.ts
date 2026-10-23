// Boxes in the sequence files are percents of the image. x and y are the top
// left corner, width and height are the size, and all of them run 0 to 100.
export interface BoxPct {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Grows a box by `pad` times its own size on every side, then clips it to the
// image. So pad 0.25 makes a box 1.5 times as wide and tall. The model's boxes
// are tight and can cut off a wing or a head, so we pad when we draw and leave
// the data alone.
export function padBox(box: BoxPct, pad: number): BoxPct {
  const dx = box.width * pad;
  const dy = box.height * pad;
  const left = Math.max(0, box.x - dx);
  const top = Math.max(0, box.y - dy);
  const right = Math.min(100, box.x + box.width + dx);
  const bottom = Math.min(100, box.y + box.height + dy);
  return { x: left, y: top, width: right - left, height: bottom - top };
}
