const PROBE = 128, DARK = 12, SIDE = 900;

/** Cắt viền đen và đệm thành ảnh vuông đúng như bước chuẩn bị ảnh của mô hình, để lớp vùng chú ý khớp lên ảnh nét. */
export async function squareOf(file: Blob): Promise<string> {
  const img = await createImageBitmap(file);
  const small = new OffscreenCanvas(PROBE, PROBE).getContext("2d", { willReadFrequently: true });
  const big = document.createElement("canvas");
  const out = big.getContext("2d");
  if (!small || !out) throw new Error("Trình duyệt không vẽ được ảnh.");
  small.drawImage(img, 0, 0, PROBE, PROBE);
  const px = small.getImageData(0, 0, PROBE, PROBE).data;
  let x0 = PROBE, x1 = -1, y0 = PROBE, y1 = -1;
  for (let y = 0; y < PROBE; y += 1) for (let x = 0; x < PROBE; x += 1) {
    const k = (y * PROBE + x) * 4;
    if (0.299 * (px[k] ?? 0) + 0.587 * (px[k + 1] ?? 0) + 0.114 * (px[k + 2] ?? 0) <= DARK) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = PROBE - 1; y1 = PROBE - 1; }
  const sx = img.width / PROBE, sy = img.height / PROBE;
  const w = (x1 + 1 - x0) * sx, h = (y1 + 1 - y0) * sy, k = SIDE / Math.max(w, h);
  big.width = SIDE; big.height = SIDE;
  out.fillStyle = "#000";
  out.fillRect(0, 0, SIDE, SIDE);
  out.drawImage(img, x0 * sx, y0 * sy, w, h, (SIDE - w * k) / 2, (SIDE - h * k) / 2, w * k, h * k);
  img.close();
  return big.toDataURL("image/jpeg", 0.92);
}
