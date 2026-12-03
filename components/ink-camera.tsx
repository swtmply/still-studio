'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { InkScreenTimer } from '@/components/ink-screen-timer';
import { Button } from '@/components/ui/button';
import { captureInkShot, SHOT_INTERVAL, type InkShot } from '@/lib/ink-capture';
import { POSTCARD, type InkLayout } from '@/lib/ink-layouts';
import { inkPhotoRects } from '@/lib/ink-render';

export function InkCamera({ onBack, onFinish, onTimeout, layout, framed }: {
  onBack: () => void;
  onFinish: (shots: InkShot[]) => void;
  onTimeout: () => void;
  layout: InkLayout;
  framed: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const capture = useRef<AbortController | null>(null);
  const completed = useRef<InkShot[]>([]);
  const [mode, setMode] = useState<'off' | 'opening' | 'ready' | 'shooting'>('opening');
  const [count, setCount] = useState(0);
  const [latestPhoto, setLatestPhoto] = useState('');
  const [seconds, setSeconds] = useState(SHOT_INTERVAL / 1000);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let camera: MediaStream | undefined;
    const stopCamera = () => camera?.getTracks().forEach((track) => track.stop());

    async function openCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Open the booth on HTTPS or localhost to use your camera.');
        camera = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } } });
        const element = video.current;
        if (!active || !element) {
          stopCamera();
          return;
        }
        element.srcObject = camera;
        await element.play();
        if (active) setMode('ready');
      } catch (error) {
        stopCamera();
        if (!active) return;
        setMode('off');
        setError(error instanceof DOMException && error.name === 'NotAllowedError'
          ? 'Allow camera access in your browser, then go back and reopen the camera screen.'
          : error instanceof Error ? error.message : 'Camera access is unavailable.');
      }
    }

    void openCamera();
    return () => {
      active = false;
      capture.current?.abort();
      stopCamera();
    };
  }, []);

  const shooting = mode === 'shooting';
  const cell = inkPhotoRects(layout, framed)[0];
  const aspectRatio = (cell.width / POSTCARD.width * POSTCARD.print.width)
    / (cell.height / POSTCARD.height * POSTCARD.print.height);
  useEffect(() => { heading.current?.focus(); }, [shooting]);

  async function shoot() {
    const element = video.current;
    if (!element) return;
    const controller = new AbortController();
    capture.current = controller;
    setError('');
    setMode('shooting');
    setCount(0);
    setLatestPhoto('');
    const shots: InkShot[] = [];
    completed.current = shots;
    const pause = () => { if (document.hidden) controller.abort(); };
    document.addEventListener('visibilitychange', pause);
    let shotAt = performance.now() + SHOT_INTERVAL;
    let showZeroUntil = 0;
    const update = () => {
      const now = performance.now();
      setSeconds(now < showZeroUntil ? 0 : Math.max(0, Math.ceil((shotAt - now) / 1000)));
    };
    update();
    const clock = setInterval(update, 100);
    try {
      for (let i = 0; i < 8; i++) {
        const deadline = shotAt;
        shots.push(await captureInkShot(element, deadline, controller.signal, (photo) => {
          setLatestPhoto(photo);
          setCount(i + 1);
          showZeroUntil = performance.now() + 180;
          shotAt = deadline + SHOT_INTERVAL;
          update();
        }));
      }
      controller.signal.throwIfAborted();
      onFinish(shots);
    } catch (error) {
      if (video.current) {
        setError(controller.signal.aborted ? 'Keep the booth visible and start the eight shots again.' : error instanceof Error ? error.message : 'Could not capture the photos.');
        if (controller.signal.aborted) {
          setMode('ready');
        } else {
          if (element.srcObject instanceof MediaStream) {
            element.srcObject.getTracks().forEach((track) => track.stop());
          }
          element.srcObject = null;
          setMode('off');
        }
      }
    } finally {
      clearInterval(clock);
      document.removeEventListener('visibilitychange', pause);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 ref={heading} tabIndex={-1} className="ink-title">{shooting ? 'Pose for the camera' : 'Get the camera ready'}</h1>
        <InkScreenTimer key={shooting ? 'capture' : 'camera-setup'} onExpire={() => {
          if (mode === 'ready') {
            void shoot();
            return;
          }
          capture.current?.abort();
          if (shooting && completed.current.length >= layout.count) onFinish(completed.current);
          else onTimeout();
        }} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(5rem,25%)] items-end justify-items-center gap-3 sm:gap-5">
        <div className="ink-camera relative grid overflow-hidden rounded-xl bg-foreground text-primary-foreground"
          style={{ aspectRatio, width: `min(100%, ${aspectRatio * 57}svh)` }}>
          <video ref={video} autoPlay muted playsInline className="absolute inset-0 size-full -scale-x-100 object-cover" />
          {(mode === 'off' || mode === 'opening') && <Camera aria-hidden="true" className="absolute place-self-center opacity-60" />}
          {shooting && <>
            {count > 0 && <span key={count} aria-hidden="true" className="ink-shutter-flash" />}
            <span aria-hidden="true" className="ink-countdown">{count === 8 && seconds !== 0 ? '✓' : seconds}</span>
          </>}
        </div>
        <figure className="m-0 w-full max-w-40">
          <figcaption className="mb-2 text-sm text-muted-foreground">Latest photo</figcaption>
          <div className="relative grid w-full place-items-center overflow-hidden rounded-lg border border-border bg-muted" style={{ aspectRatio }}>
            {latestPhoto ? <img className="absolute inset-0 size-full object-cover" src={latestPhoto} alt={`Photo ${count}`} />
              : <Camera aria-hidden="true" className="text-muted-foreground" />}
          </div>
        </figure>
      </div>
      {mode === 'ready' && <p className="m-0 text-sm text-muted-foreground">Eight shots, {SHOT_INTERVAL / 1000} seconds apart. Press Start or wait for the timer to end.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" variant="outline" onClick={onBack}>Back</Button>
        {shooting && <p role="status" className="m-0">Shot {count} of 8</p>}
        {mode === 'opening' && <p role="status" className="m-0 text-muted-foreground">Opening camera…</p>}
        {mode === 'ready' && <Button type="button" size="lg" onClick={shoot}>Start eight shots</Button>}
      </div>
      {error && <p role="alert" className="m-0 text-destructive">{error}</p>}
    </div>
  );
}
