/**
 * Pide a Cloudinary la foto al tamaño justo y sin las franjas negras que le agregaba el recortador del panel.
 * El original no se toca: el recorte se hace al servirla. Otras direcciones se devuelven igual.
 */
export function fotoCloudinary(url: string, ancho: number): string {
  return url.replace(
    /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?=v\d+\/)/,
    `$1e_trim:10:black/c_limit,w_${ancho}/f_auto,q_auto/`,
  );
}
