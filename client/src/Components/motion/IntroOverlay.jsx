import { animated, useSpring } from "@react-spring/web";
import { useEffect, useState } from "react";
import { springConfig } from "./config";
import { useReducedMotion } from "./useReducedMotion";

const ringCircumference = 2 * Math.PI * 31;

export function IntroOverlay() {
  const reducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(
    () => typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  const [spring, api] = useSpring(() => ({ progress: 0, opacity: 1 }));

  useEffect(() => {
    if (reducedMotion) {
      setVisible(false);
      return undefined;
    }

    let active = true;
    api.start({
      progress: 100,
      config: springConfig.intro,
      onRest: ({ finished }) => {
        if (!active || !finished) return;
        api.start({
          opacity: 0,
          delay: 80,
          config: springConfig.intro,
          onRest: ({ finished: fadeFinished }) => {
            if (active && fadeFinished) setVisible(false);
          },
        });
      },
    });

    return () => {
      active = false;
      api.stop();
    };
  }, [api, reducedMotion]);

  if (!visible) return null;

  return (
    <animated.div
      className="intro-overlay"
      role="status"
      aria-label="Loading ExpressWheels"
      style={{ opacity: spring.opacity }}
    >
      <div className="intro-mark">
        <svg viewBox="0 0 76 76" aria-hidden="true">
          <circle className="intro-ring-track" cx="38" cy="38" r="31" />
          <animated.circle
            className="intro-ring-progress"
            cx="38"
            cy="38"
            r="31"
            strokeDasharray={ringCircumference}
            style={{
              strokeDashoffset: spring.progress.to((progress) => ringCircumference * (1 - progress / 100)),
            }}
          />
        </svg>
        <animated.span className="intro-counter" aria-hidden="true">
          {spring.progress.to((progress) => Math.round(progress))}
        </animated.span>
      </div>
      <span className="intro-label">EXPRESSWHEELS</span>
      <strong>Good miles ahead.</strong>
    </animated.div>
  );
}
