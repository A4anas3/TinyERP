import { useEffect, useRef, useState } from "react";
import { canPlayVideo } from "./playback.js";

function usePlaybackAllowed(container) {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = navigator.connection;
    // The desktop and mobile launchers share a page. Only mount a visible player.
    let visible = !window.IntersectionObserver;
    // A hidden tab pauses the video (see MascotClip) instead of unmounting it,
    // so coming back never reloads the clip.
    const update = () => setAllowed(visible && !motion.matches && canPlayVideo(navigator));
    const observer = window.IntersectionObserver && new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio > 0;
      update();
    });
    observer?.observe(container.current);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    motion.addEventListener("change", update);
    connection?.addEventListener("change", update);
    return () => {
      observer?.disconnect();
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      motion.removeEventListener("change", update);
      connection?.removeEventListener("change", update);
    };
  }, [container]);
  return allowed;
}

// One video layer. It fades in once frames are really playing and never fades
// back out on a buffering stall, so the still image can't flash in between.
function MascotClip({ clip, loop, onEnded, onSettled }) {
  const [playing, setPlaying] = useState(false);
  const video = useRef(null);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const start = () => { if (el.paused && !document.hidden) el.play().catch(() => {}); };
    // Pause in a hidden tab, resume on return. The element stays mounted.
    const onVisibility = () => (document.hidden ? el.pause() : start());
    // Some browsers block autoplay on first load. Retry once the video is ready,
    // and again on the first tap/key press if it was still blocked.
    const retryOnGesture = () => {
      start();
      window.removeEventListener("pointerdown", retryOnGesture);
      window.removeEventListener("keydown", retryOnGesture);
    };
    el.addEventListener("loadeddata", start);
    el.addEventListener("canplay", start);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointerdown", retryOnGesture, { once: true });
    window.addEventListener("keydown", retryOnGesture, { once: true });
    start();
    return () => {
      el.removeEventListener("loadeddata", start);
      el.removeEventListener("canplay", start);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerdown", retryOnGesture);
      window.removeEventListener("keydown", retryOnGesture);
    };
  }, []);

  return (
    <video
      ref={video}
      src={`/mascot/${clip}.mp4`}
      width="160"
      height="160"
      muted
      autoPlay
      preload="auto"
      loop={loop}
      playsInline
      disablePictureInPicture
      disableRemotePlayback
      onPlaying={() => { setPlaying(true); onSettled?.(); }}
      onError={() => { setPlaying(false); onSettled?.(); }}
      onEnded={onEnded}
      className={`pointer-events-none absolute inset-0 size-full transition-opacity duration-200 ${playing ? "opacity-100" : "opacity-0"}`}
    />
  );
}

export function MascotPlayer({ clip = "idle", poster = "idle", loop = true, onEnded, className }) {
  const container = useRef(null);
  const allowed = usePlaybackAllowed(container);
  // `shown` is the clip on screen. A new clip loads on top of it and takes over
  // only once it is playing, so there is no cut back to the still image.
  const [shown, setShown] = useState(clip);

  useEffect(() => {
    if (!allowed) setShown(clip);
  }, [allowed, clip]);

  const layers = [];
  if (allowed && shown !== clip) {
    layers.push(<MascotClip key={shown} clip={shown} loop />);
  }
  if (allowed) {
    layers.push(
      <MascotClip
        key={clip}
        clip={clip}
        loop={loop}
        onEnded={onEnded}
        onSettled={() => setShown(clip)}
      />,
    );
  }

  return (
    <span ref={container} aria-hidden="true" className={`relative block shrink-0 overflow-hidden rounded-full bg-card ${className}`}>
      <img src={`/mascot/${poster}.webp`} width="48" height="48" alt="" decoding="async" className="size-full" />
      {layers}
    </span>
  );
}
