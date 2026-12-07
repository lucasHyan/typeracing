import { useEffect, useRef } from "react";
import { BOSS_SPRITE_SRC } from "../../utils/boss.js";

const HIT_FLASH = [
  { filter: "brightness(3.2) saturate(0)", transform: "translateX(0)" },
  {
    filter: "sepia(1) saturate(7) hue-rotate(-35deg) brightness(1.05)",
    transform: "translateX(-6%)",
    offset: 0.3,
  },
  {
    filter: "sepia(1) saturate(7) hue-rotate(-35deg) brightness(1.05)",
    transform: "translateX(5%)",
    offset: 0.55,
  },
  { filter: "none", transform: "translateX(-2%)", offset: 0.8 },
  { filter: "none", transform: "translateX(0)" },
];

export default function BossSprite({ variant, size = 192, hitCount = 0, label }) {
  const hitRef = useRef(null);

  useEffect(() => {
    const element = hitRef.current;
    if (!hitCount || !element?.animate) return;
    const reduceMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    element.animate(
      reduceMotion ? HIT_FLASH.map((frame) => ({ ...frame, transform: "none" })) : HIT_FLASH,
      { duration: 320, easing: "ease-out" },
    );
  }, [hitCount]);

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : "true"}
    >
      <div
        aria-hidden="true"
        className="boss-shadow absolute bottom-[3%] left-[16%] h-[9%] w-[68%] rounded-[50%] bg-black"
      />
      <div ref={hitRef} className="relative">
        <div className="boss-bob">
          <div
            className="boss-sprite"
            style={{
              "--boss-size": `${size}px`,
              backgroundImage: `url(${BOSS_SPRITE_SRC})`,
              filter: variant?.filter || "none",
            }}
          />
        </div>
      </div>
    </div>
  );
}
