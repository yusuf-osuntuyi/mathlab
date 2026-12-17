"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

interface QrCodeBoxProps {
  action: "checkin" | "checkout";
  color: string;
}

export default function QrCodeBox({ action, color }: QrCodeBoxProps) {
  const [dataUrl, setDataUrl] = useState<string>("");
  const [targetUrl, setTargetUrl] = useState<string>("");

  useEffect(() => {
    const url = new URL(window.location.href);
    url.search = `?action=${action}`;
    url.hash = "";
    const fullUrl = url.toString();
    setTargetUrl(fullUrl);

    QRCode.toDataURL(fullUrl, {
      width: 176,
      margin: 1,
      errorCorrectionLevel: "M",
      color: {
        dark: color,
        light: "#ffffff",
      },
    })
      .then((src) => setDataUrl(src))
      .catch((err) => console.error("QR generation error:", err));
  }, [action, color]);

  return (
    <div className="flex flex-col items-center">
      <div className="qr-box p-4 bg-white rounded-2xl border-2 border-slate-200 shadow-inner mb-3 w-52 h-52 flex items-center justify-center">
        {dataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={dataUrl}
            alt={`QR Code to ${action}`}
            width={176}
            height={176}
            className="w-44 h-44 object-contain"
          />
        ) : (
          <div className="w-40 h-40 rounded-xl bg-slate-100 animate-pulse" />
        )}
      </div>
      {targetUrl && (
        <p className="text-[11px] text-slate-400 font-mono truncate max-w-[14rem] mb-4" title={targetUrl}>
          {targetUrl.replace(/^https?:\/\//, "")}
        </p>
      )}
    </div>
  );
}
