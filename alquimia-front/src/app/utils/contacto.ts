/** Dirección pública de la tienda, para los datos que se ven al compartir un link. */
export const TIENDA = 'https://www.alquimiahomedeco.online';

/** WhatsApp de la tienda: código de país, 9, característica y número, todo junto. */
export const WHATSAPP = '5493401408588';

export const enlaceWhatsApp = (mensaje: string): string => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(mensaje)}`;
