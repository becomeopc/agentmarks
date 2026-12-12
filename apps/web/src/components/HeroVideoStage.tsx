import { Pause, Play, RotateCcw } from "lucide-react";
import type React from "react";
import { useEffect, useRef, useState } from "react";

export const HeroVideoStage: React.FC = () => {
  const [isPlaying, setIsPlaying] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const video = videoRef.current;
    if (!video) return;

    if (prefersReduced) {
      video.pause();
      setIsPlaying(false);
    } else {
      const playPromise = video.play();
      if (playPromise) {
        playPromise.then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      }
    }
  }, []);

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play();
      setIsPlaying(true);
    } else {
      video.pause();
      setIsPlaying(false);
    }
  }

  function replay() {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    void video.play();
    setIsPlaying(true);
  }

  return (
    <div className="mt-10 sm:mt-[52px]">
      <div className="bg-surface border border-ink/9 rounded-2xl sm:rounded-[20px] p-2.5 sm:p-3.5 shadow-[var(--shadow-stage)]">
        <div className="flex items-center justify-between px-2 pt-1 pb-3 gap-3 flex-wrap">
          <div className="inline-flex items-center gap-1.5" aria-hidden="true">
            <span className="w-[9px] h-[9px] rounded-full bg-linen-deep" />
            <span className="w-[9px] h-[9px] rounded-full bg-linen-deep" />
            <span className="w-[9px] h-[9px] rounded-full bg-linen-deep" />
          </div>
          <span className="font-mono tabular-nums text-[11.5px] sm:text-xs text-ink-subtle">
            Product Walkthrough · 0:36
          </span>
        </div>

        <div className="relative rounded-[13px] overflow-hidden border border-ink/9 aspect-video bg-canvas flex items-center justify-center">
          <video
            ref={videoRef}
            className="w-full h-full object-cover block"
            src="/agentmarks/media/agentmarks-demo-16x9.mp4"
            poster="/agentmarks/media/poster-16x9.png"
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            aria-label="AgentMarks product demo showing 6-digit pairing with Claude, bookmark cleanup plan diff preview, approval, and 1-click undo."
          />
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap px-1 sm:px-1.5 pt-3 pb-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              aria-pressed={!isPlaying}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[9px] text-[13px] font-medium bg-surface text-ink border border-ink/16 hover:border-ink/30 hover:bg-[#fcfbf9] active:scale-[0.98] transition-[transform,background-color,border-color] duration-150 cursor-pointer whitespace-nowrap"
            >
              {isPlaying ? (
                <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{isPlaying ? "Pause" : "Play"}</span>
            </button>

            <button
              type="button"
              onClick={replay}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[9px] text-[13px] font-medium text-ink-secondary border border-ink/9 hover:text-ink hover:border-ink/16 hover:bg-surface active:scale-[0.98] transition-[transform,background-color,border-color,color] duration-150 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Replay</span>
            </button>
          </div>

          <span className="font-mono text-[11.5px] text-ink-subtle">
            6-digit pair · Plan diff preview · 1-click Undo
          </span>
        </div>
      </div>
    </div>
  );
};
