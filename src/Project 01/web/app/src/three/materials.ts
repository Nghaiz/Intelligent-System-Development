import { Color, MeshPhysicalMaterial, type MeshPhysicalMaterialParameters } from "three";

/**
 * Bề mặt mềm dùng cho mọi vật: mờ, có lớp nhung mỏng ở mép để khối trông đầy và ấm.
 * `velvet` là độ sáng của mép, 0 là đất sét trơn.
 */
export function soft(color: string | Color, { velvet = 0.35, ...rest }: MeshPhysicalMaterialParameters & { velvet?: number } = {}) {
  const c = new Color(color);
  return new MeshPhysicalMaterial({
    color: c, roughness: 0.58, metalness: 0, sheen: velvet, sheenRoughness: 0.45, sheenColor: c.clone().lerp(new Color("#ffffff"), 0.55), ...rest,
  });
}
