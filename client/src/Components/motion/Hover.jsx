import { animated, useSpring } from "@react-spring/web";
import { useEffect, useMemo, useState } from "react";
import { hoverLift, hoverScale, mobileBreakpoint, springConfig } from "./config";
import { useReducedMotion } from "./useReducedMotion";

export function Hover({
  as,
  tag,
  children,
  className,
  disableOnMobile = false,
  from,
  to,
  config = springConfig.hover,
  delayIn = 0,
  delayOut = 0,
  style,
  onPointerEnter,
  onPointerLeave,
  ...props
}) {
  const reducedMotion = useReducedMotion();
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia(mobileBreakpoint).matches
  );
  const AnimatedElement = useMemo(() => animated(tag || as || "div"), [as, tag]);
  const fromState = useMemo(() => ({ y: 0, z: 0, scale: 1, rotateX: 0, rotateY: 0, ...from }), [from]);
  const toState = useMemo(() => ({
    y: hoverLift,
    z: 0,
    scale: hoverScale,
    rotateX: 0,
    rotateY: 0,
    ...to,
  }), [to]);
  const [spring, api] = useSpring(() => ({
    ...fromState,
    config,
    immediate: reducedMotion,
  }));

  useEffect(() => {
    api.start({ ...fromState, config, delay: delayOut, immediate: reducedMotion });
  }, [api, config, delayOut, fromState, reducedMotion]);

  useEffect(() => {
    if (!disableOnMobile) return undefined;
    const breakpoint = window.matchMedia(mobileBreakpoint);
    const updateViewport = () => {
      setIsMobile(breakpoint.matches);
      if (breakpoint.matches) {
        api.start({ ...fromState, config, delay: delayOut, immediate: true });
      }
    };
    updateViewport();
    breakpoint.addEventListener("change", updateViewport);
    return () => breakpoint.removeEventListener("change", updateViewport);
  }, [api, config, delayOut, disableOnMobile, fromState]);

  const handlePointerEnter = (event) => {
    onPointerEnter?.(event);
    if (event.pointerType === "mouse" && !reducedMotion && !(disableOnMobile && isMobile) && !event.defaultPrevented) {
      api.start({ ...toState, config, delay: delayIn, immediate: false });
    }
  };

  const handlePointerLeave = (event) => {
    onPointerLeave?.(event);
    if (event.pointerType === "mouse" && !reducedMotion && !(disableOnMobile && isMobile) && !event.defaultPrevented) {
      api.start({ ...fromState, config, delay: delayOut, immediate: false });
    }
  };

  return (
    <AnimatedElement
      {...props}
      className={className}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      style={{
        ...style,
        y: spring.y,
        z: spring.z,
        scale: spring.scale,
        rotateX: spring.rotateX,
        rotateY: spring.rotateY,
      }}
    >
      {children}
    </AnimatedElement>
  );
}
