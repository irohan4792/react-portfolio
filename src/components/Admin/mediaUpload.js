const MAX_UPLOAD_BYTES = Math.floor(4.5 * 1024 * 1024);

async function optimizeLargeImageIfNeeded(file) {
  const isCompressibleImage =
    file.type.startsWith('image/') &&
    !file.type.includes('svg') &&
    !file.type.includes('gif');

  if (!isCompressibleImage || file.size <= 3.5 * 1024 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1920;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const nextName = file.name.replace(/\.[^.]+$/, '.jpg');
          resolve(new File([blob], nextName, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.84
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export async function uploadMediaFileToDb(file) {
  const preparedFile = await optimizeLargeImageIfNeeded(file);

  if (preparedFile.size > MAX_UPLOAD_BYTES) {
    throw new Error(
      `"${preparedFile.name}" is ${(preparedFile.size / (1024 * 1024)).toFixed(1)} MB. Max upload size is 4.5 MB.`
    );
  }

  const res = await fetch(
    `/api/media?filename=${encodeURIComponent(preparedFile.name)}`,
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': preparedFile.type || 'application/octet-stream',
      },
      body: preparedFile,
    }
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Upload failed with status ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data.asset;
}
