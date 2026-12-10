import { Download, Pause, Play } from "lucide-react";
import type React from "react";
import { useEffect, useRef, useState } from "react";

type VideoCut = "hero" | "vertical";

export const HeroVideoStage: React.FC = () => {
  const [cut, setCut] = useState<VideoCut>("hero");
  const [isPlaying, setIsPlaying] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const src =
    cut === "hero"
      ? "/agentmarks/media/agentmarks-demo-16x9.mp4"
      : "/agentmarks/media/agentmarks-promo-9x16.mp4";

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const video = videoRef.current;
    if (!video) return;

    if (prefersReduced) {
      video.pause();
      setIsPlaying(false);
    } else {
      video.currentTime = 0;
      const playPromise = video.play();
      if (playPromise) {
        playPromise.then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      }
    }
  }, [cut]);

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
            {cut === "hero"
              ? "Product Walkthrough · 16:9 (0:36)"
              : "Social Vertical Cut · 9:16 (0:30)"}
          </span>
        </div>

        <div
          className={`relative rounded-[13px] overflow-hidden border border-ink/9 flex items-center justify-center ${
            cut === "hero" ? "aspect-video bg-canvas" : "py-6 px-4 bg-linen"
          }`}
        >
          <video
            key={cut}
            ref={videoRef}
            className={
              cut === "hero"
                ? "w-full h-full object-cover block"
                : "w-[min(360px,100%)] aspect-[9/16] rounded-2xl shadow-[var(--shadow-stage)] border border-ink/9 bg-canvas block"
            }
            src={src}
            poster={cut === "hero" ? "/agentmarks/media/poster-16x9.png" : undefined}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            aria-label={
              cut === "hero"
                ? "AgentMarks 16:9 product demo showing 6-digit pairing with Claude, bookmark cleanup plan diff preview, approval, and 1-click undo."
                : "AgentMarks 9:16 vertical product promo showing 6-digit pairing, Claude bookmark cleanup approval, and 1-click undo."
            }
          />
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap px-1 sm:px-1.5 pt-3.5 pb-0.5">
          <div className="flex items-center gap-2 flex-wrap max-w-full">
            <button
              type="button"
              onClick={togglePlay}
              aria-pressed={!isPlaying}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[9px] text-[13px] font-medium bg-surface text-ink border border-ink/16 hover:border-ink/30 hover:bg-[#fcfbf9] active:scale-[0.98] transition-[transform,background-color,border-color] duration-150 cursor-pointer whitespace-nowrap"
            >
              {isPlaying ? (
                <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{isPlaying ? "Pause" : "Play"}</span>
            </button>

            <div
              className="inline-flex p-[3px] rounded-[10px] bg-linen border border-ink/9 max-w-full"
              role="group"
              aria-label="Video aspect ratio"
            >
              <button
                type="button"
                aria-pressed={cut === "hero"}
                onClick={() => setCut("hero")}
                className={`px-2.5 sm:px-3 py-1.5 rounded-[7px] text-xs sm:text-[13px] font-medium cursor-pointer transition-[background-color,color] duration-150 whitespace-nowrap ${
                  cut === "hero"
                    ? "bg-surface text-ink shadow-[0_1px_3px_rgba(23,22,20,0.08)]"
                    : "bg-transparent text-ink-secondary hover:text-ink"
                }`}
              >
                16:9 Hero
              </button>
              <button
                type="button"
                aria-pressed={cut === "vertical"}
                onClick={() => setCut("vertical")}
                className={`px-2.5 sm:px-3 py-1.5 rounded-[7px] text-xs sm:text-[13px] font-medium cursor-pointer transition-[background-color,color] duration-150 whitespace-nowrap ${
                  cut === "vertical"
                    ? "bg-surface text-ink shadow-[0_1px_3px_rgba(23,22,20,0.08)]"
                    : "bg-transparent text-ink-secondary hover:text-ink"
                }`}
              >
                9:16 Social Cut
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <a
              href="/agentmarks/media/agentmarks-demo-16x9.mp4"
              download="agentmarks-demo-16x9.mp4"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[9px] text-[13px] font-medium text-ink-secondary border border-ink/9 hover:text-ink hover:border-ink/16 hover:bg-surface active:scale-[0.98] transition-[transform,background-color,border-color,color] duration-150 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>16:9 Hero MP4</span>
            </a>
            <a
              href="/agentmarks/media/agentmarks-promo-9x16.mp4"
              download="agentmarks-promo-9x16.mp4"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[9px] text-[13px] font-medium text-ink-secondary border border-ink/9 hover:text-ink hover:border-ink/16 hover:bg-surface active:scale-[0.98] transition-[transform,background-color,border-color,color] duration-150 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>9:16 Social MP4</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
