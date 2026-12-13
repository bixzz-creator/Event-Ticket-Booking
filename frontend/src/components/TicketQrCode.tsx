import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface TicketQrCodeProps {
  value: string;
}

export function TicketQrCode({ value }: TicketQrCodeProps) {
  const [src, setSrc] = useState('');

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(value, {
      margin: 1,
      width: 168,
      errorCorrectionLevel: 'M',
    }).then((url) => {
      if (active) {
        setSrc(url);
      }
    });
    return () => {
      active = false;
    };
  }, [value]);

  if (!src) {
    return null;
  }

  return (
    <img
      src={src}
      alt="Ticket QR code"
      data-testid="ticket-qr"
      width={168}
      height={168}
      className="h-[168px] w-[168px] border border-[#121316]/15 bg-white"
    />
  );
}
