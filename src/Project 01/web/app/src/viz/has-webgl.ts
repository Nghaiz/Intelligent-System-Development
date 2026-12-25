let known: boolean | undefined;
/** Máy có vẽ được 3D không; không thì trang dùng hình phẳng thay thế. */
export function hasWebGL() {
  if (known === undefined) {
    const gl = document.createElement("canvas").getContext("webgl2");
    known = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return known;
}
