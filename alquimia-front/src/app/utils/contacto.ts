/** WhatsApp de la tienda: código de país, 9, característica y número, todo junto. */
export const WHATSAPP = '5493401408588';

export const enlaceWhatsApp = (mensaje: string): string => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(mensaje)}`;
