/** WhatsApp number of the Wafferli team, digits only with the country code. */
const number = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP?.replace(/\D/g, "");

/** Null until the number is set; the buttons that use it are then left out. */
export const supportUrl = number ? `https://wa.me/${number}` : null;

/** Opens WhatsApp with a message and lets the person choose who gets it. */
export const whatsappShareUrl = (text: string, phone?: string) =>
  `https://wa.me/${phone ? `963${phone.replace(/^0/, "")}` : ""}?text=${encodeURIComponent(text)}`;
