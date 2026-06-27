"use client";

// Heavy client-side compression. On a captive-portal LAN every kilobyte matters,
// so we shrink a multi-MB selfie down to a small JPEG and return a base64 data
// URL that can live inside SQLite/Supabase rows directly.

import imageCompression from "browser-image-compression";

const OPTIONS = {
  maxSizeMB: 0.12, // ~120 KB target — readable face, tiny payload
  maxWidthOrHeight: 720,
  useWebWorker: true,
  initialQuality: 0.6,
  fileType: "image/jpeg" as const,
};

export async function compressToBase64(file: File): Promise<string> {
  const compressed = await imageCompression(file, OPTIONS);
  return fileToBase64(compressed);
}

function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
