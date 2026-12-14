import { animated, useSpring } from "@react-spring/web";
import { useEffect, useMemo, useRef, useState } from "react";
import { mobileBreakpoint, revealOffset, revealThreshold, springConfig } from "./config";
import { useReducedMotion } from "./useReducedMotion";

export function Inview({
  as,
  tag,
  children,
  mode = "once",
  disableOnMobile = false,
  from,
  to,
  config = springConfig.reveal,
  delayIn = 0,
  delayOut = 0,
  className,
  style,
  ...props
}) {
  const elementRef = useRef(null);
  const previousTop = useRef(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const reducedMotion = useReducedMotion();
  const AnimatedElement = useMemo(() => animated(tag || as || "div"), [as, tag]);

  useEffect(() => {
    if (!disableOnMobile) return undefined;
    const breakpoint = window.matchMedia(mobileBreakpoint);
    const updateViewport = () => setIsMobile(breakpoint.matches);
    updateViewport();
    breakpoint.addEventListener("change", updateViewport);
    return () => breakpoint.removeEventListener("change", updateViewport);
  }, [disableOnMobile]);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return undefined;

    const skipMotion = reducedMotion || (disableOnMobile && isMobile);
    if (skipMotion || !("IntersectionObserver" in window)) {
      setIsVisible(true);
      return undefined;
    }

    previousTop.current = null;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      if (mode === "always") {
        setIsVisible(entry.isIntersecting);
      } else if (mode === "forward") {
        const enteredWhileMovingDown = entry.isIntersecting
          && (previousTop.current === null || entry.boundingClientRect.top < previousTop.current);
        if (enteredWhileMovingDown) {
          setIsVisible(true);
          observer.unobserve(entry.target);
        }
      } else if (entry.isIntersecting) {
        setIsVisible(true);
        observer.unobserve(entry.target);
      }
      previousTop.current = entry.boundingClientRect.top;
    }, { threshold: revealThreshold });
    observer.observe(element);

    return () => observer.disconnect();
  }, [disableOnMobile, isMobile, mode, reducedMotion]);

  const spring = useSpring({
    from: { opacity: 0, y: revealOffset, blur: 10, ...from },
    to: isVisible || reducedMotion || (disableOnMobile && isMobile)
      ? { opacity: 1, y: 0, blur: 0, ...to }
      : { opacity: 0, y: revealOffset, blur: 10, ...from },
    immediate: reducedMotion || (disableOnMobile && isMobile),
    config,
    delay: isVisible ? delayIn : delayOut,
  });

  return (
    <AnimatedElement
      {...props}
      ref={elementRef}
      className={className}
      style={{
        ...style,
        opacity: spring.opacity,
        y: spring.y,
        filter: spring.blur.to((blur) => `blur(${blur}px)`),
      }}
    >
      {children}
    </AnimatedElement>
  );
}
