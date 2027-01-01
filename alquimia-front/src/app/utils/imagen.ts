/** Preparación de fotos en el navegador, antes de subirlas. */

const LADO_MAXIMO = 1600;

function abrir(archivo: Blob): Promise<HTMLImageElement> {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      ok(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      no(new Error('No se pudo abrir la imagen'));
    };
    img.src = url;
  });
}

function dibujar(img: HTMLImageElement, ancho: number, alto: number, w: number, h: number): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, ancho, alto);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (ancho - w) / 2, (alto - h) / 2, w, h);
  return new Promise((ok, no) =>
    canvas.toBlob(
      (b) => (b ? ok(new File([b], 'producto.jpg', { type: 'image/jpeg' })) : no(new Error('No se pudo procesar la imagen'))),
      'image/jpeg',
      0.88,
    ),
  );
}

export const esCuadrada = (img: { naturalWidth: number; naturalHeight: number }): boolean =>
  Math.abs(img.naturalWidth / img.naturalHeight - 1) < 0.02;

/** Achica y comprime. Con `cuadrada`, completa con blanco lo que falte para que quede pareja. */
export async function prepararFoto(archivo: Blob, cuadrada = false): Promise<{ archivo: File; yaEraCuadrada: boolean }> {
  const img = await abrir(archivo);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * escala);
  const h = Math.round(img.naturalHeight * escala);
  const lado = Math.max(w, h);
  return { archivo: await dibujar(img, cuadrada ? lado : w, cuadrada ? lado : h, w, h), yaEraCuadrada: esCuadrada(img) };
}
