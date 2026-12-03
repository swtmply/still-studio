'use client';

import { useEffect, useState, type ReactNode } from 'react';

export type InkCameraState =
  | { status: 'opening' }
  | { status: 'ready'; stream: MediaStream }
  | { status: 'error'; message: string };

export function InkCameraSession({ children }: { children: (camera: InkCameraState) => ReactNode }) {
  const [camera, setCamera] = useState<InkCameraState>({ status: 'opening' });

  useEffect(() => {
    let active = true;
    let stream: MediaStream | undefined;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());

    async function open() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Open the booth on HTTPS or localhost to use your camera.');
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (active) setCamera({ status: 'ready', stream });
        else stop();
      } catch (error) {
        if (!active) return;
        const message = error instanceof DOMException && error.name === 'NotAllowedError'
          ? 'Allow camera access in your browser, then return to welcome and start again.'
          : error instanceof Error ? error.message : 'Camera access is unavailable.';
        setCamera({ status: 'error', message });
      }
    }

    void open();
    return () => {
      active = false;
      stop();
    };
  }, []);

  return children(camera);
}
