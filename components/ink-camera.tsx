'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import type { InkCameraState } from '@/components/ink-camera-session';
import { InkScreenTimer } from '@/components/ink-screen-timer';
import { Button } from '@/components/ui/button';
import { captureInkShot, SHOT_INTERVAL, type InkShot } from '@/lib/ink-capture';
import { POSTCARD, type InkLayout } from '@/lib/ink-layouts';
import { inkPhotoRects } from '@/lib/ink-render';

export function InkCamera({ camera, onBack, onFinish, onTimeout, layout, framed }: {
  camera: InkCameraState;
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

  const stream = camera.status === 'ready' ? camera.stream : null;
  useEffect(() => {
    const element = video.current;
    if (!element || !stream) return;
    let active = true;
    element.srcObject = stream;
    void element.play().then(() => {
      if (active) setMode('ready');
    }).catch(() => {
      if (!active) return;
      setMode('off');
      setError('Could not start the camera preview. Go back and try again.');
    });
    return () => {
      active = false;
      capture.current?.abort();
      element.srcObject = null;
    };
  }, [stream]);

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
        setMode(controller.signal.aborted ? 'ready' : 'off');
      }
    } finally {
      clearInterval(clock);
      document.removeEventListener('visibilitychange', pause);
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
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
      <div className="flex-1 [--camera-height:60svh] sm:min-h-80 sm:[container-type:size] sm:[--camera-height:100cqh]">
        <div className="flex flex-col items-center gap-4 sm:h-full sm:flex-row sm:justify-center sm:gap-6">
          <div className="ink-camera relative grid min-w-0 overflow-hidden rounded-xl bg-foreground text-primary-foreground"
            style={{ aspectRatio, width: `min(100%, calc(${aspectRatio} * var(--camera-height)))` }}>
            <video ref={video} autoPlay muted playsInline className="absolute inset-0 size-full -scale-x-100 object-cover" />
            {(mode === 'off' || mode === 'opening') && <Camera aria-hidden="true" className="absolute place-self-center opacity-60" />}
            {shooting && <>
              {count > 0 && <span key={count} aria-hidden="true" className="ink-shutter-flash" />}
              <span aria-hidden="true" className="ink-countdown">{count === 8 && seconds !== 0 ? '✓' : seconds}</span>
            </>}
          </div>
          <div className="grid w-full grid-cols-[minmax(0,1fr)_minmax(5rem,25%)] items-start gap-3 sm:flex sm:w-[clamp(9rem,19vw,17rem)] sm:shrink-0 sm:flex-col sm:gap-5">
            <div className="flex w-full flex-col items-start gap-3">
              {mode === 'ready' && <>
                <Button type="button" size="lg" className="min-h-12 w-full sm:min-h-14" onClick={shoot}>Start eight shots</Button>
                <p className="m-0 text-sm text-muted-foreground">Eight shots, {SHOT_INTERVAL / 1000} seconds apart. Press Start or wait for the timer to end.</p>
              </>}
              {shooting && <p role="status" className="m-0">Shot {count} of 8</p>}
              {mode === 'opening' && camera.status !== 'error' && <p role="status" className="m-0 text-muted-foreground">Opening camera…</p>}
              {(camera.status === 'error' || error) && <p role="alert" className="m-0 text-destructive">{camera.status === 'error' ? camera.message : error}</p>}
              <Button type="button" variant="outline" onClick={onBack}>Back</Button>
            </div>
            <figure className="m-0 w-full max-w-44 sm:max-w-[min(11rem,24cqh)]">
              <figcaption className="mb-2 text-sm text-muted-foreground">Latest photo</figcaption>
              <div className="relative grid w-full place-items-center overflow-hidden rounded-lg border border-border bg-muted" style={{ aspectRatio }}>
                {latestPhoto ? <img className="absolute inset-0 size-full object-cover" src={latestPhoto} alt={`Photo ${count}`} />
                  : <Camera aria-hidden="true" className="text-muted-foreground" />}
              </div>
            </figure>
          </div>
        </div>
      </div>
    </div>
  );
}
